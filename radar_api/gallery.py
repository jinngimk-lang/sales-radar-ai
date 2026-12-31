import base64
import hmac
import io
import re
import secrets
from urllib.parse import urlsplit
from uuid import NAMESPACE_URL, uuid4, uuid5

from PIL import Image, ImageOps
from psycopg.types.json import Jsonb

from . import project
from .rooms import ROLES, Invalid, check, digest, empty, field, identifier, timestamp

VIEWS = ("aiFront", "aiSide", "aiBack")
ORIGINALS = ("front", "side", "back", "company", "detail", "logo")
SLOTS = ORIGINALS + VIEWS + ("aiScene",)


# Small, explicit vocabulary for cross-language searches. Other queries retain
# the literal match and the existing broad keyword search.
ALIASES = (
    (
        "机械臂",
        "机械手",
        "robotic arm",
        "robot arm",
        "brazo robótico",
        "braço robótico",
        "ロボットアーム",
        "bras robotisé",
    ),
    ("仓库", "仓储", "warehouse", "almacén", "armazém", "倉庫", "entrepôt"),
    ("字幕", "subtitles", "captions", "subtítulos", "legendas", "sous-titres"),
    (
        "质检",
        "quality control",
        "control de calidad",
        "controle de qualidade",
        "品質検査",
        "contrôle qualité",
    ),
    ("咖啡", "coffee", "café", "コーヒー"),
    ("太阳能", "光伏", "solar", "太陽光", "solaire"),
)


def discovery_filters(data):
    role, kind, video = data.get("role", ""), data.get("kind", ""), data.get("video")
    check(role in ("", *ROLES), "role: buyer, seller, broker")
    check(kind in ("", "team", "wish"), "kind: team, wish")
    check(video is None or type(video) is bool, "video: true, false")
    worker = data.get("worker", "")
    check(
        worker in ("", "any", "human", "agent", "hybrid"),
        "worker: any, human, agent, hybrid",
    )
    return {"role": role, "kind": kind, "video": video, "worker": worker}


def public_openings(project, worker):
    """Preserve original seat numbers while omitting the captain and all private records."""
    if not project or project.get("locked") or project.get("declined"):
        return []
    return [
        {
            "slot": slot,
            "job": seat.get("job", ""),
            "mode": seat.get("mode") or "any",
            "share": seat.get("share"),
            "task": seat.get("task", ""),
            "version": project.get("version", 1),
        }
        for slot, seat in enumerate(project.get("seats", []))
        if slot > 0
        and seat.get("taken") is False
        and (worker in ("", "any") or not seat.get("mode") or seat["mode"] == worker)
    ]


def intent_terms(query):
    text = re.sub(r"(?<=[一-龥])\s+(?=[一-龥])", "", query.lower())
    target = re.split(
        r"(?:^|[，,。；;\s])(?:想找|寻找|找|求购|需要|looking for |seeking )", text
    )[-1].strip()
    if target and any(term in target for group in ALIASES for term in group):
        text = target
    topics = re.findall(
        r"字幕校对|机械臂|机械手|灵巧手|具身智能|机器人|抓取|上料|备货|配音|字幕|仓储|仓库|排班|质检|巡检|传感器|外骨骼|智能硬件|[a-z0-9]{4,}",
        text,
    )
    synonyms = [
        alias
        for group in ALIASES
        if any(term in text for term in group)
        for alias in group
    ]
    keywords = [
        "%" + word + "%"
        for word in dict.fromkeys(topics)
        if word
        not in {
            "with",
            "that",
            "need",
            "have",
            "from",
            "looking",
            "find",
            "want",
            "what",
            "this",
            "agent",
            "software",
            "tool",
            "help",
            "search",
            "more",
            "your",
        }
    ][:5]
    return list(dict.fromkeys(keywords + ["%" + s + "%" for s in synonyms]))


def image(raw):
    try:
        check(isinstance(raw, str) and len(raw) < 700000)
        data = base64.b64decode(raw.split(",", 1)[-1], validate=True)
        with Image.open(io.BytesIO(data), formats=["WEBP", "JPEG", "PNG"]) as source:
            check(
                24 <= min(source.size)
                and max(source.size) <= 1800
                and not source.is_animated
            )
            photo = ImageOps.exif_transpose(source).convert("RGBA")
            photo.thumbnail((1152, 1152))
            out = io.BytesIO()
            photo.save(out, "WEBP", quality=85)
            check(out.tell() < 620000)
            return out.getvalue()
    except (OSError, Invalid, ValueError, Image.DecompressionBombError):
        raise Invalid("请上传清晰的静态照片，或缩小后重试") from None


def automation(db, b, client, token):
    check(
        b.get("action") in ("preview", "publish", "ask", "apply"),
        "只支持预览、发布、站内询问或报名",
    )
    if b["action"] == "preview":
        return prepare(b, preview=True)
    inquire = b["action"] in ("ask", "apply")
    prefix = "msg" if inquire else "pub"
    check(
        re.fullmatch(r"Bearer tako_" + prefix + r"_[a-f0-9]{64}", token),
        "请使用对应权限的专用令牌",
    )
    row = db.execute(
        "SELECT owner FROM radar_publish_grants WHERE token_hash=%s AND expires>now() FOR UPDATE",
        (digest(token[7:]),),
    ).fetchone()
    check(row and row[0].startswith("msg:") == inquire, "授权不存在或已过期")
    if b["action"] == "apply":
        project.action(db, {**b, "command": "apply", "worker": "agent"}, row[0][4:])
        return {"ok": True}
    if inquire:
        return ask(db, b, client, row[0][4:], True)
    return publish(db, b, client, row[0], automated=True)


def gallery(db, b, client):
    action = b.get("action")
    key = b.get("key", "")
    check(
        isinstance(key, str)
        and (re.fullmatch("[a-f0-9]{64}", key) or (not key and action == "list")),
        "发布凭据无效",
    )
    owner = digest(key)
    if action in ("grant", "grant_status", "revoke"):
        scope = b.get("scope", "publish")
        check(scope in ("publish", "inquiry"), "授权范围无效")
        if scope == "inquiry":
            owner = "msg:" + owner
    if action == "grant":
        check(b.get("consent") is True, "请确认授权范围")
        duration = b.get("duration", "30")
        check(duration in ("30", "365", "ongoing"), "请确认授权期限")
        token = (
            "tako_msg_" if scope == "inquiry" else "tako_pub_"
        ) + secrets.token_hex(32)
        expires = db.execute(
            """INSERT INTO radar_publish_grants(owner,token_hash,expires) VALUES(%s,%s,CASE WHEN %s THEN 'infinity'::timestamptz ELSE now()+%s*interval '1 day' END)
        ON CONFLICT (owner) DO UPDATE SET token_hash=excluded.token_hash,expires=excluded.expires RETURNING CASE WHEN isfinite(expires) THEN expires END""",
            (
                owner,
                digest(token),
                duration == "ongoing",
                365 if duration == "365" else 30,
            ),
        ).fetchone()[0]
        return {
            "token": token,
            "expires": expires.isoformat() if expires else "ongoing",
        }
    if action == "revoke":
        db.execute("DELETE FROM radar_publish_grants WHERE owner=%s", (owner,))
        return {"revoked": True}
    if action == "grant_status":
        row = db.execute(
            "SELECT CASE WHEN isfinite(expires) THEN expires END FROM radar_publish_grants WHERE owner=%s AND expires>now()",
            (owner,),
        ).fetchone()
        return {
            "expires": (row[0].isoformat() if row[0] else "ongoing") if row else None
        }
    if action == "project":
        return project.action(db, b, owner)
    if action == "list":
        page = b.get("page", 0)
        check(type(page) is int and 0 <= page <= 10000)
        query = b.get("query", "")
        check(isinstance(query, str) and len(query) <= 100)
        mine = b.get("mine") is True
        ids = b.get("ids")
        check(
            ids is None
            or isinstance(ids, list)
            and len(ids) <= 200
            and all(isinstance(x, str) for x in ids)
        )
        filters = discovery_filters(b)
        topic = b.get("topic", "")
        check(isinstance(topic, str) and len(topic) <= 40)
        rows = db.execute(
            """SELECT id,body-'_crew'-'_recipient'-'_social',created,owner=%s FROM radar_posts WHERE (NOT body ? '_recipient' OR (%s AND (owner=%s OR body->>'_recipient'=%s))) AND (visible OR (%s AND body ? 'archived')) AND (NOT %s OR body ? 'project') AND (NOT %s OR owner=%s OR (body->'_crew'->'applications') @> jsonb_build_array(jsonb_build_object('owner',%s::text))) AND (%s OR body->>'topic'=%s) AND (%s OR id::text=ANY(%s::text[])) AND
           (%s OR body->>'role'=%s) AND (%s OR body->'project'->>'kind'=%s) AND
           (%s OR (
             COALESCE(body->'project'->>'locked','false') = 'false' AND
             COALESCE(body->'project'->>'declined','false') = 'false' AND EXISTS (
               SELECT 1 FROM jsonb_array_elements(body->'project'->'seats') WITH ORDINALITY AS s(seat, position)
               WHERE s.position > 1 AND s.seat->>'taken'='false'
               AND (%s OR COALESCE(s.seat->>'mode','') IN ('', %s))
             )
           )) AND
           (%s OR (body @> '{"hasVideo":true}'::jsonb)=%s) AND
           (NOT %s OR owner=%s) AND (strpos(lower(concat_ws(' ',body->>'product',body->>'title',body->>'byline',body->>'note',body->>'description',body->>'resource',jsonb_path_query_array(body,'$.project.seats[*].job')::text)),lower(%s))>0 OR lower(concat_ws(' ',body->>'product',body->>'title',body->>'byline',body->>'note',body->>'description',body->>'resource',jsonb_path_query_array(body,'$.project.seats[*].job')::text)) LIKE ANY(%s::text[]))
           ORDER BY created DESC,id LIMIT 25 OFFSET %s""",
            (
                owner,
                not b.get("publicOnly")
                and (mine or b.get("participating") is True or ids is not None),
                owner,
                owner,
                b.get("participating") is True,
                b.get("projects") is True,
                b.get("participating") is True,
                owner,
                owner,
                not topic,
                topic,
                ids is None,
                ids or [],
                not filters["role"],
                filters["role"],
                not filters["kind"],
                filters["kind"],
                not filters["worker"],
                filters["worker"] == "any",
                filters["worker"],
                filters["video"] is None,
                filters["video"] is True,
                mine,
                owner,
                query.strip(),
                intent_terms(query),
                page * 24,
            ),
        ).fetchall()
        return {
            "items": [
                dict(**body, id=str(i), created=date.isoformat(), mine=own)
                for i, body, date, own in rows[:24]
            ],
            "more": len(rows) > 24,
        }
    if action == "publish":
        return publish(db, b, client, owner)

    # Only the corresponding browser can derive its own room access key.
    def credential(uid, who):
        return hmac.new(
            who.encode(), ("inquiry/" + str(uid)).encode(), "sha256"
        ).hexdigest()[:43]

    if action == "inbox":
        rows = db.execute(
            """SELECT i.id,i.body,p.body,i.room,p.owner=%s FROM radar_inquiries i
         JOIN radar_posts p ON p.id=i.post_id WHERE NOT dismissed AND (p.visible OR i.room IS NOT NULL)
         AND (p.owner=%s OR i.sender=%s) ORDER BY i.created DESC LIMIT 100""",
            (owner, owner, owner),
        ).fetchall()
        invites = db.execute(
            """SELECT p.id,p.body->>'title',p.body->>'byline',origin.body->>'title'
            FROM radar_posts p JOIN radar_posts origin ON p.body->>'sourceId'=origin.id::text
            WHERE origin.owner=%s AND origin.visible AND p.visible AND p.owner<>origin.owner
            AND p.body->>'inviteOwner'='true' AND p.body->'project'->>'locked'='false'
            AND NOT (p.body->'project' ? 'declined')
            AND p.body->'project'->'seats' @> '[{"taken":false}]'::jsonb
            AND NOT EXISTS (
                SELECT 1 FROM jsonb_array_elements(p.body->'_crew'->'applications') candidate
                WHERE candidate->>'owner'=origin.owner
            )
            ORDER BY p.created DESC LIMIT 40""",
            (owner,),
        ).fetchall()
        pending = db.execute(
            """SELECT p.id,p.body->>'title',count(*)
            FROM radar_posts p CROSS JOIN LATERAL jsonb_array_elements(p.body->'_crew'->'applications') a
            WHERE p.owner=%s AND p.visible AND a->>'accepted'='false'
            AND p.body->'project'->'seats'->((a->>'slot')::int)->>'taken'='false'
            GROUP BY p.id ORDER BY p.created DESC LIMIT 40""",
            (owner,),
        ).fetchall()
        return {
            "pending": [{"id": str(i), "title": t, "count": n} for i, t, n in pending],
            "invites": [
                {"id": str(i), "title": t, "byline": name, "source": source}
                for i, t, name, source in invites
            ],
            "items": [
                {
                    "id": str(uid),
                    "title": p["title"],
                    "product": p["product"],
                    "incoming": incoming,
                    "automated": i.get("automated", False),
                    "name": i["name"] if incoming else p["byline"],
                    "text": i["text"],
                    "role": p["role"] if incoming else i["role"],
                    "room": str(room) if room else None,
                    "token": credential(uid, owner) if room else None,
                }
                for uid, i, p, room, incoming in rows
            ],
        }
    uid = identifier(b.get("id"))
    if action in ("accept", "dismiss"):
        row = db.execute(
            """SELECT i.body,p.body,i.sender FROM radar_inquiries i JOIN radar_posts p ON i.post_id=p.id
            WHERE i.id=%s AND p.owner=%s AND p.visible AND i.room IS NULL AND NOT dismissed FOR UPDATE""",
            (uid, owner),
        ).fetchone()
        check(row)
        if action == "dismiss":
            db.execute("UPDATE radar_inquiries SET dismissed=true WHERE id=%s", (uid,))
            return {"ok": True}
        i, p, sender = row
        r = empty(p["product"], p["role"])
        for who, name, role in [
            (owner, p["byline"], p["role"]),
            (sender, i["name"], i["role"]),
        ]:
            r["members"].append(
                {"role": role, "name": name, "hash": digest(credential(uid, who))}
            )
        r["messages"].append(
            {
                "id": str(uuid4()),
                "text": i["text"],
                "role": i["role"],
                "at": i["sent"],
                "nonce": uid,
            }
        )
        db.execute(
            "INSERT INTO trade_rooms(id,body) VALUES(%s,%s)", (r["id"], Jsonb(r))
        )
        db.execute("UPDATE radar_inquiries SET room=%s WHERE id=%s", (r["id"], uid))
        return {"ok": True}
    if action == "ask":
        return ask(db, b, client, owner)
    row = db.execute(
        "SELECT owner,body FROM radar_posts WHERE id=%s AND visible FOR UPDATE", (uid,)
    ).fetchone()
    check(row, "发布已下架")
    check(
        not row[1].get("_recipient") or owner in (row[0], row[1]["_recipient"]),
        "发布不可用",
    )
    if action == "social":
        body = row[1]
        check(not body.get("privateInvite"), "定向邀请不开放公共互动")
        result = social(body, owner, row[0], b)
        if b.get("op") != "read":
            db.execute("UPDATE radar_posts SET body=%s WHERE id=%s", (Jsonb(body), uid))
        return result
    if action == "remove":
        check(row[0] == owner)
        body = row[1]
        if body.get("project", {}).get("locked"):
            body.update(
                archived=True,
                slots=[],
                branded=False,
                hasViews=False,
                hasScene=False,
                hasVideo=False,
                stage=-1,
            )
            for key in ("email", "profiles", "inviteOwner", "sourceId"):
                body.pop(key, None)
        else:
            body = {k: body[k] for k in ("product", "title", "byline", "role")}
        db.execute(
            "UPDATE radar_posts SET visible=false,body=%s WHERE id=%s",
            (Jsonb(body), uid),
        )
        db.execute("DELETE FROM radar_photos WHERE post_id=%s", (uid,))
    elif action == "report":
        db.execute(
            "INSERT INTO radar_reports(post_id,client) VALUES(%s,%s) ON CONFLICT DO NOTHING",
            (uid, client),
        )
    else:
        raise Invalid("未知操作")
    return {"ok": True}


def ask(db, b, client, owner, automated=False):
    uid = identifier(b.get("id"))
    db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (owner,))
    row = db.execute(
        "SELECT owner,body FROM radar_posts WHERE id=%s AND visible FOR UPDATE", (uid,)
    ).fetchone()
    check(row, "发布已下架")
    check(
        not row[1].get("_recipient") or owner in (row[0], row[1]["_recipient"]),
        "发布不可用",
    )
    check(
        row[0] != owner and b.get("role") in ROLES and b["role"] != row[1]["role"],
        "请选择互补的身份",
    )
    check(
        db.execute(
            "SELECT count(*) FROM radar_inquiries WHERE (client=%s OR sender=%s) AND created>now()-interval '24 hours'",
            (client, owner),
        ).fetchone()[0]
        < 30,
        "今日询问过多",
    )
    intro = {
        "name": field(b.get("name"), 40),
        "text": field(b.get("text"), 500),
        "role": b["role"],
        "sent": timestamp(),
        "automated": automated,
    }
    created = db.execute(
        "INSERT INTO radar_inquiries(id,post_id,sender,client,body) VALUES(%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id",
        (str(uuid4()), uid, owner, client, Jsonb(intro)),
    ).fetchone()
    if not created:
        previous = db.execute(
            "SELECT dismissed,room FROM radar_inquiries WHERE post_id=%s AND sender=%s",
            (uid, owner),
        ).fetchone()
        check(previous and not previous[0], "该卡片的询问已结束，不能重复发送")
        check(previous[1] is not None, "询问已发出，正在等待发布者接受")
        raise Invalid("已开启洽谈，请在洽谈室继续沟通")
    return {"ok": True, "channel": "tako"}


# Public business contact fields are explicit opt-ins. Strip tracking parameters
# and accept profile paths, never arbitrary links or send/redirect URLs.
PROFILE_PATHS = {
    "instagram.com": r"/[a-z0-9._]+",
    "facebook.com": r"/[a-z0-9._-]+",
    "x.com": r"/[a-z0-9_]+",
    "linkedin.com": r"/(?:company|in)/[a-z0-9._%-]+",
    "tiktok.com": r"/@[a-z0-9._-]+",
    "xiaohongshu.com": r"/user/profile/[a-z0-9_-]+",
    "douyin.com": r"/user/[a-z0-9_-]+",
    "youtube.com": r"/(?:@|channel/)[a-z0-9._-]+",
}


def public_contacts(b):
    result = {}
    if b.get("email"):
        email = field(b["email"], 160)
        check(
            re.fullmatch(r"[a-zA-Z0-9._+-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+", email),
            "请检查公开业务邮箱",
        )
        result["email"] = email
    links = b.get("profiles", [])
    check(isinstance(links, list) and len(links) <= 4, "最多添加 4 个平台主页")
    profiles = []
    for raw in links:
        raw = field(raw, 420)
        try:
            bits = urlsplit(raw)
        except ValueError:
            raise Invalid("请检查主页链接") from None
        host = bits.netloc.lower().removeprefix("www.")
        check(
            bits.scheme == "https"
            and host in PROFILE_PATHS
            and re.fullmatch(PROFILE_PATHS[host] + "/?", bits.path, re.IGNORECASE),
            "请填写支持的平台个人或企业主页 HTTPS 链接",
        )
        link = bits._replace(query="", fragment="").geturl()
        if link not in profiles:
            profiles.append(link)
    if profiles:
        result["profiles"] = profiles
    return result


def prepare(b, preview=False):
    meta = {
        k: field(b.get(k), n)
        for k, n in {
            "product": 70,
            "byline": 40,
            "title": 64,
            "description": 1200,
        }.items()
    }
    if b.get("note"):
        meta["note"] = field(b["note"], 1200)
    meta.update(public_contacts(b))
    role = b.get("role")
    check(role in ROLES)
    stage, scale = b.get("stage", -1), b.get("scale", 36)
    check(
        type(stage) is int
        and -1 <= stage <= 11
        and type(scale) is int
        and 22 <= scale <= 60
    )
    if b.get("project") is not None:
        meta["project"] = project.plan(b["project"])
        if b.get("resource"):
            meta["resource"] = field(b.get("resource"), 400)
        if b.get("sourceId"):
            meta["sourceId"] = identifier(b["sourceId"])
            meta["inviteOwner"] = b.get("inviteOwner") is True
    if b.get("privateInvite") is True:
        check(
            meta.get("inviteOwner")
            and not b.get("photos")
            and not b.get("clip")
            and not b.get("email")
            and not b.get("profiles"),
            "定向邀请仅支持文字，不附带图片、视频或公开联系方式",
        )
        check(
            len(meta["project"]["seats"]) == 2,
            "定向邀请仅限双方，招募更多人请另建公开项目",
        )
        meta["privateInvite"] = True
    photos = b.get("photos", {})
    check(
        isinstance(photos, dict)
        and len(photos) <= len(SLOTS)
        and (
            (not photos and "project" in meta)
            or (set(photos) & (set(ORIGINALS) - {"logo"}))
        )
        and set(photos) <= set(SLOTS),
        "请至少上传一张图",
    )
    slots = [s for s in SLOTS if s in photos]
    if "aiScene" in photos:
        meta["hasScene"] = True
        stage = -1
    if b.get("freePhotos") is True:
        meta["freePhotos"] = True
    if set(photos) & set(VIEWS):
        check(set(VIEWS) <= set(photos), "生成视图不完整，请重新检查")
        meta["hasViews"] = True
    if b.get("topic"):
        meta["topic"] = field(b["topic"], 40)
    if b.get("headline"):
        meta["headline"] = field(b["headline"], 28)
    meta.update(
        role=role,
        stage=stage,
        scale=scale,
        slots=[k for k in slots if k not in ("logo", "aiScene") and k not in VIEWS],
        branded="logo" in slots,
    )
    if b.get("clip"):
        clip_bytes(b["clip"])
        meta["hasVideo"] = True
    if preview:
        for slot in slots:
            image(photos[slot])
        return {"preview": meta, "published": False}
    return meta, photos, slots


def publish(db, b, client, owner, automated=False):
    check(automated or b.get("consent") is True, "请先确认发布权限")
    meta, photos, slots = prepare(b)
    # A client-generated ID prevents accidental duplicates on retries.
    request_id = field(b["requestId"], 80) if automated and b.get("requestId") else None
    db.execute("SELECT pg_advisory_xact_lock(1,hashtext(%s))", (owner,))
    db.execute("SELECT pg_advisory_xact_lock(hashtext(%s))", (client,))
    if request_id:
        uid = str(uuid5(NAMESPACE_URL, owner + "/tako/publish/" + request_id))
        previous = db.execute(
            "SELECT visible FROM radar_posts WHERE id=%s AND owner=%s", (uid, owner)
        ).fetchone()
        if previous:
            check(previous[0], "该发布已下架，请使用新的请求编号")
            return {
                "id": str(uid),
                "path": "/app/home?card=" + str(uid),
                "reused": True,
            }
    else:
        uid = uuid4()
    n = db.execute(
        "SELECT count(*) FROM radar_posts WHERE (client=%s OR owner=%s) AND NOT (body ? 'automated') AND created>now()-interval '24 hours'",
        (client, owner),
    ).fetchone()[0]
    check(automated or n < 6, "今天已达到发布上限，请明天再试")
    check(
        not db.execute(
            "SELECT 1 FROM radar_posts WHERE owner=%s AND visible AND body->>'title'=%s AND body->>'product'=%s",
            (owner, meta["title"], meta["product"]),
        ).fetchone(),
        "已有同名发布，请在我的发布中查看",
    )
    if meta.get("sourceId"):
        src = db.execute(
            "SELECT owner FROM radar_posts WHERE id=%s AND visible AND NOT (body ? 'project') FOR SHARE",
            (meta["sourceId"],),
        ).fetchone()
        check(src, "原商品已下架或无法关联")
        check(not automated or not meta.get("inviteOwner"), "代发授权不含邀请权限")
        if meta.get("privateInvite"):
            check(src[0] != owner and not automated, "定向邀请需由本人发给原作者")
            meta["_recipient"] = src[0]
        if src[0] == owner:
            meta.pop("inviteOwner", None)
        if meta.get("inviteOwner"):
            check(
                not db.execute(
                    "SELECT 1 FROM radar_posts WHERE owner=%s AND visible AND body->>'sourceId'=%s AND body->>'inviteOwner'='true'",
                    (owner, meta["sourceId"]),
                ).fetchone(),
                "已邀请过这张卡的发布者",
            )
    if automated:
        meta["automated"] = True
    uid = str(uid)
    db.execute(
        "INSERT INTO radar_posts(id,owner,client,body) VALUES(%s,%s,%s,%s)",
        (uid, owner, client, Jsonb(meta)),
    )
    if meta.get("hasVideo"):
        db.execute(
            "INSERT INTO radar_photos VALUES(%s,'demo',%s)",
            (uid, clip_bytes(b["clip"])),
        )
    for slot in slots:
        db.execute(
            "INSERT INTO radar_photos VALUES(%s,%s,%s)",
            (uid, slot, image(photos[slot])),
        )
    return {"id": uid, "path": "/app/home?card=" + str(uid)}


def clip_bytes(raw):
    check(
        isinstance(raw, str)
        and raw.startswith("data:video/mp4;base64,")
        and len(raw) < 2850000,
        "只支持 2 MB 内的 MP4 演示",
    )
    try:
        data = base64.b64decode(raw.split(",", 1)[1], validate=True)
    except ValueError:
        raise Invalid("视频数据不完整")
    check(
        32 < len(data) <= 2000000
        and data[4:8] == b"ftyp"
        and b"moov" in data
        and b"mdat" in data,
        "请检查 MP4 格式与体积",
    )
    return data


def social(body, owner, creator, b):
    data = body.setdefault("_social", {"likes": [], "comments": []})
    likes, notes = data["likes"], data["comments"]
    op = b.get("op")
    if op == "like":
        if owner not in likes:
            check(len(likes) < 3000, "点赞人数达到当前版本上限")
            likes.append(owner)
    elif op == "unlike":
        if owner in likes:
            likes.remove(owner)
    elif op == "comment":
        check(len(notes) < 200, "本帖讨论已满")
        parent = b.get("replyTo")
        if parent:
            check(any(n["id"] == parent for n in notes), "原留言已移除")
        notes.append(
            {
                "id": str(uuid4()),
                "owner": owner,
                "name": field(b.get("name"), 32),
                "text": field(b.get("text"), 400),
                "replyTo": parent or None,
                "at": timestamp(),
            }
        )
    elif op == "delete":
        note = next((n for n in notes if n["id"] == b.get("note")), None)
        check(
            note and owner in (creator, note["owner"]), "只能移除本人或本人作品下的留言"
        )
        notes.remove(note)
    else:
        check(op == "read")
    return {
        "count": len(likes),
        "liked": owner in likes,
        "comments": [
            {
                "id": n["id"],
                "name": n["name"],
                "text": n["text"],
                "at": n["at"],
                "replyTo": n.get("replyTo"),
                "author": n["owner"] == creator,
                "removable": owner in (creator, n["owner"]),
            }
            for n in notes
        ],
    }
