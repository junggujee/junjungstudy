// 오늘 공부 화면: 할 일 체크리스트 + 과목별 공부 시간
(function () {
  var S = window.StudyStore;
  var $ = function (id) { return document.getElementById(id); };
  var today = S.today();
  var SW_KEY = "studypower.stopwatch"; // 새로고침해도 이어지도록 진행 중인 스톱워치 저장

  function fmtMin(m) {
    m = Math.round(m);
    var h = Math.floor(m / 60), r = m % 60;
    return h ? h + "시간 " + (r ? r + "분" : "") : r + "분";
  }
  function fmtClock(ms) {
    var t = Math.floor(ms / 1000);
    var p = function (n) { return (n < 10 ? "0" : "") + n; };
    return p(Math.floor(t / 3600)) + ":" + p(Math.floor(t / 60) % 60) + ":" + p(t % 60);
  }
  function fmtTime(iso) {
    var d = new Date(iso);
    return d.getHours() + ":" + ("0" + d.getMinutes()).slice(-2);
  }

  // ---------- 과목 드롭다운 ----------
  function fillSubjects() {
    S.fillSubjectSelect();
    var subjects = S.getSubjects();
    ["manual-subject", "todo-subject"].forEach(function (id) {
      var sel = $(id);
      if (!sel) return;
      var prev = sel.value;
      sel.innerHTML = "";
      if (id === "todo-subject") sel.appendChild(new Option("과목 없음", ""));
      subjects.forEach(function (s) { sel.appendChild(new Option(s, s)); });
      if (prev && (subjects.indexOf(prev) !== -1 || prev === "")) sel.value = prev;
    });
  }

  // ---------- 할 일 ----------
  function renderTodos() {
    var list = S.getTodos(today);
    var ul = $("todo-list");
    ul.innerHTML = "";
    list.forEach(function (t) {
      var li = document.createElement("li");
      if (t.done) li.className = "done";
      var cb = document.createElement("input");
      cb.type = "checkbox";
      cb.checked = t.done;
      cb.addEventListener("change", function () {
        var l = S.getTodos(today);
        l.forEach(function (x) { if (x.id === t.id) x.done = cb.checked; });
        S.saveTodos(today, l);
      });
      var label = document.createElement("span");
      label.className = "text";
      label.textContent = t.text;
      li.appendChild(cb);
      if (t.subject) {
        var tag = document.createElement("span");
        tag.className = "tag";
        tag.textContent = t.subject;
        li.appendChild(tag);
      }
      li.appendChild(label);
      var del = document.createElement("button");
      del.type = "button";
      del.className = "icon";
      del.title = "삭제";
      del.textContent = "✕";
      del.addEventListener("click", function () {
        S.saveTodos(today, S.getTodos(today).filter(function (x) { return x.id !== t.id; }));
      });
      li.appendChild(del);
      ul.appendChild(li);
    });
    var done = list.filter(function (t) { return t.done; }).length;
    $("todo-progress").textContent = done + "/" + list.length;
    $("todo-bar").style.width = list.length ? (done / list.length * 100) + "%" : "0";
    $("todo-empty").hidden = list.length > 0;

    var y = new Date(); y.setDate(y.getDate() - 1);
    var leftover = S.getTodos(S.toDateKey(y)).filter(function (t) { return !t.done; });
    $("todo-carry").hidden = leftover.length === 0;
  }

  $("todo-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (S.addTodo(today, $("todo-input").value, $("todo-subject").value)) $("todo-input").value = "";
    $("todo-input").focus();
  });

  $("todo-carry").addEventListener("click", function () {
    var y = new Date(); y.setDate(y.getDate() - 1);
    var yKey = S.toDateKey(y);
    var yList = S.getTodos(yKey);
    var list = S.getTodos(today);
    yList.filter(function (t) { return !t.done; }).forEach(function (t) {
      var exists = list.some(function (x) { return x.text === t.text; });
      if (!exists) list.push({ id: t.id + "c", text: t.text, done: false, subject: t.subject || "" });
    });
    S.saveTodos(today, list);
    // 가져온 일은 어제 목록에서 빼서 버튼이 다시 안 뜨게 함
    S.saveTodos(yKey, yList.filter(function (t) { return t.done; }));
  });

  // ---------- 공부 시간 ----------
  function renderLog() {
    var totals = S.totalsBySubject(today);
    var names = Object.keys(totals).sort(function (a, b) { return totals[b] - totals[a]; });
    var sum = names.reduce(function (acc, n) { return acc + totals[n]; }, 0);
    var max = names.length ? totals[names[0]] : 0;
    var ul = $("subject-totals");
    ul.innerHTML = "";
    names.forEach(function (n) {
      var li = document.createElement("li");
      li.innerHTML = '<span class="name"></span><span class="track"><span class="fill"></span></span><span class="min"></span>';
      li.querySelector(".name").textContent = n;
      li.querySelector(".fill").style.width = (totals[n] / max * 100) + "%";
      li.querySelector(".min").textContent = fmtMin(totals[n]);
      ul.appendChild(li);
    });
    $("log-total").textContent = "총 " + fmtMin(sum);
    $("log-empty").hidden = names.length > 0;

    var sl = $("session-list");
    sl.innerHTML = "";
    S.getSessionsByDate(today).slice().reverse().forEach(function (s) {
      var li = document.createElement("li");
      li.textContent = fmtTime(s.start) + "–" + fmtTime(s.end) + "  " + s.subject + "  " + fmtMin(s.minutes);
      var del = document.createElement("button");
      del.type = "button";
      del.className = "icon";
      del.title = "기록 삭제";
      del.textContent = "✕";
      del.addEventListener("click", function () {
        if (confirm("이 기록을 지울까요?")) S.removeSession(s.id);
      });
      li.appendChild(del);
      sl.appendChild(li);
    });
  }

  $("manual-form").addEventListener("submit", function (e) {
    e.preventDefault();
    var m = parseFloat($("manual-minutes").value);
    if (!(m > 0)) return;
    S.addSession({ subject: $("manual-subject").value, minutes: m });
    $("manual-minutes").value = "";
  });

  $("subject-form").addEventListener("submit", function (e) {
    e.preventDefault();
    if (S.addSubject($("subject-input").value)) $("subject-input").value = "";
  });

  // ---------- 스톱워치 (타이머 없이도 기록할 수 있게) ----------
  var swTick = null;
  function swState() {
    try { return JSON.parse(localStorage.getItem(SW_KEY)); } catch (e) { return null; }
  }
  function swRender() {
    var st = swState();
    $("sw-toggle").textContent = st ? "멈추고 기록" : "시작";
    $("sw-toggle").classList.toggle("running", !!st);
    $("subject-select").disabled = !!st;
    if (st) $("subject-select").value = st.subject;
    $("sw-time").textContent = fmtClock(st ? Date.now() - st.start : 0);
  }
  function swLoop() {
    clearInterval(swTick);
    if (swState()) swTick = setInterval(swRender, 1000);
    swRender();
  }
  $("sw-toggle").addEventListener("click", function () {
    var st = swState();
    if (!st) {
      localStorage.setItem(SW_KEY, JSON.stringify({ subject: $("subject-select").value, start: Date.now() }));
    } else {
      localStorage.removeItem(SW_KEY);
      var saved = S.addSession({ subject: st.subject, start: st.start, end: Date.now() });
      if (!saved) alert("1분도 안 돼서 기록하지 않았어요.");
    }
    swLoop();
  });

  // ---------- 시작 ----------
  function renderAll() {
    fillSubjects();
    renderTodos();
    renderLog();
  }
  window.addEventListener("studystore:change", renderAll);
  window.addEventListener("storage", function () { renderAll(); swLoop(); }); // 다른 탭(타이머)에서 바뀐 경우

  var d = new Date();
  $("date-line").textContent = (d.getMonth() + 1) + "월 " + d.getDate() + "일 " + "일월화수목금토"[d.getDay()] + "요일";
  renderAll();
  swLoop();
})();
