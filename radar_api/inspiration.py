"""Bounded, public feeds only. Match events to a use case, never endorse a seller."""

import hashlib
import re
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime
from email.utils import parsedate_to_datetime
from functools import lru_cache
from urllib.parse import urlparse

import httpx

from .rooms import field

feeds = {
    "体育": "https://feeds.bbci.co.uk/sport/rss.xml",
    "商业": "https://feeds.bbci.co.uk/news/business/rss.xml",
    "科技": "https://feeds.bbci.co.uk/news/technology/rss.xml",
    "影视": "https://feeds.bbci.co.uk/news/entertainment_and_arts/rss.xml",
    "动漫": "https://news.google.com/rss/search?q=anime+when:7d&hl=en-US&gl=US&ceid=US:en",
    "航天": "https://www.nasa.gov/feed/",
    "网络文化": "https://news.google.com/rss/search?q=viral+meme+when:7d&hl=en-US&gl=US&ceid=US:en",
    "时事": "https://feeds.bbci.co.uk/news/world/rss.xml",
}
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


@lru_cache(maxsize=24)
def fetch(name, window):
    try:
        r = httpx.get(feeds[name], timeout=4, follow_redirects=False)
        r.raise_for_status()
        return parse(r.content[:1750000], name, time.time())
    except (ValueError, httpx.HTTPError, ET.ParseError):
        return []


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
                for h in ["bbc.com", "bbc.co.uk", "nasa.gov", "news.google.com"]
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


def scan(product):
    term = field(product, 70)
    with ThreadPoolExecutor(max_workers=7) as pool:
        lists = list(pool.map(lambda k: fetch(k, int(time.time() // 900)), feeds))
    items = [i for group in lists for i in group]
    return {
        "available": [k for k, v in zip(feeds, lists) if v],
        "checked": len(items),
        "items": matches(term, items),
    }
