#!/usr/bin/env python3
"""Fetch market data for STOCK TUNEL.

Writes data/markets.json (summary for the list) and data/series/<id>.json
(chart candles), then sends them to the site if --send is given. Run by a
timer every 10 minutes.

Source: Yahoo Finance public chart endpoint (no API key). Exchange data may
be delayed (typically ~15 minutes). Bitcoin is also streamed live in the
browser from Binance.

The day chart is refreshed on every run, the longer ones less often (see
RANGES); this keeps the request count low. If a market fails, its last good
numbers stay.
"""
import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

SITE = "https://stocktunel.stock-tunel.workers.dev"
KEY = Path.home() / ".config/stocktunel/data.key"

# id, Yahoo symbol, name HU, name EN, group, decimals, extra search words
MARKETS = [
    # currencies
    ("eurhuf", "EURHUF=X", "EUR / HUF", "EUR / HUF", "fx", 2, "euro forint"),
    ("usdhuf", "USDHUF=X", "USD / HUF", "USD / HUF", "fx", 2, "dollár dollar forint"),
    ("chfhuf", "CHFHUF=X", "CHF / HUF", "CHF / HUF", "fx", 2, "svájci frank swiss franc forint"),
    ("gbphuf", "GBPHUF=X", "GBP / HUF", "GBP / HUF", "fx", 2, "font sterling pound forint"),
    ("eurusd", "EURUSD=X", "EUR / USD", "EUR / USD", "fx", 4, "euro dollár dollar"),
    ("eurjpy", "EURJPY=X", "EUR / JPY", "EUR / JPY", "fx", 2, "euro jen yen"),
    ("eurgbp", "EURGBP=X", "EUR / GBP", "EUR / GBP", "fx", 4, "euro font pound"),
    # indices
    ("dji", "^DJI", "Dow Jones", "Dow Jones", "index", 0, "usa amerika wall street"),
    ("spx", "^GSPC", "S&P 500", "S&P 500", "index", 0, "sp500 usa amerika"),
    ("ndx", "^IXIC", "Nasdaq", "Nasdaq", "index", 0, "technológia tech usa"),
    ("dax", "^GDAXI", "DAX", "DAX", "index", 0, "német germany németország"),
    ("sx5e", "^STOXX50E", "Euro Stoxx 50", "Euro Stoxx 50", "index", 0, "európa europe"),
    ("bux", "^BUX.BD", "BUX", "BUX", "index", 0, "budapest magyar tőzsde hungary"),
    # stocks
    ("aapl", "AAPL", "Apple", "Apple", "stock", 2, "iphone"),
    ("msft", "MSFT", "Microsoft", "Microsoft", "stock", 2, "windows"),
    ("nvda", "NVDA", "Nvidia", "Nvidia", "stock", 2, "chip videókártya gpu"),
    ("googl", "GOOGL", "Alphabet (Google)", "Alphabet (Google)", "stock", 2, "google youtube"),
    ("amzn", "AMZN", "Amazon", "Amazon", "stock", 2, "webshop"),
    ("tsla", "TSLA", "Tesla", "Tesla", "stock", 2, "autó car elektromos"),
    ("sbux", "SBUX", "Starbucks", "Starbucks", "stock", 2, "kávézó coffee"),
    ("otp", "OTP.BD", "OTP Bank", "OTP Bank", "stock", 0, "bank magyar budapest"),
    ("mol", "MOL.BD", "MOL", "MOL", "stock", 0, "olaj benzin magyar budapest"),
    ("richter", "RICHTER.BD", "Richter Gedeon", "Gedeon Richter", "stock", 0, "gyógyszer pharma magyar budapest"),
    # crypto
    ("btc", "BTC-USD", "Bitcoin", "Bitcoin", "crypto", 0, "btc kripto"),
    ("eth", "ETH-USD", "Ethereum", "Ethereum", "crypto", 2, "eth ether kripto"),
    # commodities
    ("gold", "GC=F", "Arany", "Gold", "commodity", 1, "gold arany nemesfém"),
    ("silver", "SI=F", "Ezüst", "Silver", "commodity", 2, "silver ezüst nemesfém"),
    ("platinum", "PL=F", "Platina", "Platinum", "commodity", 1, "platinum nemesfém"),
    ("copper", "HG=F", "Réz", "Copper", "commodity", 3, "copper fém"),
    ("wti", "CL=F", "Kőolaj (WTI)", "Crude oil (WTI)", "commodity", 2, "olaj oil crude"),
    ("brent", "BZ=F", "Kőolaj (Brent)", "Crude oil (Brent)", "commodity", 2, "olaj oil crude"),
    ("natgas", "NG=F", "Földgáz", "Natural gas", "commodity", 3, "gáz gas"),
    ("coffee", "KC=F", "Kávé", "Coffee", "commodity", 2, "coffee kávé arabica"),
    ("cocoa", "CC=F", "Kakaó", "Cocoa", "commodity", 0, "cocoa csokoládé chocolate"),
    ("sugar", "SB=F", "Cukor", "Sugar", "commodity", 2, "sugar"),
    ("wheat", "ZW=F", "Búza", "Wheat", "commodity", 2, "wheat gabona"),
    ("corn", "ZC=F", "Kukorica", "Corn", "commodity", 2, "corn gabona"),
]

RANGES = {  # chart range id -> (Yahoo range, Yahoo interval, refresh after seconds)
    "1D": ("1d", "5m", 0),
    "1W": ("5d", "30m", 3500),
    "1M": ("1mo", "1h", 3500),
    "1Y": ("1y", "1d", 6 * 3600),
    "5Y": ("5y", "1wk", 6 * 3600),
}

STALE = 6 * 86400  # a price older than this is not a price: longer than any holiday break
UA = "Mozilla/5.0"  # Yahoo rejects some long browser strings and curl-like agents


def get_json(url, timeout=20):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def chart(symbol, rng, interval):
    url = (f"https://query1.finance.yahoo.com/v8/finance/chart/{urllib.parse.quote(symbol)}"
           f"?range={rng}&interval={interval}&includePrePost=false")
    return get_json(url)["chart"]["result"][0]


def candles(res):
    ts = res.get("timestamp") or []
    q = (res.get("indicators", {}).get("quote") or [{}])[0]
    out, seen = [], set()
    for i, t in enumerate(ts):
        try:
            o, h, l, c = q["open"][i], q["high"][i], q["low"][i], q["close"][i]
        except (KeyError, IndexError, TypeError):
            continue
        if None in (o, h, l, c) or t in seen:
            continue
        seen.add(t)
        out.append([t, round(o, 6), round(h, 6), round(l, 6), round(c, 6)])
    out.sort(key=lambda r: r[0])
    return out


def last_close(symbol, now):
    """Yahoo's "current price" can be frozen for years while its daily closes are right (RICHTER.BD):
    build the quote from the last two daily candles instead."""
    days = candles(chart(symbol, "1mo", "1d"))
    if len(days) < 2 or now - days[-1][0] > STALE:
        raise ValueError("no fresh price and no fresh daily close")
    t, o, h, l, c = days[-1]
    return {"price": c, "prevClose": days[-2][4], "marketTime": t, "dayOpen": o, "dayHigh": h, "dayLow": l, "closeOnly": True}


def load(path, default):
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return default


def save(path, obj):
    """Write through a temporary file, so an interrupted run leaves no broken file."""
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(obj, separators=(",", ":")))
    tmp.replace(path)


def send(out):
    files = {f"data/{f.relative_to(out).as_posix()}": f.read_text()
             for f in [out / "markets.json"] + [out / "series" / f"{m[0]}.json" for m in MARKETS]}
    req = urllib.request.Request(f"{SITE}/data", data=json.dumps(files).encode(), method="PUT", headers={
        "User-Agent": UA, "Content-Type": "application/json", "Authorization": f"Bearer {KEY.read_text().strip()}"})
    with urllib.request.urlopen(req, timeout=60) as r:
        print("SENT", json.load(r)["saved"], "files")


def main():
    out = Path(__file__).resolve().parent.parent / "data"
    (out / "series").mkdir(parents=True, exist_ok=True)
    now = int(time.time())
    before = {m["id"]: m for m in load(out / "markets.json", {}).get("markets", [])}
    summary, ok = [], 0

    for mid, sym, hu, en, group, dec, words in MARKETS:
        entry = {**before.get(mid, {}), "id": mid, "symbol": sym, "name": {"hu": hu, "en": en},
                 "group": group, "decimals": dec, "keywords": words}
        path = out / "series" / f"{mid}.json"
        old = load(path, {})
        series, at = dict(old.get("series", {})), dict(old.get("at", {}))
        try:
            for rid, (rng, itv, ttl) in RANGES.items():
                if series.get(rid) and now - at.get(rid, 0) < ttl:
                    continue
                res = chart(sym, rng, itv)
                fresh = candles(res)
                if fresh or not series.get(rid):
                    series[rid] = fresh
                at[rid] = now
                if rid == "1D":
                    m = res["meta"]
                    frozen = now - (m.get("regularMarketTime") or 0) > STALE
                    daily = last_close(sym, now) if frozen else {"dayOpen": None, "closeOnly": False}
                    entry.update({
                        "price": m.get("regularMarketPrice"),
                        "prevClose": m.get("chartPreviousClose") or m.get("previousClose"),
                        "currency": m.get("currency"),
                        "marketTime": m.get("regularMarketTime"),
                        "dayHigh": m.get("regularMarketDayHigh"),
                        "dayLow": m.get("regularMarketDayLow"),
                        "yearHigh": m.get("fiftyTwoWeekHigh"),
                        "yearLow": m.get("fiftyTwoWeekLow"),
                        **daily,
                    })
                time.sleep(0.3)
            if entry.get("closeOnly") and series.get("1Y"):  # the frozen quote spoils the yearly range too
                entry["yearHigh"] = max(c[2] for c in series["1Y"])
                entry["yearLow"] = min(c[3] for c in series["1Y"])
            entry["ok"] = True
            ok += 1
        except Exception as e:  # keep the last good numbers instead of a blank card
            print(f"WARN {sym}: {e}")
            entry["ok"] = False
        save(path, {"id": mid, "updated": now, "at": at, "series": series})
        entry["spark"] = [c[4] for c in series.get("1M" if entry.get("closeOnly") else "1D") or []][-96:]
        summary.append(entry)

    print(f"OK {ok}/{len(MARKETS)} markets")
    if not ok:  # nothing new: the page must not claim to be fresh
        sys.exit(1)
    save(out / "markets.json", {"updated": now, "source": "Yahoo Finance (delayed), Binance (live BTC)", "markets": summary})
    if "--send" in sys.argv[1:]:
        send(out)


if __name__ == "__main__":
    main()
