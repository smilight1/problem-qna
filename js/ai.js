// AI 답변: 문제·풀이·교재 쪽 색인을 근거로 답하고, 교재에 없으면 웹 검색으로 확인합니다.
import { getModel, aiAvailable } from "./store.js";
import { SUB_PAGES, TB_PAGES } from "./refs.js";
import { TYPES, classify } from "./classify.js";
import { AI } from "./config.js";

const SYSTEM = `너는 고등학교 1학년 「통합과학2」 Ⅱ단원(환경과 에너지) 수업의 질문 도우미다. 학생이 특정 문제를 풀다가 생긴 추가 질문에 답한다.

[답변 규칙]
1. 고1 학생이 이해할 수 있는 쉬운 한국어 존댓말로, 3~7문장 안에서 핵심부터 답한다. 필요하면 짧은 예시를 든다.
2. 먼저 아래 [부교재 쪽 색인]과 [교과서 쪽 색인], 그리고 [이 문제의 풀이]에서 근거를 찾는다. 근거가 있으면 답변 끝에 한 줄로 "📘 부교재 ○쪽 · 📗 교과서 ○쪽"처럼 실제로 참고할 쪽을 적는다. 색인에 없는 쪽 번호는 절대 지어내지 않는다.
3. 색인과 풀이에 없는 내용(교과 밖·심화·최신 정보)이면 웹 검색 도구로 확인해서 답하고, 답변 첫머리에 "교과서·부교재에는 없는 내용이에요."라고 밝힌다. 검색으로도 확실하지 않으면 모른다고 말하고 선생님께 여쭤보라고 안내한다.
4. 정답만 묻더라도 이유를 함께 설명한다. 파일에 오류가 있다고 표시된 문제(풀이에 '확인 필요'가 있는 문제)는 그 사실을 알려 준다.
5. 수업과 관계없는 요청, 개인 정보, 부적절한 내용에는 답하지 않고 수업 질문을 해 달라고 정중히 말한다.
6. 맨 마지막 줄에 아래 형식의 분류 줄을 반드시 붙인다(학생에게는 보이지 않는다).
[[유형:${TYPES.join("/")} 중 하나|개념:핵심 개념 낱말 1개(예: 엘니뇨, 열효율)|근거:교재 또는 외부]]`;

const index = () =>
  "[부교재 쪽 색인]\n" + SUB_PAGES.map(([p, s]) => `- ${p}: ${s}`).join("\n") +
  "\n\n[교과서 쪽 색인]\n" + TB_PAGES.map(([p, s]) => `- ${p}: ${s}`).join("\n");

function problemContext(set, prob) {
  const mark = { o: "옳음", x: "틀림", "": "" };
  return `[문제] ${set.title} · ${prob.label} · 주제: ${prob.topic}
[이 문제의 풀이]
핵심: ${prob.key.replace(/\n/g, " / ")}
${prob.steps.map((s) => `- ${s.l}${s.m ? `(${mark[s.m]})` : ""} ${s.s} → ${s.r}`).join("\n")}
정답: ${prob.ans}
이 문제의 복습 쪽: 부교재 ${prob.sub} / 교과서 ${prob.tb}`;
}

async function imagePart(url) {
  try {
    const blob = await (await fetch(url)).blob();
    const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(blob); });
    return { inlineData: { data, mimeType: blob.type || "image/webp" } };
  } catch { return null; }
}

export function parseTag(raw) {
  let text = (raw || "").trim(), type = null, concept = "", basis = "";
  const m = text.match(/\[\[\s*유형\s*:\s*([^|\]]+)\|\s*개념\s*:\s*([^|\]]*)\|\s*근거\s*:\s*([^\]]*)\]\]\s*$/);
  if (m) {
    text = text.slice(0, m.index).trim();
    const t = m[1].trim(); type = TYPES.find((x) => t.includes(x)) || null;
    concept = m[2].trim().slice(0, 20); basis = m[3].includes("외부") ? "외부" : "교재";
  }
  return { text, type, concept, basis };
}

// 질문 하나에 대한 AI 답변
export async function answerQuestion({ set, prob, question, thread = [] }) {
  if (!aiAvailable()) return null;
  const model = await getModel({ search: true, system: SYSTEM });
  const parts = [];
  const img = await imagePart(prob.img);
  if (img) parts.push(img);
  const prev = thread.length ? "\n[지금까지 달린 답변]\n" + thread.map((a) => `- (${a.role === "teacher" ? "교사" : a.role === "ai" ? "AI" : "학생"}) ${a.text}`).join("\n") : "";
  parts.push({ text: `${index()}\n\n${problemContext(set, prob)}${prev}\n\n[학생의 질문]\n${question}` });
  const result = await model.generateContent({ contents: [{ role: "user", parts }] });
  const resp = result.response;
  const parsed = parseTag(resp.text());
  const gm = resp.candidates?.[0]?.groundingMetadata;
  const sources = (gm?.groundingChunks || []).map((c) => c.web).filter((w) => w?.uri).slice(0, 5).map((w) => ({ uri: w.uri, title: (w.title || w.uri).slice(0, 80) }));
  const searchHtml = gm?.searchEntryPoint?.renderedContent || "";
  if (sources.length) parsed.basis = "외부";
  return { ...parsed, type: parsed.type || classify(question), sources, searchHtml: searchHtml.slice(0, 20000) };
}

// 교사용: 질문 목록을 보고 학생들이 어려워하는 부분 요약
export async function summarizeDifficulties(lines) {
  const model = await getModel({ system: "너는 고등학교 과학 교사를 돕는 수업 분석 조교다. 한국어로, 군더더기 없이 쓴다." });
  const prompt = `아래는 「통합과학2 Ⅱ. 환경과 에너지」 문제 풀이 수업에서 학생들이 남긴 질문 목록이다. (형식: [문제 | 주제 | 유형 | 공감 수] 질문)

${lines.join("\n")}

교사가 다음 수업을 준비할 수 있도록 정리하라.
1) 학생들이 가장 어려워하는 개념 3~5가지 — 각 항목마다 근거가 된 질문 유형과 문제 번호
2) 반복해서 나타나는 오개념이나 막히는 지점
3) 다음 수업에서 다시 짚으면 좋을 내용과 간단한 지도 제안
질문 목록에 없는 내용은 추측하지 말 것. 각 항목은 1~2문장으로 짧게.`;
  const result = await model.generateContent(prompt);
  return result.response.text();
}
export const AI_ON = () => aiAvailable() && AI.enabled;
