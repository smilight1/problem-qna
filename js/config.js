// ─────────────────────────────────────────────────────────────
//  설정 파일 — 선생님이 직접 채워 넣는 곳은 이 파일 하나뿐입니다.
//  채우는 방법은 README.md 의 1~4단계를 따라 하세요.
// ─────────────────────────────────────────────────────────────

// [1] Firebase 콘솔 → 프로젝트 설정 → 내 앱(웹) → "firebaseConfig" 값을 그대로 붙여 넣습니다.
//     비워 두면 "체험 모드"(이 브라우저에만 저장, 다른 사람과 공유 안 됨)로 열립니다.
export const firebaseConfig = {
  apiKey: "AIzaSyDMf2J2VqOX69oZ0OHDsgwLuxoq3x0pjNw",
  authDomain: "problem-qna.firebaseapp.com",
  projectId: "problem-qna",
  storageBucket: "problem-qna.firebasestorage.app",
  messagingSenderId: "266675434474",
  appId: "1:266675434474:web:0f4ba5871a698f45267893"
};

// [2] 교사용 화면에 들어올 수 있는 Google 계정 이메일.
//     firestore.rules 파일의 teacherEmails() 목록에도 똑같이 적어야 합니다.
export const TEACHER_EMAILS = ["smilight2020@gmail.com", "lim96532@gunseo.hs.kr"];

// [3] AI 자동 답변 (선택). 사용하려면 README 4단계(Firebase AI Logic + App Check)를 먼저 마치세요.
export const AI = {
  enabled: false,                    // true 로 바꾸면 질문마다 AI 답변이 자동으로 달립니다.
  model: "gemini-3.5-flash-lite",    // Firebase 콘솔의 AI Logic "지원 모델" 목록에 있는 이름
  recaptchaSiteKey: "",              // App Check 용 reCAPTCHA Enterprise 사이트 키
  webSearch: true                    // 교과서·부교재에 없는 내용은 Google 검색으로 확인
};

// [4] 화면에 표시되는 이름
export const APP = {
  title: "통합과학2 질문방",
  subtitle: "Ⅱ. 환경과 에너지",
  school: ""
};
