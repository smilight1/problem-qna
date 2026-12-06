# 통합과학2 질문방 · 모의시험 — 설치 안내

학생이 문제별로 질문하고 서로 답하며, 모의시험을 3번까지 치르고, 교사는 실시간으로 지켜보고 분석하는 웹앱입니다.
GitHub Pages(무료 호스팅)와 Firebase(실시간 데이터베이스)로 동작합니다.

| 화면 | 주소 | 누가 |
|---|---|---|
| 학생용 | `https://아이디.github.io/저장소이름/` | 학생에게 배부 |
| 교사용 | `https://아이디.github.io/저장소이름/teacher.html` | 교사 (Google 로그인) |
| 모의시험(학생) | `https://아이디.github.io/저장소이름/exam.html` | 학생에게 배부 |
| 모의시험 결과(교사) | `https://아이디.github.io/저장소이름/exam-teacher.html` | 교사 (Google 로그인) |

특정 문제로 바로 가는 링크: 주소 끝에 `#u1-10` 처럼 문제 번호를 붙입니다.
(`exam-01`~`exam-24` 학력평가 기출, `u1-01`~`u1-16` Ⅱ-1, `u2-01`~`u2-17` Ⅱ-2)

> **체험 모드**: `js/config.js`를 채우기 전에는 예시 질문이 든 체험 모드로 열립니다.
> 글이 그 브라우저에만 저장되므로 화면을 미리 살펴보는 용도입니다.
> (파일을 더블클릭해서 열면 동작하지 않습니다. 1단계처럼 GitHub Pages에 올린 뒤 주소로 여세요.)

---

## 1단계. GitHub에 올리기

1. GitHub에서 **New repository** → 이름 입력(예: `science-qna`) → **Public** → Create.
2. **Add file → Upload files** 로 이 폴더의 파일과 폴더(`index.html`, `teacher.html`, `exam.html`, `exam-teacher.html`, `css`, `js`, `img`)를 모두 끌어다 놓고 Commit.
3. **Settings → Pages → Build and deployment**: Source `Deploy from a branch`, Branch `main` / `(root)` → Save.
4. 1~2분 뒤 `https://아이디.github.io/science-qna/` 가 열리면 성공입니다(체험 모드).

## 2단계. Firebase 프로젝트 만들기

1. <https://console.firebase.google.com> → **프로젝트 만들기**.
2. 프로젝트 개요에서 **웹 앱(`</>`) 추가** → 앱 등록 → 화면에 나오는 `firebaseConfig` 값을 복사.
3. `js/config.js` 의 `firebaseConfig` 에 그대로 붙여 넣습니다.
4. **빌드 → Authentication → 시작하기 → 로그인 방법**
   - `익명` 사용 설정 (학생용)
   - `Google` 사용 설정 (교사용)
   - **설정 → 승인된 도메인** 에 `아이디.github.io` 추가
5. **빌드 → Firestore Database → 데이터베이스 만들기** (프로덕션 모드, 위치는 `asia-northeast3 (서울)` 권장)
6. Firestore의 **규칙** 탭에 `firestore.rules` 파일 내용을 통째로 붙여 넣고 **게시**. (3단계의 이메일 수정 후)

## 3단계. 교사 계정 등록 (두 곳 모두)

- `js/config.js` → `TEACHER_EMAILS = ["내주소@gmail.com"]`
- `firestore.rules` → `teacherEmails()` 의 `['내주소@gmail.com']` (**소문자**로)

실제 권한은 `firestore.rules` 가 정합니다. 여기에 없는 계정은 학번·이름을 읽거나 글을 지울 수 없습니다.
수정한 `js/config.js` 를 GitHub에 다시 올리면 실제 운영 모드로 바뀝니다.

## 4단계. AI 자동 답변 켜기 (선택)

켜지 않아도 질문·답변·모니터링·분석은 모두 동작합니다. 켜면 질문이 올라올 때마다 AI가
① 이 문제의 풀이, ② 부교재·교과서 쪽 색인(`js/refs.js`)을 근거로 먼저 답하고,
③ 교재에 없는 내용은 Google 검색으로 확인해 "교재 밖 내용"이라고 표시합니다.

1. Firebase 콘솔 → **AI → AI Logic → 시작하기** → **Gemini Developer API** 선택.
2. **App Check** (AI Logic 사용에 필수):
   - Google Cloud 콘솔의 reCAPTCHA Enterprise에서 **웹사이트 유형 키** 생성, 도메인 `아이디.github.io` 등록 ("체크박스 챌린지 사용"은 끄기).
   - Firebase 콘솔 → **App Check → 앱** 에서 웹 앱을 reCAPTCHA Enterprise로 등록하고 사이트 키 입력.
3. `js/config.js` 의 `AI` 를 수정:
   ```js
   export const AI = { enabled: true, model: "gemini-3.5-flash-lite", recaptchaSiteKey: "사이트 키", webSearch: true };
   ```
   모델 이름은 Firebase 문서의 "지원 모델" 목록에서 현재 사용할 수 있는 것으로 적습니다(모델은 주기적으로 바뀝니다).
4. 무료 등급에는 분당·하루 요청 수 한도가 있습니다. 한 반이 동시에 질문하면 일부 AI 답변이 실패할 수 있고,
   그때는 "AI 답변 실패"로 표시되며 친구·교사 답변은 그대로 동작합니다.

## 사용 방법

**학생**: 링크 접속 → 학번·이름·별명 입력(학번·이름은 교사만 봄) → 세트와 문제 선택 → 질문 올리기 /
다른 학생 질문에 "답변하기" / "나도 궁금해요" / 내 질문 "해결됐어요". "전체 질문" 탭에서 답변을 기다리는 질문만 모아 볼 수 있습니다.

**교사** (`teacher.html`)
- **실시간 질문**: 새 질문이 올라오면 바로 나타나고 노란 테두리로 강조됩니다(알림음 선택). 학번·이름 확인, 교사 답변, 유형 수정, 숨기기·삭제.
- **어려워하는 부분 분석**: 어려워하는 문제 순위, 문제별 질문 지도, 질문 유형 분포, 개념별 질문 수, 자주 나온 낱말, 시간대별 질문, (AI 사용 시) 요약.
- **학생별 참여**, **데이터 내보내기**(CSV·JSON).

질문 유형(개념 이해 / 용어 뜻 / 자료 해석 / 계산 / 보기 판단 / 정답·오류 / 심화·교과 밖 / 기타)은
AI가 켜져 있으면 AI가, 아니면 낱말 규칙(`js/classify.js`)으로 자동 분류합니다. 틀린 분류는 교사 화면에서 바로 고칠 수 있습니다.

## 모의시험

**학생** (`exam.html`)
- 시험은 세 가지입니다: 학력평가 기출 24문항, Ⅱ-1 15문항, Ⅱ-2 15문항. (파일 오류가 있던 Ⅱ-1 03번, Ⅱ-2 01번·15번은 뺐습니다.)
- 시험마다 **3번까지** 응시합니다. 모든 문항에 답하거나 **‘모름’**을 골라야 제출됩니다. 풀던 답은 기기에 저장되어 이어서 풀 수 있습니다.
- **제출할 때마다 점수와 정답, 풀이, 복습할 쪽**을 바로 보여 줍니다. (3차 뒤에만 정답을 공개하려면 `js/exam.js` 의 `reveal` 한 줄을 주석대로 바꾸면 됩니다.)
- 2차·3차에서는 문항마다 "지난 시도: 맞음/틀림/모름"이 표시됩니다.

**교사** (`exam-teacher.html`)
- **응시 결과**: 학생별 1~3차 점수, 최고 점수, 변화, ‘모름’ 수가 실시간으로 갱신됩니다. 점수 칸을 누르면 그 학생의 답안을 봅니다. 잘못 낸 응시 기록은 삭제할 수 있습니다(그 차수를 다시 볼 수 있게 됨).
- **문항 분석**: 문항별 1차 정답률, 마지막 정답률, ‘모름’ 비율, 가장 많이 고른 오답, 복습할 쪽.
- **결과지 PDF**: 학생별 결과지(학생당 A4 한 쪽, 전체 한 파일 또는 학생별)와 학급 분석 보고서를 PDF로 내려받습니다. 화면에서 미리 볼 수 있고, 내려받기가 안 되는 기기에서는 ‘인쇄 → PDF로 저장’을 쓸 수 있습니다.
- **시험 열기·닫기**: 닫아 두면 학생이 새로 응시할 수 없습니다.

모의시험을 추가하면서 `firestore.rules` 가 바뀌었습니다. **Firestore 규칙 탭에 새 `firestore.rules` 내용을 다시 붙여 넣고 게시**하세요.

## 알아 둘 점

- **정답은 숨겨져 있지 않습니다.** 정답과 풀이가 앱 파일(`js/data.js`)과 질문방의 "풀이와 정답 보기"에 그대로 들어 있어, 마음먹으면 미리 볼 수 있습니다. 모의시험은 성적 산출용이 아니라 연습·진단용으로 쓰세요.
- 모의시험 점수는 학생 기기에서 계산해 저장하지만, 교사 화면과 PDF는 저장된 답안으로 **다시 채점한 점수**를 보여 줍니다.

- **신원 확인 없음**: 학번·이름은 학생이 직접 입력합니다. 다른 사람 학번을 적어도 막지 못합니다.
- **AI 답변은 학생 기기에서 만들어져 저장**됩니다. 기술을 아는 학생이 "AI 도우미" 표시가 붙은 글을 직접 써 넣을 수 있습니다. "선생님" 표시는 교사 계정만 가능합니다.
- **AI 답변은 틀릴 수 있습니다.** 교사 화면에서 확인하고, 틀린 답변은 숨기거나 교사 답변을 달아 주세요.
- **공개 범위**: Public 저장소의 `img/` 폴더(문제 이미지)는 누구나 볼 수 있습니다. 문제의 이용 조건과 학교 방침을 확인하세요.
- **개인정보**: 학번·이름을 수집하므로 학교의 개인정보 처리 절차를 확인하세요. 학기가 끝나면 Firestore의 `posts`, `authors` 컬렉션을 지우면 됩니다.
- `firebaseConfig` 값은 공개되어도 되는 값입니다. 데이터 보호는 `firestore.rules` 가 맡습니다.
- 파일 오류가 있던 문제(Ⅱ-1 03번, Ⅱ-2 01번·15번)는 풀이에 "확인 필요"로 표시되어 있습니다.

## 내용 고치기

| 고칠 것 | 파일 |
|---|---|
| 제목·학교 이름 | `js/config.js` 의 `APP` |
| 문제·풀이·복습 쪽·모의시험 정답(`k`) | `js/data.js` (문제 이미지는 `img/`) |
| 응시 횟수(기본 3번) | `js/store.js` 의 `MAX_TRIES` 와 `firestore.rules` 의 `n in [1, 2, 3]` |
| AI가 참고하는 교재 쪽 요약 | `js/refs.js` |
| AI 답변 말투·규칙 | `js/ai.js` 의 `SYSTEM` |
| 질문 유형 분류 규칙 | `js/classify.js` |

## 데이터 구조 (Firestore)

- `posts/{id}` — 질문(`kind:"q"`)과 답변(`kind:"a"`, `parentId`): `setId, probId, text, nick, uid, role(student|ai|teacher), createdAt, type, concept, me2[], solved, hidden, aiStatus, basis, sources[]`
- `authors/{uid}` — `sid(학번), name, nick` (본인과 교사만 읽기)
- `attempts/{uid_시험_차수}` — `uid, examId, n(1~3), answers{문제ID: 답}, correct, total, unknown, createdAt` (본인과 교사만 읽기, 수정 불가)
- `settings/exams` — 시험별 `closed` 여부 (교사만 쓰기)
