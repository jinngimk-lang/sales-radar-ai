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
    for original, seat in zip(rows, seats):
        if original.get("mode"):
            check(
                original["mode"] in ("human", "agent", "hybrid"), "请选择有效的协作方式"
            )
            seat["mode"] = original["mode"]
        if original.get("task"):
            seat["task"] = field(original["task"], 120)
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
        check(
            not plan["locked"] or command in ("say", "deal", "ack"),
            "本版分成已经确认，无法单方修改",
        )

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

    check(not plan.get("declined") or command == "read", "邀请已结束")
    if command == "passInvite":
        check(
            body.get("_recipient") == me
            and not mine
            and not captain
            and not seats[1]["taken"],
            "邀请不可用",
        )
        changed()
        plan["declined"] = True
    elif command == "acceptInvite":
        check(
            body.get("_recipient") == me
            and not mine
            and not captain
            and len(seats) == 2
            and not seats[1]["taken"],
            "邀请不可用",
        )
        changed()
        mine = dict(
            worker="human",
            owner=me,
            id=str(uuid4()),
            slot=1,
            name="原作者",
            resume="原作品发布者",
            proposal="加入讨论，分成待另行确认",
            accepted=True,
        )
        applications.append(mine)
        seats[1]["taken"] = True
        joined = True
    elif command == "apply":
        check(not body.get("privateInvite"), "定向邀请由原作者本人接受")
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
            if body.get("privateInvite"):
                plan["declined"] = True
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
    elif command == "deal":
        check(captain and plan["locked"], "全员确认后由队长登记")
        prev = crew.get("deal", {})
        check(
            type(b.get("revision")) is int
            and b.get("revision") == prev.get("revision", 0),
            "台账已更新，请刷新",
        )
        amounts = [b.get(k) for k in ("paid", "refund", "cost")]
        check(
            all(type(v) is int and 0 <= v <= 10**11 for v in amounts),
            "金额须为非负整数分",
        )
        paid, refund, cost = amounts
        check(paid >= refund + cost, "扣减不可超出回款")
        currency = field(b.get("currency"), 3)
        check(currency in ("CNY", "USD", "EUR"), "请选择币种")
        check(
            not prev
            or (
                prev["currency"] == currency
                and prev["label"] == field(b.get("label"), 80)
            ),
            "修订需沿用原商机与币种",
        )
        net = paid - refund - cost
        amounts = [net * s["share"] // 100 for s in seats]
        # Largest remainder, ties resolved by stable seat order
        for i in sorted(
            range(len(seats)), key=lambda i: -(net * seats[i]["share"] % 100)
        )[: net - sum(amounts)]:
            amounts[i] += 1
        if prev:
            check(len(crew.setdefault("ledger", [])) < 100, "试点台账已满")
            crew["ledger"].append(prev)
        crew["deal"] = dict(
            revision=prev.get("revision", 0) + 1,
            version=version,
            at=timestamp(),
            label=field(b.get("label"), 80),
            proof=field(b.get("proof"), 180),
            currency=currency,
            paid=paid,
            refund=refund,
            cost=cost,
            net=net,
            amounts=amounts,
            acks=[],
        )
    elif command == "ack":
        deal = crew.get("deal")
        check(
            joined
            and plan["locked"]
            and deal
            and type(b.get("revision")) is int
            and b.get("revision") == deal["revision"],
            "请重新核对台账",
        )
        slot = 0 if captain else mine["slot"]
        if slot not in deal["acks"]:
            deal["acks"].append(slot)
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
        "deal": crew.get("deal") if joined else None,
        "ledger": crew.get("ledger", []) if joined else [],
        "direct": bool(body.get("privateInvite")),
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
    check(
        not body.get("_recipient") or owner in (row[0], body["_recipient"]),
        "定向项目仅对双方开放",
    )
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
