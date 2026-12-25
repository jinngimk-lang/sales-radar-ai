"""Versioned project agreements. Public roles are separate from private applications."""

from uuid import uuid4

from psycopg.types.json import Jsonb

from .rooms import check, field, identifier, timestamp


def shares(values, n):
    check(
        isinstance(values, list)
        and len(values) == n
        and all(type(x) is int and 0 <= x <= 100 for x in values)
        and sum(values) == 100,
        "每个占比应为整数，合计须为 100%",
    )
    return values


def plan(raw):
    check(
        isinstance(raw, dict) and raw.get("kind") in ("team", "wish"), "请选择项目类型"
    )
    rows = raw.get("seats")
    check(
        isinstance(rows, list)
        and 2 <= len(rows) <= 8
        and all(isinstance(r, dict) for r in rows),
        "请设置 2 至 8 个分工",
    )
    split = shares([r.get("share") for r in rows], len(rows))
    seats = [
        {"job": field(r.get("job"), 28), "share": split[i], "taken": i == 0}
        for i, r in enumerate(rows)
    ]
    return {
        "kind": raw["kind"],
        "basis": field(raw.get("basis"), 220),
        "milestone": field(raw.get("milestone"), 300),
        "seats": seats,
        "version": 1,
        "locked": False,
    }


def update(body, captain, me, b):
    plan = body.get("project")
    check(plan, "这不是组队卡片")
    crew = body.setdefault(
        "_crew", {"applications": [], "agreed": [], "log": [], "versions": []}
    )
    applications = crew["applications"]
    seats = plan["seats"]
    command = b.get("command")
    mine = next((a for a in applications if a["owner"] == me), None)
    joined = captain or bool(mine and mine["accepted"])
    version = plan["version"]
    if command != "read":
        check(
            type(b.get("version")) is int and b["version"] == version,
            "方案已更新，请刷新后核对",
        )
        check(not plan["locked"] or command == "say", "本版分成已经确认，无法单方修改")

    def changed():
        check(version < 200, "已到版本上限")
        crew["versions"].append(
            {
                "version": version,
                "shares": [x["share"] for x in seats],
                "basis": plan["basis"],
                "milestone": plan["milestone"],
                "agreed": crew["agreed"],
            }
        )
        plan["version"] += 1
        crew["agreed"] = []

    if command == "apply":
        index = b.get("slot")
        check(
            not captain and not mine and len(applications) < 80,
            "请勿重复报名，或申请已满",
        )
        check(
            type(index) is int and 0 < index < len(seats) and not seats[index]["taken"],
            "该分工已有人选",
        )
        worker = b.get("worker", "human")
        check(worker in ("human", "agent", "hybrid"), "请选择参与方式")
        mine = {
            "worker": worker,
            "owner": me,
            "id": str(uuid4()),
            "slot": index,
            "name": field(b.get("name"), 40),
            "resume": field(b.get("resume"), 800),
            "proposal": field(b.get("proposal"), 320),
            "accepted": False,
        }
        applications.append(mine)
    elif command in ("admit", "decline"):
        check(captain)
        app = next((a for a in applications if a["id"] == b.get("application")), None)
        check(app and not app["accepted"], "报名状态已改变")
        if command == "decline":
            applications.remove(app)
        else:
            seat = seats[app["slot"]]
            check(not seat["taken"], "该分工已有人选")
            changed()
            seat["taken"] = True
            app["accepted"] = True
    elif command == "withdraw":
        check(mine)
        if mine["accepted"]:
            changed()
            seats[mine["slot"]]["taken"] = False
        applications.remove(mine)
        mine = None
        joined = False
    elif command == "revise":
        check(captain)
        new = shares(b.get("shares"), len(seats))
        terms = {
            "basis": field(b.get("basis"), 220),
            "milestone": field(b.get("milestone"), 300),
        }
        changed()
        plan.update(terms)
        for seat, share in zip(seats, new):
            seat["share"] = share
    elif command == "agree":
        check(joined and all(s["taken"] for s in seats), "请先补齐全部分工")
        slot = 0 if captain else mine["slot"]
        if slot not in crew["agreed"]:
            crew["agreed"].append(slot)
        plan["locked"] = len(crew["agreed"]) == len(seats)
        if plan["locked"]:
            applications[:] = [a for a in applications if a["accepted"]]
            plan["confirmedAt"] = timestamp()
    elif command == "say":
        check(joined and len(crew["log"]) < 300, "仅队员可参与讨论，最多 300 条")
        crew["log"].append(
            {
                "name": body["byline"] if captain else mine["name"],
                "slot": 0 if captain else mine["slot"],
                "text": field(b.get("text"), 600),
                "at": timestamp(),
                "version": version,
            }
        )
    else:
        check(command == "read")
    return {
        "project": plan,
        "captain": captain,
        "joined": joined,
        "applications": [
            {k: v for k, v in a.items() if k != "owner"}
            for a in applications
            if captain or a is mine
        ],
        "log": crew["log"] if joined else [],
        "versions": crew["versions"] if joined else [],
        "agreed": crew["agreed"] if joined else [],
    }


def action(db, b, owner):
    uid = identifier(b.get("id"))
    row = db.execute(
        "SELECT owner,body FROM radar_posts WHERE id=%s AND (visible OR body ? 'archived') FOR UPDATE",
        (uid,),
    ).fetchone()
    check(row, "组队项目已下架")
    body = row[1]
    if body.get("archived"):
        check(
            row[0] == owner
            or any(
                a["accepted"] and a["owner"] == owner
                for a in body["_crew"]["applications"]
            ),
            "组队项目已下架",
        )
    result = update(body, row[0] == owner, owner, b)
    if b.get("command") != "read":
        db.execute("UPDATE radar_posts SET body=%s WHERE id=%s", (Jsonb(body), uid))
    return result
