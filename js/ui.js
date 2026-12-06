// 화면 공통 도구
export const $ = (s, el = document) => el.querySelector(s);
export const $$ = (s, el = document) => [...el.querySelectorAll(s)];
export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export function rich(s) {           // 줄바꿈·굵게만 허용 (그 밖의 HTML은 모두 글자로 표시)
  return esc(s).replace(/\*\*(.+?)\*\*/g, "<b>$1</b>").replace(/\n/g, "<br>");
}
export function ago(ms) {
  const d = (Date.now() - ms) / 1000;
  if (d < 45) return "방금";
  if (d < 3600) return Math.floor(d / 60) + "분 전";
  if (d < 86400) return Math.floor(d / 3600) + "시간 전";
  const t = new Date(ms); return `${t.getMonth() + 1}/${t.getDate()} ${String(t.getHours()).padStart(2, "0")}:${String(t.getMinutes()).padStart(2, "0")}`;
}
export function toast(msg, kind = "") {
  let box = $("#toasts"); if (!box) { box = document.createElement("div"); box.id = "toasts"; document.body.append(box); }
  const el = document.createElement("div"); el.className = "toast " + kind; el.textContent = msg; box.append(el);
  setTimeout(() => el.classList.add("out"), 2600); setTimeout(() => el.remove(), 3100);
}
export const ROLE = { ai: ["AI 도우미", "ai"], teacher: ["선생님", "teacher"], student: ["학생", "student"] };
export const TYPE_CLASS = { "개념 이해": "t1", "용어 뜻": "t2", "자료 해석": "t3", "계산": "t4", "보기 판단": "t5", "정답·오류": "t6", "심화·교과 밖": "t7", "기타": "t8" };
export const chip = (type) => type ? `<span class="chip ${TYPE_CLASS[type] || "t8"}">${esc(type)}</span>` : "";

// 답변 하나 그리기 (학생·교사 화면 공용)
export function answerHTML(a, { who = "", tools = "" } = {}) {
  const [label, cls] = ROLE[a.role] || ROLE.student;
  const src = (a.sources || []).length
    ? `<div class="src"><span>찾아본 자료</span>${a.sources.map((s) => `<a href="${esc(/^https?:\/\//.test(s.uri) ? s.uri : "#")}" target="_blank" rel="noopener noreferrer">${esc(s.title)}</a>`).join("")}</div>` : "";
  const outside = a.role === "ai" && a.basis === "외부" ? `<span class="tag out">교재 밖 내용</span>` : "";
  // Google 검색 제안은 약관상 표시해야 하므로, 안전하게 격리된 틀(iframe) 안에 그립니다.
  const search = a.searchHtml ? `<iframe class="gsearch" sandbox="allow-popups allow-popups-to-escape-sandbox" srcdoc="${esc(a.searchHtml)}" title="Google 검색 제안"></iframe>` : "";
  return `<div class="ans ${cls}${a.hidden ? " hidden-post" : ""}" data-id="${esc(a.id)}">
    <div class="ans-head"><span class="badge ${cls}">${label}</span><b>${esc(a.role === "ai" ? "" : a.nick || "")}</b>${who}${outside}<time>${ago(a.createdAt)}</time>${tools}</div>
    <div class="ans-body">${rich(a.text)}</div>${src}${search}</div>`;
}
export function solutionHTML(p) {
  const mk = { o: `<i class="mk o">○</i>`, x: `<i class="mk x">✕</i>`, "": "" };
  return `<div class="keybox"><b>핵심</b>${rich(p.key)}</div>
  <ol class="steps">${p.steps.map((s) => `<li class="${s.m || "n"}"><span class="lab">${esc(s.l)}</span>${mk[s.m]}<div><b>${esc(s.s)}</b>${s.r ? `<p>${esc(s.r)}</p>` : ""}</div></li>`).join("")}</ol>
  <div class="ansbar"><span>정답</span>${esc(p.ans)}</div>`;
}
export const refsHTML = (p) => `<div class="refs"><div><span class="rb sub">부교재</span>${esc(p.sub)}</div><div><span class="rb tb">교과서</span>${esc(p.tb)}</div></div>`;
