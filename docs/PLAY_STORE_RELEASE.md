# Shuttle Park Google Play 정식 출시 체크리스트 (Track D, 2026-12-12)

> 기존 Google Play Console 비공개 테스트(`app.shuttlepark.game`, TWA)를 **Capacitor 8 앱**으로 전환해 정식(프로덕션) 출시하기 위한 최종 점검표입니다.

---

## 1. TWA → Capacitor 전환 시 필수 확인 (패키지 ID & 서명 키)

- **패키지 ID(applicationId)**: `app.shuttlepark.game` (정식 `prod`), `app.shuttlepark.game.test` (테스트 `staging`)
  - `app/capacitor.config.json`, `app/android/app/build.gradle`, `app/android/app/src/main/res/values/strings.xml`, `app/android/app/src/staging/res/xml/shortcuts.xml` 모두 정렬 완료.
- **업로드 서명 키(`keystore.properties`)**:
  - 기존 비공개 테스트에 올린 TWA와 **반드시 동일한 업로드 키(`.jks`)** 를 `app/android/keystore.properties`에 연결해야 Play Console이 업로드를 허용합니다.
- **버전 코드(`versionCode`)**:
  - `app/android/app/build.gradle`의 `versionCode`를 **현재 Play Console 비공개 테스트에 올라간 최신 버전 코드보다 1 이상 큰 정수**로 올린 뒤 빌드합니다.

### AAB 빌드 명령 (Windows PowerShell)
```powershell
Set-Location "app"
npm install
npx cap sync android
Set-Location "android"
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
.\gradlew.bat bundleProdRelease
```
생성 파일: `app\android\app\build\outputs\bundle\prodRelease\app-prod-release.aab`

---

## 2. Play Console 필수 정책 URL (운영 서빙 확인 완료)

| 항목 | 운영 URL | 상태 |
|---|---|---|
| 서비스 홈페이지 | `https://shuttlepark.vercel.app/` | 200 OK |
| 개인정보 처리방침 | `https://shuttlepark.vercel.app/privacy/` | 200 OK (`0001..0013` 전체 반영) |
| 계정 및 데이터 삭제 안내 | `https://shuttlepark.vercel.app/delete-account/` | 200 OK (인앱 즉시 삭제 + 이메일 안내) |
| 인앱 계정 삭제 경로 | 로그인 → 프로필(또는 설정 → 계정 관리) → **계정 삭제** (`POST /api/account/delete`) | 구현·검증 완료 |

---

## 3. Google Play 데이터 보안(Data Safety) 설문 답변표

Play Console → **앱 콘텐츠 → 데이터 보안** 작성 시 그대로 참고하세요.

1. **앱에서 필수 사용자 데이터 유형을 수집하거나 공유하나요?** → **예**
2. **앱에서 수집하는 모든 사용자 데이터가 전송 중 암호화되나요?** → **예** (HTTPS/TLS + WSS)
3. **사용자가 데이터 삭제를 요청할 수 있는 방법을 제공하나요?** → **예**
   - 앱 내 삭제: `프로필(또는 설정 → 계정 관리) → 계정 삭제`
   - 웹 삭제 URL: `https://shuttlepark.vercel.app/delete-account/`
4. **수집 데이터 유형 체크 항목**:
   - **개인 정보 → 사용자 ID** (로그인 아이디·닉네임)
     - 수집함: **예** / 제3자 공유: **아니오** / 임시 처리: **아니오** / 선택 사항(게스트 플레이 가능): **예**
     - 목적: **앱 기능**, **계정 관리**
   - **앱 활동 → 앱 상호작용 / 기타 앱 내 작업** (경기 전적, 랭킹, 금화, 미션, 친구 목록·초대)
     - 수집함: **예** / 제3자 공유: **아니오** / 선택 사항(로그인 시): **예**
     - 목적: **앱 기능**, **계정 관리**
   - **기기 또는 기타 ID / IP (부정 접속 방지)**
     - 수집함: **예** (로그인·API Rate Limit 보호용, 제3자 공유 **아니오**)
     - 목적: **사기 방지, 보안 및 규정 준수**
5. **수집하지 않는 항목 (모두 아니오)**: 위치, 금융/결제 정보(현재 인앱결제 없음), 건강, 사진/동영상, 연락처, 광고 ID/외부 광고 SDK.

---

## 4. IARC 콘텐츠 등급(연령 등급) 설문 가이드

- 카테고리: **게임 (스포츠)**
- 폭력·선정성·욕설·도박·공포·약물: **모두 아니오**
- 사용자 간 상호작용: **예** (공원 실시간 채팅, 친구 닉네임 검색·대전 초대)
- 개인정보 제3자 공유 / 디지털 구매(유료 결제): **아니오**
- 예상 등급: **전체이용가 (All Ages / Everyone)**

---

## 5. 비공개 테스트 → 프로덕션 전환 체크리스트

- [ ] `versionCode` 증가 후 `bundleProdRelease` AAB 빌드 및 서명 확인
- [ ] 실기기(또는 에뮬레이터)에서 `assembleProdDebug` / 내부 테스트로 아래 6가지 최종 확인:
  - [ ] 공원 · 대회 신청 · 레슨장 · 상점 · 경기 화면 정상 진입
  - [ ] 타구 진동(`Haptics`) · 세로/가로 회전 · 화면 꺼짐 방지
  - [ ] 안드로이드 뒤로가기(열린 창 → 초대 배너 → 시설/경기 → 공원 2회 종료)
  - [ ] 비행기 모드 전환 시 `offline.html` 표시 및 네트워크 복구 시 자동 재연결
  - [ ] 회원가입 → 친구 검색/초대 → `계정 삭제` 정상 동작
- [ ] 비공개 테스트 트랙에 Capacitor AAB 업로드 (기존 `app.shuttlepark.game` 테스터에게 자동 업데이트 배포)
- [ ] **테스터 12명 이상 · 연속 14일 이상** 비공개 테스트 참여 유지 확인
- [ ] Play Console에서 **프로덕션 액세스 신청** → 심사 통과 후 정식 출시!
