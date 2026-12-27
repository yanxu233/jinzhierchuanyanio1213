/* yanio · 桌面第三页：天气
   - 与桌面天气小组件共用城市设置（yanio.glass.home.v1 的 widgets.weather）与 Open-Meteo 实时能力；
   - 应用里展示当前天气、未来 12 小时与 7 日预报；断网时用本地模拟兜底；
   - 不新增存储键，城市切换弹层复用桌面的天气城市选择。 */
(function () {
  "use strict";
  const H = window.Home;
  if (!H) return;
  const esc = H.esc;
  const API = 'https://api.open-meteo.com/v1/forecast';
  const DEFAULT_CITY = { name: '上海', lat: 31.2304, lon: 121.4737 };
  const BASE_TEMP = [-1, 2, 7, 14, 20, 24, 28, 28, 23, 16, 8, 2];
  const WEEK = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
  /* 天气矢量插画：统一 64×64 纸墨线描 + 低饱和填色，主图 / 逐时 / 7 日共用一套。
     云里的不透明底色走 --wxa-ic-bg，叠层云（多云 / 少云）才不会透出后面的太阳或云线。 */
  const WX_CLOUD = 'M13 44C7.6 44 3.5 40 3.5 34.8C3.5 29.9 7.2 25.9 12.2 25.4C13.6 17.4 20.4 11.5 28.6 11.5C35.7 11.5 41.8 15.6 44.8 21.5C46.7 20.4 48.9 19.8 51.2 19.8C57 19.8 61.5 24.4 61.5 30.4C61.5 38 55.8 44 48.6 44Z';
  const WX_OPEN = '<svg class="wxa-ic" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round">';
  const ICONS = {
    sun: WX_OPEN +
      '<circle cx="32" cy="32" r="10.8" fill="currentColor" fill-opacity=".16"/>' +
      '<circle cx="32" cy="32" r="10.8" stroke-width="2.6"/>' +
      '<path d="M25.8 28.2a8 8 0 0 1 5.6-4.4" stroke-width="2.1" opacity=".55"/>' +
      '<path d="M32 13.2V7.8M32 56.2v-5.4M13.2 32H7.8M56.2 32h-5.4M18.7 18.7l-3.8-3.8M49.1 49.1l-3.8-3.8M45.3 18.7l3.8-3.8M14.9 49.1l3.8-3.8" stroke-width="3"/>' +
    '</svg>',
    partly: WX_OPEN +
      '<circle cx="23" cy="22" r="8.5" fill="currentColor" fill-opacity=".16"/>' +
      '<circle cx="23" cy="22" r="8.5" stroke-width="2.6"/>' +
      '<path d="M23 8V3.5M37 22h4.5M9 22H4.5M13.1 12.1 9.92 8.92M32.9 12.1l3.18-3.18" stroke-width="2.8"/>' +
      '<g transform="translate(7 13) scale(.84)">' +
        '<path d="' + WX_CLOUD + '" fill="var(--wxa-ic-bg,#fbfaf7)" stroke="none"/>' +
        '<path d="' + WX_CLOUD + '" fill="currentColor" fill-opacity=".14" stroke-width="3.1"/>' +
      '</g>' +
    '</svg>',
    cloud: WX_OPEN +
      '<path d="' + WX_CLOUD + '" transform="translate(0 4)" fill="currentColor" fill-opacity=".12"/>' +
    '</svg>',
    overcast: WX_OPEN +
      '<g transform="translate(10 -1) scale(.78)" opacity=".5">' +
        '<path d="' + WX_CLOUD + '" fill="currentColor" fill-opacity=".14"/>' +
      '</g>' +
      '<g transform="translate(-1 11) scale(.84)" stroke-width="3.1">' +
        '<path d="' + WX_CLOUD + '" fill="var(--wxa-ic-bg,#fbfaf7)" stroke="none"/>' +
        '<path d="' + WX_CLOUD + '" fill="currentColor" fill-opacity=".16"/>' +
      '</g>' +
    '</svg>',
    fog: WX_OPEN +
      '<g transform="translate(0 -7)" stroke-width="3">' +
        '<path d="' + WX_CLOUD + '" fill="currentColor" fill-opacity=".12"/>' +
      '</g>' +
      '<path d="M13 46h38" opacity=".9"/>' +
      '<path d="M19 52.5h28M14 59h27" opacity=".55"/>' +
    '</svg>',
    rain: WX_OPEN +
      '<g transform="translate(1.3 -4.5) scale(.96)">' +
        '<path d="' + WX_CLOUD + '" fill="currentColor" fill-opacity=".12"/>' +
      '</g>' +
      '<path d="M21 45.5l-2.3 7.5M32 48l-2.3 7.5M43 45.5l-2.3 7.5" stroke-width="3"/>' +
    '</svg>',
    snow: WX_OPEN +
      '<g transform="translate(1.3 -5) scale(.96)">' +
        '<path d="' + WX_CLOUD + '" fill="currentColor" fill-opacity=".12"/>' +
      '</g>' +
      '<path d="M20 45.6v6.8M17.1 47.3l5.8 3.4M22.9 47.3l-5.8 3.4M32 51.1v6.8M29.1 52.8l5.8 3.4M34.9 52.8l-5.8 3.4M44 45.6v6.8M41.1 47.3l5.8 3.4M46.9 47.3l-5.8 3.4" stroke-width="2.2"/>' +
    '</svg>',
    thunder: WX_OPEN +
      '<g transform="translate(1.3 -4.5) scale(.96)">' +
        '<path d="' + WX_CLOUD + '" fill="currentColor" fill-opacity=".12"/>' +
      '</g>' +
      '<path d="M35.2 42 25 54.2h6.8L28.6 61.4 40.4 47.6h-7.2L35.2 42Z" fill="currentColor" fill-opacity=".82" stroke-width="2.2"/>' +
    '</svg>'
  };

  function codeInfo(code) {
    code = Number(code);
    if (code === 0) return { kind: 'sun', text: '晴' };
    if (code === 1) return { kind: 'partly', text: '少云' };
    if (code === 2) return { kind: 'cloud', text: '多云' };
    if (code === 3) return { kind: 'overcast', text: '阴' };
    if (code === 45 || code === 48) return { kind: 'fog', text: '雾' };
    if (code >= 51 && code <= 57) return { kind: 'rain', text: '毛毛雨' };
    if (code >= 61 && code <= 67) return { kind: 'rain', text: '雨' };
    if (code >= 71 && code <= 77) return { kind: 'snow', text: '雪' };
    if (code >= 80 && code <= 82) return { kind: 'rain', text: '阵雨' };
    if (code >= 85 && code <= 86) return { kind: 'snow', text: '阵雪' };
    if (code >= 95) return { kind: 'thunder', text: '雷雨' };
    return { kind: 'cloud', text: '多云' };
  }
  function windDir(deg) {
    const dirs = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
    const n = Number(deg);
    if (!isFinite(n)) return '';
    return dirs[Math.round((((n % 360) + 360) % 360) / 45) % 8];
  }
  function num(v) {
    const n = Number(v);
    return isFinite(n) ? Math.round(n) : null;
  }
  function pad2(n) { return String(n).padStart(2, '0'); }
  function icon(kind) { return ICONS[kind] || ICONS.sun; }
  function todayKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function dayOffset(n) {
    const d = new Date();
    d.setDate(d.getDate() + n);
    return todayKey(d);
  }
  /* 预报日期以接口返回的第一天（城市当地今天）为基准，避免设备时区与城市时区不同时「今天 / 明天」错位 */
  function nextDayKey(key) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(key || ''));
    if (!m) return '';
    const d = new Date(Date.UTC(+m[1], +m[2] - 1, +m[3] + 1));
    return d.getUTCFullYear() + '-' + pad2(d.getUTCMonth() + 1) + '-' + pad2(d.getUTCDate());
  }
  function dayLabel(dateStr, baseDay) {
    const s = String(dateStr || '');
    const base = baseDay ? String(baseDay) : dayOffset(0);
    if (s === base) return '今天';
    if (s === nextDayKey(base)) return '明天';
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return s.slice(5) || '';
    const d = new Date(+m[1], +m[2] - 1, +m[3]);
    return isNaN(d.getTime()) ? s.slice(5) : WEEK[d.getDay()];
  }
  function hourLabel(t) {
    const s = String(t || '');
    const m = /T(\d{2}):(\d{2})/.exec(s);
    return m ? (m[1] + ':' + m[2]) : s.slice(-5);
  }
  function timeLabel(ts) {
    const d = new Date(Number(ts) || 0);
    return isNaN(d.getTime()) ? '--:--' : pad2(d.getHours()) + ':' + pad2(d.getMinutes());
  }
  function cityInfo() {
    let w = null;
    try { if (H.S && H.S.widgets && H.S.widgets.weather) w = H.S.widgets.weather; } catch (e) {}
    let c = null;
    try { if (H.widgets && typeof H.widgets.weatherCity === 'function') c = H.widgets.weatherCity(); } catch (e) {}
    const name = (w && w.name) || (c && c.name) || DEFAULT_CITY.name;
    const lat = (w && typeof w.lat === 'number') ? w.lat : ((c && typeof c.lat === 'number') ? c.lat : DEFAULT_CITY.lat);
    const lon = (w && typeof w.lon === 'number') ? w.lon : ((c && typeof c.lon === 'number') ? c.lon : DEFAULT_CITY.lon);
    return { name: name, lat: lat, lon: lon };
  }

  /* ---------------- 本地模拟兜底 ---------------- */
  function rnd(seed, k) {
    const x = Math.sin(seed * 12.9898 + k * 78.233) * 43758.5453;
    return x - Math.floor(x);
  }
  function simDay(dateStr) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ''));
    const d = m ? new Date(+m[1], +m[2] - 1, +m[3]) : new Date();
    const seed = d.getFullYear() * 372 + (d.getMonth() + 1) * 31 + d.getDate();
    const month = d.getMonth();
    const table = (month === 11 || month === 0 || month === 1)
      ? [['sun', '晴'], ['cloud', '多云'], ['overcast', '阴'], ['cloud', '多云'], ['snow', '小雪'], ['sun', '晴']]
      : (month >= 5 && month <= 7)
        ? [['sun', '晴'], ['sun', '晴'], ['cloud', '多云'], ['rain', '阵雨'], ['overcast', '阴'], ['cloud', '多云']]
        : [['sun', '晴'], ['cloud', '多云'], ['overcast', '阴'], ['rain', '小雨'], ['cloud', '多云'], ['sun', '晴']];
    const pick = table[Math.floor(rnd(seed, 1) * table.length)];
    const base = BASE_TEMP[month] + Math.round((rnd(seed, 2) - 0.5) * 6);
    return {
      kind: pick[0], text: pick[1], temp: base,
      hi: base + 4 + Math.round(rnd(seed, 3) * 2),
      lo: base - 3 - Math.round(rnd(seed, 4) * 2),
      hum: 42 + Math.round(rnd(seed, 5) * 40),
      wind: 4 + Math.round(rnd(seed, 6) * 18),
      windDir: ['北', '东北', '东', '东南', '南', '西南', '西', '西北'][Math.floor(rnd(seed, 7) * 8)],
      rain: Math.round(rnd(seed, 8) * 60)
    };
  }
  function buildSim() {
    const today = todayKey();
    const base = simDay(today);
    const hours = [];
    for (let i = 0; i < 12; i++) {
      const h = new Date();
      h.setHours(h.getHours() + i);
      const delta = Math.round(Math.sin((h.getHours() - 6) / 24 * Math.PI * 2) * 4);
      hours.push({
        time: h.getFullYear() + '-' + pad2(h.getMonth() + 1) + '-' + pad2(h.getDate()) + 'T' + pad2(h.getHours()) + ':00',
        temp: base.temp + delta, kind: base.kind, text: base.text, rain: base.rain
      });
    }
    const days = [];
    for (let i = 0; i < 7; i++) {
      const date = dayOffset(i);
      const s = i === 0 ? base : simDay(date);
      days.push({ date: date, kind: s.kind, text: s.text, hi: s.hi, lo: s.lo, rain: s.rain });
    }
    return {
      live: false,
      cur: {
        kind: base.kind, text: base.text, temp: base.temp, feels: base.temp - 1,
        hi: base.hi, lo: base.lo, hum: base.hum, wind: base.wind, windDir: base.windDir, rain: base.rain
      },
      hours: hours, days: days, at: Date.now()
    };
  }
  function snapshotFromWidget() {
    let w = null;
    try { if (H.widgets && typeof H.widgets.weather === 'function') w = H.widgets.weather(); } catch (e) {}
    if (!w || w.temp == null) return null;
    return {
      kind: w.kind || 'sun', text: w.text || '晴', temp: w.temp,
      feels: null, hi: w.hi, lo: w.lo, hum: w.humid, wind: w.wind, windDir: w.windDir, rain: null
    };
  }

  /* ---------------- 渲染 ---------------- */
  let rootEl = null;
  let state = { loading: false, live: false, cur: null, hours: [], days: [], at: 0, err: '' };
  let fetchSeq = 0;

  function paint() {
    if (!rootEl) return;
    const city = cityInfo();
    const cur = state.cur || snapshotFromWidget() || buildSim().cur;
    const hours = state.hours && state.hours.length ? state.hours : buildSim().hours;
    const days = state.days && state.days.length ? state.days : buildSim().days;
    const live = !!state.live;
    const updated = state.at ? timeLabel(state.at) : '';
    const metaText = state.loading ? '正在更新…' : (live ? ('实时天气 · 更新 ' + updated) : '本地模拟 · 未联网');
    const srcText = live ? 'Open-Meteo' : '本地模拟';

    const hoursHtml = hours.slice(0, 12).map(function (h) {
      return '<div class="wxa-hour">' +
        '<span>' + esc(hourLabel(h.time)) + '</span>' +
        '<i>' + icon(h.kind) + '</i>' +
        '<b>' + (h.temp == null ? '--' : h.temp + '°') + '</b>' +
        (h.rain != null ? '<em>' + h.rain + '%</em>' : '') +
      '</div>';
    }).join('');

    const baseDay = days[0] && days[0].date;
    const daysHtml = days.slice(0, 7).map(function (d, i) {
      const lbl = dayLabel(d.date, baseDay);
      const date = String(d.date || '').slice(5).replace('-', '/');
      return '<div class="wxa-day">' +
        '<span class="wxa-day-k"><b>' + esc(lbl) + '</b><em>' + esc(date) + '</em></span>' +
        '<i>' + icon(d.kind) + '</i>' +
        '<span class="wxa-day-t"><b>' + esc(d.text) + '</b>' + (d.rain != null && d.rain > 0 ? '<em>降水 ' + d.rain + '%</em>' : '') + '</span>' +
        '<span class="wxa-day-temp"><em>' + (d.lo == null ? '--' : d.lo + '°') + '</em><b>' + (d.hi == null ? '--' : d.hi + '°') + '</b></span>' +
      '</div>';
    }).join('');

    rootEl.innerHTML = '<div class="wxa-app">' +
      H.hero('WEATHER · 天气', '天气', '和桌面天气小组件共用城市与 Open-Meteo 实时数据；断网时自动切回本地模拟。') +
      '<div class="wxa-now">' +
        '<div class="wxa-top">' +
          '<button type="button" class="wxa-city" data-wxa="city"><b>' + esc(city.name) + '</b><em>切换城市 ›</em></button>' +
          '<button type="button" class="wxa-refresh" data-wxa="refresh">' + (state.loading ? '更新中…' : '刷新') + '</button>' +
        '</div>' +
        '<div class="wxa-main">' +
          '<div class="wxa-main-l"><span class="wxa-kicker">' + metaText + '</span>' +
            '<span class="wxa-temp">' + (cur.temp == null ? '--' : cur.temp) + '<i>°</i></span>' +
            '<span class="wxa-cond">' + esc(cur.text || '—') + '</span>' +
            '<span class="wxa-range">最高 ' + (cur.hi == null ? '--' : cur.hi + '°') + ' · 最低 ' + (cur.lo == null ? '--' : cur.lo + '°') + '</span>' +
          '</div>' +
          '<div class="wxa-main-r">' + icon(cur.kind) + '<em>' + esc(srcText) + '</em></div>' +
        '</div>' +
        '<div class="wxa-metrics">' +
          '<div><span>体感</span><b>' + (cur.feels == null ? '--' : cur.feels + '°') + '</b></div>' +
          '<div><span>湿度</span><b>' + (cur.hum == null ? '--' : cur.hum + '%') + '</b></div>' +
          '<div><span>风</span><b>' + (cur.wind == null ? '--' : (cur.windDir ? cur.windDir + ' ' : '') + cur.wind + ' km/h') + '</b></div>' +
          '<div><span>降水</span><b>' + (cur.rain == null ? '--' : cur.rain + '%') + '</b></div>' +
        '</div>' +
      '</div>' +
      (state.err ? '<p class="wxa-err">' + esc(state.err) + '</p>' : '') +
      '<section class="wxa-sec"><h4><span>未来 12 小时</span><em>HOURLY</em></h4><div class="wxa-hours">' + hoursHtml + '</div></section>' +
      '<section class="wxa-sec"><h4><span>7 日预报</span><em>DAILY</em></h4><div class="wxa-days">' + daysHtml + '</div></section>' +
      '<p class="wxa-note">天气数据来自 Open-Meteo 公开接口，仅在打开或刷新时请求；城市与桌面天气小组件同步。</p>' +
    '</div>';
  }

  function kindWord(kind) {
    return { sun: '晴', partly: '少云', cloud: '多云', overcast: '阴', fog: '雾', rain: '雨', snow: '雪', thunder: '雷雨' }[kind] || '';
  }

  /* ---------------- 获取 7 日详情 ---------------- */
  async function fetchForecast() {
    const seq = ++fetchSeq;
    const city = cityInfo();
    state.loading = true;
    state.err = '';
    paint();
    try {
      const url = API + '?latitude=' + encodeURIComponent(city.lat) + '&longitude=' + encodeURIComponent(city.lon) +
        '&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,wind_direction_10m,precipitation' +
        '&hourly=temperature_2m,weather_code,precipitation_probability' +
        '&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max' +
        '&timezone=auto&forecast_days=7';
      const res = await fetch(url, { cache: 'no-store' });
      if (seq !== fetchSeq) return;
      if (!res.ok) throw new Error('http ' + res.status);
      const d = await res.json();
      if (seq !== fetchSeq) return;
      const c = d.current || {};
      const ci = codeInfo(Number(c.weather_code));
      const hourly = d.hourly || {};
      const times = Array.isArray(hourly.time) ? hourly.time : [];
      const curKey = c.time ? String(c.time).slice(0, 13) : '';
      let idx = times.findIndex(function (t) { return String(t).slice(0, 13) === curKey; });
      if (idx < 0 && c.time) {
        const cs = String(c.time);
        idx = times.findIndex(function (t) { return String(t) >= cs; });
      }
      if (idx < 0) idx = 0;
      const hours = [];
      for (let i = idx; i < Math.min(times.length, idx + 12); i++) {
        const hInfo = codeInfo(Number(hourly.weather_code && hourly.weather_code[i]));
        hours.push({
          time: times[i],
          temp: num(hourly.temperature_2m && hourly.temperature_2m[i]),
          kind: hInfo.kind, text: hInfo.text,
          rain: num(hourly.precipitation_probability && hourly.precipitation_probability[i])
        });
      }
      const daily = d.daily || {};
      const dDays = Array.isArray(daily.time) ? daily.time : [];
      const days = dDays.slice(0, 7).map(function (t, i) {
        const di = codeInfo(Number(daily.weather_code && daily.weather_code[i]));
        return {
          date: t, kind: di.kind, text: di.text,
          hi: num(daily.temperature_2m_max && daily.temperature_2m_max[i]),
          lo: num(daily.temperature_2m_min && daily.temperature_2m_min[i]),
          rain: num(daily.precipitation_probability_max && daily.precipitation_probability_max[i])
        };
      });
      state.live = true;
      state.at = Date.now();
      state.cur = {
        kind: ci.kind, text: ci.text,
        temp: num(c.temperature_2m), feels: num(c.apparent_temperature),
        hi: days[0] ? days[0].hi : null, lo: days[0] ? days[0].lo : null,
        hum: num(c.relative_humidity_2m), wind: num(c.wind_speed_10m),
        windDir: windDir(c.wind_direction_10m),
        rain: (days[0] && days[0].rain != null) ? days[0].rain : num(c.precipitation)
      };
      state.hours = hours;
      state.days = days;
    } catch (e) {
      if (seq !== fetchSeq) return;
      const sim = buildSim();
      state.live = false;
      state.at = sim.at;
      state.cur = sim.cur;
      state.hours = sim.hours;
      state.days = sim.days;
      state.err = '这次没连上天气服务，先显示本地模拟；稍后点「刷新」再试。';
    }
    if (seq !== fetchSeq) return;
    state.loading = false;
    paint();
  }

  function openCity() {
    if (H.widgets && typeof H.widgets.openWeatherSheet === 'function') {
      try { H.widgets.openWeatherSheet(); return; } catch (e) {}
    }
    try { if (H.toast) H.toast('城市选择暂时不可用，请稍后再试'); } catch (e) {}
  }

  function build(root) {
    root.innerHTML = '<div class="wxa-app"></div>';
    rootEl = root.querySelector('.wxa-app');
    state = { loading: false, live: false, cur: snapshotFromWidget(), hours: [], days: [], at: 0, err: '' };
    try {
      const c0 = cityInfo();
      window.__wxaCitySig = c0.name + '|' + c0.lat + '|' + c0.lon;
    } catch (e) {}
    paint();
    root.onclick = function (e) {
      const t = e.target.closest ? e.target.closest('[data-wxa]') : null;
      if (!t) return;
      const act = t.getAttribute('data-wxa');
      if (act === 'city') openCity();
      else if (act === 'refresh') {
        try { if (H.widgets && typeof H.widgets.weatherRefresh === 'function') H.widgets.weatherRefresh(); } catch (e) {}
        fetchForecast();
      }
    };
    fetchForecast();
  }

  function refreshFromCity() {
    if (H.current !== 'weather' || !H.panel || H.panel.hidden) return;
    if (!rootEl || !rootEl.isConnected) return;
    const city = cityInfo();
    /* 城市已换：先清掉旧城市的小时 / 日数据，再取新城市 */
    state.cur = snapshotFromWidget();
    state.hours = [];
    state.days = [];
    state.err = '';
    paint();
    fetchForecast();
  }

  /* 桌面小组件切换城市 / 更新完成后同步 */
  window.addEventListener('yanio:weather', function () {
    if (H.current !== 'weather' || !H.panel || H.panel.hidden) return;
    const city = cityInfo();
    const prev = window.__wxaCitySig || '';
    const sig = city.name + '|' + city.lat + '|' + city.lon;
    window.__wxaCitySig = sig;
    if (sig !== prev) refreshFromCity();
  });
  window.addEventListener('storage', function (e) {
    if (!e || e.key !== 'yanio.glass.home.v1') return;
    if (H.current !== 'weather' || !H.panel || H.panel.hidden) return;
    const city = cityInfo();
    const sig = city.name + '|' + city.lat + '|' + city.lon;
    if (sig !== (window.__wxaCitySig || '')) {
      window.__wxaCitySig = sig;
      refreshFromCity();
    }
  });
  window.addEventListener('yanio-state-write', function (e) {
    if (!e || !e.detail || e.detail.key !== 'yanio.glass.home.v1') return;
    if (H.current !== 'weather' || !H.panel || H.panel.hidden) return;
    const city = cityInfo();
    const sig = city.name + '|' + city.lat + '|' + city.lon;
    if (sig !== (window.__wxaCitySig || '')) {
      window.__wxaCitySig = sig;
      refreshFromCity();
    }
  });

  H.register('weather', { title: '天气', build: build });
})();
