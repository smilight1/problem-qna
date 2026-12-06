import { APP } from "./config.js";
import * as store from "./store.js";
import { EXAMS, regrade, byStudent, itemStats, mark, fmt, fmtKey, score100, last, best, pct, shortRef, MARK_TXT } from "./exam-core.js";
import { studentPage, classPages, savePdf, printPages } from "./report.js";
import { $, $$, esc, ago, toast } from "./ui.js";

const state = { exam: EXAMS[0], attempts: [], authors: {}, settings: {}, tab: "students", detail: null, sort: "no" };

(async function start() {
  $("#appSub").textContent = [APP.title.replace("질문방", "모의시험"), APP.subtitle].join(" · ");
  if (store.DEMO) $("#demoBar").hidden = false;
  let me; try { me = await store.init({ teacher: true }); } catch (e) { console.error(e); return gate("접속에 실패했습니다. " + (e?.code || "")); }
  $("#loginBtn").onclick = async () => { try { enter(await store.teacherSignIn()); } catch (e) { console.error(e); gate("로그인하지 못했습니다. 팝업 차단을 풀고 다시 시도하세요. " + (e?.code || "")); } };
  $("#outBtn").onclick = async () => { await store.teacherSignOut(); location.reload(); };
  enter(me);
})();
function gate(msg) { $("#gate").hidden = false; $("#dash").hidden = true; if (msg) $("#gateMsg").textContent = msg; }
function enter(me) {
  if (!me) return gate();
  if (!me.isTeacher) return gate(`${me.email || "이 계정"} 은(는) 교사 계정으로 등록되어 있지 않습니다.`);
  $("#gate").hidden = true; $("#dash").hidden = false; $("#outBtn").hidden = store.DEMO; bind();
  const fail = (e) => { $("#live").className = "live off"; $("#live").textContent = "연결 끊김"; toast("데이터를 읽지 못했습니다: " + (e?.code || e?.message || ""), "bad"); };
  store.subscribeAttempts((a) => { state.attempts = regrade(a); $("#live").className = "live on"; $("#live").textContent = "실시간 연결됨"; render(); }, { all: true }, fail);
  store.subscribeAuthors((a) => { state.authors = a; render(); }, fail);
  store.subscribeExamSettings((s) => { state.settings = s || {}; renderOpen(); }, fail);
}
const rows = () => [...byStudent(state.attempts, state.exam.id).entries()].map(([uid, arr]) => ({ uid, arr, a: state.authors[uid] || {} }))
  .sort((x, y) => String(x.a.sid || "~").localeCompare(String(y.a.sid || "~"), "ko", { numeric: true }));
const name = (r) => `${r.a.sid || ""} ${r.a.name || "(이름 없음)"}`.trim();

function render() {
  $("#examTabs").innerHTML = EXAMS.map((e) => { const n = byStudent(state.attempts, e.id).size; return `<button type="button" data-exam="${e.id}" class="${e.id === state.exam.id ? "on" : ""}"><b>${esc(e.title)}</b><small>${e.items.length}문항 · 응시 ${n}명</small></button>`; }).join("");
  const rs = rows(), total = state.exam.items.length, firsts = rs.map((r) => r.arr[0]).filter(Boolean), lasts = rs.map((r) => last(r.arr));
  const avg = (xs) => (xs.length ? (xs.reduce((s, a) => s + a.correct, 0) / xs.length).toFixed(1) : "-");
  const unk = firsts.length ? (firsts.reduce((s, a) => s + a.unknown, 0) / firsts.length).toFixed(1) : "-";
  $("#kpis").innerHTML = [["응시 학생", rs.length + "명"], ["1차 평균", `${avg(firsts)} / ${total}`], ["마지막 시도 평균", `${avg(lasts)} / ${total}`], ["3차까지 응시", rs.filter((r) => r.arr[2]).length + "명"], ["1차 ‘모름’ 평균", unk + "문항"]]
    .map(([t, v]) => `<div class="kpi"><b>${v}</b><span>${t}</span></div>`).join("");
  if (state.tab === "students") renderStudents(rs, total);
  if (state.tab === "items") renderItems();
  if (state.tab === "pdf") renderPdf(rs);
}
function renderStudents(rs, total) {
  $("#stuTable").innerHTML = `<thead><tr><th>학번</th><th>이름</th><th>1차</th><th>2차</th><th>3차</th><th>최고</th><th>변화</th><th>모름(마지막)</th><th>최근 응시</th><th></th></tr></thead><tbody>${rs.map((r) => {
    const l = last(r.arr), b = best(r.arr), d = r.arr[0] && l !== r.arr[0] ? l.correct - r.arr[0].correct : null;
    return `<tr><td>${esc(r.a.sid || "-")}</td><td>${esc(r.a.name || "(이름 없음)")}</td>${[0, 1, 2].map((k) => r.arr[k]
      ? `<td><button type="button" class="scorebtn${state.detail === r.arr[k].id ? " on" : ""}" data-detail="${esc(r.arr[k].id)}">${r.arr[k].correct}/${total}<small>${score100(r.arr[k])}점</small></button></td>` : `<td class="none">-</td>`).join("")}
      <td><b>${b.correct}/${total}</b></td><td class="${d > 0 ? "up" : d < 0 ? "down" : ""}">${d == null ? "-" : (d > 0 ? "▲ " : d < 0 ? "▼ " : "") + Math.abs(d)}</td><td>${l.unknown}</td><td>${ago(l.createdAt)}</td>
      <td><button type="button" class="pill" data-pdf="${esc(r.uid)}">결과지 PDF</button></td></tr>`; }).join("") || `<tr><td colspan="10" class="hint">아직 응시한 학생이 없습니다. 학생이 제출하면 바로 나타납니다.</td></tr>`}</tbody>`;
  renderDetail();
}
function renderDetail() {
  const a = state.attempts.find((x) => x.id === state.detail), box = $("#detail");
  if (!a || a.examId !== state.exam.id) { box.innerHTML = ""; return; }
  const au = state.authors[a.uid] || {};
  box.innerHTML = `<div class="card detail"><header><h3>${esc(au.sid || "")} ${esc(au.name || "(이름 없음)")} · ${a.n}차 시도 <small>${a.correct}/${a.total} · 모름 ${a.unknown}</small></h3>
    <span><button type="button" class="pill" data-delatt="${esc(a.id)}">이 응시 기록 삭제</button> <button type="button" class="pill" data-detail="">닫기</button></span></header>
    <div class="ansgrid">${state.exam.items.map((p, i) => { const v = a.answers?.[p.id], m = mark(p, v); return `<div class="${m === "o" ? "o" : m === "?" ? "u" : "x"}" title="${esc(p.topic)}"><b>${i + 1}</b><span>${esc(fmt(p, v))}</span><em>${m === "o" ? "○" : `정답 ${esc(fmtKey(p))}`}</em></div>`; }).join("")}</div>
    <p class="hint">기록을 삭제하면 그 학생은 해당 차수를 다시 응시할 수 있습니다.</p></div>`;
}
const pbar = (v, cls = "") => `<span class="pb ${cls}"><i style="width:${v}%"></i></span><b>${v}%</b>`;
function renderItems() {
  const st = itemStats(state.exam, state.attempts), n = st[0]?.n || 0;
  const list = (xs, key, cls) => xs.length ? `<ol class="rank">${xs.map((s) => `<li><span><b>${esc(s.p.short)}번</b> ${esc(s.p.topic)}<small>부교재 ${esc(shortRef(s.p.sub))} · 교과서 ${esc(shortRef(s.p.tb))}</small></span><span class="rv">${pbar(s[key], cls)}</span></li>`).join("")}</ol>` : `<p class="hint">아직 자료가 없습니다.</p>`;
  $("#hardItems").innerHTML = n ? list(st.slice().sort((a, b) => a.first - b.first).slice(0, 5), "first", "bad") : `<p class="hint">아직 자료가 없습니다.</p>`;
  $("#unkItems").innerHTML = n ? list(st.slice().sort((a, b) => b.unknown - a.unknown).filter((s) => s.unknown).slice(0, 5), "unknown", "unk") : `<p class="hint">아직 자료가 없습니다.</p>`;
  const sorted = st.slice(); if (state.sort === "hard") sorted.sort((a, b) => a.first - b.first); if (state.sort === "unk") sorted.sort((a, b) => b.unknown - a.unknown);
  $("#itemSortHint").textContent = `1차 응시 ${n}명 기준 · 마지막 정답률은 학생별 마지막 시도 기준`;
  $("#itemTable").innerHTML = `<thead><tr><th>문항</th><th>주제</th><th>1차 정답률</th><th>마지막 정답률</th><th>모름(1차)</th><th>많이 고른 오답</th><th>정답</th><th>복습할 곳</th></tr></thead><tbody>${sorted.map((s) =>
    `<tr><td><a href="index.html#${esc(s.p.id)}" target="_blank" rel="noopener">${esc(s.p.short)}</a></td><td>${esc(s.p.topic)}</td><td class="pc">${pbar(s.first, s.first < 50 ? "bad" : "")}</td><td class="pc">${pbar(s.final, "fin")}</td><td class="pc">${pbar(s.unknown, "unk")}</td><td>${s.topWrong ? `${esc(s.topWrong[0])} <small>(${s.topWrong[1]}명)</small>` : "-"}</td><td>${esc(fmtKey(s.p))}</td><td><small>부 ${esc(shortRef(s.p.sub))} / 교 ${esc(shortRef(s.p.tb))}</small></td></tr>`).join("")}</tbody>`;
}
function renderPdf(rs) {
  const sel = $("#pdfOne"), cur = sel.value;
  sel.innerHTML = rs.map((r) => `<option value="${esc(r.uid)}">${esc(name(r))}</option>`).join("") || `<option value="">응시 학생 없음</option>`;
  if (rs.some((r) => r.uid === cur)) sel.value = cur;
  ["pdfAll", "pdfOneBtn", "pdfClass"].forEach((id) => ($("#" + id).disabled = !rs.length));
  renderOpen();
}
function renderOpen() {
  $("#openBox").innerHTML = EXAMS.map((e) => { const c = !!state.settings?.[e.id]?.closed; return `<label class="sw"><input type="checkbox" data-open="${e.id}" ${c ? "" : "checked"}> ${esc(e.title)} <b class="${c ? "down" : "up"}">${c ? "닫힘" : "열림"}</b></label>`; }).join("");
}
const fileSafe = (s) => s.replace(/[\\/:*?"<>|]/g, "_");
async function pdf(kind, uid) {
  const rs = rows(), ex = state.exam, msg = $("#pdfMsg");
  let pages, fname;
  if (kind === "class") { pages = classPages(ex, state.authors, state.attempts); fname = `${ex.title}_학급분석.pdf`; }
  else { const pick = uid ? rs.filter((r) => r.uid === uid) : rs; if (!pick.length) return; pages = pick.map((r) => studentPage(ex, r.a, r.arr)); fname = uid ? `${ex.title}_결과지_${name(pick[0])}.pdf` : `${ex.title}_학생별결과지.pdf`; }
  toast("PDF를 만드는 중입니다…"); msg.textContent = "PDF를 만드는 중입니다…";
  try { await savePdf(pages, fileSafe(fname), (i, n) => (msg.textContent = `PDF를 만드는 중입니다… ${i}/${n}쪽`)); msg.textContent = `${fname} (${pages.length}쪽)을 내려받았습니다.`; toast("PDF를 내려받았습니다."); }
  catch (e) { console.error(e); msg.textContent = "PDF를 만들지 못했습니다. 아래 ‘인쇄’를 이용해 주세요. " + (e?.message || ""); toast("PDF를 만들지 못했습니다.", "bad"); }
}
let bound = false;
function bind() {
  if (bound) return; bound = true;
  $("#examTabs").onclick = (e) => { const b = e.target.closest("[data-exam]"); if (b) { state.exam = EXAMS.find((x) => x.id === b.dataset.exam); state.detail = null; render(); } };
  $("#tabs").onclick = (e) => { const b = e.target.closest("[data-tab]"); if (!b) return; state.tab = b.dataset.tab; $$("#tabs button").forEach((x) => x.classList.toggle("on", x === b)); ["students", "items", "pdf"].forEach((t) => ($("#tab-" + t).hidden = t !== state.tab)); render(); };
  document.addEventListener("change", async (e) => {
    if (e.target.name === "isort") { state.sort = e.target.value; renderItems(); }
    if (e.target.dataset.open) { try { await store.setExamClosed(e.target.dataset.open, !e.target.checked); toast(e.target.checked ? "시험을 열었습니다." : "시험을 닫았습니다."); } catch (err) { console.error(err); toast("바꾸지 못했습니다: " + (err?.code || ""), "bad"); } }
  });
  document.addEventListener("click", async (e) => {
    const d = e.target.closest("[data-detail]"); if (d) { state.detail = d.dataset.detail || null; render(); if (state.detail) $("#detail").scrollIntoView({ behavior: "smooth", block: "nearest" }); return; }
    const p = e.target.closest("[data-pdf]"); if (p) return pdf("student", p.dataset.pdf);
    const del = e.target.closest("[data-delatt]");
    if (del) { if (!del.dataset.sure) { del.dataset.sure = "1"; del.textContent = "정말 삭제 (되돌릴 수 없음)"; del.style.color = "#cc3a30"; return; }
      try { await store.deleteAttempt(del.dataset.delatt); state.detail = null; toast("응시 기록을 삭제했습니다."); } catch (err) { console.error(err); toast("삭제하지 못했습니다: " + (err?.code || ""), "bad"); } }
  });
  $("#pdfAll").onclick = () => pdf("student"); $("#pdfOneBtn").onclick = () => pdf("student", $("#pdfOne").value); $("#pdfClass").onclick = () => pdf("class");
  const pv = (pages) => { $("#pdfPreview").innerHTML = `<p class="hint">미리 보기 (${pages.length}쪽) · <button type="button" class="link" id="pvClose">닫기</button></p>` + pages.join(""); $("#pvClose").onclick = () => ($("#pdfPreview").innerHTML = ""); $("#pdfPreview").scrollIntoView({ behavior: "smooth", block: "start" }); };
  $("#pvStudent").onclick = () => { const u = $("#pdfOne").value, rs = rows().filter((r) => r.uid === u); if (rs.length) pv(rs.map((r) => studentPage(state.exam, r.a, r.arr))); };
  $("#pvClass").onclick = () => pv(classPages(state.exam, state.authors, state.attempts));
  $("#printAll").onclick = () => printPages(rows().map((r) => studentPage(state.exam, r.a, r.arr)));
  $("#printClass").onclick = () => printPages(classPages(state.exam, state.authors, state.attempts));
}
