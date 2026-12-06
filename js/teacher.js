import { SETS } from "./data.js";
import { APP, TEACHER_EMAILS } from "./config.js";
import * as store from "./store.js";
import { TYPES, TYPE_HELP, keywords, stem } from "./classify.js";
import { SUB_PAGES, TB_PAGES } from "./refs.js";
import { summarizeDifficulties } from "./ai.js";
import { $, $$, esc, rich, ago, toast, chip, answerHTML, TYPE_CLASS } from "./ui.js";

const PROB = new Map(); SETS.forEach((s) => s.problems.forEach((p) => PROB.set(p.id, { set: s, prob: p })));
const VOCAB = new Set();
{ const add = (s) => String(s || "").split(/[^가-힣A-Za-z0-9₀-₉%]+/).forEach((w) => { if (w.length >= 2) { VOCAB.add(w); VOCAB.add(stem(w)); } });
  SETS.forEach((s) => s.problems.forEach((p) => { add(p.topic); add(p.key); add(p.sub); add(p.tb); p.steps.forEach((x) => { add(x.s); add(x.r); }); }));
  [...SUB_PAGES, ...TB_PAGES].forEach(([, d]) => add(d)); }
const state = { posts: [], authors: {}, tab: "feed", seen: null, fresh: new Set(), probFilter: "", openReply: null, drafts: {}, unread: 0 };

(async function start() {
  $("#appSub").textContent = [APP.title, APP.subtitle].join(" · ");
  if (store.DEMO) $("#demoBar").hidden = false;
  let me;
  try { me = await store.init({ teacher: true }); } catch (e) { console.error(e); gate("접속에 실패했습니다. 새로고침해 주세요. " + (e?.code || "")); return; }
  bindGate();
  enter(me);
})();

function gate(msg) { $("#gate").hidden = false; $("#dash").hidden = true; if (msg) $("#gateMsg").textContent = msg; }
function enter(me) {
  if (!me) return gate();
  if (!me.isTeacher) return gate(`${me.email || "이 계정"} 은(는) 교사 계정으로 등록되어 있지 않습니다. js/config.js 의 TEACHER_EMAILS 와 firestore.rules 를 확인하세요.`);
  $("#gate").hidden = true; $("#dash").hidden = false; $("#outBtn").hidden = store.DEMO;
  bind();
  const fail = (e) => { $("#live").className = "live off"; $("#live").textContent = "연결 끊김"; toast("데이터를 읽지 못했습니다: " + (e?.code || e?.message || ""), "bad"); };
  store.subscribePosts((posts) => {
    if (state.seen) posts.forEach((p) => { if (!state.seen.has(p.id)) { state.fresh.add(p.id); if (p.kind === "q") onNewQuestion(); } });
    state.seen = new Set(posts.map((p) => p.id));
    state.posts = posts; $("#live").className = "live on"; $("#live").textContent = "실시간 연결됨";
    render();
  }, fail);
  store.subscribeAuthors((a) => { state.authors = a; render(); }, fail);
  setInterval(() => $$("time[data-t]").forEach((t) => (t.textContent = ago(+t.dataset.t))), 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) { state.unread = 0; document.title = "교사용 · " + APP.title; } });
}
function onNewQuestion() {
  if (document.hidden) { state.unread++; document.title = `(${state.unread}) 새 질문 · ${APP.title}`; }
  if ($("#sound").checked) try {
    const ctx = new (window.AudioContext || window.webkitAudioContext)(), o = ctx.createOscillator(), g = ctx.createGain();
    o.frequency.value = 880; g.gain.setValueAtTime(0.08, ctx.currentTime); g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.35);
    o.connect(g).connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.36);
  } catch {}
}
function bindGate() {
  $("#loginBtn").onclick = async () => {
    try { enter(await store.teacherSignIn()); } catch (e) { console.error(e); gate("로그인하지 못했습니다. 팝업 차단을 풀고 다시 시도하세요. " + (e?.code || "")); }
  };
  $("#outBtn").onclick = async () => { await store.teacherSignOut(); location.reload(); };
  $("#resetDemo")?.addEventListener("click", () => { store.resetDemo(); toast("예시 데이터로 되돌렸습니다."); });
}

/* ───────── 계산 ───────── */
const Q = () => state.posts.filter((p) => p.kind === "q");
const A = () => state.posts.filter((p) => p.kind === "a");
const answersOf = (id) => state.posts.filter((p) => p.kind === "a" && p.parentId === id).sort((a, b) => a.createdAt - b.createdAt);
const who = (uid) => { const a = state.authors[uid]; return a ? `${a.sid} ${a.name}` : "(정보 없음)"; };
const label = (p) => { const i = PROB.get(p.probId); return i ? `${i.set.title} · ${i.prob.label}` : p.probId; };

function render() { renderKpis(); if (state.tab === "feed") renderFeed(); if (state.tab === "stats") renderStats(); if (state.tab === "students") renderStudents(); }

function renderKpis() {
  const qs = Q().filter((q) => !q.hidden), as = A().filter((a) => !a.hidden);
  const day = new Date(); day.setHours(0, 0, 0, 0);
  const wait = qs.filter((q) => !answersOf(q.id).filter((a) => !a.hidden).length).length;
  const noT = qs.filter((q) => !q.solved && !answersOf(q.id).some((a) => a.role === "teacher")).length;
  const stu = new Set([...qs, ...as.filter((a) => a.role === "student")].map((p) => p.uid)).size;
  const k = [["전체 질문", qs.length, ""], ["답변 없는 질문", wait, wait ? "warn" : ""], ["교사 답변 전(미해결)", noT, ""], ["오늘 질문", qs.filter((q) => q.createdAt >= +day).length, ""],
             ["참여 학생", stu, ""], ["학생 답변", as.filter((a) => a.role === "student").length, ""], ["AI 답변", as.filter((a) => a.role === "ai").length, ""]];
  $("#kpis").innerHTML = k.map(([t, v, c]) => `<div class="kpi ${c}"><b>${v}</b><span>${t}</span></div>`).join("");
}

/* ───────── 실시간 질문 ───────── */
function filtered() {
  const set = $("#fSet").value, type = $("#fType").value, st = $("#fState").value, text = $("#fText").value.trim().toLowerCase();
  return Q().filter((q) => {
    if (st === "hidden" ? !q.hidden : q.hidden) return false;
    if (set && q.setId !== set) return false;
    if (state.probFilter && q.probId !== state.probFilter) return false;
    if (type && q.type !== type) return false;
    const ans = answersOf(q.id).filter((a) => !a.hidden);
    if (st === "wait" && ans.length) return false;
    if (st === "noteacher" && ans.some((a) => a.role === "teacher")) return false;
    if (st === "open" && q.solved) return false;
    if (text && !(q.text + " " + who(q.uid) + " " + (q.nick || "") + " " + ans.map((a) => a.text).join(" ")).toLowerCase().includes(text)) return false;
    return true;
  }).sort((a, b) => b.createdAt - a.createdAt);
}
function keepFocus(fn) {
  const el = document.activeElement, key = el?.closest?.("[data-reply]")?.dataset.reply, pos = el && "selectionStart" in el ? [el.selectionStart, el.selectionEnd] : null;
  $$("form.reply textarea").forEach((t) => (state.drafts[t.closest("form").dataset.reply] = t.value));
  fn();
  const again = key ? $(`[data-reply="${CSS.escape(key)}"] textarea`) : null;
  if (again) { again.focus(); if (pos) try { again.setSelectionRange(...pos); } catch {} }
}
function renderFeed() {
  keepFocus(() => {
    const qs = filtered();
    const pf = state.probFilter ? `<button type="button" class="pill on" id="clearProb">${esc(label({ probId: state.probFilter }))} 만 보는 중 ✕</button>` : "";
    $("#fCount").innerHTML = `${qs.length}개 ${pf}`;
    $("#tfeed").innerHTML = qs.length ? qs.map(card).join("") : `<div class="card empty"><b>조건에 맞는 질문이 없습니다</b><p>학생이 질문을 올리면 이 화면에 바로 나타납니다.</p></div>`;
    state.fresh.clear();
  });
}
function card(q) {
  const ans = answersOf(q.id), info = PROB.get(q.probId), open = state.openReply === q.id;
  const tools = (p) => `<span class="mini"><button type="button" data-act="hide" data-id="${esc(p.id)}">${p.hidden ? "보이기" : "숨기기"}</button><button type="button" data-act="del" data-id="${esc(p.id)}">삭제</button></span>`;
  return `<article class="tq${state.fresh.has(q.id) ? " fresh" : ""}${q.hidden ? " hidden-post" : ""}${q.solved ? " solved" : ""}" data-id="${esc(q.id)}">
    <header><a class="plink" href="index.html#${esc(q.probId)}" target="_blank" rel="noopener">${esc(label(q))}</a><span class="topic">${esc(info?.prob.topic || "")}</span><time data-t="${q.createdAt}">${ago(q.createdAt)}</time></header>
    <div class="tq-who"><b>${esc(who(q.uid))}</b><span>별명 ${esc(q.nick || "익명")}</span>
      <select data-act="type" aria-label="질문 유형">${TYPES.map((t) => `<option${t === q.type ? " selected" : ""}>${t}</option>`).join("")}</select>
      ${(q.me2 || []).length ? `<span class="tag me">나도 궁금해요 ${(q.me2 || []).length}</span>` : ""}${q.solved ? `<span class="tag ok">해결됨</span>` : ""}${q.aiStatus === "error" ? `<span class="tag out">AI 답변 실패</span>` : ""}${q.hidden ? `<span class="tag out">숨김</span>` : ""}</div>
    <div class="q-body">${rich(q.text)}</div>
    <div class="answers">${ans.map((a) => answerHTML(a, { who: a.role === "student" ? `<span class="whoa">${esc(who(a.uid))}</span>` : "", tools: tools(a) })).join("") || `<p class="noans">아직 답변이 없습니다.</p>`}</div>
    <footer><button type="button" class="pill on" data-act="reply">${open ? "닫기" : "교사 답변 달기"}</button>${tools(q)}</footer>
    ${open ? `<form class="reply" data-reply="${esc(q.id)}"><textarea name="text" rows="3" maxlength="3000" placeholder="학생에게 보일 답변" required>${esc(state.drafts[q.id] || "")}</textarea><button class="primary" type="submit">답변 올리기</button></form>` : ""}
  </article>`;
}

/* ───────── 분석 ───────── */
const bars = (rows, cls = () => "") => {
  const max = Math.max(1, ...rows.map((r) => r[1]));
  return rows.length ? `<div class="bars">${rows.map(([k, v, sub]) => `<div class="bar"><span class="bk" title="${esc(sub || "")}">${esc(k)}</span><span class="bt"><i class="${cls(k)}" style="width:${Math.max(3, (v / max) * 100)}%"></i></span><b>${v}</b></div>`).join("")}</div>` : `<p class="hint">아직 자료가 없습니다.</p>`;
};
function renderStats() {
  const qs = Q().filter((q) => !q.hidden);
  // 어려워하는 문제
  const by = new Map();
  qs.forEach((q) => { const r = by.get(q.probId) || { n: 0, me2: 0, open: 0, qs: [] }; r.n++; r.me2 += (q.me2 || []).length; if (!q.solved && !answersOf(q.id).some((a) => a.role !== "ai" && !a.hidden)) r.open++; r.qs.push(q); by.set(q.probId, r); });
  const rank = [...by.entries()].map(([id, r]) => ({ id, ...r, score: r.n * 2 + r.me2 + r.open })).sort((a, b) => b.score - a.score).slice(0, 6);
  $("#hard").innerHTML = rank.length ? `<ol class="hard">${rank.map((r) => {
    const i = PROB.get(r.id); const tc = {}; r.qs.forEach((q) => (tc[q.type || "기타"] = (tc[q.type || "기타"] || 0) + 1));
    const top = r.qs.slice().sort((a, b) => (b.me2 || []).length - (a.me2 || []).length || b.createdAt - a.createdAt)[0];
    return `<li><div class="hscore"><b>${r.score}</b><span>점</span></div><div class="hbody"><button type="button" class="hname" data-prob="${esc(r.id)}">${esc(i ? `${i.set.title} · ${i.prob.label}` : r.id)} <span>${esc(i?.prob.topic || "")}</span></button>
      <div class="hmeta">질문 ${r.n} · 나도 궁금해요 ${r.me2} · 미해결 ${r.open} ${Object.entries(tc).sort((a, b) => b[1] - a[1]).map(([t, n]) => chip(t).replace("</span>", ` ${n}</span>`)).join("")}</div>
      <p class="hq">“${esc(top.text.slice(0, 120))}${top.text.length > 120 ? "…" : ""}”</p></div></li>`; }).join("")}</ol>` : `<p class="hint">질문이 쌓이면 여기에 순위가 나타납니다.</p>`;
  // 지도
  const max = Math.max(1, ...[...by.values()].map((r) => r.n));
  $("#heat").innerHTML = SETS.map((s) => `<div class="heatset"><h4>${esc(s.title)}</h4><div class="heatgrid">${s.problems.map((p) => {
    const n = by.get(p.id)?.n || 0, lv = n ? Math.min(4, Math.ceil((n / max) * 4)) : 0;
    return `<button type="button" class="h${lv}" data-prob="${p.id}" title="${esc(p.label + " · " + p.topic + " · 질문 " + n)}"><b>${esc(p.short)}</b><span>${n || ""}</span></button>`; }).join("")}</div></div>`).join("");
  // 유형
  const tc = TYPES.map((t) => [t, qs.filter((q) => (q.type || "기타") === t).length, TYPE_HELP[t]]).filter((r) => r[1]).sort((a, b) => b[1] - a[1]);
  $("#types").innerHTML = bars(tc, (k) => TYPE_CLASS[k]) + (tc.length ? `<p class="hint">유형 이름에 마우스를 올리면 설명이 보입니다. 분류가 틀리면 ‘실시간 질문’에서 직접 바꿀 수 있습니다.</p>` : "");
  // 개념
  const cc = new Map(); qs.forEach((q) => { const c = (q.concept || PROB.get(q.probId)?.prob.topic || "기타").trim(); cc.set(c, (cc.get(c) || 0) + 1); });
  $("#concepts").innerHTML = bars([...cc.entries()].sort((a, b) => b[1] - a[1]).slice(0, 10));
  // 낱말
  const kw = keywords(qs.map((q) => q.text), 24, VOCAB); const kmax = Math.max(1, ...kw.map((k) => k[1]));
  $("#words").innerHTML = kw.length ? kw.map(([w, n]) => `<span style="font-size:${(0.85 + (n / kmax) * 0.9).toFixed(2)}rem" title="${n}회">${esc(w)}<sup>${n}</sup></span>`).join("") : `<p class="hint">아직 자료가 없습니다.</p>`;
  // 시간대
  const now = Date.now(), H = 3600000, slots = Array.from({ length: 12 }, (_, i) => { const end = now - (11 - i) * H; return [new Date(end).getHours(), qs.filter((q) => q.createdAt > end - H && q.createdAt <= end).length]; });
  const smax = Math.max(1, ...slots.map((s) => s[1]));
  $("#timeline").innerHTML = slots.map(([h, n]) => `<div title="${h}시대 ${n}개"><i style="height:${(n / smax) * 100}%"></i><b>${n || ""}</b><span>${h}시</span></div>`).join("");
  $("#sumBtn").disabled = !store.aiAvailable() || qs.length < 3;
  $("#sumHint").textContent = !store.aiAvailable() ? "AI 답변 기능을 켜면 사용할 수 있습니다 (README 4단계)." : qs.length < 3 ? "질문이 3개 이상 모이면 사용할 수 있습니다." : `질문 ${qs.length}개를 분석합니다.`;
}
async function makeSummary() {
  const qs = Q().filter((q) => !q.hidden).sort((a, b) => b.createdAt - a.createdAt).slice(0, 200);
  $("#sumBtn").disabled = true; $("#sumOut").innerHTML = `<p class="hint">요약을 만드는 중입니다…</p>`;
  try {
    const out = await summarizeDifficulties(qs.map((q) => `[${label(q)} | ${PROB.get(q.probId)?.prob.topic || ""} | ${q.type || "기타"} | ${(q.me2 || []).length}] ${q.text.replace(/\s+/g, " ").slice(0, 300)}`));
    $("#sumOut").innerHTML = `<div class="sumtext">${rich(out)}</div><p class="hint">AI가 만든 요약입니다. 실제 질문과 함께 확인하세요.</p>`;
  } catch (e) { console.error(e); $("#sumOut").innerHTML = `<p class="hint">요약을 만들지 못했습니다. ${esc(e?.code || e?.message || "")}</p>`; }
  $("#sumBtn").disabled = false;
}

/* ───────── 학생별 ───────── */
function renderStudents() {
  const m = new Map();
  const row = (uid) => m.get(uid) || m.set(uid, { q: 0, a: 0, me2: 0, last: 0 }).get(uid);
  state.posts.forEach((p) => { if (p.role === "ai" || p.role === "teacher") return; const r = row(p.uid); p.kind === "q" ? r.q++ : r.a++; r.last = Math.max(r.last, p.createdAt); if (p.kind === "q") r.me2 += (p.me2 || []).length; });
  Object.keys(state.authors).forEach(row);
  const rows = [...m.entries()].map(([uid, r]) => ({ uid, ...r, ...(state.authors[uid] || {}) })).sort((a, b) => String(a.sid || "~").localeCompare(String(b.sid || "~"), "ko", { numeric: true }));
  $("#stuTable").innerHTML = `<thead><tr><th>학번</th><th>이름</th><th>별명</th><th>질문</th><th>답변</th><th>받은 공감</th><th>최근 활동</th></tr></thead><tbody>${rows.map((r) =>
    `<tr><td>${esc(r.sid || "-")}</td><td>${esc(r.name || "(정보 없음)")}</td><td>${esc(r.nick || "")}</td><td>${r.q || ""}</td><td>${r.a || ""}</td><td>${r.me2 || ""}</td><td>${r.last ? ago(r.last) : "-"}</td></tr>`).join("") || `<tr><td colspan="7" class="hint">아직 접속한 학생이 없습니다.</td></tr>`}</tbody>`;
}

/* ───────── 내보내기 ───────── */
function download(name, text, mime) { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); }
function exportCsv() {
  const cell = (v) => { let s = String(v ?? ""); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return `"${s.replace(/"/g, '""')}"`; };   // 엑셀 수식 주입 방지
  const head = ["시각", "구분", "세트", "문제", "주제", "질문 유형", "개념", "학번", "이름", "별명", "작성자 구분", "내용", "나도 궁금해요", "해결", "숨김", "질문 ID", "글 ID"];
  const t = (ms) => { const d = new Date(ms), z = (n) => String(n).padStart(2, "0"); return `${d.getFullYear()}-${z(d.getMonth() + 1)}-${z(d.getDate())} ${z(d.getHours())}:${z(d.getMinutes())}`; };
  const rows = state.posts.slice().sort((a, b) => a.createdAt - b.createdAt).map((p) => {
    const i = PROB.get(p.probId), au = state.authors[p.uid] || {}, human = p.role === "student";
    return [t(p.createdAt), p.kind === "q" ? "질문" : "답변", i?.set.title || p.setId, i?.prob.label || p.probId, i?.prob.topic || "", p.kind === "q" ? p.type || "" : "", p.kind === "q" ? p.concept || "" : "",
      human ? au.sid || "" : "", human ? au.name || "" : "", p.nick || "", { ai: "AI", teacher: "교사", student: "학생" }[p.role] || "", p.text, p.kind === "q" ? (p.me2 || []).length : "", p.kind === "q" ? (p.solved ? "Y" : "") : "", p.hidden ? "Y" : "", p.parentId || p.id, p.id];
  });
  download(`질문방_${new Date().toISOString().slice(0, 10)}.csv`, "﻿" + [head, ...rows].map((r) => r.map(cell).join(",")).join("\r\n"), "text/csv;charset=utf-8");
}

/* ───────── 동작 ───────── */
let bound = false;
function bind() {
  if (bound) return; bound = true;
  $("#fSet").innerHTML = `<option value="">모든 세트</option>` + SETS.map((s) => `<option value="${s.id}">${esc(s.title)}</option>`).join("");
  $("#fType").innerHTML = `<option value="">모든 유형</option>` + TYPES.map((t) => `<option>${t}</option>`).join("");
  ["fSet", "fType", "fState"].forEach((id) => ($("#" + id).onchange = renderFeed)); $("#fText").oninput = renderFeed;
  $("#tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (b) setTab(b.dataset.tab); };
  $("#sumBtn").onclick = makeSummary; $("#csvBtn").onclick = exportCsv;
  $("#jsonBtn").onclick = () => download(`질문방_백업_${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify({ posts: state.posts, authors: state.authors }, null, 1), "application/json");
  document.addEventListener("click", async (e) => {
    if (e.target.id === "clearProb") { state.probFilter = ""; renderFeed(); return; }
    const pb = e.target.closest("#tab-stats [data-prob]"); if (pb) { state.probFilter = pb.dataset.prob; $("#fSet").value = ""; $("#fType").value = ""; $("#fState").value = ""; $("#fText").value = ""; setTab("feed"); return; }
    const b = e.target.closest("button[data-act]"); if (!b) return;
    const act = b.dataset.act, id = b.dataset.id || b.closest(".tq")?.dataset.id, p = state.posts.find((x) => x.id === id);
    try {
      if (act === "reply") { state.openReply = state.openReply === id ? null : id; renderFeed(); $(`[data-reply="${CSS.escape(id)}"] textarea`)?.focus(); }
      if (act === "hide" && p) await store.updatePost(id, { hidden: !p.hidden });
      if (act === "del" && p) { if (b.dataset.sure) await store.deletePost(id); else { b.dataset.sure = "1"; b.textContent = "정말 삭제"; b.style.color = "#cc3a30"; } }
    } catch (err) { console.error(err); toast("처리하지 못했습니다: " + (err?.code || ""), "bad"); }
  });
  document.addEventListener("change", async (e) => {
    const s = e.target.closest('select[data-act="type"]'); if (!s) return;
    try { await store.updatePost(s.closest(".tq").dataset.id, { type: s.value }); toast("유형을 바꿨습니다."); } catch (err) { console.error(err); toast("바꾸지 못했습니다.", "bad"); }
  });
  document.addEventListener("submit", async (e) => {
    const f = e.target; if (!f.matches("form.reply")) return; e.preventDefault();
    const qid = f.dataset.reply, t = f.text.value.trim(), q = state.posts.find((p) => p.id === qid); if (!t || !q) return;
    f.querySelector("button").disabled = true;
    try { state.drafts[qid] = ""; state.openReply = null; await store.addPost({ kind: "a", parentId: qid, setId: q.setId, probId: q.probId, text: t, nick: "선생님", role: "teacher" }); toast("답변을 올렸습니다."); }
    catch (err) { console.error(err); state.drafts[qid] = t; state.openReply = qid; toast("올리지 못했습니다: " + (err?.code || ""), "bad"); renderFeed(); }
  });
}
function setTab(tab) {
  state.tab = tab; $$("#tabs button").forEach((b) => b.classList.toggle("on", b.dataset.tab === tab));
  ["feed", "stats", "students", "export"].forEach((t) => ($("#tab-" + t).hidden = t !== tab)); render();
}
