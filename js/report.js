// 결과지(PDF) 만들기: 화면 밖에 A4 크기 쪽을 그린 뒤 그림으로 찍어 PDF에 넣습니다(한글 글꼴 문제 없음).
import { APP } from "./config.js";
import { esc } from "./ui.js";
import { byStudent, itemStats, mark, fmt, fmtKey, shortRef, score100, last, best, pct, MARK_TXT } from "./exam-core.js";

const today = () => { const d = new Date(); return `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`; };
const head = (exam, sub) => `<header class="rp-head"><div><small>${esc(APP.title.replace("질문방", "모의시험"))}${APP.school ? " · " + esc(APP.school) : ""}</small><h1>${esc(exam.title)}</h1></div><div class="rp-sub">${sub}<br><span>${today()}</span></div></header>`;
const cellMark = (m) => `<td class="mk ${m === "o" ? "o" : m === "x" ? "x" : m === "?" ? "u" : ""}">${MARK_TXT[m]}</td>`;

// 학생 한 명의 결과지 (1쪽)
export function studentPage(exam, author, arr) {
  const tries = [0, 1, 2].map((i) => arr[i] || null), lastA = last(arr), bestA = best(arr);
  const dense = exam.items.length > 18;
  const weakAll = exam.items.filter((p) => mark(p, lastA.answers?.[p.id]) !== "o"), weak = weakAll.slice(0, dense ? 8 : 9);
  return `<section class="pdf-page">
    ${head(exam, `<b>${esc(author?.sid || "")} ${esc(author?.name || "(이름 없음)")}</b>`)}
    <div class="rp-scores">${tries.map((a, i) => `<div class="${a ? "" : "none"}${a && a === bestA ? " best" : ""}"><span>${i + 1}차 시도</span><b>${a ? `${a.correct}<i>/${a.total}</i>` : "미응시"}</b>${a ? `<em>${score100(a)}점 · 모름 ${a.unknown}</em>` : ""}</div>`).join("")}
      <div class="sum"><span>변화</span><b>${tries[0] && lastA !== tries[0] ? `${lastA.correct - tries[0].correct >= 0 ? "+" : ""}${lastA.correct - tries[0].correct}<i>문항</i>` : "-"}</b><em>1차 → 마지막 시도</em></div></div>
    <table class="rp-table${dense ? " dense" : ""}"><thead><tr><th>문항</th><th class="l">주제</th><th>1차</th><th>2차</th><th>3차</th><th>정답</th><th class="l">복습할 곳 (부교재 / 교과서)</th></tr></thead><tbody>
      ${exam.items.map((p) => `<tr><td>${esc(p.short)}</td><td class="l">${esc(p.topic)}</td>${tries.map((a) => cellMark(a ? mark(p, a.answers?.[p.id]) : "-")).join("")}<td>${esc(fmtKey(p))}</td><td class="l ref">부 ${esc(shortRef(p.sub))} / 교 ${esc(shortRef(p.tb))}</td></tr>`).join("")}
    </tbody></table>
    <div class="rp-weak"><h3>다시 공부하면 좋은 내용 <small>마지막 시도에서 틀렸거나 ‘모름’을 고른 문항</small></h3>
      ${weak.length ? `<ul>${weak.map((p) => `<li><b>${esc(p.short)}번 ${esc(p.topic)}</b> — 부교재 ${esc(shortRef(p.sub))}, 교과서 ${esc(shortRef(p.tb))}</li>`).join("")}${weakAll.length > weak.length ? `<li>그 밖에 ${weakAll.length - weak.length}문항 (위 표의 ✕·모름 표시 참고)</li>` : ""}</ul>` : `<p>마지막 시도에서 모든 문항을 맞혔습니다. 잘했어요!</p>`}</div>
    <footer class="rp-foot">○ 맞음 · ✕ 틀림 · 모름 = ‘모름’ 선택 · - 미응시</footer>
  </section>`;
}

// 학급 분석 보고서 (여러 쪽)
export function classPages(exam, authors, attempts) {
  const groups = byStudent(attempts, exam.id), rows = [...groups.entries()].map(([uid, arr]) => ({ uid, arr, a: authors[uid] || {} }))
    .sort((x, y) => String(x.a.sid || "~").localeCompare(String(y.a.sid || "~"), "ko", { numeric: true }));
  const firsts = rows.map((r) => r.arr[0]).filter(Boolean), lasts = rows.map((r) => last(r.arr));
  const avg = (xs) => (xs.length ? (xs.reduce((s, a) => s + a.correct, 0) / xs.length).toFixed(1) : "-");
  const stats = itemStats(exam, attempts), hard = stats.slice().sort((a, b) => a.first - b.first).slice(0, 5), unk = stats.slice().sort((a, b) => b.unknown - a.unknown).filter((s) => s.unknown).slice(0, 5);
  const total = exam.items.length, bins = [0, 0, 0, 0, 0]; lasts.forEach((a) => bins[Math.min(4, Math.floor(score100(a) / 20))]++);
  const bmax = Math.max(1, ...bins);
  const pages = [];
  pages.push(`<section class="pdf-page">${head(exam, "<b>학급 분석 보고서</b>")}
    <div class="rp-scores"><div><span>응시 학생</span><b>${rows.length}<i>명</i></b></div><div><span>1차 평균</span><b>${avg(firsts)}<i>/${total}</i></b></div><div class="best"><span>마지막 시도 평균</span><b>${avg(lasts)}<i>/${total}</i></b></div><div class="sum"><span>3차까지 응시</span><b>${rows.filter((r) => r.arr[2]).length}<i>명</i></b></div></div>
    <div class="rp-two"><div><h3>점수 분포 <small>마지막 시도, 100점 환산</small></h3><div class="rp-bins">${bins.map((n, i) => `<div><i style="height:${(n / bmax) * 100}%"></i><b>${n}</b><span>${i * 20}~${i === 4 ? 100 : i * 20 + 19}</span></div>`).join("")}</div></div>
      <div><h3>정답률이 낮은 문항 <small>1차 시도</small></h3><ol class="rp-list">${hard.map((s) => `<li><b>${esc(s.p.short)}번 ${esc(s.p.topic)}</b><span>${s.first}%</span></li>`).join("")}</ol>
      <h3>‘모름’이 많은 문항 <small>1차 시도</small></h3><ol class="rp-list">${unk.map((s) => `<li><b>${esc(s.p.short)}번 ${esc(s.p.topic)}</b><span>${s.unknown}%</span></li>`).join("") || "<li>없음</li>"}</ol></div></div>
    <h3 class="rp-h">문항별 분석</h3>
    <table class="rp-table dense"><thead><tr><th>문항</th><th class="l">주제</th><th>1차 정답률</th><th>마지막 정답률</th><th>모름(1차)</th><th>많이 고른 오답</th><th>정답</th></tr></thead><tbody>
    ${stats.map((s) => `<tr><td>${esc(s.p.short)}</td><td class="l">${esc(s.p.topic)}</td><td class="${s.first < 50 ? "x" : ""}">${s.first}%</td><td>${s.final}%</td><td class="${s.unknown >= 30 ? "u" : ""}">${s.unknown}%</td><td>${s.topWrong ? `${esc(s.topWrong[0])} (${s.topWrong[1]}명)` : "-"}</td><td>${esc(fmtKey(s.p))}</td></tr>`).join("")}</tbody></table>
    <footer class="rp-foot">정답률 50% 미만은 붉게, ‘모름’ 30% 이상은 노랗게 표시했습니다.</footer></section>`);
  const PER = 30;
  for (let i = 0; i < rows.length; i += PER) pages.push(`<section class="pdf-page">${head(exam, `<b>학생별 점수</b> ${rows.length > PER ? `(${i / PER + 1}/${Math.ceil(rows.length / PER)})` : ""}`)}
    <table class="rp-table"><thead><tr><th>학번</th><th class="l">이름</th><th>1차</th><th>2차</th><th>3차</th><th>최고</th><th>변화</th><th>모름(마지막)</th></tr></thead><tbody>
    ${rows.slice(i, i + PER).map((r) => { const l = last(r.arr), b = best(r.arr), d = r.arr[0] && l !== r.arr[0] ? l.correct - r.arr[0].correct : null;
      return `<tr><td>${esc(r.a.sid || "-")}</td><td class="l">${esc(r.a.name || "(이름 없음)")}</td>${[0, 1, 2].map((k) => `<td>${r.arr[k] ? `${r.arr[k].correct}/${total}` : "-"}</td>`).join("")}<td><b>${b.correct}/${total}</b></td><td>${d == null ? "-" : (d >= 0 ? "+" : "") + d}</td><td>${l.unknown}</td></tr>`; }).join("")}</tbody></table></section>`);
  return pages;
}

let libs = null;
function loadLibs() {
  const one = (src) => new Promise((res, rej) => { const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = () => rej(new Error(src + " 를 불러오지 못했습니다")); document.head.append(s); });
  return (libs ||= Promise.all([one("js/vendor/html2canvas.min.js"), one("js/vendor/jspdf.umd.min.js")]));
}
// pages: 쪽 HTML 문자열 배열 → PDF 파일로 내려받기
export async function savePdf(pages, filename, onProgress) {
  await loadLibs();
  const host = document.createElement("div"); host.className = "pdf-host"; document.body.append(host);
  const pdf = new window.jspdf.jsPDF({ unit: "mm", format: "a4", compress: true });
  try {
    for (let i = 0; i < pages.length; i++) {
      host.innerHTML = pages[i];
      const canvas = await window.html2canvas(host.firstElementChild, { scale: 2, backgroundColor: "#ffffff", logging: false });
      if (i) pdf.addPage();
      pdf.addImage(canvas.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 210, 297);
      onProgress?.(i + 1, pages.length);
      await new Promise((r) => setTimeout(r, 0));
    }
    pdf.save(filename);
  } finally { host.remove(); }
}
// 인쇄 창으로 보내기(브라우저의 "PDF로 저장" 사용) — 내려받기가 안 될 때의 대안
export function printPages(pages) {
  let box = document.getElementById("printBox"); if (!box) { box = document.createElement("div"); box.id = "printBox"; document.body.append(box); }
  box.innerHTML = pages.join(""); window.print();
}
