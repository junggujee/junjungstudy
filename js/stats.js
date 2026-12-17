/* 주간 공부 통계 (stats.html)
 * 데이터: localStorage "studypower.sessions" = [{id, subject, date:"YYYY-MM-DD", start, end, minutes}]
 *        localStorage "studypower.subjects" = ["국어", "수학", ...]  (과목 색 순서)
 * js/storage.js 의 StudyStore 가 있으면 그것을 우선 사용한다.
 */
(function () {
  'use strict';

  var SESSIONS_KEY = 'studypower.sessions';
  var SUBJECTS_KEY = 'studypower.subjects';
  var DAY_NAMES = ['월', '화', '수', '목', '금', '토', '일']; // 주의 시작은 월요일
  var MAX_SLOTS = 8; // 색 8개를 넘는 과목은 "기타"로 묶는다
  var SVG_NS = 'http://www.w3.org/2000/svg';

  var weekOffset = 0; // 0 = 이번 주, -1 = 지난주 ...
  var tooltip = document.getElementById('tooltip');

  // ---------- 데이터 ----------
  function readJSON(key, fallback) {
    try { var v = JSON.parse(localStorage.getItem(key)); return v == null ? fallback : v; }
    catch (e) { return fallback; }
  }

  function getSessions() {
    var list;
    if (window.StudyStore && typeof window.StudyStore.getSessions === 'function') list = window.StudyStore.getSessions();
    else list = readJSON(SESSIONS_KEY, []);
    return Array.isArray(list) ? list.map(normalize).filter(Boolean) : [];
  }

  function getSubjectOrder() {
    var s;
    if (window.StudyStore && typeof window.StudyStore.getSubjects === 'function') s = window.StudyStore.getSubjects();
    else s = readJSON(SUBJECTS_KEY, []);
    return Array.isArray(s) ? s.map(function (x) { return typeof x === 'string' ? x : (x && x.name); }).filter(Boolean) : [];
  }

  function normalize(s) {
    if (!s) return null;
    var subject = (s.subject || '').toString().trim() || '미분류';
    var minutes = Number(s.minutes);
    if (!(minutes > 0) && s.start && s.end) minutes = (new Date(s.end) - new Date(s.start)) / 60000;
    if (!(minutes > 0)) return null;
    var date = s.date || (s.start ? ymd(new Date(s.start)) : null);
    if (!date) return null;
    return { subject: subject, date: date, minutes: minutes };
  }

  // ---------- 날짜 ----------
  function pad(n) { return (n < 10 ? '0' : '') + n; }
  function ymd(d) { return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()); }
  function weekStart(offset) {
    var d = new Date(); d.setHours(0, 0, 0, 0);
    var dow = (d.getDay() + 6) % 7; // 월=0
    d.setDate(d.getDate() - dow + offset * 7);
    return d;
  }
  function weekDates(offset) {
    var start = weekStart(offset), out = [];
    for (var i = 0; i < 7; i++) { var d = new Date(start); d.setDate(start.getDate() + i); out.push(d); }
    return out;
  }

  // ---------- 형식 ----------
  function fmt(min) {
    min = Math.round(min);
    var h = Math.floor(min / 60), m = min % 60;
    if (h && m) return h + '시간 ' + m + '분';
    if (h) return h + '시간';
    return m + '분';
  }
  function fmtShort(min) { // 막대 위 라벨용
    min = Math.round(min);
    if (min >= 60) return (Math.round(min / 6) / 10) + 'h';
    return min + 'm';
  }

  // ---------- 집계 ----------
  function aggregate(offset, sessions, subjectOrder) {
    var dates = weekDates(offset).map(ymd);
    var idx = {}; dates.forEach(function (d, i) { idx[d] = i; });
    var bySubject = {}, byDay = dates.map(function () { return {}; });
    sessions.forEach(function (s) {
      var i = idx[s.date]; if (i === undefined) return;
      byDay[i][s.subject] = (byDay[i][s.subject] || 0) + s.minutes;
      bySubject[s.subject] = (bySubject[s.subject] || 0) + s.minutes;
    });
    return { dates: dates, byDay: byDay, bySubject: bySubject };
  }

  // 과목 → 색 슬롯. 색은 과목(엔티티)을 따르고 순위를 따르지 않는다:
  // 등록된 과목 순서 → 그 외 과목은 전체 기록에서 처음 나온 순서.
  function colorMap(subjectOrder, allSessions) {
    var order = subjectOrder.slice();
    allSessions.forEach(function (s) { if (order.indexOf(s.subject) < 0) order.push(s.subject); });
    var map = {};
    order.forEach(function (name, i) { map[name] = i < MAX_SLOTS ? 'var(--series-' + (i + 1) + ')' : null; });
    return map;
  }

  // ---------- SVG 도우미 ----------
  function el(name, attrs, parent) {
    var e = document.createElementNS(SVG_NS, name);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  // 위쪽 모서리만 둥근 막대 경로 (아래는 기준선에 붙음)
  function topRoundedRect(x, y, w, h, r) {
    r = Math.min(r, w / 2, h);
    return 'M' + x + ',' + (y + h) + 'V' + (y + r) + 'Q' + x + ',' + y + ' ' + (x + r) + ',' + y +
      'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) + 'V' + (y + h) + 'Z';
  }
  function rightRoundedRect(x, y, w, h, r) {
    r = Math.min(r, h / 2, w);
    return 'M' + x + ',' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ',' + y + ' ' + (x + w) + ',' + (y + r) +
      'V' + (y + h - r) + 'Q' + (x + w) + ',' + (y + h) + ' ' + (x + w - r) + ',' + (y + h) + 'H' + x + 'Z';
  }
  function niceMax(v) {
    if (v <= 0) return 60;
    var steps = [30, 60, 120, 180, 240, 300, 360, 480, 600, 720, 900, 1200];
    for (var i = 0; i < steps.length; i++) if (v <= steps[i]) return steps[i];
    return Math.ceil(v / 300) * 300;
  }

  // ---------- 툴팁 ----------
  function showTip(evt, title, rows) {
    var html = '<div class="tt-title">' + esc(title) + '</div>';
    rows.forEach(function (r) {
      html += '<div class="tt-row"><span>' + (r.color ? '<i style="background:' + r.color + '"></i>' : '') + esc(r.label) +
        '</span><span>' + esc(r.value) + '</span></div>';
    });
    tooltip.innerHTML = html;
    tooltip.hidden = false;
    moveTip(evt);
  }
  function moveTip(evt) {
    var x = evt.clientX + 14, y = evt.clientY + 14;
    var r = tooltip.getBoundingClientRect();
    if (x + r.width > window.innerWidth - 8) x = evt.clientX - r.width - 14;
    if (y + r.height > window.innerHeight - 8) y = evt.clientY - r.height - 14;
    tooltip.style.left = x + 'px'; tooltip.style.top = y + 'px';
  }
  function hideTip() { tooltip.hidden = true; }
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  // ---------- 차트: 요일별 누적 막대 ----------
  function drawWeekday(container, agg, subjects, colorOf) {
    container.innerHTML = '';
    var W = 640, H = 280, m = { t: 24, r: 8, b: 40, l: 48 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var totals = agg.byDay.map(function (d) { return Object.keys(d).reduce(function (a, k) { return a + d[k]; }, 0); });
    var max = niceMax(Math.max.apply(null, totals));
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': '요일별 공부 시간 누적 막대 그래프' }, container);
    var y = function (v) { return m.t + ih - (v / max) * ih; };

    // 눈금 (시간 단위)
    var tick = max <= 60 ? 15 : max <= 180 ? 30 : max <= 360 ? 60 : 120;
    for (var v = 0; v <= max; v += tick) {
      el('line', { x1: m.l, x2: W - m.r, y1: y(v), y2: y(v), 'class': v === 0 ? 'base' : 'grid' }, svg);
      var t = el('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, svg);
      t.textContent = v === 0 ? '0' : max <= 60 ? v + '분' : (v / 60) + '시간';
    }

    var band = iw / 7, bw = Math.min(44, band * 0.56);
    var todayStr = ymd(new Date());
    agg.dates.forEach(function (date, i) {
      var cx = m.l + band * i + band / 2;
      var g = el('g', { 'class': 'col' }, svg);
      var acc = 0, segs = subjects.filter(function (s) { return agg.byDay[i][s]; });
      segs.forEach(function (s, j) {
        var val = agg.byDay[i][s];
        var y0 = y(acc), y1 = y(acc + val);
        var top = j === segs.length - 1;
        var gap = j > 0 ? 2 : 0; // 세그먼트 사이 2px 간격
        var h = Math.max(0, y0 - y1 - gap);
        if (top) el('path', { d: topRoundedRect(cx - bw / 2, y1, bw, h, 4), fill: colorOf(s), 'class': 'seg' }, g);
        else el('rect', { x: cx - bw / 2, y: y1, width: bw, height: h, fill: colorOf(s), 'class': 'seg' }, g);
        acc += val;
      });
      if (totals[i] > 0) {
        var vt = el('text', { x: cx, y: y(totals[i]) - 6, 'text-anchor': 'middle', 'class': 'val' }, svg);
        vt.textContent = fmtShort(totals[i]);
      }
      var d = new Date(date + 'T00:00:00');
      var lab = el('text', { x: cx, y: H - m.b + 18, 'text-anchor': 'middle', 'class': date === todayStr ? 'today' : '' }, svg);
      lab.textContent = DAY_NAMES[i];
      var sub = el('text', { x: cx, y: H - m.b + 33, 'text-anchor': 'middle' }, svg);
      sub.textContent = (d.getMonth() + 1) + '/' + d.getDate();

      // 막대보다 넓은 히트 영역
      var hit = el('rect', { x: m.l + band * i, y: m.t, width: band, height: ih, 'class': 'hit' }, svg);
      var rows = segs.slice().reverse().map(function (s) { return { label: s, value: fmt(agg.byDay[i][s]), color: colorOf(s) }; });
      rows.push({ label: '합계', value: fmt(totals[i]) });
      var title = DAY_NAMES[i] + '요일 ' + (d.getMonth() + 1) + '/' + d.getDate();
      hit.addEventListener('mousemove', function (e) { showTip(e, title, totals[i] ? rows : [{ label: '기록 없음', value: '' }]); });
      hit.addEventListener('mouseleave', hideTip);
    });
  }

  // ---------- 차트: 과목별 가로 막대 ----------
  function drawSubjects(container, agg, subjects, colorOf) {
    container.innerHTML = '';
    var items = subjects.map(function (s) { return { s: s, v: agg.bySubject[s] || 0 }; })
      .filter(function (o) { return o.v > 0; })
      .sort(function (a, b) { return b.v - a.v; });
    var total = items.reduce(function (a, o) { return a + o.v; }, 0);
    var rowH = 32, W = 640, m = { t: 4, r: 110, b: 4, l: 80 };
    var H = m.t + m.b + items.length * rowH;
    var svg = el('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': '과목별 공부 시간 가로 막대 그래프' }, container);
    var max = items.length ? items[0].v : 1, iw = W - m.l - m.r;
    el('line', { x1: m.l, x2: m.l, y1: m.t, y2: H - m.b, 'class': 'base' }, svg);
    items.forEach(function (o, i) {
      var yy = m.t + i * rowH, bh = 16, by = yy + (rowH - bh) / 2;
      var w = Math.max(2, (o.v / max) * iw);
      var name = el('text', { x: m.l - 10, y: yy + rowH / 2 + 4, 'text-anchor': 'end' }, svg);
      name.textContent = o.s.length > 7 ? o.s.slice(0, 6) + '…' : o.s;
      el('path', { d: rightRoundedRect(m.l, by, w, bh, 4), fill: colorOf(o.s) }, svg);
      var val = el('text', { x: m.l + w + 8, y: yy + rowH / 2 + 4, 'class': 'val' }, svg);
      val.textContent = fmt(o.v) + ' · ' + Math.round(o.v / total * 100) + '%';
      var hit = el('rect', { x: 0, y: yy, width: W, height: rowH, 'class': 'hit' }, svg);
      hit.addEventListener('mousemove', function (e) {
        showTip(e, o.s, [{ label: '이번 주', value: fmt(o.v), color: colorOf(o.s) }, { label: '비율', value: Math.round(o.v / total * 100) + '%' }]);
      });
      hit.addEventListener('mouseleave', hideTip);
    });
  }

  // ---------- 표 ----------
  function drawTable(wrap, agg, subjects) {
    var html = '<table><thead><tr><th>과목</th>';
    DAY_NAMES.forEach(function (d) { html += '<th>' + d + '</th>'; });
    html += '<th>합계</th></tr></thead><tbody>';
    subjects.forEach(function (s) {
      if (!agg.bySubject[s]) return;
      html += '<tr><td>' + esc(s) + '</td>';
      agg.byDay.forEach(function (d) { html += '<td>' + (d[s] ? Math.round(d[s]) + '분' : '') + '</td>'; });
      html += '<td>' + fmt(agg.bySubject[s]) + '</td></tr>';
    });
    var dayTotals = agg.byDay.map(function (d) { return Object.keys(d).reduce(function (a, k) { return a + d[k]; }, 0); });
    html += '<tr><th>합계</th>';
    dayTotals.forEach(function (t) { html += '<th>' + (t ? fmt(t) : '') + '</th>'; });
    html += '<th>' + fmt(dayTotals.reduce(function (a, b) { return a + b; }, 0)) + '</th></tr></tbody></table>';
    wrap.innerHTML = html;
  }

  // ---------- 렌더 ----------
  function render() {
    var all = getSessions();
    var order = getSubjectOrder();
    var slots = colorMap(order, all);

    // 8개 넘는 과목은 "기타"로 묶기
    var folded = all.map(function (s) { return slots[s.subject] ? s : { subject: '기타', date: s.date, minutes: s.minutes }; });
    var colorOf = function (name) { return slots[name] || 'var(--series-other)'; };

    var agg = aggregate(weekOffset, folded);
    var prev = aggregate(weekOffset - 1, folded);
    var subjects = Object.keys(slots).filter(function (k) { return slots[k]; });
    if (folded.some(function (s) { return s.subject === '기타'; })) subjects.push('기타');

    // 주 라벨
    var ds = weekDates(weekOffset), a = ds[0], b = ds[6];
    document.getElementById('weekLabel').textContent =
      (weekOffset === 0 ? '이번 주 · ' : weekOffset === -1 ? '지난주 · ' : '') +
      (a.getMonth() + 1) + '/' + a.getDate() + ' ~ ' + (b.getMonth() + 1) + '/' + b.getDate();
    document.getElementById('nextWeek').disabled = weekOffset >= 0;
    document.getElementById('thisWeek').disabled = weekOffset === 0;

    // 요약 타일
    var total = sumObj(agg.bySubject), prevTotal = sumObj(prev.bySubject);
    var studyDays = agg.byDay.filter(function (d) { return sumObj(d) > 0; }).length;
    document.getElementById('kpiTotal').textContent = fmt(total);
    var delta = total - prevTotal;
    document.getElementById('kpiDelta').textContent = prevTotal || total
      ? '지난주보다 ' + (delta >= 0 ? '▲ ' : '▼ ') + fmt(Math.abs(delta)) + (delta >= 0 ? ' 더' : ' 덜')
      : '';
    document.getElementById('kpiAvg').textContent = studyDays ? fmt(total / studyDays) : '-';
    var top = Object.keys(agg.bySubject).sort(function (x, y) { return agg.bySubject[y] - agg.bySubject[x]; })[0];
    document.getElementById('kpiTop').textContent = top || '-';
    document.getElementById('kpiTopSub').textContent = top ? fmt(agg.bySubject[top]) : '';
    document.getElementById('kpiDays').textContent = studyDays + '일';

    // 범례 (이번 주에 나온 과목만, 고정 색)
    var shown = subjects.filter(function (s) { return agg.bySubject[s]; });
    document.getElementById('legend').innerHTML = shown.length > 1 ? shown.map(function (s) {
      return '<span><i style="background:' + colorOf(s) + '"></i>' + esc(s) + '</span>';
    }).join('') : '';

    var empty = total === 0;
    document.getElementById('empty').hidden = !empty;
    document.getElementById('subjectCard').hidden = empty;
    document.getElementById('weekdayCard').hidden = empty;
    drawWeekday(document.getElementById('weekdayChart'), agg, shown, colorOf);
    drawSubjects(document.getElementById('subjectChart'), agg, shown, colorOf);
    drawTable(document.getElementById('tableWrap'), agg, shown);

    document.getElementById('sourceNote').textContent =
      '기록 ' + all.length + '개를 읽었어요 (' + (window.StudyStore ? 'StudyStore' : 'localStorage "' + SESSIONS_KEY + '"') + ').';
  }

  function sumObj(o) { return Object.keys(o).reduce(function (a, k) { return a + o[k]; }, 0); }

  // ---------- 예시 데이터 ----------
  function loadSample() {
    var subjects = ['국어', '수학', '영어', '과학', '사회'];
    var sessions = readJSON(SESSIONS_KEY, []);
    for (var w = -1; w <= 0; w++) {
      weekDates(w).forEach(function (d) {
        if (d > new Date()) return;
        var n = 1 + Math.floor(Math.random() * 3);
        for (var k = 0; k < n; k++) {
          var subj = subjects[Math.floor(Math.random() * subjects.length)];
          var min = 25 * (1 + Math.floor(Math.random() * 3));
          var start = new Date(d); start.setHours(16 + k * 2, 0, 0, 0);
          var end = new Date(start.getTime() + min * 60000);
          sessions.push({ id: 'sample-' + start.getTime() + '-' + k, subject: subj, date: ymd(d),
            start: start.toISOString(), end: end.toISOString(), minutes: min, sample: true });
        }
      });
    }
    localStorage.setItem(SESSIONS_KEY, JSON.stringify(sessions));
    if (!readJSON(SUBJECTS_KEY, []).length) localStorage.setItem(SUBJECTS_KEY, JSON.stringify(subjects));
    render();
  }

  // ---------- 이벤트 ----------
  document.getElementById('prevWeek').addEventListener('click', function () { weekOffset--; render(); });
  document.getElementById('nextWeek').addEventListener('click', function () { if (weekOffset < 0) { weekOffset++; render(); } });
  document.getElementById('thisWeek').addEventListener('click', function () { weekOffset = 0; render(); });
  document.getElementById('loadSample').addEventListener('click', loadSample);
  window.addEventListener('storage', function (e) { if (e.key === SESSIONS_KEY || e.key === SUBJECTS_KEY) render(); });
  document.addEventListener('visibilitychange', function () { if (!document.hidden) render(); });

  render();
})();
