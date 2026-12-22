#!/usr/bin/env python3
"""Fetch market data for STOCK TUNEL and write data/markets.json.

Runs in GitHub Actions every ~10 minutes (and locally for testing).
Source: Yahoo Finance public chart endpoint (no API key). Exchange data
may be delayed (typically ~15 minutes for US stocks and futures).
Bitcoin is additionally streamed live in the browser from Binance.
"""
import json
import time
import urllib.parse
import urllib.request
from pathlib import Path

MARKETS = [
    # id, Yahoo symbol, name HU, name EN, group, decimals
    ("eurhuf", "EURHUF=X", "EUR / HUF", "EUR / HUF", "fx", 2),
    ("eurusd", "EURUSD=X", "EUR / USD", "EUR / USD", "fx", 4),
    ("eurjpy", "EURJPY=X", "EUR / JPY", "EUR / JPY", "fx", 2),
    ("eurgbp", "EURGBP=X", "EUR / GBP", "EUR / GBP", "fx", 4),
    ("dji", "^DJI", "Dow Jones", "Dow Jones", "index", 0),
    ("sbux", "SBUX", "Starbucks", "Starbucks", "stock", 2),
    ("btc", "BTC-USD", "Bitcoin", "Bitcoin", "crypto", 0),
    ("natgas", "NG=F", "Földgáz", "Natural Gas", "commodity", 3),
    ("gold", "GC=F", "Arany", "Gold", "commodity", 1),
    ("silver", "SI=F", "Ezüst", "Silver", "commodity", 2),
]

# chart range id -> (Yahoo range, Yahoo interval)
RANGES = {
    "1D": ("1d", "5m"),
    "1W": ("5d", "30m"),
    "1M": ("1mo", "1h"),
    "1Y": ("1y", "1d"),
    "5Y": ("5y", "1wk"),
}

UA = "Mozilla/5.0"  # Yahoo rejects some long browser strings and curl-like agents


def chart(symbol, rng, interval):
    url = (
        "https://query1.finance.yahoo.com/v8/finance/chart/"
        + urllib.parse.quote(symbol)
        + f"?range={rng}&interval={interval}&includePrePost=false"
    )
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=20) as r:
        return json.load(r)["chart"]["result"][0]


def candles(res):
    ts = res.get("timestamp") or []
    q = (res.get("indicators", {}).get("quote") or [{}])[0]
    out = []
    for i, t in enumerate(ts):
        try:
            o, h, l, c = q["open"][i], q["high"][i], q["low"][i], q["close"][i]
        except (KeyError, IndexError):
            continue
        if None in (o, h, l, c):
            continue
        out.append([t, round(o, 6), round(h, 6), round(l, 6), round(c, 6)])
    return out


def main():


    root = Path(__file__).resolve().parent.parent
    old = {}
    old_file = root / "data" / "markets.json"
    if old_file.exists():
        try:
            old = {m["id"]: m for m in json.loads(old_file.read_text())["markets"]}
            for k, m in old.items():
                f = root / "data" / "series" / f"{k}.json"
                m["series"] = json.loads(f.read_text())["series"] if f.exists() else {}
        except Exception:
            old = {}

    markets = []
    for mid, sym, hu, en, group, dec in MARKETS:
        entry = {"id": mid, "symbol": sym, "name": {"hu": hu, "en": en},
                 "group": group, "decimals": dec, "series": {}}
        try:
            for rid, (rng, itv) in RANGES.items():
                res = chart(sym, rng, itv)
                entry["series"][rid] = candles(res)
                if rid == "1D":
                    m = res["meta"]
                    entry["price"] = m.get("regularMarketPrice")
                    entry["prevClose"] = m.get("chartPreviousClose") or m.get("previousClose")
                    entry["currency"] = m.get("currency")
                    entry["marketTime"] = m.get("regularMarketTime")
                    entry["dayHigh"] = m.get("regularMarketDayHigh")
                    entry["dayLow"] = m.get("regularMarketDayLow")
                    entry["yearHigh"] = m.get("fiftyTwoWeekHigh")
                    entry["yearLow"] = m.get("fiftyTwoWeekLow")
                time.sleep(0.4)
            entry["ok"] = True
        except Exception as e:  # keep the last good data instead of a blank card
            print(f"WARN {sym}: {e}")
            if mid in old:
                entry = old[mid]
                entry["ok"] = False
            else:
                entry["ok"] = False
        markets.append(entry)

    now = int(time.time())
    out = root / "data"
    (out / "series").mkdir(parents=True, exist_ok=True)
    summary = []
    for m in markets:
        (out / "series" / f"{m['id']}.json").write_text(
            json.dumps({"id": m["id"], "updated": now, "series": m.get("series", {})},
                       separators=(",", ":")))
        s = {k: v for k, v in m.items() if k != "series"}
        day = m.get("series", {}).get("1D") or []
        s["spark"] = [c[4] for c in day][-96:]
        summary.append(s)
    old_file.write_text(json.dumps(
        {"updated": now, "source": "Yahoo Finance (delayed), Binance (live BTC)",
         "markets": summary}, separators=(",", ":")))
    print(f"OK {sum(m['ok'] for m in markets)}/{len(markets)} markets")


if __name__ == "__main__":

    main()
