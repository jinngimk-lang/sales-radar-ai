"""Bounded, public feeds only. Match events to a use case, never endorse a seller."""

import hashlib
import re
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from email.utils import parsedate_to_datetime
from uuid import uuid4
from urllib.parse import urlencode
from datetime import timezone
from urllib.parse import urlparse

import httpx

from .rooms import field

links = [
    (
        "人工智能|应用|助手|软件|SaaS|app|AI|网站|独立开发|数字产品|创作|短片|剪辑|设计作品|视频|插画|摄影",
        "ai|apps|software|streaming|anime|manga|movie|film|cinema|premiere|art|animation|meme",
        10,
        "把观众变成第一批试用者，投影真实界面，展示作品解决的一个具体问题。",
    ),
    (
        "硬件|具身|机器人|机械臂|电路板|传感器|robot|sensor|模组|芯片",
        "robot|robotic|robotics|cobot|gripper|humanoid|assembly|palletizing|chip|hardware|factory|machine|semiconductor|engineering|automation",
        11,
        "让机器人当第一位质检员，展示装配与使用的关键细节。",
    ),
    (
        "咖啡|饮料|茶叶|coffee|tea|可可",
        "coffee|cafe|barista|drink|coffeehouse|espresso|roast",
        5,
        "把咖啡放在第二只杯子旁，让空座讲完等人的故事。",
    ),
    (
        "咖啡|饮料|茶叶|coffee|tea|可可",
        "anime|cinema|film|series|episode|manga|movie|premiere",
        5,
        "把散场后相约的咖啡馆当成片尾，第二杯留给还没赴约的人。",
    ),
    (
        "咖啡|饮料|水杯|茶叶|coffee|tea|可可|食品|零食|饼干",
        "final|season|tournament|match|playoff|cup|goal|football|champion|race",
        9,
        "从熬夜观赛的人切入，让补给品在最后一圈进入维修站。",
    ),
    (
        "车|汽配|齿轮|轴承|电机|轮胎|机械|bearing|motor|robot|机器人|机械臂",
        "f1|racing|motorsport|formula|car|race|driver|engine|vehicle|pit stop",
        9,
        "把比赛镜头转到维修站，展示换件与装配的真实用途。",
    ),
    (
        "机器人|芯片|屏幕|机械|电机|电子|电脑|耳机|灯|robot|chip|display|audio",
        "chip|ai|robot|tech|technology|device|software|computer|machine|robotics|smartphone|camera",
        4,
        "用未来直播间做桌面演示，商品特写接到接口或参数图。",
    ),
    (
        "光伏|储能|芯片|太阳能|电池|solar|battery|power",
        "orbit|satellite|moon|nasa|lunar|earth|power|solar|energy",
        0,
        "从远离电网时怎样供电切入，舷窗旁展示产品，原图交代应用边界。",
    ),
    (
        "背包|帐篷|鞋|水杯|保温杯|旅行箱|衣|户外|bag|tent|bottle|outdoor",
        "hike|travel|mountain|trail|climb|explore|exploration|winter|walk|run|race|marathon",
        3,
        "让装备留在徒步补给点，展示便携性与收纳方式。",
    ),
    (
        "包|旅行箱|相机|旅行|随身听|耳机|camera|bag|case|headphone",
        "train|trip|journey|rail|travel|passenger|anime|animation",
        7,
        "把随身好物放在窗边的空座，讲一段乘客和行李的旅途。",
    ),
    (
        "食品|零食|坚果|曲奇|抹茶|宠物|food|cookie|snack|猫",
        "shop|retail|food|pet|snack|market|store",
        6,
        "把上架前的检查交给猫店长，近景展示分量和包装。",
    ),
    (
        "美妆|香水|香薰|护肤|perfume|skin|beauty",
        "beauty|fragrance|fashion|desert|film|fantasy|cinema",
        8,
        "让沙海里的庞然大物循香而来，把气味变成看得见的反应。",
    ),
]
bad = re.compile(
    r"\b(?:death|dead|kill\w*|crash|accident|tragedy|attack|suicide|war|abuse|violence|fire|shooting|murder|died|fraud|rape|prison|cancer|victim\w*|injury|assault|bomb|arrest\w*|disaster|scandal|terror\w*|crisis)\b",
    re.IGNORECASE,
)


def parse(content, name, now):
    if b"<!ENTITY" in content or b"<!DOCTYPE" in content:
        return []
    result = []
    for it in ET.fromstring(content).findall("./channel/item")[:60]:
        title = (it.findtext("title") or "").strip()
        url = (it.findtext("link") or "").strip()
        try:
            dt = parsedate_to_datetime(it.findtext("pubDate"))
            host = urlparse(url).hostname or ""
            if (
                not 0 <= now - dt.timestamp() < 7 * 86400
                or not title
                or bad.search(title)
            ):
                continue
            if not url.startswith("https://") or not any(
                host == h or host.endswith("." + h)
                for h in [
                    "bbc.com",
                    "bbc.co.uk",
                    "nasa.gov",
                    "news.google.com",
                    "trends.google.com",
                ]
            ):
                continue
            result.append(
                {
                    "category": name,
                    "title": title[:155],
                    "url": url,
                    "date": dt.isoformat(),
                    "source": (it.findtext("source") or host)[:60],
                    "id": hashlib.sha256(url.encode()).hexdigest()[:18],
                }
            )
        except (ValueError, TypeError, OverflowError, AttributeError):
            # No usable publication date or source address.
            pass
    return result


def matches(product, items):
    # Match the most specific use case first. Multiple outlets and freshness
    # break ties. This reflects the feeds we actually read, not global views.
    options = []
    common = {
        "that",
        "this",
        "with",
        "from",
        "what",
        "into",
        "more",
        "than",
        "about",
        "their",
        "after",
        "will",
        "over",
        "they",
        "when",
        "your",
        "been",
        "have",
    }
    topics = [
        set(re.findall(r"[a-z0-9]{4,}", n["title"].lower())) - common for n in items
    ]
    rules = [
        (re.compile(r"\b(" + terms + r")(?:s|es|ing|ed)?\b", re.IGNORECASE), stage, why)
        for pattern, terms, stage, why in links
        if re.search(r"(?<![a-z])(?:" + pattern + r")(?![a-z])", product, re.IGNORECASE)
    ]
    literal = re.compile(
        r"(?<![a-z])" + re.escape(product.strip()) + r"(?![a-z])", re.IGNORECASE
    )
    robotics = re.search(
        r"具身|机器人|机械臂|机械手|夹爪|\b(?:robots?|robotics?|grippers?|cobots?)\b",
        product,
        re.IGNORECASE,
    )
    for news, words in zip(items, topics):
        # A vivid parallel is selectable, but an adjacent industry alone
        # is insufficient for automatically attaching a headline.
        title = news["title"]
        robot_story = bool(
            re.search(
                r"\b(?:robots?|robotics?|cobots?|grippers?|humanoids?|manipulators?|automation|automated|assembly line|palletizing|pick.and.place)\b",
                title,
                re.IGNORECASE,
            )
        )
        pit = bool(
            re.search(
                r"\b(?:F1|formula (?:one|1)|pit stops?|motorsports?)\b",
                title,
                re.IGNORECASE,
            )
        )
        if robotics and not (robot_story or pit):
            continue
        candidates = []
        for terms, stage, why in rules:
            if robotics and (
                stage not in (9, 11)
                or (stage == 9 and not (pit or robot_story))
                or (stage == 11 and not robot_story)
            ):
                continue
            hits = len(set(terms.findall(news["title"].lower())))
            if hits:
                candidates.append((hits, stage, why))
        direct = len(product.strip()) >= 3 and literal.search(news["title"])
        if robotics and robot_story and not candidates:
            candidates.append((1, 11, "从工位的取放动作切入，展示夹具如何配合工件。"))
        if direct and not candidates:
            candidates.append(
                (1, 4, "用直播间呈现报道里提到的同类产品，示范一个真实的使用场景。")
            )
        if not candidates:
            continue
        hits, stage, why = max(candidates, key=lambda c: c[0])
        sources = {
            n["source"]
            for n, t in zip(items, topics)
            if n.get("source") and len(words & t) >= 2
        }
        date = (
            datetime.fromisoformat(news["date"]).timestamp() if news.get("date") else 0
        )
        automatic = bool(direct) or (
            robot_story
            if robotics
            else bool(
                hits >= 2
                or re.search(
                    r"\b(?:coffee|espresso|baristas?|tea|photovoltaics?|solar|batteries|software|apps?|robots?|sensors?|perfumes?|luggage|headphones?)\b",
                    title,
                    re.IGNORECASE,
                )
            )
        )
        score = (int(automatic), hits + int(bool(direct)), len(sources), date)
        options.append((score, dict(**news, stage=stage, why=why, automatic=automatic)))
    results = []
    for _, item in sorted(options, key=lambda pair: pair[0], reverse=True):
        if not any(
            r["stage"] == item["stage"] or r["title"] == item["title"] for r in results
        ):
            results.append(item)
    return results[:3]


# Public, topic-only requests. No user text, photo, contact, or private draft
# is interpolated into any publisher query.
MARKETS = {
    "CN": (
        "zh-CN",
        "zh-Hans",
        [
            "热梗 OR 爆梗 OR 流行语",
            "正在热映 OR 影院上映 OR 今日上映 OR 正在上映 OR 电影首映",
            "新番 OR 动漫更新 OR 动画电影 OR 动漫人气 OR 动画开播",
            "机器人 OR 软件发布",
        ],
    ),
    "HK": (
        "zh-HK",
        "zh-Hant",
        ["迷因 OR 熱梗", "上映 OR 戲院", "新番 OR 動漫", "機械人 OR 軟件"],
    ),
    "JP": (
        "ja",
        "ja",
        [
            "ミーム OR 流行語",
            "映画公開 OR 上映中",
            "アニメ OR 新番組",
            "ロボット OR ソフトウェア",
        ],
    ),
    "US": (
        "en-US",
        "en",
        [
            "viral meme OR internet trend",
            "in theaters OR box office",
            "anime OR manga premiere",
            "robotics OR software launch",
        ],
    ),
}
SENSITIVE = re.compile(
    "轻生|打死|致死|遇害|虐待|恐袭|恐怖袭击|轰炸|坠亡|火灾|袭击|暴雨预警|灾区|病逝|身亡|坠机|性侵|失踪|枪击|遭袭|屠杀|逝世|重病|死去|人身事故|伤亡|灾难|遇难|死亡|自杀|爆炸|袭击|战事|丑闻|逮捕|暴力|受害|地震|台風|災害|事故|殺人|訃報|戦争|被害|悲剧|空难"
)


def sources(market):
    hl, language, queries = MARKETS[market]
    common = dict(hl=hl, gl=market, ceid=market + ":" + language)
    search = {
        label: "https://news.google.com/rss/search?"
        + urlencode({**common, "q": "(" + q + ") when:2d"})
        for label, q in zip(("热梗", "院线", "动漫", "科技"), queries)
    }
    return {
        **search,
        "新闻": "https://news.google.com/rss?" + urlencode(common),
        "热搜": "https://trends.google.com/trending/rss?geo=" + market,
        "国际文娱": "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml",
        "国际科技": "https://feeds.bbci.co.uk/news/technology/rss.xml",
    }


def relevant(category, title):
    if (
        SENSITIVE.search(title)
        or re.search(
            r"\b(?:kill(?:ed|s|ing)?|death|died|dead|bombing|war|attack|shooting|suicide|disaster|crash|abuse|massacre|earthquake|victim|flood|murder|rape|terror|funeral|explosion|tragedy)\b",
            title,
            re.I,
        )
        or re.search(
            r"代理拿货|批发|招商加盟|供货厂家|化妆品|祛斑|瘦身|研报|荐股|酒店值得|点击领取|博彩",
            title,
        )
    ):
        return False
    if re.search(
        r"超话|微博视频号|粉丝群|打榜|应援|转发抽奖|网红|@[a-zA-Z0-9]+|热搜体|收藏转发",
        title,
    ):
        return False
    if category == "院线" and not re.search(
        r"热映|熱映|首映|上映|公映|排片|点映|院线|院線|映画公開|劇場公開|公開中|in (?:theaters|cinemas)|now playing|premiere|theatrical release|opens in",
        title,
        re.I,
    ):
        return False
    if category == "科技" and not re.search(
        r"机器人|软件|机械臂|機械人|軟件|ロボット|ソフトウェア|robot|software",
        title,
        re.I,
    ):
        return False
    rules = {
        "院线": r"电影|電影|影院|戲院|映画|上映|theat(?:er|re)|box office|cinema|film",
        "动漫": r"新番|动漫|动画|動畫|動漫|漫画|アニメ|anime|manga",
        "热梗": r"梗|迷因|流行[语語]|ミーム|meme|viral|trend",
    }
    return category not in rules or bool(re.search(rules[category], title, re.I))


def pull_live(category, url, now):
    try:
        with httpx.stream(
            "GET",
            url,
            timeout=httpx.Timeout(4, connect=3),
            follow_redirects=False,
            headers={"Cache-Control": "no-cache", "Pragma": "no-cache"},
        ) as res:
            res.raise_for_status()
            data = bytearray()
            for chunk in res.iter_bytes():
                data.extend(chunk)
                if len(data) > 1750000:
                    return []
        rows = parse(bytes(data), category, now)
        return [
            r
            for r in rows
            if relevant(category, r["title"])
            and 0 <= now - datetime.fromisoformat(r["date"]).timestamp() <= 48 * 3600
        ]
    except (ValueError, httpx.HTTPError, ET.ParseError, OverflowError):
        return []


def scan(product, market="CN"):
    from .rooms import check

    term = field(product, 70)
    check(isinstance(market, str) and market in MARKETS, "请选择支持的热点地区")
    channels = sources(market)
    now = time.time()
    with ThreadPoolExecutor(max_workers=8) as pool:
        rows = list(pool.map(lambda kv: pull_live(*kv, now), channels.items()))
    # Give each category space. Category titles are evidence, not a mandatory
    # scene taxonomy. Let the creative model bridge topics and product use.
    keywords = set(re.findall(r"[a-z0-9]{3,}", term.lower()))
    keywords.update(
        term[i : i + 2]
        for i in range(len(term) - 1)
        if re.search("[一-龥]", term[i : i + 2])
    )

    def rank(row):
        title = row["title"].lower()
        return (
            int(
                bool(
                    re.search(
                        r"正在热映|正在上映|上映中|now playing|公开中|公開中|正在播出|热播|开播|首播|新番|本周|今日上映|票房榜",
                        title,
                    )
                )
            ),
            int("《" in title or "「" in title),
            sum(k in title for k in keywords),
            datetime.fromisoformat(row["date"]).timestamp(),
        )

    seen = set()
    candidates = []
    for group in rows:
        count = 0
        for row in sorted(group, key=rank, reverse=True):
            key = re.sub(r"\W", "", row["title"].split(" - ")[0].lower())
            if not key or key in seen or row["id"] in seen:
                continue
            seen.update((key, row["id"]))
            candidates.append(row)
            count += 1
            if count >= 3:
                break
    return {
        "market": market,
        "scanId": uuid4().hex,
        "checkedAt": datetime.now(timezone.utc).isoformat(),
        "available": [c for c, g in zip(channels, rows) if g],
        "missing": [c for c, g in zip(channels, rows) if not g],
        "checked": sum(map(len, rows)),
        "items": candidates,
    }
