// 뽀모도로 타이머: 공부 25분 → 쉬는 시간 5분 → 반복
const DURATIONS = { study: 25 * 60, break: 5 * 60 };
const LABELS = { study: "집중!", break: "쉬는 중~" };
const RING_LENGTH = 2 * Math.PI * 90;

const els = {
  time: document.getElementById("time"),
  label: document.getElementById("mode-label"),
  start: document.getElementById("start"),
  reset: document.getElementById("reset"),
  skip: document.getElementById("skip"),
  count: document.getElementById("count"),
  dots: document.getElementById("dots"),
  sound: document.getElementById("sound"),
  ring: document.querySelector(".ring-fg"),
  tabs: document.querySelectorAll(".tab"),
};

let mode = "study";
let remaining = DURATIONS.study; // 남은 초
let endAt = null;                // 실행 중일 때 끝나는 시각(ms)
let tickId = null;

// 오늘 완료 횟수는 브라우저에 저장 (날짜가 바뀌면 0부터)
const todayKey = () => "studypower.pomodoroCount." + new Date().toLocaleDateString("sv");
let count = Number(localStorage.getItem(todayKey())) || 0;

function format(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
}

function render() {
  const text = format(remaining);
  els.time.textContent = text;
  els.label.textContent = LABELS[mode];
  document.body.className = "mode-" + mode;
  document.title = (endAt ? text + " · " : "") + (mode === "study" ? "공부 시간" : "쉬는 시간") + " | 공부파워!!";
  els.start.textContent = endAt ? "일시정지" : (remaining < DURATIONS[mode] ? "계속" : "시작");
  els.tabs.forEach(t => t.classList.toggle("active", t.dataset.mode === mode));
  const progress = 1 - remaining / DURATIONS[mode];
  els.ring.style.strokeDashoffset = String(RING_LENGTH * progress);
  els.count.textContent = count;
  els.dots.innerHTML = "";
  for (let i = 0; i < count; i++) {
    const d = document.createElement("span");
    d.className = "dot";
    els.dots.appendChild(d);
  }
}

function tick() {
  remaining = Math.max(0, Math.round((endAt - Date.now()) / 1000));
  if (remaining === 0) {
    finish();
  } else {
    render();
  }
}

function start() {
  endAt = Date.now() + remaining * 1000;
  tickId = setInterval(tick, 250);
  render();
}

function pause() {
  clearInterval(tickId);
  tickId = null;
  endAt = null;
  render();
}

function setMode(next) {
  pause();
  mode = next;
  remaining = DURATIONS[mode];
  render();
}

function finish() {
  if (mode === "study") {
    count += 1;
    saveSession();
    localStorage.setItem(todayKey(), count);
  }
  beep();
  // 다음 단계로 넘어가서 자동으로 이어서 시작
  setMode(mode === "study" ? "break" : "study");
  start();
}

// 공부 기록 스레드의 StudyStore(js/storage.js)가 있으면 집중 1회를 기록
function saveSession() {
  if (!window.StudyStore || !StudyStore.addSession) return;
  const end = new Date();
  const start = new Date(end.getTime() - DURATIONS.study * 1000);
  const select = document.getElementById("subject-select");
  StudyStore.addSession({ subject: (select && select.value) || "기타", start: start.toISOString(), end: end.toISOString() });
}

let audioCtx = null;
function beep() {
  if (!els.sound.checked) return;
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    [0, 0.35, 0.7].forEach(offset => {
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.frequency.value = mode === "study" ? 880 : 660;
      gain.gain.setValueAtTime(0.2, audioCtx.currentTime + offset);
      gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + offset + 0.3);
      osc.connect(gain).connect(audioCtx.destination);
      osc.start(audioCtx.currentTime + offset);
      osc.stop(audioCtx.currentTime + offset + 0.3);
    });
  } catch (e) { /* 소리를 못 내는 환경이면 조용히 넘어감 */ }
}

els.start.addEventListener("click", () => {
  // 첫 클릭 때 오디오를 깨워둬야 나중에 알림음이 울림 (브라우저 정책)
  if (!audioCtx) {
    try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) {}
  }
  endAt ? pause() : start();
});
els.reset.addEventListener("click", () => setMode(mode));
els.skip.addEventListener("click", () => setMode(mode === "study" ? "break" : "study"));
els.tabs.forEach(t => t.addEventListener("click", () => setMode(t.dataset.mode)));

render();
