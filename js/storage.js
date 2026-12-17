// 공부파워!! 공용 저장소 (localStorage)
// 다른 화면(타이머, 통계)도 이 파일을 불러서 같은 데이터를 씁니다.
//   studypower.sessions : [{id, subject, date:"YYYY-MM-DD", start:ISO, end:ISO, minutes}]
//   studypower.subjects : ["국어", "수학", ...]
//   studypower.todos    : {"YYYY-MM-DD": [{id, text, done, subject}]}
(function () {
  var KEYS = {
    sessions: "studypower.sessions",
    subjects: "studypower.subjects",
    todos: "studypower.todos"
  };
  var DEFAULT_SUBJECTS = ["국어", "수학", "영어", "과학", "사회"];

  function read(key, fallback) {
    try {
      var raw = localStorage.getItem(key);
      return raw ? JSON.parse(raw) : fallback;
    } catch (e) {
      return fallback;
    }
  }
  function write(key, value) {
    localStorage.setItem(key, JSON.stringify(value));
    window.dispatchEvent(new CustomEvent("studystore:change", { detail: { key: key } }));
  }
  function newId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function toDateKey(d) {
    d = d ? new Date(d) : new Date();
    return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
  }

  var StudyStore = {
    KEYS: KEYS,
    toDateKey: toDateKey,
    today: function () { return toDateKey(); },

    // ---- 과목 ----
    getSubjects: function () {
      var list = read(KEYS.subjects, null);
      return Array.isArray(list) && list.length ? list : DEFAULT_SUBJECTS.slice();
    },
    addSubject: function (name) {
      name = (name || "").trim();
      if (!name) return false;
      var list = this.getSubjects();
      if (list.indexOf(name) !== -1) return false;
      list.push(name);
      write(KEYS.subjects, list);
      return true;
    },
    removeSubject: function (name) {
      write(KEYS.subjects, this.getSubjects().filter(function (s) { return s !== name; }));
    },

    // ---- 공부 기록 ----
    getSessions: function () {
      var list = read(KEYS.sessions, []);
      return Array.isArray(list) ? list : [];
    },
    // {subject, start, end} 또는 {subject, minutes, date}
    addSession: function (s) {
      var end = s.end ? new Date(s.end) : new Date();
      var minutes = typeof s.minutes === "number" ? s.minutes : null;
      var start = s.start ? new Date(s.start) : null;
      if (minutes === null && start) minutes = (end - start) / 60000;
      if (!start) start = new Date(end.getTime() - (minutes || 0) * 60000);
      minutes = Math.round((minutes || 0) * 10) / 10;
      if (minutes <= 0) return null;
      var session = {
        id: newId(),
        subject: s.subject || "기타",
        date: s.date || toDateKey(end), // 끝난 시각 기준 날짜
        start: start.toISOString(),
        end: end.toISOString(),
        minutes: minutes
      };
      var list = this.getSessions();
      list.push(session);
      write(KEYS.sessions, list);
      return session;
    },
    removeSession: function (id) {
      write(KEYS.sessions, this.getSessions().filter(function (s) { return s.id !== id; }));
    },
    getSessionsByDate: function (date) {
      date = date || toDateKey();
      return this.getSessions().filter(function (s) { return s.date === date; });
    },
    // {과목: 분} 합계
    totalsBySubject: function (date) {
      var totals = {};
      this.getSessionsByDate(date).forEach(function (s) {
        totals[s.subject] = (totals[s.subject] || 0) + s.minutes;
      });
      return totals;
    },

    // ---- 할 일 ----
    getTodos: function (date) {
      var all = read(KEYS.todos, {});
      return (all && all[date || toDateKey()]) || [];
    },
    saveTodos: function (date, list) {
      var all = read(KEYS.todos, {}) || {};
      all[date || toDateKey()] = list;
      write(KEYS.todos, all);
    },
    addTodo: function (date, text, subject) {
      text = (text || "").trim();
      if (!text) return null;
      var list = this.getTodos(date);
      var todo = { id: newId(), text: text, done: false, subject: subject || "" };
      list.push(todo);
      this.saveTodos(date, list);
      return todo;
    }
  };

  window.StudyStore = StudyStore;

  // 어느 화면이든 <select id="subject-select">가 있으면 과목 목록을 채우고
  // 마지막으로 고른 과목을 기억합니다. (타이머 화면이 별도 코드 없이 쓰도록)
  var LAST_KEY = "studypower.lastSubject";
  function fillSubjectSelect() {
    var sel = document.getElementById("subject-select");
    if (!sel) return;
    var prev = sel.value || localStorage.getItem(LAST_KEY) || "";
    var subjects = StudyStore.getSubjects();
    sel.innerHTML = "";
    subjects.forEach(function (s) { sel.appendChild(new Option(s, s)); });
    if (subjects.indexOf(prev) !== -1) sel.value = prev;
    sel.hidden = false;
    if (!sel.dataset.studyBound) {
      sel.dataset.studyBound = "1";
      sel.addEventListener("change", function () { localStorage.setItem(LAST_KEY, sel.value); });
    }
  }
  StudyStore.fillSubjectSelect = fillSubjectSelect;
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", fillSubjectSelect);
  else fillSubjectSelect();
  window.addEventListener("studystore:change", function (e) {
    if (e.detail && e.detail.key === KEYS.subjects) fillSubjectSelect();
  });
  window.addEventListener("storage", function (e) {
    if (e.key === KEYS.subjects) fillSubjectSelect();
  });
})();
