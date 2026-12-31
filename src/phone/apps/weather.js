/* yanio · TA 的手机应用：天气（每天抽一次，隔天重抽） */
(function () {
  const Y = window.Y;
  const U = Y.util;
  const H = Y.phoneAppsShared;
  const esc = H.esc;

  const CONDITIONS = [
    { name: '晴', tone: '#b3ab9c', sky: ['#fbfaf6', '#efe9dd'], ic: 'sun' },
    { name: '多云', tone: '#a8a8a6', sky: ['#f6f6f4', '#e2e2e0'], ic: 'cloud' },
    { name: '阴', tone: '#949492', sky: ['#eeeeec', '#d8d8d6'], ic: 'overcast' },
    { name: '小雨', tone: '#8c9091', sky: ['#f0f1f1', '#d9ddde'], ic: 'rain' },
    { name: '雷阵雨', tone: '#8a8a90', sky: ['#eeedf0', '#d8d7dd'], ic: 'storm' },
    { name: '小雪', tone: '#a4a8aa', sky: ['#f8f9f9', '#e6e9ea'], ic: 'snow' },
    { name: '雾', tone: '#a6a6a4', sky: ['#f4f4f2', '#e0e0de'], ic: 'fog' }
  ];
  const PHRASES = [
    '今天适合把窗户开一条缝。',
    '风不大，可以走远一点。',
    '这种天气，适合待在家里。',
    '出门记得带把伞。',
    '很适合听一首慢歌。',
    '光线刚刚好。',
    '空气里有一点凉。',
    '如果出门，记得多穿一件。'
  ];

  function icon(name) {
    const open = '<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
    if (name === 'sun') {
      return open + '<circle cx="24" cy="24" r="8.4"/>' +
        '<path d="M24 5.5v5M24 37.5v5M5.5 24h5M37.5 24h5M10.8 10.8l3.6 3.6M33.6 33.6l3.6 3.6M37.2 10.8l-3.6 3.6M14.4 33.6l-3.6 3.6"/></svg>';
    }
    if (name === 'cloud') {
      return open + '<path d="M14 33h21a7.4 7.4 0 0 0 1-14.7A10.4 10.4 0 0 0 15.4 21 7.8 7.8 0 0 0 14 33z"/></svg>';
    }
    if (name === 'overcast') {
      return open + '<path d="M17 27h16.5a6 6 0 0 0 .8-11.9A8.5 8.5 0 0 0 18 17.6 6.3 6.3 0 0 0 17 27z"/>' +
        '<path d="M11 35.5h21.5a6.5 6.5 0 0 0 .9-13A9.2 9.2 0 0 0 15.8 24 6.8 6.8 0 0 0 11 35.5z"/></svg>';
    }
    if (name === 'rain') {
      return open + '<path d="M13 26.5h20.5a7 7 0 0 0 1-14A9.8 9.8 0 0 0 14.7 15 7.4 7.4 0 0 0 13 26.5z"/>' +
        '<path d="M16 32.5 14.4 38M24 32.5 22.4 38M32 32.5 30.4 38"/></svg>';
    }
    if (name === 'storm') {
      return open + '<path d="M13 26.5h20.5a7 7 0 0 0 1-14A9.8 9.8 0 0 0 14.7 15 7.4 7.4 0 0 0 13 26.5z"/>' +
        '<path d="M25 30.5 20.6 37h5l-1.4 6 6.4-8h-5z" fill="currentColor" stroke="none"/></svg>';
    }
    if (name === 'snow') {
      return open + '<path d="M13 26.5h20.5a7 7 0 0 0 1-14A9.8 9.8 0 0 0 14.7 15 7.4 7.4 0 0 0 13 26.5z"/>' +
        '<circle cx="17" cy="34" r="1.5" fill="currentColor" stroke="none"/><circle cx="24" cy="39" r="1.5" fill="currentColor" stroke="none"/><circle cx="31" cy="34" r="1.5" fill="currentColor" stroke="none"/></svg>';
    }
    return open + '<path d="M9 19h30M13 26h22M9 33h30M17 40h14"/></svg>';
  }

  function roll() {
    const c = CONDITIONS[Math.floor(Math.random() * CONDITIONS.length)];
    const temp = U.randInt(-8, 36);
    const low = temp - U.randInt(2, 8);
    const high = temp + U.randInt(1, 7);
    return {
      cond: c,
      temp,
      low,
      high,
      feels: temp + U.randInt(-3, 3),
      humidity: U.randInt(22, 96),
      wind: U.randInt(1, 7),
      phrase: PHRASES[Math.floor(Math.random() * PHRASES.length)]
    };
  }

  /* 按天抽取：存进 TA 的手机数据（yanio.phone.v1.<charId> 可选 weather 字段），
     同一天反复进出手机都是同一个天气，隔天才重抽。 */
  function persist(w) {
    try {
      const d = Y.phoneData.get();
      if (d) { d.weather = { day: U.todayKey(), w: w }; Y.phoneData.save(); }
    } catch (e) {}
  }
  function daily() {
    try {
      const d = Y.phoneData.get();
      const today = U.todayKey();
      if (d && d.weather && d.weather.day === today && d.weather.w) return d.weather.w;
      const w = roll();
      persist(w);
      return w;
    } catch (e) { return roll(); }
  }
  /* 手机桌面天气小组件与天气应用共用同一份每日天气 */
  Y.phoneWeather = daily;

  Y.phoneApps.register('weather', {
    render(ctx) {
      if (!ctx.w) ctx.w = daily();
      const w = ctx.w;
      const d = new Date();
      const body = '<div class="pw" style="--pw-tone:' + w.cond.tone + ';--pw-sky1:' + w.cond.sky[0] + ';--pw-sky2:' + w.cond.sky[1] + '">' +
        '<div class="pw-head"><span>这里</span><span>' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日 · 周' + '日一二三四五六'[d.getDay()] + '</span></div>' +
        '<div class="pw-hero">' +
        '<div class="pw-temp"><b>' + w.temp + '</b><i>°</i></div>' +
        '<div class="pw-cond"><b>' + esc(w.cond.name) + '</b><span>最高 ' + w.high + '° · 最低 ' + w.low + '°</span></div>' +
        '<div class="pw-ic">' + icon(w.cond.ic) + '</div>' +
        '</div>' +
        '<p class="pw-phrase">' + esc(w.phrase) + '</p>' +
        '<div class="pw-grid">' +
        '<div><span>体感</span><b>' + w.feels + '°</b></div>' +
        '<div><span>湿度</span><b>' + w.humidity + '%</b></div>' +
        '<div><span>风</span><b>' + w.wind + ' 级</b></div>' +
        '</div>' +
        '<button class="pw-roll" type="button" data-wroll>换一个天气</button>' +
        '<p class="app-note">TA 手机里的天气每天抽一次，和真实天气无关。</p>' +
        '</div>';
      return { title: '天气', sub: '每天一换', body };
    },

    bind(ctx, root, rerender) {
      const b = root.querySelector('[data-wroll]');
      if (b) b.addEventListener('click', () => {
        ctx.w = roll();
        persist(ctx.w);
        rerender();
      });
    }
  });
})();
