import base64
import hmac
import io
import re
import secrets
from uuid import NAMESPACE_URL, uuid4, uuid5

from PIL import Image, ImageOps
from psycopg.types.json import Jsonb

from .rooms import ROLES, Invalid, check, digest, empty, field, identifier, timestamp

VIEWS = ("aiFront", "aiSide", "aiBack")
ORIGINALS = ("front", "side", "back", "company", "detail", "logo")
SLOTS = ORIGINALS + VIEWS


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
    check(b.get("action") in ("preview", "publish"), "只支持预览或发布")
    if b["action"] == "preview":
        return prepare(b, preview=True)
    check(re.fullmatch(r"Bearer tako_pub_[a-f0-9]{64}", token), "请提供专用发布令牌")
    row = db.execute(
        "SELECT owner FROM radar_publish_grants WHERE token_hash=%s AND expires>now() FOR UPDATE",
        (digest(token[7:]),),
    ).fetchone()
    check(row, "发布授权不存在或已过期")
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
    if action == "grant":
        check(b.get("consent") is True, "请确认授权范围")
        duration = b.get("duration", "30")
        check(duration in ("30", "365", "ongoing"), "请确认授权期限")
        token = "tako_pub_" + secrets.token_hex(32)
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
        topic = b.get("topic", "")
        check(isinstance(topic, str) and len(topic) <= 40)
        rows = db.execute(
            """SELECT id,body,created,owner=%s FROM radar_posts WHERE visible AND (%s OR body->>'topic'=%s) AND (%s OR id::text=ANY(%s::text[])) AND
           (NOT %s OR owner=%s) AND strpos(lower(concat_ws(' ',body->>'product',body->>'title',body->>'byline')),lower(%s))>0
           ORDER BY created DESC,id LIMIT 25 OFFSET %s""",
            (
                owner,
                not topic,
                topic,
                ids is None,
                ids or [],
                mine,
                owner,
                query.strip(),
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
        return {
            "items": [
                {
                    "id": str(uid),
                    "title": p["title"],
                    "product": p["product"],
                    "incoming": incoming,
                    "name": i["name"] if incoming else p["byline"],
                    "text": i["text"],
                    "role": p["role"] if incoming else i["role"],
                    "room": str(room) if room else None,
                    "token": credential(uid, owner) if room else None,
                }
                for uid, i, p, room, incoming in rows
            ]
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
    row = db.execute(
        "SELECT owner,body FROM radar_posts WHERE id=%s AND visible FOR UPDATE", (uid,)
    ).fetchone()
    check(row, "发布已下架")
    if action == "remove":
        check(row[0] == owner)
        db.execute(
            "UPDATE radar_posts SET visible=false,body=jsonb_build_object('product',body->>'product','title',body->>'title','byline',body->>'byline','role',body->>'role') WHERE id=%s",
            (uid,),
        )
        db.execute("DELETE FROM radar_photos WHERE post_id=%s", (uid,))
    elif action == "report":
        db.execute(
            "INSERT INTO radar_reports(post_id,client) VALUES(%s,%s) ON CONFLICT DO NOTHING",
            (uid, client),
        )
    elif action == "ask":
        check(
            row[0] != owner and b.get("role") in ROLES and b["role"] != row[1]["role"],
            "请选择互补的身份",
        )
        check(
            db.execute(
                "SELECT count(*) FROM radar_inquiries WHERE client=%s AND created>now()-interval '24 hours'",
                (client,),
            ).fetchone()[0]
            < 30,
            "今日询问过多",
        )
        intro = {
            "name": field(b.get("name"), 40),
            "text": field(b.get("text"), 500),
            "role": b["role"],
            "sent": timestamp(),
        }
        check(
            db.execute(
                "INSERT INTO radar_inquiries(id,post_id,sender,client,body) VALUES(%s,%s,%s,%s,%s) ON CONFLICT DO NOTHING RETURNING id",
                (str(uuid4()), uid, owner, client, Jsonb(intro)),
            ).fetchone(),
            "该卡片已发起过洽谈，请查看洽谈室",
        )
    else:
        raise Invalid("未知操作")
    return {"ok": True}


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
    role = b.get("role")
    check(role in ROLES)
    stage, scale = b.get("stage", -1), b.get("scale", 36)
    check(
        type(stage) is int
        and -1 <= stage <= 11
        and type(scale) is int
        and 22 <= scale <= 60
    )
    photos = b.get("photos")
    check(
        isinstance(photos, dict)
        and 0 < len(photos) <= len(SLOTS)
        and (set(photos) & (set(ORIGINALS) - {"logo"}))
        and set(photos) <= set(SLOTS),
        "请至少上传一张图",
    )
    slots = [s for s in SLOTS if s in photos]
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
        slots=[k for k in slots if k != "logo" and k not in VIEWS],
        branded="logo" in slots,
    )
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
    if automated:
        meta["automated"] = True
    uid = str(uid)
    db.execute(
        "INSERT INTO radar_posts(id,owner,client,body) VALUES(%s,%s,%s,%s)",
        (uid, owner, client, Jsonb(meta)),
    )
    for slot in slots:
        db.execute(
            "INSERT INTO radar_photos VALUES(%s,%s,%s)",
            (uid, slot, image(photos[slot])),
        )
    return {"id": uid, "path": "/app/home?card=" + str(uid)}
