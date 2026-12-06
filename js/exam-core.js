// 모의시험 공통: 채점, 표시, 통계
import { SETS } from "./data.js";
export const EXAMS = SETS.map((s) => ({ ...s, items: s.problems.filter((p) => p.k) }));
export const examById = (id) => EXAMS.find((e) => e.id === id);
const C = "①②③④⑤";
export const UNKNOWN = "?";
const norm = (v) => [...String(v || "")].filter((c) => "ㄱㄴㄷ".includes(c)).sort().join("");
export function isCorrect(p, v) {
  if (v == null || v === UNKNOWN) return false;
  return p.k.t === "mc" ? Number(v) === p.k.a : norm(v) === norm(p.k.a) && norm(v) !== "";
}
export const mark = (p, v) => (v == null ? "-" : v === UNKNOWN ? "?" : isCorrect(p, v) ? "o" : "x");
export function grade(exam, answers) {
  let correct = 0, unknown = 0;
  exam.items.forEach((p) => { const v = answers[p.id]; if (v === UNKNOWN) unknown++; else if (isCorrect(p, v)) correct++; });
  return { correct, unknown, total: exam.items.length };
}
export function fmt(p, v) {
  if (v == null) return "-"; if (v === UNKNOWN) return "모름";
  return p.k.t === "mc" ? C[Number(v) - 1] || "-" : [...norm(v)].join(", ") || "-";
}
export const fmtKey = (p) => fmt(p, p.k.a);
export const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0);
export const score100 = (a) => pct(a.correct, a.total);
// "23~24쪽 — 먹이 관계… / 31쪽 — …" → "23~24쪽, 31쪽"
export const shortRef = (t) => String(t || "").split(" / ").map((x) => {
  const s = x.split(" — ")[0].trim();
  if (s.includes("쪽 번호 없음")) return s.includes("대기 대순환") ? "30쪽 앞 두 장" : "30쪽 바로 앞 장";
  return s;
}).join(", ");
export const MARK_TXT = { o: "○", x: "✕", "?": "모름", "-": "-" };

// 학생별 응시 기록 묶기: { uid: [1차, 2차, 3차] }
export function byStudent(attempts, examId) {
  const m = new Map();
  attempts.filter((a) => a.examId === examId).forEach((a) => { const r = m.get(a.uid) || []; r[a.n - 1] = a; m.set(a.uid, r); });
  return m;
}
export const last = (arr) => arr.filter(Boolean).slice(-1)[0];
export const best = (arr) => arr.filter(Boolean).reduce((b, a) => (!b || a.correct > b.correct ? a : b), null);

// 문항별 통계
export function itemStats(exam, attempts) {
  const groups = byStudent(attempts, exam.id), firsts = [], lasts = [];
  groups.forEach((arr) => { if (arr[0]) firsts.push(arr[0]); const l = last(arr); if (l) lasts.push(l); });
  return exam.items.map((p) => {
    const f = firsts.map((a) => a.answers?.[p.id]), l = lasts.map((a) => a.answers?.[p.id]);
    const wrong = new Map();
    f.forEach((v) => { if (v != null && v !== UNKNOWN && !isCorrect(p, v)) { const k = fmt(p, v); wrong.set(k, (wrong.get(k) || 0) + 1); } });
    const topWrong = [...wrong.entries()].sort((a, b) => b[1] - a[1])[0] || null;
    return { p, n: f.length, first: pct(f.filter((v) => isCorrect(p, v)).length, f.length), final: pct(l.filter((v) => isCorrect(p, v)).length, l.length),
      unknown: pct(f.filter((v) => v === UNKNOWN).length, f.length), unknownN: f.filter((v) => v === UNKNOWN).length, topWrong };
  });
}

// 점수는 학생 기기에서 계산되어 저장되므로, 교사 화면에서는 답안으로 다시 채점해서 씁니다.
export function regrade(attempts) {
  return attempts.map((a) => { const ex = examById(a.examId); return ex ? { ...a, ...grade(ex, a.answers || {}) } : a; });
}
