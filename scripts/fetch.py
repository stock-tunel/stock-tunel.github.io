#!/usr/bin/env python3
"""Fetch market data for STOCK TUNEL.

Writes data/markets.json (summary for the list) and data/series/<id>.json
(chart candles). Runs in GitHub Actions every ~10 minutes and locally.

Source: Yahoo Finance public chart endpoint (no API key). Exchange data may
be delayed (typically ~15 minutes). Bitcoin is also streamed live in the
browser from Binance.

Short ranges (1D, 1W, 1M) are refreshed on every run. Long ranges (1Y, 5Y)
barely change, so they are reused from the currently published site for up
to LONG_TTL seconds; this keeps the request count low.
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

SITE = "https://stock-tunel.github.io"
LONG_TTL = 6 * 3600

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

RANGES = {  # chart range id -> (Yahoo range, Yahoo interval, long?)
    "1D": ("1d", "5m", False),
    "1W": ("5d", "30m", False),
    "1M": ("1mo", "1h", False),
    "1Y": ("1y", "1d", True),
    "5Y": ("5y", "1wk", True),
}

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


def published(mid):
    """Series currently live on the site, used to reuse long ranges."""
    try:
        return get_json(f"{SITE}/data/series/{mid}.json?t={int(time.time())}", timeout=10)
    except Exception:
        return {}


def main():
    root = Path(__file__).resolve().parent.parent
    out = root / "data"
    (out / "series").mkdir(parents=True, exist_ok=True)
    now = int(time.time())
    summary, ok = [], 0

    for mid, sym, hu, en, group, dec, words in MARKETS:
        entry = {"id": mid, "symbol": sym, "name": {"hu": hu, "en": en},
                 "group": group, "decimals": dec, "keywords": words}
        live = published(mid)
        series = dict(live.get("series", {}))
        long_at = live.get("long_at", 0)
        refresh_long = now - long_at > LONG_TTL or not all(series.get(r) for r in ("1Y", "5Y"))
        try:
            for rid, (rng, itv, is_long) in RANGES.items():
                if is_long and not refresh_long:
                    continue
                res = chart(sym, rng, itv)
                series[rid] = candles(res)
                if rid == "1D":
                    m = res["meta"]
                    entry.update({
                        "price": m.get("regularMarketPrice"),
                        "prevClose": m.get("chartPreviousClose") or m.get("previousClose"),
                        "currency": m.get("currency"),
                        "marketTime": m.get("regularMarketTime"),
                        "dayHigh": m.get("regularMarketDayHigh"),
                        "dayLow": m.get("regularMarketDayLow"),
                        "yearHigh": m.get("fiftyTwoWeekHigh"),
                        "yearLow": m.get("fiftyTwoWeekLow"),
                    })
                time.sleep(0.3)
            if refresh_long:
                long_at = now
            entry["ok"] = True
            ok += 1
        except Exception as e:  # keep the last published numbers instead of a blank card
            print(f"WARN {sym}: {e}")
            entry["ok"] = False
            try:
                prev = {m["id"]: m for m in get_json(f"{SITE}/data/markets.json", 10)["markets"]}
                if mid in prev:
                    entry.update({k: v for k, v in prev[mid].items() if k not in ("ok", "spark")})
            except Exception:
                pass

        (out / "series" / f"{mid}.json").write_text(json.dumps(
            {"id": mid, "updated": now, "long_at": long_at, "series": series}, separators=(",", ":")))
        entry["spark"] = [c[4] for c in series.get("1D") or []][-96:]
        summary.append(entry)

    (out / "markets.json").write_text(json.dumps(
        {"updated": now, "source": "Yahoo Finance (delayed), Binance (live BTC)", "markets": summary},
        separators=(",", ":")))
    print(f"OK {ok}/{len(MARKETS)} markets")


if __name__ == "__main__":
    main()
