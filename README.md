# STOCK TUNEL

A market dashboard: currencies, an index, a stock, commodities and Bitcoin, with candlestick and line charts.

- Bitcoin streams live from Binance in the browser.
- Everything else is fetched every 10 minutes by `scripts/fetch.py --send` (Yahoo Finance, exchange data delayed about 15 minutes).
- Fixed news items live in `data/hirek.json`; posts live in the wall Worker.
- Two addresses, same site: https://stock-tunel.github.io (GitHub Pages, `.github/workflows/pages.yml` fetches the prices itself) and https://stocktunel.stock-tunel.workers.dev (Cloudflare).

Educational demo, not investment advice.

Charts: [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0). Fonts: Big Shoulders Display, IBM Plex Sans, IBM Plex Mono (SIL Open Font License).
