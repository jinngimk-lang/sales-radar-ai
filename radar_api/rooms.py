import hashlib
import hmac
import re
import secrets
import time
from uuid import uuid4

from psycopg.types.json import Jsonb

ROLES = ("buyer", "seller", "broker")


class Invalid(Exception):
    pass


def check(test, message="链接无效、已使用或已过期"):
    if not test:
        raise Invalid(message)


def field(s, limit=100):
    check(
        isinstance(s, str) and 0 < len(s.strip()) <= limit and "\0" not in s,
        "请检查输入内容和字数",
    )
    return s.strip()


def identifier(s):
    check(
        isinstance(s, str)
        and re.fullmatch("[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}", s)
    )
    return s


def digest(s):
    return hashlib.sha256(s.encode()).hexdigest()


def timestamp():
    return int(time.time() * 1000)


def empty(product, role):
    return {
        "id": str(uuid4()),
        "product": field(product),
        "owner": role,
        "members": [],
        "invites": {},
        "messages": [],
        "terms": "",
        "revision": 0,
        "agreed": [],
        "intent": {},
        "created": timestamp(),
    }


def room(db, b):
    action, role = b.get("action"), b.get("role")
    now = timestamp()
    result = {}
    creating = action == "create"
    if creating:
        check(role in ROLES)
        r = empty(b.get("product"), role)
    else:
        read = "SELECT body FROM trade_rooms WHERE id=%s"
        row = db.execute(
            read if action in ("read", "preview") else read + " FOR UPDATE",
            (identifier(b.get("id")),),
        ).fetchone()
        check(row)
        r = row[0]
    invites, members = r["invites"], r["members"]

    def free(k):
        return k in ROLES and all(m["role"] != k for m in members)

    if action in ("create", "join", "preview"):
        if not creating:
            raw = field(b.get("invite"), 43)
            role = next(
                (
                    k
                    for k, v in invites.items()
                    if hmac.compare_digest(v["hash"], digest(raw))
                ),
                None,
            )
            check(free(role) and invites[role]["until"] > now)
            if action == "preview":
                return {"role": role, "product": r["product"]}
            del invites[role]
        result["token"] = secrets.token_urlsafe(32)
        members.append(
            {
                "name": field(b.get("name"), 40),
                "role": role,
                "hash": digest(result["token"]),
            }
        )
    else:
        token = digest(field(b.get("token"), 43))
        me = next(
            (m["role"] for m in members if hmac.compare_digest(m["hash"], token)), None
        )
        check(me)
        if action in ("invite", "revoke"):
            check(me == r["owner"] and free(role))
            if action == "invite":
                pin = secrets.token_urlsafe(32)
                invites[role] = {"hash": digest(pin), "until": now + 86400000}
                db.execute(
                    "UPDATE trade_rooms SET body=%s WHERE id=%s", (Jsonb(r), r["id"])
                )
                return {"invite": pin}
            check(role in invites)
            del invites[role]
        elif action == "say":
            nonce = field(b.get("clientId"), 80)
            if not any(
                m.get("nonce") == nonce and m["role"] == me for m in r["messages"]
            ):
                check(len(r["messages"]) < 1000, "本室已达 1000 条，请新开洽谈室")
                r["messages"].append(
                    {
                        "id": str(uuid4()),
                        "role": me,
                        "text": field(b.get("text"), 1600),
                        "at": now,
                        "nonce": nonce,
                    }
                )
        elif action in ("terms", "agree", "intent", "withdraw"):
            check(
                type(b.get("revision")) is int and b["revision"] == r["revision"],
                "要点已更新，请重新核对",
            )
            if action == "terms":
                r.update(
                    terms=field(b.get("terms"), 1200),
                    revision=r["revision"] + 1,
                    agreed=[],
                    intent={},
                    editor=me,
                )
            elif action == "agree":
                check(r["terms"])
                if me not in r["agreed"]:
                    r["agreed"].append(me)
            else:
                check(
                    me != "broker" and r["terms"] and me in r["agreed"],
                    "请先核对本版要点，再由买卖双方分别确认意向",
                )
                r.setdefault("intent", {})
                if action == "withdraw":
                    r["intent"].pop(me, None)
                else:
                    r["intent"].setdefault(me, now)
        else:
            check(action == "read")
        role = me
    if creating:
        db.execute(
            "INSERT INTO trade_rooms(id,body) VALUES(%s,%s)", (r["id"], Jsonb(r))
        )
    elif action != "read":
        db.execute("UPDATE trade_rooms SET body=%s WHERE id=%s", (Jsonb(r), r["id"]))
    result.update(
        {
            k: r[k]
            for k in (
                "id",
                "product",
                "owner",
                "messages",
                "terms",
                "revision",
                "agreed",
                "editor",
                "intent",
                "created",
            )
            if k in r
        }
    )
    result.update(
        role=role,
        local=False,
        members=[{"role": m["role"], "name": m["name"]} for m in members],
        pending=[
            k for k, v in invites.items() if v["until"] > now and role == r["owner"]
        ],
    )
    return result
