import { SETS } from "./data.js";
import { APP } from "./config.js";
import * as store from "./store.js";
import { classify } from "./classify.js";
import { answerQuestion } from "./ai.js";
import { $, $$, esc, rich, ago, toast, chip, answerHTML, solutionHTML, refsHTML } from "./ui.js";

const PROB = new Map(); SETS.forEach((s) => s.problems.forEach((p) => PROB.set(p.id, { set: s, prob: p })));
const state = { set: SETS[0], prob: SETS[0].problems[0], view: "prob", posts: [], profile: null, openReply: null, drafts: {} };
const LS_PROFILE = "qna-profile", LS_LAST = "qna-last";

/* ───────── 시작 ───────── */
(async function start() {
  $("#appTitle").textContent = APP.title; $("#appSub").textContent = [APP.subtitle, APP.school].filter(Boolean).join(" · ");
  document.title = APP.title;
  if (store.DEMO) $("#demoBar").hidden = false;
  try { await store.init(); } catch (e) { console.error(e); fatal("접속에 실패했어요. 잠시 뒤 새로고침해 주세요.", e); return; }
  try { state.profile = JSON.parse(localStorage.getItem(LS_PROFILE)); } catch {}
  try { const last = PROB.get(localStorage.getItem(LS_LAST)); if (last) { state.set = last.set; state.prob = last.prob; } } catch {}
  const hash = decodeURIComponent(location.hash.slice(1)); if (PROB.has(hash)) { state.set = PROB.get(hash).set; state.prob = PROB.get(hash).prob; }
  bind();
  renderAll();
  store.subscribePosts((posts) => { state.posts = posts; renderLive(); }, (e) => fatal("글을 불러오지 못했어요. (권한 또는 네트워크 문제)", e));
  if (!state.profile) openProfile();
  setInterval(() => $$("time[data-t]").forEach((t) => (t.textContent = ago(+t.dataset.t))), 30000);
})();
function fatal(msg, e) { $("#probView").innerHTML = `<div class="card empty"><b>${esc(msg)}</b><p class="hint">${esc(e?.code || e?.message || "")}</p></div>`; }

/* ───────── 프로필 ───────── */
function openProfile() {
  const f = $("#profileForm"), p = state.profile || {};
  f.sid.value = p.sid || ""; f.name.value = p.name || ""; f.nick.value = p.nick === "익명" ? "" : p.nick || "";
  $("#profileDlg h2").textContent = state.profile ? "내 정보 바꾸기" : "처음 오셨네요!";
  $("#profileDlg").showModal();
}
async function saveProfile(ev) {
  ev.preventDefault();
  const f = ev.target, p = { sid: f.sid.value.trim(), name: f.name.value.trim(), nick: f.nick.value.trim() || "익명" };
  if (!p.sid || !p.name) return;
  state.profile = p; try { localStorage.setItem(LS_PROFILE, JSON.stringify(p)); } catch {}
  $("#profileDlg").close(); renderMe();
  try { await store.saveAuthor(p); } catch (e) { console.error(e); toast("정보 저장에 실패했어요. 다시 시도해 주세요.", "bad"); }
}
const renderMe = () => ($("#meBtn").textContent = state.profile ? `${state.profile.nick} · 내 정보` : "내 정보 입력");

/* ───────── 그리기 ───────── */
const visible = (p) => !p.hidden;
const questionsOf = (probId) => state.posts.filter((p) => p.kind === "q" && p.probId === probId && visible(p)).sort((a, b) => b.createdAt - a.createdAt);
const answersOf = (qid) => state.posts.filter((p) => p.kind === "a" && p.parentId === qid && visible(p)).sort((a, b) => a.createdAt - b.createdAt);
const myUid = () => store.currentUser()?.uid;

function renderAll() { renderMe(); renderSets(); renderGrid(); renderProblem(); renderQna(); }
function renderLive() { renderSets(); renderGrid(); if (state.view === "prob") renderQna(); else renderFeed(); renderWait(); }

function renderSets() {
  $("#setTabs").innerHTML = SETS.map((s) => {
    const n = state.posts.filter((p) => p.kind === "q" && p.setId === s.id && visible(p)).length;
    return `<button type="button" data-set="${s.id}" class="${s.id === state.set.id ? "on" : ""}"><b>${esc(s.title)}</b><small>${esc(s.desc)}${n ? ` · 질문 ${n}` : ""}</small></button>`;
  }).join("");
}
function renderGrid() {
  $("#probGrid").innerHTML = state.set.problems.map((p) => {
    const n = questionsOf(p.id).length;
    return `<button type="button" data-prob="${p.id}" class="${p.id === state.prob.id ? "on" : ""}" title="${esc(p.label + " · " + p.topic)}">${esc(p.short)}${n ? `<i>${n}</i>` : ""}</button>`;
  }).join("");
}
function renderProblem() {
  const p = state.prob;
  $("#probCard").innerHTML = `
    <header><div><span class="plabel">${esc(p.label)}</span><h2>${esc(p.topic)}</h2></div>
      <div class="nav"><button type="button" class="ghost" data-step="-1" aria-label="이전 문제">‹ 이전</button><button type="button" class="ghost" data-step="1" aria-label="다음 문제">다음 ›</button></div></header>
    <div class="pimg"><img src="${esc(p.img)}" width="${p.w}" height="${p.h}" alt="${esc(p.label)} 문제" loading="lazy"></div>
    <details class="sol"><summary>풀이와 정답 보기</summary>${solutionHTML(p)}</details>
    <div class="reftitle">복습할 곳</div>${refsHTML(p)}`;
}
function qCard(q, { withProblem = false } = {}) {
  const ans = answersOf(q.id), mine = q.uid === myUid(), liked = (q.me2 || []).includes(myUid());
  const pending = q.aiStatus === "pending" && Date.now() - q.createdAt < 120000 && !ans.some((a) => a.role === "ai");
  const info = PROB.get(q.probId);
  const open = state.openReply === q.id;
  return `<div class="q${q.solved ? " solved" : ""}" data-id="${esc(q.id)}">
    ${withProblem && info ? `<button type="button" class="goto" data-goto="${esc(q.probId)}">${esc(info.set.title)} · ${esc(info.prob.label)} <span>${esc(info.prob.topic)}</span> ›</button>` : ""}
    <div class="q-head"><b>${esc(q.nick || "익명")}</b>${mine ? `<span class="tag me">내 질문</span>` : ""}${chip(q.type)}${q.solved ? `<span class="tag ok">해결됨</span>` : ""}<time data-t="${q.createdAt}">${ago(q.createdAt)}</time></div>
    <div class="q-body">${rich(q.text)}</div>
    <div class="answers">${ans.map((a) => answerHTML(a)).join("")}${pending ? `<div class="ans ai pending"><span class="badge ai">AI 도우미</span> 답변을 쓰는 중이에요<span class="dots"></span></div>` : ""}
      ${!ans.length && !pending ? `<p class="noans">아직 답변이 없어요. 아는 내용이면 답해 주세요!</p>` : ""}</div>
    <div class="q-tools">
      <button type="button" class="pill${liked ? " on" : ""}" data-act="me2" ${mine ? "disabled" : ""}>나도 궁금해요 <b>${(q.me2 || []).length || ""}</b></button>
      <button type="button" class="pill" data-act="reply">${open ? "닫기" : "답변하기"}</button>
      ${mine ? `<button type="button" class="pill" data-act="solve">${q.solved ? "해결 취소" : "해결됐어요"}</button>` : ""}
    </div>
    ${open ? `<form class="reply" data-reply="${esc(q.id)}"><textarea name="text" rows="2" maxlength="800" placeholder="친구에게 설명하듯 답해 보세요" required>${esc(state.drafts[q.id] || "")}</textarea><button class="primary" type="submit">답변 올리기</button></form>` : ""}
  </div>`;
}
function keepFocus(fn) {            // 실시간 갱신 때 입력 중인 글과 커서를 지킵니다
  const el = document.activeElement, key = el?.closest?.("[data-reply]")?.dataset.reply || (el?.id === "askText" ? "ask" : null);
  const pos = el && "selectionStart" in el ? [el.selectionStart, el.selectionEnd] : null;
  $$("form.reply textarea").forEach((t) => (state.drafts[t.closest("form").dataset.reply] = t.value));
  if ($("#askText")) state.drafts.ask = $("#askText").value;
  fn();
  const again = key === "ask" ? $("#askText") : key ? $(`[data-reply="${CSS.escape(key)}"] textarea`) : null;
  if (again) { again.focus(); if (pos) try { again.setSelectionRange(...pos); } catch {} }
}
function renderQna() {
  keepFocus(() => {
    const qs = questionsOf(state.prob.id);
    $("#qnaCard").innerHTML = `
      <header><h2>이 문제의 질문 <span class="cnt">${qs.length || ""}</span></h2></header>
      <form id="askForm" class="ask">
        <textarea id="askText" rows="3" maxlength="1000" placeholder="이 문제에서 궁금한 점을 적어 보세요. 예) ㄴ이 왜 틀린지 모르겠어요" required>${esc(state.drafts.ask || "")}</textarea>
        <div class="askbar"><span class="hint">${store.aiAvailable() ? "질문을 올리면 AI 도우미가 교과서·부교재를 바탕으로 먼저 답해요." : "질문을 올리면 친구들과 선생님이 답해 줘요."}</span><button class="primary" type="submit">질문 올리기</button></div>
      </form>
      <div class="qlist">${qs.length ? qs.map((q) => qCard(q)).join("") : `<div class="empty"><b>아직 질문이 없어요</b><p>첫 질문을 남겨 보세요. 다른 친구도 같은 게 궁금할 수 있어요.</p></div>`}</div>`;
  });
}
function renderFeed() {
  keepFocus(() => {
    let qs = state.posts.filter((p) => p.kind === "q" && visible(p)).sort((a, b) => b.createdAt - a.createdAt);
    if ($("#onlySet").checked) qs = qs.filter((q) => q.setId === state.set.id);
    if ($("#onlyWait").checked) qs = qs.filter((q) => !answersOf(q.id).some((a) => a.role !== "ai") && !q.solved);
    $("#feedList").innerHTML = qs.length ? qs.map((q) => qCard(q, { withProblem: true })).join("") : `<div class="card empty"><b>조건에 맞는 질문이 없어요</b></div>`;
  });
}
function renderWait() {
  const n = state.posts.filter((p) => p.kind === "q" && visible(p) && !p.solved && !answersOf(p.id).length).length;
  $("#waitCnt").textContent = n ? n : "";
}

/* ───────── 동작 ───────── */
function selectProblem(id, scroll = false) {
  const info = PROB.get(id); if (!info) return;
  state.set = info.set; state.prob = info.prob; state.openReply = null; state.drafts.ask = "";
  try { localStorage.setItem(LS_LAST, id); history.replaceState(null, "", "#" + id); } catch {}
  setView("prob"); renderSets(); renderGrid(); renderProblem(); renderQna();
  if (scroll) $("#probCard").scrollIntoView({ behavior: "smooth", block: "start" });
}
function setView(v) {
  state.view = v; $("#probView").hidden = v !== "prob"; $("#feedView").hidden = v !== "feed";
  $$(".views button").forEach((b) => b.classList.toggle("on", b.dataset.view === v));
  if (v === "feed") renderFeed();
}
async function ask(text) {
  if (!state.profile) { openProfile(); return; }
  const { set, prob } = state, ai = store.aiAvailable();
  const id = await store.addPost({ kind: "q", setId: set.id, probId: prob.id, text, nick: state.profile.nick, role: "student", type: classify(text), concept: prob.topic, me2: [], solved: false, aiStatus: ai ? "pending" : "off" });
  toast("질문을 올렸어요.");
  if (!ai) return;
  try {
    const r = await answerQuestion({ set, prob, question: text });
    if (!r?.text) throw new Error("빈 답변");
    await store.addPost({ kind: "a", parentId: id, setId: set.id, probId: prob.id, text: r.text.slice(0, 3000), nick: "AI 도우미", role: "ai", basis: r.basis || "교재", sources: r.sources || [], searchHtml: r.searchHtml || "" });
    await store.updatePost(id, { aiStatus: "done", type: r.type, concept: r.concept || prob.topic });
  } catch (e) {
    console.error(e);
    try { await store.updatePost(id, { aiStatus: "error" }); } catch {}
    toast("AI 답변을 받지 못했어요. 친구들과 선생님의 답변을 기다려 주세요.", "bad");
  }
}
function bind() {
  $("#meBtn").onclick = openProfile;
  $("#profileForm").addEventListener("submit", saveProfile);
  $("#profileDlg").addEventListener("cancel", (e) => { if (!state.profile) e.preventDefault(); });
  $("#setTabs").onclick = (e) => { const b = e.target.closest("[data-set]"); if (!b) return; const s = SETS.find((x) => x.id === b.dataset.set); selectProblem(s.problems[0].id); };
  $("#probGrid").onclick = (e) => { const b = e.target.closest("[data-prob]"); if (b) selectProblem(b.dataset.prob, innerWidth < 900); };
  $(".views").onclick = (e) => { const b = e.target.closest("[data-view]"); if (b) setView(b.dataset.view); };
  $("#onlyWait").onchange = $("#onlySet").onchange = renderFeed;
  $("#probCard").onclick = (e) => {
    const b = e.target.closest("[data-step]"); if (!b) return;
    const all = SETS.flatMap((s) => s.problems), i = all.findIndex((p) => p.id === state.prob.id), n = all[i + +b.dataset.step];
    if (n) selectProblem(n.id);
  };
  document.addEventListener("submit", async (e) => {
    const f = e.target;
    if (f.id === "askForm") {
      e.preventDefault(); const t = $("#askText").value.trim(); if (!t) return;
      const btn = f.querySelector("button"); btn.disabled = true;
      try { state.drafts.ask = ""; $("#askText").value = ""; await ask(t); } catch (err) { console.error(err); state.drafts.ask = t; toast("올리지 못했어요. 다시 시도해 주세요.", "bad"); renderQna(); }
      btn.disabled = false;
    } else if (f.matches("form.reply")) {
      e.preventDefault(); if (!state.profile) { openProfile(); return; }
      const qid = f.dataset.reply, t = f.text.value.trim(), q = state.posts.find((p) => p.id === qid); if (!t || !q) return;
      f.querySelector("button").disabled = true;
      try { state.drafts[qid] = ""; state.openReply = null; await store.addPost({ kind: "a", parentId: qid, setId: q.setId, probId: q.probId, text: t, nick: state.profile.nick, role: "student" }); toast("답변을 올렸어요. 고마워요!"); }
      catch (err) { console.error(err); state.drafts[qid] = t; state.openReply = qid; toast("올리지 못했어요. 다시 시도해 주세요.", "bad"); renderLive(); }
    }
  });
  document.addEventListener("click", async (e) => {
    const go = e.target.closest("[data-goto]"); if (go) { selectProblem(go.dataset.goto, true); return; }
    const b = e.target.closest("[data-act]"); if (!b) return;
    const qid = b.closest(".q")?.dataset.id, q = state.posts.find((p) => p.id === qid); if (!q) return;
    try {
      if (b.dataset.act === "reply") { state.openReply = state.openReply === qid ? null : qid; state.view === "prob" ? renderQna() : renderFeed(); $(`[data-reply="${CSS.escape(qid)}"] textarea`)?.focus(); }
      if (b.dataset.act === "me2") await store.toggleMe2(qid, !(q.me2 || []).includes(myUid()));
      if (b.dataset.act === "solve") await store.updatePost(qid, { solved: !q.solved });
    } catch (err) { console.error(err); toast("처리하지 못했어요.", "bad"); }
  });
}
