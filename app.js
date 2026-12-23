/* STOCK TUNEL — front-end. No personal data, no logins, no trackers. */
(() => {
  "use strict";

  const I18N = {
    hu: {
      markets: "Piacok", search: "Keresés: Bitcoin, arany, EUR…", live: "ÉLŐ",
      movers: "Napi mozgás", range52: "52 hetes sáv",
      disclaimer: "Oktatási bemutató, nem befektetési tanács.",
      source: "Adatok: Yahoo Finance (a tőzsdei árak kb. 15 perc késéssel), Binance (élő Bitcoin).",
      all: "Mind", fx: "Deviza", index: "Index", stock: "Részvény", crypto: "Kripto", commodity: "Nyersanyag",
      r1D: "Nap", r1W: "Hét", r1M: "Hónap", r1Y: "Év", r5Y: "5 év",
      candle: "Gyertya", line: "Vonal",
      open: "Nyitó", high: "Napi max.", low: "Napi min.", prev: "Előző zárás", cur: "Pénznem",
      updated: (t) => `Frissítve: ${t}`, stale: "Az adatok régebbiek a szokásosnál",
      loadErr: "Az adatok most nem érhetők el, újrapróbálom…", loading: "Diagram betöltése…",
      noNews: "Még nincs hír.", older: "Régebbi hírek", newer: "Újabb hírek", count: (n) => `${n} piac`,
      login: "Belépés", logout: "Kilépés", loginWrite: "Belépés az íráshoz", loginTitle: "Belépés a hírfalhoz",
      loginHelp: "Csak a hírfal szerkesztői léphetnek be. Olvasni mindenki tudja.", codePh: "Belépési kód", cancel: "Mégse",
      wrongCode: "Hibás kód.", tooMany: "Túl sok próbálkozás, várj 15 percet.", netErr: "Nem sikerült elérni a hírfalat.",
      titlePh: "Cím", textPh: "Mi történt a piacon?", addImg: "Kép hozzáadása", removeImg: "Kép törlése", publish: "Közzététel",
      maskNote: "E-mail címet, telefonszámot és hasonló személyes adatot a fal automatikusan kitakar.",
      posted: "Közzétéve.", postErr: "Nem sikerült közzétenni.", del: "Törlés", delAsk: "Biztosan törlöd ezt a bejegyzést?",
      closeOn: (d) => `záróár, ${d}`, oldPrice: (d) => `régi ár, ${d}`, loggedAs: (n) => `Belépve: ${n}`, imgBig: "A kép túl nagy.", news: "Hírfal",
      empty: (q) => `Nincs „${q}” nevű piac a listán.`, tryThese: "Próbáld ezeket:", top: "Legnagyobb nyertesek és vesztesek",
    },
    en: {
      markets: "Markets", search: "Search: Bitcoin, gold, EUR…", live: "LIVE",
      movers: "Daily moves", range52: "52-week range",
      disclaimer: "Educational demo, not investment advice.",
      source: "Data: Yahoo Finance (exchange prices delayed ~15 min), Binance (live Bitcoin).",
      all: "All", fx: "FX", index: "Index", stock: "Stock", crypto: "Crypto", commodity: "Commodity",
      r1D: "Day", r1W: "Week", r1M: "Month", r1Y: "Year", r5Y: "5 years",
      candle: "Candles", line: "Line",
      open: "Open", high: "Day high", low: "Day low", prev: "Prev. close", cur: "Currency",
      updated: (t) => `Updated: ${t}`, stale: "Data is older than usual",
      loadErr: "Data unavailable right now, retrying…", loading: "Loading chart…",
      noNews: "No news yet.", older: "Older news", newer: "Newer news", count: (n) => `${n} markets`,
      login: "Sign in", logout: "Sign out", loginWrite: "Sign in to post", loginTitle: "Sign in to the wall",
      loginHelp: "Only the wall's editors can sign in. Everyone can read it.", codePh: "Access code", cancel: "Cancel",
      wrongCode: "Wrong code.", tooMany: "Too many attempts, wait 15 minutes.", netErr: "Could not reach the wall.",
      titlePh: "Title", textPh: "What happened in the markets?", addImg: "Add image", removeImg: "Remove image", publish: "Publish",
      maskNote: "Email addresses, phone numbers and similar personal data are masked automatically.",
      posted: "Published.", postErr: "Could not publish.", del: "Delete", delAsk: "Delete this post?",
      closeOn: (d) => `closing price, ${d}`, oldPrice: (d) => `old price, ${d}`, loggedAs: (n) => `Signed in: ${n}`, imgBig: "The image is too large.", news: "News wall",
      empty: (q) => `No market called “${q}” on the list.`, tryThese: "Try these:", top: "Biggest gainers and losers",
    },
  };

  const COLORS = { up: "#22d38a", down: "#ff5a6e", amber: "#f2b33d", text: "#e7ecf5", muted: "#8592ad", line: "#1d2a45" };
  const RANGES = ["1D", "1W", "1M", "1Y", "5Y"];
  const GROUPS = ["all", "fx", "index", "stock", "crypto", "commodity"];

  const state = {
    lang: localStorage.getItem("st-lang") || "hu",
    markets: [], byId: {}, selected: null, range: "1D", type: "candle", group: "all", query: "",
    series: {}, updated: 0, live: {},
  };
  const $ = (id) => document.getElementById(id);
  const t = (k, ...a) => { const v = I18N[state.lang][k]; return typeof v === "function" ? v(...a) : v; };
  const locale = () => (state.lang === "hu" ? "hu-HU" : "en-US");

  const fmt = (v, d) => v == null || isNaN(v) ? "–"
    : new Intl.NumberFormat(locale(), { minimumFractionDigits: d, maximumFractionDigits: d }).format(v);
  const pct = (v) => v == null || isNaN(v) ? "–"
    : (v > 0 ? "+" : v < 0 ? "−" : "") + new Intl.NumberFormat(locale(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(Math.abs(v)) + "%";

  const cur = (c) => (c === "USX" ? "USc" : c || "");
  function priceOf(m) { return state.live[m.id]?.price ?? m.price; }
  /* some markets only have daily closes; an old price is never shown as if it were fresh */
  const isOld = (m) => Date.now() / 1000 - (m.marketTime || 0) > 6 * 86400;
  const dayOf = (m) => new Date(m.marketTime * 1000).toLocaleDateString(locale(), { month: "short", day: "numeric" });
  const noteOf = (m) => state.live[m.id] || !m.marketTime ? "" : isOld(m) ? t("oldPrice", dayOf(m)) : m.closeOnly ? t("closeOn", dayOf(m)) : "";
  function changeOf(m) {
    const p = priceOf(m), base = m.prevClose;
    if (p == null || !base) return { abs: null, pct: null, dir: "" };
    const abs = p - base, pc = (abs / base) * 100;
    return { abs, pct: pc, dir: abs > 0 ? "up" : abs < 0 ? "down" : "" };
  }

  /* ── data ─────────────────────────────────── */
  async function loadSummary() {
    try {
      const r = await fetch(`data/markets.json?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) throw new Error(r.status);
      const d = await r.json();
      const prev = state.byId;
      state.updated = d.updated;
      state.markets = d.markets;
      state.byId = Object.fromEntries(d.markets.map((m) => [m.id, m]));
      if (!state.selected) state.selected = (location.hash.slice(1) in state.byId) ? location.hash.slice(1) : d.markets[0].id;
      renderAll(prev);
      setStatus();
    } catch (e) {
      $("statusDot").className = "dot warn";
      $("statusText").textContent = t("loadErr");
    }
  }

  async function loadSeries(id) {
    if (state.series[id] && Date.now() - state.series[id].at < 120000) return state.series[id].data;
    const r = await fetch(`data/series/${id}.json?t=${Math.floor(Date.now() / 120000)}`);
    const d = await r.json();
    state.series[id] = { at: Date.now(), data: d.series };
    return d.series;
  }

  function setStatus() {
    const age = Date.now() / 1000 - state.updated;
    const time = new Date(state.updated * 1000).toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit" });
    $("statusDot").className = "dot " + (age < 45 * 60 ? "ok" : "warn");
    $("statusText").textContent = age < 45 * 60 ? t("updated", time) : `${t("stale")} · ${time}`;
  }

  /* ── rendering ────────────────────────────── */
  function renderAll(prev = {}) {
    renderTape();
    renderChips();
    renderList(prev);
    renderQuote();
    renderMovers();
  }

  function renderTape() {
    const items = state.markets.map((m) => {
      const c = changeOf(m);
      return `<span class="tape-item" data-id="${m.id}"><b>${m.name[state.lang].toUpperCase()}</b>
        <span class="tape-px">${fmt(priceOf(m), m.decimals)}</span>
        <span class="pill ${c.dir}">${pct(c.pct)}</span></span>`;
    }).join("");
    $("tape").innerHTML = items + items; // doubled for a seamless loop
    $("tape").style.animationDuration = `${Math.max(40, state.markets.length * 6)}s`;
  }

  function renderChips() {
    const present = new Set(state.markets.map((m) => m.group));
    $("chips").innerHTML = GROUPS.filter((g) => g === "all" || present.has(g)).map((g) =>
      `<button type="button" class="chip" data-group="${g}" aria-pressed="${state.group === g}">${t(g)}</button>`).join("");
  }

  const fold = (s) => String(s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const hay = (m) => fold([m.name.hu, m.name.en, m.symbol, m.keywords || "", I18N.hu[m.group], I18N.en[m.group]].join(" "));
  function visible() {
    const q = fold(state.query.trim());
    return state.markets.filter((m) =>
      (state.group === "all" || m.group === state.group) &&
      (!q || q.split(/\s+/).every((w) => hay(m).includes(w))));
  }

  function renderList(prev = {}) {
    const ms = visible();
    $("count").textContent = t("count", ms.length);
    if (!ms.length) {
      const picks = ["coffee", "gold", "aapl", "otp", "btc", "wti"].filter((id) => state.byId[id]);
      $("list").innerHTML = `<li class="empty"><p>${esc(t("empty", state.query.trim()))}</p><p>${t("tryThese")}</p>
        <div class="sugg">${picks.map((id) => `<button type="button" class="chip" data-pick="${id}">${state.byId[id].name[state.lang]}</button>`).join("")}</div></li>`;
      return;
    }
    $("list").innerHTML = ms.map((m) => {
      const c = changeOf(m);
      return `<li class="row" role="option" tabindex="0" data-id="${m.id}" aria-selected="${m.id === state.selected}">
        <div><div class="row-name">${m.name[state.lang]}${m.id === "btc" && state.live.btc ? `<span class="live-badge">${t("live")}</span>` : ""}</div>
        <div class="row-sub">${t(m.group)} · ${m.symbol}</div></div>
        <canvas width="168" height="60" data-spark="${m.id}"></canvas>
        <div class="row-px"><div class="price" data-px="${m.id}">${fmt(priceOf(m), m.decimals)}</div>
        <span class="pill ${c.dir}">${pct(c.pct)}</span></div></li>`;
    }).join("");
    ms.forEach((m) => {
      drawSpark(document.querySelector(`canvas[data-spark="${m.id}"]`), m);
      const old = prev[m.id];
      if (old && old.price != null && m.price !== old.price) flash(document.querySelector(`[data-px="${m.id}"]`), m.price > old.price);
    });
  }

  function drawSpark(cv, m) {
    if (!cv) return;
    const pts = (m.spark || []).slice();
    if (state.live[m.id]) pts.push(state.live[m.id].price);
    const ctx = cv.getContext("2d"), w = cv.width, h = cv.height;
    ctx.clearRect(0, 0, w, h);
    if (pts.length < 2) return;
    const lo = Math.min(...pts, m.prevClose ?? Infinity), hi = Math.max(...pts, m.prevClose ?? -Infinity);
    const y = (v) => h - 4 - ((v - lo) / (hi - lo || 1)) * (h - 8);
    const x = (i) => (i / (pts.length - 1)) * w;
    const col = changeOf(m).dir === "down" ? COLORS.down : COLORS.up;
    if (m.prevClose) { // dotted baseline at previous close
      ctx.setLineDash([2, 4]); ctx.strokeStyle = "rgba(133,146,173,.45)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(0, y(m.prevClose)); ctx.lineTo(w, y(m.prevClose)); ctx.stroke(); ctx.setLineDash([]);
    }
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, col + "55"); g.addColorStop(1, col + "00");
    ctx.beginPath(); pts.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
    ctx.lineTo(w, h); ctx.lineTo(0, h); ctx.closePath(); ctx.fillStyle = g; ctx.fill();
    ctx.beginPath(); pts.forEach((v, i) => (i ? ctx.lineTo(x(i), y(v)) : ctx.moveTo(x(i), y(v))));
    ctx.strokeStyle = col; ctx.lineWidth = 2.5; ctx.lineJoin = "round"; ctx.stroke();
    ctx.beginPath(); ctx.arc(x(pts.length - 1), y(pts.at(-1)), 3.5, 0, Math.PI * 2); ctx.fillStyle = col; ctx.fill();
  }

  function flash(el, up) {
    if (!el) return;
    el.classList.remove("flash-up", "flash-down");
    void el.offsetWidth;
    el.classList.add(up ? "flash-up" : "flash-down");
    setTimeout(() => el.classList.remove("flash-up", "flash-down"), 120);
  }

  function renderQuote() {
    const m = state.byId[state.selected];
    if (!m) return;
    const c = changeOf(m);
    $("qGroup").textContent = t(m.group);
    $("qName").textContent = m.name[state.lang];
    $("qSym").textContent = `${m.symbol}${m.currency ? " · " + cur(m.currency) : ""}${noteOf(m) ? " · " + noteOf(m) : ""}`;
    $("qPrice").textContent = fmt(priceOf(m), m.decimals);
    $("qChg").className = "chg " + c.dir;
    $("qChg").textContent = c.abs == null ? "" : `${c.abs > 0 ? "+" : c.abs < 0 ? "−" : ""}${fmt(Math.abs(c.abs), m.decimals)}  ${pct(c.pct)}`;
    $("qLive").hidden = !(m.id === "btc" && state.live.btc);
    const day = state.series[m.id]?.data?.["1D"] || [];
    const open = m.dayOpen ?? day[0]?.[1];
    $("stats").innerHTML = [
      ["open", fmt(open, m.decimals)], ["high", fmt(m.dayHigh, m.decimals)],
      ["low", fmt(m.dayLow, m.decimals)], ["prev", fmt(m.prevClose, m.decimals)], ["cur", cur(m.currency) || "–"],
    ].map(([k, v]) => `<div><dt>${t(k)}</dt><dd>${v}</dd></div>`).join("");
    const lo = m.yearLow, hi = m.yearHigh, p = priceOf(m);
    if (lo != null && hi != null && hi > lo && p != null) {
      $("range52").hidden = false;
      $("r52lo").textContent = fmt(lo, m.decimals);
      $("r52hi").textContent = fmt(hi, m.decimals);
      const pos = Math.max(0, Math.min(100, ((p - lo) / (hi - lo)) * 100));
      $("r52pin").style.left = pos + "%";
      $("r52fill").style.width = "100%";
    } else $("range52").hidden = true;
    document.title = `${m.name[state.lang]} ${fmt(p, m.decimals)} · STOCK TUNEL`;
  }

  function renderMovers() {
    const rows = state.markets.map((m) => ({ m, c: changeOf(m) })).filter((r) => r.c.pct != null && !isOld(r.m) && !r.m.closeOnly)
      .sort((a, b) => b.c.pct - a.c.pct);
    if (rows.length > 10) rows.splice(5, rows.length - 10);
    const max = Math.max(0.5, ...rows.map((r) => Math.abs(r.c.pct)));
    $("movers").innerHTML = rows.map(({ m, c }) => `<div class="bar-row" data-id="${m.id}">
      <span>${m.name[state.lang]}</span>
      <div class="track"><div class="fill ${c.dir || "up"}" style="width:${(Math.abs(c.pct) / max) * 50}%"></div></div>
      <span class="v ${c.dir}" style="color:${c.dir === "down" ? COLORS.down : c.dir === "up" ? COLORS.up : COLORS.muted}">${pct(c.pct)}</span></div>`).join("");
  }

  function renderControls() {
    $("ranges").innerHTML = RANGES.map((r) => `<button type="button" data-range="${r}" aria-pressed="${state.range === r}">${t("r" + r)}</button>`).join("");
    $("types").innerHTML = ["candle", "line"].map((k) => `<button type="button" data-type="${k}" aria-pressed="${state.type === k}">${t(k)}</button>`).join("");
  }

  /* ── chart ────────────────────────────────── */
  let chart, mainSeries, prevLine;
  function initChart() {
    chart = LightweightCharts.createChart($("chart"), {
      autoSize: true,
      layout: { background: { type: "solid", color: "transparent" }, textColor: COLORS.muted, fontFamily: "IBM Plex Mono, monospace", fontSize: 11 },
      grid: { vertLines: { color: "rgba(29,42,69,.6)" }, horzLines: { color: "rgba(29,42,69,.6)" } },
      rightPriceScale: { borderColor: COLORS.line, scaleMargins: { top: 0.12, bottom: 0.08 } },
      timeScale: { borderColor: COLORS.line, timeVisible: true, secondsVisible: false, rightOffset: 4 },
      crosshair: { mode: LightweightCharts.CrosshairMode.Normal,
        vertLine: { color: "rgba(242,179,61,.5)", labelBackgroundColor: "#f2b33d" },
        horzLine: { color: "rgba(242,179,61,.5)", labelBackgroundColor: "#f2b33d" } },
      localization: {
        locale: locale(),
        timeFormatter: (ts) => new Date(ts * 1000).toLocaleString(locale(), { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }),
      },
    });
    chart.timeScale().applyOptions({
      tickMarkFormatter: (ts, type) => {
        const d = new Date(ts * 1000), L = locale();
        if (type >= 3) return d.toLocaleTimeString(L, { hour: "2-digit", minute: "2-digit" });
        if (type === 2) return d.toLocaleDateString(L, { month: "short", day: "numeric" });
        if (type === 1) return d.toLocaleDateString(L, { month: "short" });
        return String(d.getFullYear());
      },
    });
  }

  async function renderChart() {
    const m = state.byId[state.selected];
    if (!m || !chart) return;
    const holder = $("chart");
    let ld = holder.querySelector(".loading");
    if (!state.series[m.id]) { if (!ld) { ld = document.createElement("div"); ld.className = "loading"; holder.appendChild(ld); } ld.textContent = t("loading"); }
    let all;
    try { all = await loadSeries(m.id); } catch { if (ld) ld.textContent = t("loadErr"); return; }
    if (ld) ld.remove();
    if (state.byId[state.selected] !== m) return; // user moved on
    const rows = (all[state.range === "1D" && m.closeOnly ? "1W" : state.range] || []).slice(); // no intraday data: the last days instead
    if (mainSeries) { chart.removeSeries(mainSeries); mainSeries = null; prevLine = null; }
    const pf = { type: "price", precision: m.decimals, minMove: 1 / 10 ** m.decimals };
    if (state.type === "candle") {
      mainSeries = chart.addCandlestickSeries({
        upColor: COLORS.up, downColor: COLORS.down, borderUpColor: COLORS.up, borderDownColor: COLORS.down,
        wickUpColor: COLORS.up, wickDownColor: COLORS.down, priceFormat: pf,
      });
      mainSeries.setData(rows.map(([time, open, high, low, close]) => ({ time, open, high, low, close })));
    } else {
      const dir = rows.length > 1 && rows.at(-1)[4] < rows[0][1] ? COLORS.down : COLORS.up;
      mainSeries = chart.addAreaSeries({
        lineColor: dir, topColor: dir + "55", bottomColor: dir + "00", lineWidth: 2, priceFormat: pf,
        crosshairMarkerBackgroundColor: dir,
      });
      mainSeries.setData(rows.map(([time, , , , close]) => ({ time, value: close })));
    }
    if (state.range === "1D" && m.prevClose && !m.closeOnly) {
      prevLine = mainSeries.createPriceLine({ price: m.prevClose, color: COLORS.muted, lineWidth: 1, lineStyle: 2, axisLabelVisible: true, title: t("prev") });
    }
    chart.timeScale().fitContent();
    renderQuote();
  }

  /* live BTC: extend the last candle of the 1D chart */
  function liveTick(price) {
    const m = state.byId.btc;
    if (!m) return;
    const before = priceOf(m);
    state.live.btc = { price, at: Date.now() };
    const pxEl = document.querySelector('[data-px="btc"]');
    if (pxEl) { pxEl.textContent = fmt(price, m.decimals); if (before != null && price !== before) flash(pxEl, price > before); }
    if (state.selected === "btc") {
      $("qPrice").textContent = fmt(price, m.decimals);
      if (before != null && price !== before) flash($("qPrice"), price > before);
      renderQuote();
      const rows = state.series.btc?.data?.[state.range];
      if (mainSeries && rows?.length && state.range === "1D") {
        const last = rows.at(-1), step = 300, now = Math.floor(Date.now() / 1000);
        if (now - last[0] < step) {
          last[2] = Math.max(last[2], price); last[3] = Math.min(last[3], price); last[4] = price;
        } else {
          rows.push([last[0] + step * Math.floor((now - last[0]) / step), price, price, price, price]);
        }
        const r = rows.at(-1);
        mainSeries.update(state.type === "candle" ? { time: r[0], open: r[1], high: r[2], low: r[3], close: r[4] } : { time: r[0], value: r[4] });
      }
    }
  }

  let ws, lastPaint = 0;
  function connectLive() {
    // Binance trade stream reports BTC in USDT, close enough to the USD quote for a live display.
    try { ws = new WebSocket("wss://stream.binance.com:9443/ws/btcusdt@miniTicker"); } catch { return; }
    ws.onmessage = (e) => {
      const now = Date.now();
      if (now - lastPaint < 1000) return; // repaint at most once per second
      lastPaint = now;
      const d = JSON.parse(e.data);
      if (d.c) liveTick(parseFloat(d.c));
    };
    ws.onclose = () => { delete state.live.btc; setTimeout(connectLive, 5000); };
  }

  /* ── news wall: static notes + posts from the wall API ───────── */
  const WALL = "https://stocktunel-fal.stock-tunel.workers.dev";
  const auth = { token: localStorage.getItem("st-token"), name: localStorage.getItem("st-name"), role: localStorage.getItem("st-role") };
  const PAGE = 5;
  let staticNews = [], wallPosts = [], newsPage = 0;

  async function loadNews() {
    try {
      const r = await fetch(`data/hirek.json?t=${Math.floor(Date.now() / 300000)}`);
      staticNews = ((await r.json()).items || []).map((n) => ({ static: true, at: Date.parse(n.date), title: n.title, text: n.text }));
    } catch { staticNews = []; }
    try {
      const r = await fetch(`${WALL}/posts`, { cache: "no-store" });
      if (r.ok) wallPosts = await r.json();
    } catch { /* wall offline: static notes still show */ }
    renderNews();
  }

  function renderNews() {
    const all = [...wallPosts, ...staticNews].sort((a, b) => b.at - a.at);
    const pages = Math.max(1, Math.ceil(all.length / PAGE));
    newsPage = Math.min(newsPage, pages - 1);
    const items = all.slice(newsPage * PAGE, (newsPage + 1) * PAGE);
    const date = (ms) => new Date(ms).toLocaleString(locale(), { year: "numeric", month: "long", day: "numeric", ...(ms % 86400000 ? { hour: "2-digit", minute: "2-digit" } : {}) });
    $("news").innerHTML = items.length ? items.map((n) => {
      const title = n.static ? (n.title[state.lang] || n.title.hu) : n.title;
      const text = n.static ? (n.text[state.lang] || n.text.hu) : n.text;
      const canDel = !n.static && auth.token && (auth.role === "dadu" || n.author === auth.name);
      return `<article><div class="meta"><time>${date(n.at)}</time>${n.author ? `<span class="author">${esc(n.author)}</span>` : ""}
        ${canDel ? `<button type="button" class="link del" data-del="${esc(n.id)}">${t("del")}</button>` : ""}</div>
        ${title ? `<h3>${esc(title)}</h3>` : ""}${text ? `<p>${esc(text)}</p>` : ""}
        ${n.img ? `<img class="post-img" loading="lazy" alt="" src="${WALL}/img/${encodeURIComponent(n.id)}">` : ""}</article>`;
    }).join("") : `<p>${t("noNews")}</p>`;
    if (pages > 1) {
      $("news").insertAdjacentHTML("beforeend", `<nav class="pager">
        <button type="button" class="chip" data-page="-1"${newsPage ? "" : " disabled"}>${t("newer")}</button>
        <span>${newsPage + 1} / ${pages}</span>
        <button type="button" class="chip" data-page="1"${newsPage < pages - 1 ? "" : " disabled"}>${t("older")}</button></nav>`);
    }
  }

  function renderAuth() {
    const on = !!auth.token;
    $("composer").hidden = !on;
    $("who").textContent = on ? t("loggedAs", auth.name) : "";
    $("loginBtn").textContent = on ? t("logout") : t("login");
    $("wallLogin").textContent = on ? t("logout") : t("loginWrite");
  }

  async function doLogin(code) {
    $("loginMsg").textContent = "";
    try {
      const r = await fetch(`${WALL}/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
      const d = await r.json();
      if (!r.ok) { $("loginMsg").textContent = r.status === 429 ? t("tooMany") : t("wrongCode"); return false; }
      Object.assign(auth, { token: d.token, name: d.name, role: d.role });
      localStorage.setItem("st-token", d.token); localStorage.setItem("st-name", d.name); localStorage.setItem("st-role", d.role);
      renderAuth(); renderNews();
      return true;
    } catch { $("loginMsg").textContent = t("netErr"); return false; }
  }
  function logout() {
    ["st-token", "st-name", "st-role"].forEach((k) => localStorage.removeItem(k));
    Object.assign(auth, { token: null, name: null, role: null });
    renderAuth(); renderNews();
  }

  let pendingImg = null;
  function shrink(file) { // re-encode in the browser: max 1600 px, JPEG; drops EXIF/GPS too
    return new Promise((res, rej) => {
      const img = new Image();
      img.onload = () => {
        const k = Math.min(1, 1600 / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        res(c.toDataURL("image/jpeg", 0.85));
      };
      img.onerror = rej;
      img.src = URL.createObjectURL(file);
    });
  }

  async function publish(e) {
    e.preventDefault();
    const body = { title: $("postTitle").value, text: $("postText").value, image: pendingImg };
    $("postBtn").disabled = true; $("postMsg").textContent = "";
    try {
      const r = await fetch(`${WALL}/posts`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${auth.token}` }, body: JSON.stringify(body) });
      if (r.status === 401) { logout(); return; }
      if (!r.ok) { $("postMsg").textContent = r.status === 413 ? t("imgBig") : t("postErr"); return; }
      wallPosts.unshift(await r.json());
      newsPage = 0;
      $("postTitle").value = ""; $("postText").value = ""; clearImg();
      $("postMsg").textContent = t("posted");
      renderNews();
    } catch { $("postMsg").textContent = t("netErr"); }
    finally { $("postBtn").disabled = false; }
  }
  function clearImg() { pendingImg = null; $("postImg").value = ""; $("imgPrev").hidden = true; $("imgClear").hidden = true; }

  async function delPost(id) {
    if (!confirm(t("delAsk"))) return;
    const r = await fetch(`${WALL}/posts/${encodeURIComponent(id)}`, { method: "DELETE", headers: { Authorization: `Bearer ${auth.token}` } }).catch(() => null);
    if (r?.status === 401) return logout();
    if (r?.ok) { wallPosts = wallPosts.filter((p) => p.id !== id); renderNews(); }
  }

  $("loginBtn").addEventListener("click", () => {
    if (auth.token) return logout();
    $("code").value = ""; $("loginMsg").textContent = "";
    $("loginDlg").showModal(); $("code").focus();
  });
  $("wallLogin").addEventListener("click", () => $("loginBtn").click());
  $("loginCancel").addEventListener("click", () => $("loginDlg").close());
  $("loginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (await doLogin($("code").value.trim())) $("loginDlg").close();
  });
  $("composer").addEventListener("submit", publish);
  $("postImg").addEventListener("change", async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      pendingImg = await shrink(f);
      $("imgPrev").src = pendingImg; $("imgPrev").hidden = false; $("imgClear").hidden = false;
    } catch { clearImg(); }
  });
  $("imgClear").addEventListener("click", clearImg);
  $("news").addEventListener("click", (e) => { const b = e.target.closest("[data-del]"); if (b) return delPost(b.dataset.del);
    const p = e.target.closest("[data-page]");
    if (!p) return;
    newsPage += Number(p.dataset.page);
    renderNews();
    $("news").scrollIntoView({ block: "nearest" });
  });
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

  /* ── i18n + events ────────────────────────── */
  function applyLang() {
    document.documentElement.lang = state.lang;
    document.querySelectorAll("[data-i18n]").forEach((el) => { el.textContent = t(el.dataset.i18n); });
    document.querySelectorAll("[data-i18n-ph]").forEach((el) => { el.placeholder = t(el.dataset.i18nPh); });
    document.querySelectorAll(".lang button").forEach((b) => b.setAttribute("aria-pressed", b.dataset.lang === state.lang));
    if (chart) chart.applyOptions({ localization: { locale: locale() } });
    renderControls();
    if (state.markets.length) { renderAll(); setStatus(); renderChart(); }
    renderAuth();
    loadNews();
  }

  function select(id) {
    if (!state.byId[id] || id === state.selected) return;
    state.selected = id;
    history.replaceState(null, "", "#" + id);
    document.querySelectorAll(".row").forEach((r) => r.setAttribute("aria-selected", r.dataset.id === id));
    renderQuote();
    renderChart();
  }

  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-id],[data-range],[data-type],[data-group],[data-lang],[data-pick]");
    if (!el) return;
    if (el.dataset.pick) { state.query = ""; $("search").value = ""; state.group = "all"; renderChips(); renderList(); select(el.dataset.pick); return; }
    if (el.dataset.lang) { state.lang = el.dataset.lang; localStorage.setItem("st-lang", state.lang); applyLang(); }
    else if (el.dataset.range) { state.range = el.dataset.range; renderControls(); renderChart(); }
    else if (el.dataset.type) { state.type = el.dataset.type; renderControls(); renderChart(); }
    else if (el.dataset.group) { state.group = el.dataset.group; renderChips(); renderList(); }
    else if (el.dataset.id) select(el.dataset.id);
  });
  document.addEventListener("keydown", (e) => {
    const row = e.target.closest?.(".row");
    if (row && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); select(row.dataset.id); }
  });
  $("search").addEventListener("input", (e) => { state.query = e.target.value; renderList(); });

  function tickClock() {
    $("clock").textContent = new Date().toLocaleTimeString(locale(), { hour: "2-digit", minute: "2-digit", second: "2-digit" });
  }

  /* ── start ────────────────────────────────── */
  initChart();
  applyLang();
  loadSummary().then(renderChart);
  connectLive();
  tickClock();
  setInterval(tickClock, 1000);
  setInterval(() => loadSummary().then(() => { delete state.series[state.selected]; renderChart(); }), 120000);
  setInterval(setStatus, 30000);
  setInterval(loadNews, 60000);
})();
