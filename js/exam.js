import { APP } from "./config.js";
import * as store from "./store.js";
import { EXAMS, examById, UNKNOWN, grade, mark, fmt, fmtKey, score100, isCorrect } from "./exam-core.js";
import { $, $$, esc, toast, solutionHTML, refsHTML } from "./ui.js";

const LS_PROFILE = "qna-profile";
const state = { view: "home", exam: null, n: 0, answers: {}, attempts: [], settings: {}, profile: null, shown: null, busy: false };
const lsGet = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
const lsDel = (k) => { try { localStorage.removeItem(k); } catch {} };
const draftKey = () => `exam-draft-${state.exam.id}-${state.n}`;

(async function start() {
  const title = APP.title.replace("질문방", "모의시험");
  $("#appTitle").textContent = title; document.title = title; $("#appSub").textContent = [APP.subtitle, APP.school].filter(Boolean).join(" · ");
  if (store.DEMO) $("#demoBar").hidden = false;
  try { await store.init(); } catch (e) { console.error(e); $("#view").innerHTML = `<div class="card empty"><b>접속에 실패했어요. 새로고침해 주세요.</b><p class="hint">${esc(e?.code || e?.message || "")}</p></div>`; return; }
  state.profile = lsGet(LS_PROFILE);
  bind(); renderMe(); render();
  const fail = (e) => toast("기록을 불러오지 못했어요: " + (e?.code || ""), "bad");
  store.subscribeAttempts((a) => { state.attempts = a; if (state.view !== "take") render(); }, {}, fail);
  store.subscribeExamSettings((s) => { state.settings = s || {}; if (state.view === "home") render(); }, fail);
  if (!state.profile) openProfile();
})();

const myTries = (examId) => { const arr = []; state.attempts.filter((a) => a.examId === examId).forEach((a) => (arr[a.n - 1] = a)); return arr; };
const closed = (examId) => !!state.settings?.[examId]?.closed;
const reveal = () => true;   // 제출할 때마다 점수·정답·풀이를 모두 공개 (3차 뒤에만 공개하려면: (a) => a.n >= store.MAX_TRIES || a.correct === a.total)
const renderMe = () => ($("#meBtn").textContent = state.profile ? `${state.profile.sid} ${state.profile.name}` : "응시자 정보 입력");

function openProfile() { const f = $("#profileForm"), p = state.profile || {}; f.sid.value = p.sid || ""; f.name.value = p.name || ""; $("#profileDlg").showModal(); }
async function saveProfile(ev) {
  ev.preventDefault(); const f = ev.target, old = state.profile || {};
  const p = { sid: f.sid.value.trim(), name: f.name.value.trim(), nick: old.nick || "익명" }; if (!p.sid || !p.name) return;
  state.profile = p; lsSet(LS_PROFILE, p); $("#profileDlg").close(); renderMe();
  try { await store.saveAuthor(p); } catch (e) { console.error(e); toast("정보 저장에 실패했어요.", "bad"); }
}

function render() { ({ home: renderHome, take: renderTake, result: renderResult })[state.view](); }

/* ───────── 시험 고르기 ───────── */
function renderHome() {
  $("#view").innerHTML = `<section class="exhome">
    <div class="exintro card"><h2>모의시험 안내</h2><ul>
      <li>시험마다 <b>3번까지</b> 볼 수 있어요.</li>
      <li>답을 모르겠으면 찍지 말고 <b>‘모름’</b>을 고르세요. 선생님이 어떤 내용을 다시 설명할지 정하는 데 쓰여요.</li>
      <li>제출할 때마다 <b>점수와 정답, 풀이, 복습할 쪽</b>을 바로 알려 줘요. 틀린 문항의 풀이를 읽고 다시 도전해 보세요.</li></ul></div>
    <div class="excards">${EXAMS.map((ex) => {
      const tries = myTries(ex.id), used = tries.filter(Boolean).length, next = used + 1, isClosed = closed(ex.id), perfect = tries.some((a) => a && a.correct === a.total);
      const draft = lsGet(`exam-draft-${ex.id}-${next}`), has = draft && Object.keys(draft).length;
      return `<article class="card excard"><h3>${esc(ex.title)}</h3><p class="hint">${ex.items.length}문항${ex.items.length !== ex.problems.length ? ` · 파일 오류가 있는 ${ex.problems.length - ex.items.length}문항은 뺐어요` : ""}</p>
        <div class="tries">${[1, 2, 3].map((n) => { const a = tries[n - 1]; return a
          ? `<button type="button" class="try done" data-show="${esc(a.id)}"><span>${n}차</span><b>${a.correct}/${a.total}</b><em>결과 보기</em></button>`
          : `<div class="try"><span>${n}차</span><b>-</b><em>${n === next && !isClosed ? "응시 가능" : ""}</em></div>`; }).join("")}</div>
        ${isClosed ? `<p class="closed">지금은 응시할 수 없어요 (선생님이 닫아 두었어요)</p>`
          : used >= store.MAX_TRIES ? `<p class="closed">3번 모두 응시했어요</p>`
          : `<button type="button" class="primary" data-start="${ex.id}">${has ? `${next}차 시도 이어서 풀기` : `${next}차 시도 시작`}</button>${perfect ? `<p class="hint">이미 만점을 받았어요. 더 보지 않아도 돼요.</p>` : ""}`}
      </article>`; }).join("")}</div></section>`;
}

/* ───────── 응시 ───────── */
function startExam(id) {
  if (!state.profile) { openProfile(); return; }
  const ex = examById(id), used = myTries(id).filter(Boolean).length; if (used >= store.MAX_TRIES || closed(id)) return;
  state.exam = ex; state.n = used + 1; state.answers = lsGet(draftKey()) || {}; state.view = "take"; render(); scrollTo(0, 0);
}
const answered = () => state.exam.items.filter((p) => state.answers[p.id] != null && state.answers[p.id] !== "").length;
function choiceHTML(p) {
  const v = state.answers[p.id];
  if (p.k.t === "mc") return `<div class="choices">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-pick="${n}" class="${v === n ? "on" : ""}" aria-pressed="${v === n}">${"①②③④⑤"[n - 1]}</button>`).join("")}<button type="button" data-pick="?" class="unk${v === UNKNOWN ? " on" : ""}" aria-pressed="${v === UNKNOWN}">모름</button></div>`;
  const sel = v && v !== UNKNOWN ? v : "";
  return `<div class="choices ms"><span class="hint">옳은 것을 모두 고르세요</span>${["ㄱ", "ㄴ", "ㄷ"].map((c) => `<button type="button" data-tog="${c}" class="${sel.includes(c) ? "on" : ""}" aria-pressed="${sel.includes(c)}">${c}</button>`).join("")}<button type="button" data-pick="?" class="unk${v === UNKNOWN ? " on" : ""}" aria-pressed="${v === UNKNOWN}">모름</button></div>`;
}
function renderTake() {
  const ex = state.exam, prev = myTries(ex.id)[state.n - 2];
  $("#view").innerHTML = `<div class="takebar"><div><b>${esc(ex.title)}</b> <span class="tag me">${state.n}차 시도</span></div>
      <div class="prog"><span id="progTxt"></span><div class="pbar"><i id="progBar"></i></div></div>
      <div class="tb-btns"><button type="button" class="ghost" data-quit>나가기</button><button type="button" class="primary" data-submit>제출</button></div></div>
    <div class="dots" id="dots">${ex.items.map((p, i) => `<a href="#q-${p.id}" data-dot="${p.id}">${i + 1}</a>`).join("")}</div>
    <div class="exlist">${ex.items.map((p, i) => { const pm = prev ? mark(p, prev.answers?.[p.id]) : null;
      return `<article class="card exq" id="q-${p.id}" data-pid="${p.id}"><header><b class="qno">${i + 1}</b>${pm ? `<span class="tag ${pm === "o" ? "ok" : pm === "?" ? "me" : "out"}">지난 시도: ${pm === "o" ? "맞음" : pm === "?" ? "모름" : "틀림"}</span>` : ""}</header>
        <div class="pimg"><img src="${esc(p.img)}" width="${p.w}" height="${p.h}" alt="${i + 1}번 문제" loading="lazy"></div>${choiceHTML(p)}</article>`; }).join("")}</div>
    <div class="exend"><button type="button" class="primary big" data-submit>제출하기</button><p class="hint">모든 문항에 답하거나 ‘모름’을 골라야 제출할 수 있어요.</p></div>`;
  updateProgress();
}
function updateProgress() {
  const n = answered(), t = state.exam.items.length;
  $("#progTxt").textContent = `${n} / ${t} 문항`; $("#progBar").style.width = (n / t) * 100 + "%";
  $$("#dots a").forEach((a) => { const v = state.answers[a.dataset.dot]; a.className = v == null || v === "" ? "" : v === UNKNOWN ? "u" : "d"; });
}
function pick(card, kind, val) {
  const pid = card.dataset.pid, p = state.exam.items.find((x) => x.id === pid); let v = state.answers[pid];
  if (kind === "pick") v = val === "?" ? (v === UNKNOWN ? null : UNKNOWN) : (v === +val ? null : +val);
  else { let s = v && v !== UNKNOWN ? String(v) : ""; s = s.includes(val) ? s.replace(val, "") : s + val; v = [..."ㄱㄴㄷ"].filter((c) => s.includes(c)).join("") || null; }
  if (v == null) delete state.answers[pid]; else state.answers[pid] = v;
  lsSet(draftKey(), state.answers);
  card.querySelector(".choices").outerHTML = choiceHTML(p); updateProgress();
}
async function submit() {
  if (state.busy) return;
  const ex = state.exam, missing = ex.items.filter((p) => state.answers[p.id] == null || state.answers[p.id] === "");
  if (missing.length) { toast(`아직 ${missing.length}문항이 남았어요. 모르면 ‘모름’을 골라 주세요.`, "bad"); const el = $("#q-" + missing[0].id); el.scrollIntoView({ behavior: "smooth", block: "center" }); el.classList.add("need"); setTimeout(() => el.classList.remove("need"), 2000); return; }
  const g = grade(ex, state.answers), dlg = $("#submitDlg");
  $("#sdTitle").textContent = `${state.n}차 시도를 제출할까요?`;
  $("#sdMsg").textContent = `제출하면 고칠 수 없어요. ‘모름’ ${g.unknown}문항.` + (state.n < store.MAX_TRIES ? ` 남은 기회는 ${store.MAX_TRIES - state.n}번이에요.` : " 마지막 기회예요.");
  dlg.returnValue = "no"; dlg.showModal();
  dlg.onclose = async () => {
    if (dlg.returnValue !== "yes") return;
    state.busy = true;
    try {
      const answers = {}; ex.items.forEach((p) => (answers[p.id] = state.answers[p.id]));
      const id = await store.addAttempt({ examId: ex.id, n: state.n, answers, ...g });
      lsDel(draftKey());
      state.shown = { id, examId: ex.id, n: state.n, answers, ...g }; state.view = "result"; render(); scrollTo(0, 0);
    } catch (e) { console.error(e); toast("제출하지 못했어요. 다시 시도해 주세요. " + (e?.code || e?.message || ""), "bad"); }
    state.busy = false;
  };
}

/* ───────── 결과 ───────── */
function renderResult() {
  const a = state.attempts.find((x) => x.id === state.shown?.id) || state.shown; if (!a) { state.view = "home"; return renderHome(); }
  const ex = examById(a.examId), tries = myTries(ex.id), used = Math.max(tries.filter(Boolean).length, a.n), open = reveal(a), canRetry = used < store.MAX_TRIES && !closed(ex.id);
  const wrong = ex.items.filter((p) => mark(p, a.answers[p.id]) !== "o");
  $("#view").innerHTML = `<section class="result">
    <div class="card rscore"><div class="big"><b>${a.correct}</b><span>/ ${a.total}</span></div>
      <div><h2>${esc(ex.title)} · ${a.n}차 시도</h2><p>${score100(a)}점 · 틀림 ${a.total - a.correct - a.unknown} · 모름 ${a.unknown}</p>
      <div class="rtries">${[1, 2, 3].map((n) => { const t = n === a.n ? a : tries[n - 1]; return `<span class="${n === a.n ? "on" : ""}">${n}차 <b>${t ? `${t.correct}/${t.total}` : "-"}</b></span>`; }).join("")}</div></div></div>
    <p class="rnote ${open ? "open" : ""}">${open ? (wrong.length ? "틀리거나 모른 문항은 아래에 정답과 풀이가 펼쳐져 있어요. 꼭 읽어 보세요." : "모든 문항을 맞혔어요. 잘했어요!") : `정답과 풀이는 3차를 마치거나 만점을 받으면 볼 수 있어요. 틀린 문항은 아래 ‘복습할 곳’을 공부한 뒤 다시 도전해 보세요.`}</p>
    <div class="rbtns">${canRetry && a.correct < a.total ? `<button type="button" class="primary" data-start="${ex.id}">${used + 1}차 시도 하기</button>` : ""}<button type="button" class="ghost" data-home>시험 목록으로</button></div>
    <h3 class="rh">문항별 결과 <small>${wrong.length ? `다시 볼 문항 ${wrong.length}개` : "모두 맞혔어요!"}</small></h3>
    <div class="ritems">${ex.items.map((p, i) => { const v = a.answers[p.id], m = mark(p, v);
      return `<details class="card ritem ${m === "o" ? "o" : m === "?" ? "u" : "x"}" ${m !== "o" ? "open" : ""}><summary><b class="qno">${i + 1}</b><span class="rt">${esc(p.topic)}</span><span class="my">내 답 ${esc(fmt(p, v))}</span>${open ? `<span class="key">정답 ${esc(fmtKey(p))}</span>` : ""}<i class="rm">${m === "o" ? "○ 맞음" : m === "?" ? "모름" : "✕ 틀림"}</i></summary>
        <div class="rbody"><div class="pimg"><img src="${esc(p.img)}" width="${p.w}" height="${p.h}" alt="${i + 1}번 문제" loading="lazy"></div>
        ${open ? solutionHTML(p) : ""}<div class="reftitle">복습할 곳</div>${refsHTML(p)}
        <a class="asklink" href="index.html#${esc(p.id)}">이 문제 질문하러 가기 ›</a></div></details>`; }).join("")}</div></section>`;
}

function bind() {
  $("#meBtn").onclick = openProfile; $("#profileForm").addEventListener("submit", saveProfile);
  $("#profileDlg").addEventListener("cancel", (e) => { if (!state.profile) e.preventDefault(); });
  $("#view").addEventListener("click", (e) => {
    const t = e.target;
    const st = t.closest("[data-start]"); if (st) return startExam(st.dataset.start);
    const sh = t.closest("[data-show]"); if (sh) { state.shown = state.attempts.find((a) => a.id === sh.dataset.show); state.view = "result"; render(); scrollTo(0, 0); return; }
    if (t.closest("[data-home]") || t.closest("[data-quit]")) { if (t.closest("[data-quit]")) toast("고른 답은 저장돼 있어요. 이어서 풀 수 있어요."); state.view = "home"; render(); scrollTo(0, 0); return; }
    if (t.closest("[data-submit]")) return submit();
    const b = t.closest("[data-pick],[data-tog]"); if (b) pick(b.closest(".exq"), b.dataset.pick != null ? "pick" : "tog", b.dataset.pick ?? b.dataset.tog);
  });
  addEventListener("beforeunload", (e) => { if (state.view === "take" && answered()) lsSet(draftKey(), state.answers); });
}
