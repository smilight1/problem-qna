// 데이터 저장소: Firebase(실제 운영) 또는 체험 모드(localStorage) 중 하나로 동작합니다.
import { firebaseConfig, TEACHER_EMAILS, AI } from "./config.js";
import { SETS } from "./data.js";

const V = "13.4.0";
const CDN = (name) => `https://www.gstatic.com/firebasejs/${V}/firebase-${name}.js`;
export const DEMO = !firebaseConfig.apiKey;

let fb = null;            // firebase 모듈과 인스턴스 묶음
let me = null;            // { uid, email, isTeacher }
const listeners = { posts: new Set(), authors: new Set(), attempts: new Set(), settings: new Set() };

/* ───────────── 체험 모드 ───────────── */
const LS_POSTS = "qna-demo-posts", LS_AUTH = "qna-demo-authors", LS_UID = "qna-demo-uid", LS_ATT = "qna-demo-attempts", LS_SET = "qna-demo-settings";
const bc = ("BroadcastChannel" in self) ? new BroadcastChannel("qna-demo") : null;
const mem = {};          // 저장소를 쓸 수 없는 환경에서는 메모리에 보관
const rawGet = (k) => { try { const v = localStorage.getItem(k); if (v != null) return v; } catch {} return k in mem ? mem[k] : null; };
const rawSet = (k, v) => { mem[k] = v; try { localStorage.setItem(k, v); } catch {} };
const lsGet = (k, d) => { try { return JSON.parse(rawGet(k)) ?? d; } catch { return d; } };
const lsSet = (k, v) => rawSet(k, JSON.stringify(v));
const cast = () => bc?.postMessage({ posts: rawGet(LS_POSTS), authors: rawGet(LS_AUTH), attempts: rawGet(LS_ATT), settings: rawGet(LS_SET) });
function demoEmit() {
  const posts = lsGet(LS_POSTS, []), authors = lsGet(LS_AUTH, {});
  listeners.posts.forEach((cb) => cb(posts));
  listeners.authors.forEach((cb) => cb(authors));
  listeners.attempts.forEach((cb) => cb(cb.all ? lsGet(LS_ATT, []) : lsGet(LS_ATT, []).filter((a) => a.uid === me?.uid)));
  listeners.settings.forEach((cb) => cb(lsGet(LS_SET, {})));
}
function demoSave(posts) { lsSet(LS_POSTS, posts); demoEmit(); cast(); }
// 체험 모드용 예시 응시 기록 (학생 8명, 세트마다 1~3차)
function demoSeedAttempts() {
  if (rawGet(LS_ATT)) return;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const studs = [["s1", 0.55], ["s2", 0.4], ["s3", 0.75], ["s4", 0.6], ["s5", 0.3], ["s6", 0.85], ["s7", 0.5], ["s8", 0.65]];
  const out = [], now = Date.now();
  SETS.forEach((set, si) => {
    const probs = set.problems.filter((p) => p.k);
    studs.forEach(([uid, skill], ui) => {
      const tries = 1 + Math.floor(rnd() * 3); if (si === 2 && ui % 3 === 0) return;
      const known = {};
      for (let n = 1; n <= tries; n++) {
        const answers = {}; let correct = 0, unknown = 0;
        probs.forEach((p, pi) => {
          const hard = 0.25 * Math.sin(pi * 1.7 + si) ;                      // 문항마다 난이도 차이
          const ok = known[p.id] || rnd() < skill + hard + (n - 1) * 0.12;
          if (ok) { known[p.id] = rnd() < 0.9; answers[p.id] = p.k.a; correct++; }
          else if (rnd() < 0.3) { answers[p.id] = "?"; unknown++; }
          else answers[p.id] = p.k.t === "mc" ? ((p.k.a + Math.floor(rnd() * 4)) % 5) + 1 : (p.k.a === "ㄱㄴㄷ" ? "ㄱㄴ" : "ㄱㄴㄷ");
        });
        out.push({ id: `${uid}_${set.id}_${n}`, uid, examId: set.id, n, answers, correct, total: probs.length, unknown, createdAt: now - (4 - n) * 3600000 - ui * 240000 });
      }
    });
  });
  lsSet(LS_ATT, out);
  const a = lsGet(LS_AUTH, {});
  Object.assign(a, { s4: { sid: "20304", name: "최민준", nick: "민준" }, s5: { sid: "20309", name: "정유나", nick: "익명" }, s6: { sid: "20311", name: "강지호", nick: "지호" }, s7: { sid: "20318", name: "윤서아", nick: "서아" }, s8: { sid: "20325", name: "임도현", nick: "익명" } });
  lsSet(LS_AUTH, a);
}
function demoSeed() {
  if (rawGet(LS_POSTS)) { demoSeedAttempts(); return; }
  const t = Date.now(), m = 60000;
  const q = (id, setId, probId, text, nick, uid, type, concept, ago, extra = {}) =>
    ({ id, kind: "q", setId, probId, text, nick, uid, role: "student", type, concept, createdAt: t - ago * m, me2: [], solved: false, hidden: false, aiStatus: "off", ...extra });
  const a = (id, parentId, setId, probId, text, nick, uid, role, ago, extra = {}) =>
    ({ id, kind: "a", parentId, setId, probId, text, nick, uid, role, createdAt: t - ago * m, hidden: false, ...extra });
  lsSet(LS_AUTH, { s1: { sid: "20301", name: "김하늘", nick: "하늘" }, s2: { sid: "20315", name: "박도윤", nick: "익명" }, s3: { sid: "20322", name: "이서연", nick: "서연" } });
  lsSet(LS_POSTS, [
    q("d1", "exam", "exam-01", "성게가 줄면 불가사리는 왜 줄어드나요? 다른 먹이를 먹으면 되지 않나요?", "하늘", "s1", "개념 이해", "생태계평형", 55, { me2: ["s2", "s3"] }),
    a("d1a", "d1", "exam", "exam-01", "문제 조건에서 ‘제시된 조건 이외는 고려하지 않는다’고 했어요. 그래서 불가사리의 먹이는 성게뿐이라고 보고, 먹이가 줄면 불가사리도 줄어든다고 판단합니다.\n📘 부교재 24쪽 · 📗 교과서 83쪽(평형 회복 과정)", "AI 도우미", "ai", "ai", 54, { basis: "교재" }),
    q("d2", "exam", "exam-02", "엘니뇨 때 서태평양은 왜 비가 적게 와요?", "익명", "s2", "개념 이해", "엘니뇨", 40, { me2: ["s1"] }),
    a("d2a", "d2", "exam", "exam-02", "따뜻한 물이 동쪽으로 옮겨 가서 상승 기류가 생기는 곳도 동쪽으로 이동하기 때문이야!", "서연", "s3", "student", 35),
    q("d3", "u1", "u1-10", "A가 25인 건 어떻게 계산해요? 66에서 뭘 빼는 건지 모르겠어요", "서연", "s3", "계산", "지구 열수지", 22, { me2: ["s1", "s2"] }),
    q("d4", "u2", "u2-11", "열효율이 왜 W를 Q1으로 나누는 거예요? Q2로 나누면 안 되나요?", "하늘", "s1", "개념 이해", "열효율", 12),
    q("d5", "u2", "u2-03", "ⓐ방향이 어느 쪽인지 그림을 봐도 잘 모르겠어요", "익명", "s2", "자료 해석", "전자기 유도", 5),
    q("d6", "u1", "u1-10", "잠열이 뭐예요?", "익명", "s2", "용어 뜻", "지구 열수지", 3)
  ]);
  demoSeedAttempts();
}

/* ───────────── 초기화 ───────────── */
export async function init({ teacher = false } = {}) {
  if (DEMO) {
    demoSeed();
    let uid = rawGet(LS_UID);
    if (!uid) { uid = "u" + Math.random().toString(36).slice(2, 10); rawSet(LS_UID, uid); }
    me = { uid, email: teacher ? "demo-teacher" : null, isTeacher: teacher };
    if (bc) bc.onmessage = (e) => { const d = e.data; if (d && typeof d === "object") { if (d.ask) { cast(); return; } if (d.posts) mem[LS_POSTS] = d.posts; if (d.authors) mem[LS_AUTH] = d.authors; if (d.attempts) mem[LS_ATT] = d.attempts; if (d.settings) mem[LS_SET] = d.settings; } demoEmit(); };
    bc?.postMessage({ ask: 1 });
    addEventListener("storage", demoEmit);
    return me;
  }
  const [app, auth, fs] = await Promise.all([import(CDN("app")), import(CDN("auth")), import(CDN("firestore"))]);
  const fapp = app.initializeApp(firebaseConfig);
  if (AI.recaptchaSiteKey) {
    try {
      const ac = await import(CDN("app-check"));
      ac.initializeAppCheck(fapp, { provider: new ac.ReCaptchaEnterpriseProvider(AI.recaptchaSiteKey), isTokenAutoRefreshEnabled: true });
    } catch (e) { console.warn("App Check 초기화 실패", e); }
  }
  fb = { app: fapp, authMod: auth, fs, auth: auth.getAuth(fapp), db: fs.getFirestore(fapp) };
  const user = await new Promise((res) => { const off = auth.onAuthStateChanged(fb.auth, (u) => { off(); res(u); }); });
  if (teacher) {
    me = user && !user.isAnonymous ? toMe(user) : null;
  } else {
    const u = user || (await auth.signInAnonymously(fb.auth)).user;
    me = toMe(u);
  }
  return me;
}
function toMe(u) {
  const email = u.email || null;
  return { uid: u.uid, email, isTeacher: !!email && TEACHER_EMAILS.map((e) => e.toLowerCase()).includes(email.toLowerCase()) };
}
export const currentUser = () => me;

export async function teacherSignIn() {
  if (DEMO) return me;
  const { GoogleAuthProvider, signInWithPopup } = fb.authMod;
  const cred = await signInWithPopup(fb.auth, new GoogleAuthProvider());
  me = toMe(cred.user);
  return me;
}
export async function teacherSignOut() { if (!DEMO) await fb.authMod.signOut(fb.auth); me = null; }

/* ───────────── 글(질문·답변) ───────────── */
const toMs = (v) => (v && typeof v.toMillis === "function" ? v.toMillis() : typeof v === "number" ? v : Date.now());

export function subscribePosts(cb, onError) {
  if (DEMO) { listeners.posts.add(cb); cb(lsGet(LS_POSTS, [])); return () => listeners.posts.delete(cb); }
  const { collection, onSnapshot } = fb.fs;
  return onSnapshot(collection(fb.db, "posts"), (snap) => {
    cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, createdAt: toMs(x.createdAt) }; }));
  }, (err) => { console.error(err); onError?.(err); });
}

export async function addPost(post) {
  const base = { hidden: false, uid: me.uid, ...post };
  if (DEMO) {
    const id = "p" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    demoSave([...lsGet(LS_POSTS, []), { ...base, id, createdAt: Date.now() }]);
    return id;
  }
  const { collection, addDoc, serverTimestamp } = fb.fs;
  const ref = await addDoc(collection(fb.db, "posts"), { ...base, createdAt: serverTimestamp() });
  return ref.id;
}
export async function updatePost(id, patch) {
  if (DEMO) { demoSave(lsGet(LS_POSTS, []).map((p) => (p.id === id ? { ...p, ...patch } : p))); return; }
  const { doc, updateDoc } = fb.fs;
  await updateDoc(doc(fb.db, "posts", id), patch);
}
export async function toggleMe2(id, on) {
  if (DEMO) {
    demoSave(lsGet(LS_POSTS, []).map((p) => p.id !== id ? p : { ...p, me2: on ? [...new Set([...(p.me2 || []), me.uid])] : (p.me2 || []).filter((u) => u !== me.uid) }));
    return;
  }
  const { doc, updateDoc, arrayUnion, arrayRemove } = fb.fs;
  await updateDoc(doc(fb.db, "posts", id), { me2: on ? arrayUnion(me.uid) : arrayRemove(me.uid) });
}
export async function deletePost(id) {
  if (DEMO) { demoSave(lsGet(LS_POSTS, []).filter((p) => p.id !== id && p.parentId !== id)); return; }
  const { doc, deleteDoc, collection, query, where, getDocs } = fb.fs;
  const kids = await getDocs(query(collection(fb.db, "posts"), where("parentId", "==", id)));
  await Promise.all(kids.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(fb.db, "posts", id));
}

/* ───────────── 학생 정보(학번·이름) — 본인과 교사만 읽을 수 있음 ───────────── */
export async function saveAuthor(profile) {
  if (DEMO) { const a = lsGet(LS_AUTH, {}); a[me.uid] = profile; lsSet(LS_AUTH, a); demoEmit(); cast(); return; }
  const { doc, setDoc, serverTimestamp } = fb.fs;
  await setDoc(doc(fb.db, "authors", me.uid), { ...profile, updatedAt: serverTimestamp() });
}
export function subscribeAuthors(cb, onError) {
  if (DEMO) { listeners.authors.add(cb); cb(lsGet(LS_AUTH, {})); return () => listeners.authors.delete(cb); }
  const { collection, onSnapshot } = fb.fs;
  return onSnapshot(collection(fb.db, "authors"), (snap) => {
    const m = {}; snap.docs.forEach((d) => (m[d.id] = d.data())); cb(m);
  }, (err) => { console.error(err); onError?.(err); });
}

/* ───────────── AI 모델 (Firebase AI Logic) ───────────── */
let aiMod = null, aiInst = null;
export const aiAvailable = () => !DEMO && AI.enabled;
export async function getModel({ search = false, system = "" } = {}) {
  if (!aiAvailable()) throw new Error("AI 꺼짐");
  if (!aiMod) { aiMod = await import(CDN("ai")); aiInst = aiMod.getAI(fb.app, { backend: new aiMod.GoogleAIBackend() }); }
  const opt = { model: AI.model };
  if (system) opt.systemInstruction = system;
  if (search && AI.webSearch) opt.tools = [{ googleSearch: {} }];
  return aiMod.getGenerativeModel(aiInst, opt);
}
export function resetDemo() { [LS_POSTS, LS_AUTH, LS_ATT, LS_SET].forEach((k) => { delete mem[k]; try { localStorage.removeItem(k); } catch {} }); demoSeed(); demoEmit(); cast(); }

/* ───────────── 모의시험 응시 기록 ───────────── */
// 한 학생이 한 시험을 최대 3번 응시합니다. 문서 이름이 "학생_시험_차수"라서 4번째는 만들 수 없습니다.
export const MAX_TRIES = 3;
export function subscribeAttempts(cb, { all = false } = {}, onError) {
  if (DEMO) { cb.all = all; listeners.attempts.add(cb); cb(all ? lsGet(LS_ATT, []) : lsGet(LS_ATT, []).filter((a) => a.uid === me.uid)); return () => listeners.attempts.delete(cb); }
  const { collection, onSnapshot, query, where } = fb.fs;
  const ref = all ? collection(fb.db, "attempts") : query(collection(fb.db, "attempts"), where("uid", "==", me.uid));
  return onSnapshot(ref, (snap) => {
    cb(snap.docs.map((d) => { const x = d.data({ serverTimestamps: "estimate" }); return { ...x, id: d.id, createdAt: toMs(x.createdAt) }; }));
  }, (err) => { console.error(err); onError?.(err); });
}
export async function addAttempt({ examId, n, answers, correct, total, unknown }) {
  const id = `${me.uid}_${examId}_${n}`, data = { uid: me.uid, examId, n, answers, correct, total, unknown };
  if (DEMO) {
    const all = lsGet(LS_ATT, []); if (all.some((a) => a.id === id)) throw new Error("이미 제출한 차수입니다.");
    lsSet(LS_ATT, [...all, { ...data, id, createdAt: Date.now() }]); demoEmit(); cast(); return id;
  }
  const { doc, setDoc, serverTimestamp } = fb.fs;
  await setDoc(doc(fb.db, "attempts", id), { ...data, createdAt: serverTimestamp() });
  return id;
}
export async function deleteAttempt(id) {       // 교사 전용: 잘못 낸 응시 기록 지우기(그 차수를 다시 볼 수 있게 됨)
  if (DEMO) { lsSet(LS_ATT, lsGet(LS_ATT, []).filter((a) => a.id !== id)); demoEmit(); cast(); return; }
  const { doc, deleteDoc } = fb.fs; await deleteDoc(doc(fb.db, "attempts", id));
}
// 시험 열기/닫기 (교사가 정함). 설정이 없으면 열려 있는 것으로 봅니다.
export function subscribeExamSettings(cb, onError) {
  if (DEMO) { listeners.settings.add(cb); cb(lsGet(LS_SET, {})); return () => listeners.settings.delete(cb); }
  const { doc, onSnapshot } = fb.fs;
  return onSnapshot(doc(fb.db, "settings", "exams"), (d) => cb(d.exists() ? d.data() : {}), (err) => { console.error(err); onError?.(err); });
}
export async function setExamClosed(examId, closed) {
  if (DEMO) { const s = lsGet(LS_SET, {}); s[examId] = { closed }; lsSet(LS_SET, s); demoEmit(); cast(); return; }
  const { doc, setDoc } = fb.fs; await setDoc(doc(fb.db, "settings", "exams"), { [examId]: { closed } }, { merge: true });
}
