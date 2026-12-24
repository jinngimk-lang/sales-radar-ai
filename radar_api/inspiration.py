"""Bounded, public feeds only. Match events to a use case, never endorse a seller."""

import hashlib
import re
import time
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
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
    "时事": "https://feeds.bbci.co.uk/news/world/rss.xml",
}
links = [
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
        "车|汽配|齿轮|轴承|电机|轮胎|机械|bearing|motor|robot|机器人",
        "f1|racing|motorsport|formula|car|race|driver|engine|vehicle",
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
    options = []
    for news in items:
        for rank, (product_re, news_re, index, why) in enumerate(links):
            if re.search(
                r"(?<![a-z])(?:" + product_re + r")(?![a-z])", product, re.IGNORECASE
            ) and re.search(
                r"\b(?:" + news_re + r")(?:s|es|ing|ed)?\b",
                news["title"],
                re.IGNORECASE,
            ):
                options.append((rank, dict(**news, stage=index, why=why)))
                break
    results = []
    for _, item in sorted(options, key=lambda pair: pair[0]):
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
