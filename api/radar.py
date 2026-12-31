import json
import os
from threading import Lock
from time import time
from urllib.parse import unquote, urlsplit

import certifi
import httpx
import psycopg
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse, Response
from starlette.concurrency import run_in_threadpool

from radar_api import studio
from radar_api.agent import (
    client_id,
    config,
    creative_answer,
    creative_prompt,
    generate,
    prompt,
    reserve,
)
from radar_api.gallery import (
    SLOTS,
    VIEWS,
    automation,
    discovery_filters,
    gallery,
    public_openings,
)
from radar_api.inspiration import scan
from radar_api.rooms import ROLES, Invalid, check, field, identifier, room

app = FastAPI(docs_url=None, redoc_url=None, openapi_url=None)
buckets = {}
lock = Lock()


def connect():
    dsn = os.environ["TRADE_DATABASE_URL"].strip()
    url = urlsplit(dsn)
    if (url.hostname or "").endswith(".neon.tech"):
        # Node and libpq accept different DSN options. Bind the database fields
        # separately and trust the packaged CA set in a serverless filesystem.
        return psycopg.connect(
            host=url.hostname,
            port=url.port or 5432,
            user=unquote(url.username or ""),
            password=unquote(url.password or ""),
            dbname=unquote(url.path[1:]),
            sslmode="verify-full",
            sslrootcert=certifi.where(),
            connect_timeout=8,
            prepare_threshold=None,
        )
    return psycopg.connect(dsn, connect_timeout=8, prepare_threshold=None)


def limit(ip, key, maximum):
    tick = int(time() // 60)
    with lock:
        if len(buckets) > 4000:
            for k in list(buckets):
                if k[2] != tick:
                    del buckets[k]
        slot = (ip, key, tick)
        buckets[slot] = buckets.get(slot, 0) + 1
        return buckets[slot] <= maximum


def reply(value, status=200):
    return JSONResponse(
        value,
        status,
        headers={"Cache-Control": "no-store", "X-Content-Type-Options": "nosniff"},
    )


def error(text, status=400):
    return reply({"error": text}, status)


def dispatch(op, b, ip, authorization=""):
    if op == "config":
        return reply(dict(**config(), agent=config()))
    if op == "health":
        with connect() as db:
            db.execute("SELECT body,total FROM trade_rooms,trade_usage LIMIT 0")
            db.execute("SELECT id FROM radar_posts LIMIT 0")
            db.execute("SELECT expires FROM radar_publish_grants LIMIT 0")
        return reply(
            {
                "runtime": "python",
                "storage": True,
                "agent": config(),
                "planner": config(),
                "revision": os.getenv("VERCEL_GIT_COMMIT_SHA", "local")[:12],
            }
        )
    if op == "feed":
        page = str(b.get("page", 0))
        check(
            page.isascii() and page.isdigit() and len(page) <= 5 and int(page) <= 10000,
            "页码应为 0 到 10000 的整数",
        )
        # Query strings use true/false. JSON callers may use native booleans.
        video = b.get("video")
        if isinstance(video, str):
            check(video in ("true", "false"), "video: true, false")
            video = video == "true"
        filters = discovery_filters({**b, "video": video})
        post_id = identifier(b["id"]) if "id" in b else None
        with connect() as db:
            data = gallery(
                db,
                {
                    "action": "list",
                    "query": b.get("q", ""),
                    "ids": [post_id] if post_id else None,
                    "publicOnly": True,
                    **filters,
                    "topic": b.get("topic", ""),
                    "page": int(b.get("page", 0)),
                },
                client_id(ip),
            )
        if not data["items"]:
            data["emptyReason"] = (
                "end_of_results"
                if int(b.get("page", 0))
                else "no_match"
                if (
                    b.get("q", "").strip()
                    or b.get("topic", "").strip()
                    or filters["role"]
                    or filters["kind"]
                    or filters["worker"]
                    or post_id
                    or video is not None
                )
                else "no_public_posts"
            )
        for item in data["items"]:
            item.pop("mine", None)
            item["path"] = "/app/home?card=" + item["id"]
            item["globalPath"] = "/app/global?card=" + item["id"]
            item["openings"] = public_openings(item.get("project"), filters["worker"])
            if item.get("hasVideo"):
                item["video"] = "/api/trade/photo?id=" + item["id"] + "&slot=demo"
            item["photos"] = {
                s: "/api/trade/photo?id=" + item["id"] + "&slot=" + s
                for s in [
                    *item["slots"],
                    *(VIEWS if item.get("hasViews") else []),
                    *(["logo"] if item.get("branded") else []),
                    *(["aiScene"] if item.get("hasScene") else []),
                ]
            }
        return reply(
            {**data, "agent": "/tako-agent.json", "examples": "/examples.json"}
        )
    if op == "automation":
        if not limit(ip, "automation", 20):
            return error("请求频繁", 429)
        with connect() as db:
            return reply(automation(db, b, client_id(ip), authorization))
    if op in ("rooms", "gallery", "photo"):
        if op == "photo":
            check(b.get("slot") in (*SLOTS, "demo"))
            with connect() as db:
                row = db.execute(
                    "SELECT content FROM radar_photos f JOIN radar_posts p ON p.id=f.post_id WHERE p.visible AND p.id=%s AND f.slot=%s",
                    (identifier(b.get("id")), b["slot"]),
                ).fetchone()
                if not row:
                    return error("图片已下架", 404)
                return Response(
                    bytes(row[0]),
                    media_type="video/mp4" if b.get("slot") == "demo" else "image/webp",
                    headers={
                        "Cache-Control": "private, max-age=60",
                        "X-Content-Type-Options": "nosniff",
                    },
                )
        if not limit(ip, op, 120) or (
            (
                b.get("action") in ("create", "publish", "ask")
                or b.get("command") == "apply"
                or b.get("op") == "comment"
            )
            and not limit(ip, "write", 10)
        ):
            return error("请求频繁，请稍后再试", 429)
        with connect() as db:
            return reply(
                room(db, b) if op == "rooms" else gallery(db, b, client_id(ip))
            )
    if not limit(ip, "search", 100):
        return error("请求频繁，请稍后再试", 429)
    if op in ("image-options", "views", "scene"):
        if not limit(ip, "image", 12):
            return error("请求过于频繁", 429)
        secret = studio.key()
        if op == "image-options":
            studio.options(secret)
            return reply({"enabled": True})
        check(b.get("consent") is True, "请确认本次使用一张生图额度")
        src = studio.reference(b.get("photo"))
        scene = None
        if op == "scene":
            recent = scan(b.get("term"), b.get("market", "CN"))
            candidates = recent["items"]
            if b.get("inspiration"):
                candidates = [t for t in candidates if t["id"] == b["inspiration"]]
            check(
                candidates, "未能重新核验话题。请刷新灵感后再生成，本次未使用图片额度。"
            )
            scene = json.dumps(
                {
                    "product": field(b.get("term"), 70),
                    "setting": field(b.get("scene"), 500),
                    "cultural_context": [
                        {"topic": s["category"], "headline": s["title"]}
                        for s in candidates
                    ],
                },
                ensure_ascii=False,
            )
        settings = studio.options(secret)
        with connect() as db:
            if not reserve(db, client_id(ip)):
                return error("今日 Agent 额度已用完，可用原图发布", 429)
        return reply(studio.render(src, settings, secret, scene))
    if op == "inspiration":
        return reply(scan(b.get("term"), b.get("market", "CN")))
    if op in ("agent", "plan", "creative"):
        check(b.get("role") in ROLES, "请选择身份")
        messages = (
            creative_prompt({**b, "live": True})
            if op == "creative"
            else prompt(b, op == "agent")
        )
        if not config()["enabled"]:
            return error("Agent 未配置", 503)
        with connect() as db:
            if not reserve(db, client_id(ip)):
                return error("今日 AI 额度已用完，仍可使用普通搜索", 429)
        return reply(
            creative_answer(messages)
            if op == "creative"
            else generate(messages, op == "agent")
        )
    if op in ("bank", "ted", "web", "federal", "market"):
        # Shared, stateless evidence workers. No credentials, cookies or user-selected upstream.
        if op == "market":
            payload = {
                k: field(b[k], 100)
                for k in (
                    "product",
                    "goal",
                    "industry",
                    "customerType",
                    "region",
                    "signalFocus",
                )
                if b.get(k)
            }
            check("product" in payload)
        else:
            check(b.get("role") in ROLES)
            payload = {"term": field(b.get("term")), "role": b["role"]}
            if op == "web":
                payload.update(
                    query=field(b.get("query"), 300),
                    platform=field(b.get("platform"), 30),
                )
        origin = os.getenv("RADAR_EVIDENCE_ORIGIN", "https://sales-radar-ai.vercel.app")
        res = httpx.post(
            origin + "/api/evidence/" + op,
            json=payload,
            timeout=42 if op == "market" else 21,
        )
        data = res.raise_for_status().json()
        if op == "market":
            check(isinstance(data["data"]["sources"], list), "公开检索暂不可用")
        else:
            check(isinstance(data["items"], list), "无效数据源")
            data["items"] = [
                x
                for x in data["items"]
                if x.get("name")
                and x.get("url", "").startswith(("https://", "http://"))
            ]
        return reply(data)
    return error("未知操作", 404)


@app.api_route("/{path:path}", methods=["GET", "POST"])
async def radar(request: Request, path: str):
    op = request.query_params.get("operation") or path.split("/")[-1]
    if op == "scan":
        op = "market"
    try:
        if request.headers.get("sec-fetch-site") == "cross-site" and op not in (
            "feed",
            "photo",
        ):
            return error("请在本站操作", 403)
        if request.method == "GET" and op in ("health", "photo", "feed"):
            b = dict(request.query_params)
        elif (
            request.method == "POST"
            and request.headers.get("content-type", "").startswith("application/json")
            and op != "photo"
        ):
            cap = (
                3700000
                if op in ("gallery", "automation")
                else (710000 if op in ("views", "scene") else 32768)
            )
            raw = await request.body()
            if len(raw) > cap:
                return error("内容过大，请缩小图片", 413)
            b = json.loads(raw)
            check(isinstance(b, dict), "请检查输入")
        else:
            return error("POST JSON required", 405)
        response = await run_in_threadpool(
            dispatch,
            op,
            b,
            request.headers.get("x-real-ip")
            or (request.client.host if request.client else "local"),
            request.headers.get("authorization", "") if op == "automation" else "",
        )
    except Invalid as e:
        response = error(str(e))
    except (json.JSONDecodeError, UnicodeError):
        return error("资料格式有误")
    except Exception as exc:  # noqa: BLE001 - avoid disclosing provider or database errors to clients.
        reason = next(
            (
                s
                for s in (
                    "certificate",
                    "invalid connection option",
                    "password authentication",
                    "could not translate",
                    "SSL",
                    "timeout",
                    "permission denied",
                )
                if s in str(exc)
            ),
            "other",
        )
        print(
            "TAKO service error",
            type(exc).__name__,
            getattr(exc, "sqlstate", None),
            reason,
            flush=True,
        )
        return error(
            "本次未取得完整回答，请稍后重试。没有自动重发。"
            if op in ("agent", "plan", "creative")
            else "服务暂不可用，请稍后重试",
            503,
        )
    # Only anonymous public search accepts cross-origin browser reads.
    if op == "feed" and request.method == "GET":
        response.headers["Access-Control-Allow-Origin"] = "*"
    return response
