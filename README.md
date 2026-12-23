# STOCK TUNEL

A market dashboard: currencies, an index, a stock, commodities and Bitcoin, with candlestick and line charts.

- Bitcoin streams live from Binance in the browser.
- Everything else is fetched every 10 minutes by `scripts/fetch.py --send` (Yahoo Finance, exchange data delayed about 15 minutes).
- Fixed news items live in `data/hirek.json`; posts live in the wall Worker.
- Hosted on Cloudflare: https://stocktunel.stock-tunel.workers.dev (deploy script: `../stocktunel-fal/oldal_deploy.py`).

Educational demo, not investment advice.

Charts: [TradingView Lightweight Charts](https://github.com/tradingview/lightweight-charts) (Apache-2.0). Fonts: Big Shoulders Display, IBM Plex Sans, IBM Plex Mono (SIL Open Font License).
