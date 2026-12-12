# Shuttle Park Android 앱 (2026-12-08)

> 모바일 웹을 바탕으로 한 Android 앱. 기능을 바꾸면 이 문서와 `DEVELOPER_GUIDE.md` 3절을 함께 고친다.

## 1. 방식: 앱이 웹 주소를 연다 (사용자 결정 12-08)

- 앱은 [Capacitor](https://capacitorjs.com) 8 껍데기이고, 실행하면 **웹과 같은 주소**(`https://shuttlepark.vercel.app`)를 연다.
- 그래서 **서버·계정·DB·방·라이브 공원이 웹과 하나**다. 웹 사용자와 앱 사용자가 같은 공원에서 만나고 같은 대회 대기열에 선다.
- 웹을 배포하면 앱도 바로 바뀐다. 스토어 심사를 다시 받는 경우는 앱 껍데기(`app/`)를 바꿨을 때뿐이다.
- Capacitor는 HTML 문서만 앱 안을 거쳐 열고(앱 기능 연결 코드를 넣기 위해), 모델·영상·스크립트는 WebView가 그대로 받아 캐시한다. 그래서 로딩 최적화(`vercel.json`의 캐시 헤더)가 웹과 똑같이 적용된다.
- 파일을 앱 안에 넣는 방식은 쓰지 않는다. 업데이트를 안 한 앱이 다른 버전의 `game/rules/`로 온라인 경기를 하면 서버와 어긋나기 때문이다.

## 2. 두 개의 앱 (한 폰에 같이 설치됨)

| | 정식 앱 | 테스트 앱 |
|---|---|---|
| 이름 | Shuttle Park | 셔틀파크 테스트 (아이콘에 노란 TEST 띠) |
| 앱 id | `app.shuttlepark.game` | `app.shuttlepark.game.test` |
| Gradle flavor | `prod` | `staging` |
| 여는 주소 | `https://shuttlepark.vercel.app` | `https://shuttlepark-staging.vercel.app` (Vercel `staging` 브랜치) |
| 서버 바꾸기 | 불가 | 아이콘 길게 누르기 → **서버 바꾸기** → staging 또는 PC 개발 서버(`http://PC의 LAN IP:5173`) |
| User-Agent 끝 | `ShuttleParkApp/1` | `ShuttleParkApp/1 ShuttleParkTest` |

- 서버 주소는 `app/android/app/build.gradle`의 `SERVER_URL`(flavor별)이다. 테스트 앱에서 고른 주소는 폰에 저장되고, `MainActivity`가 시작할 때 `capacitor.config.json` 복사본에 넣어 쓴다.
- PC 개발 서버는 `npm run dev`(0.0.0.0:5173)이다. 휴대폰과 PC가 같은 와이파이에 있어야 한다. `MWG_WORKER` 없이 켜면 계정은 로컬 SQLite, 방·라이브 공원은 동작하지 않는다(`DEVELOPER_GUIDE.md` 3절).

### staging 준비 (한 번만, 소유자 작업)

1. GitHub에 `staging` 브랜치를 만든다. 수정한 내용을 먼저 여기에 올려 테스트 앱으로 확인한 뒤 `main`에 합친다.
2. Vercel 프로젝트 `shuttlepark` → Settings → Domains에서 `shuttlepark-staging.vercel.app`을 추가하고 Git 브랜치를 `staging`으로 지정한다.
3. Vercel → Settings → Deployment Protection에서 이 주소가 로그인 없이 열리게 한다(Vercel Authentication이 켜져 있으면 앱에 Vercel 로그인 화면이 뜬다).
4. Worker: `server/wrangler.toml`의 `ALLOWED_ORIGINS`에 `https://shuttlepark-staging.vercel.app`이 들어 있다(12-08). `cd server && npx wrangler deploy`로 반영한다.
5. staging도 **운영 서버와 같은 Worker·DB**를 쓴다. 테스트 중에 만든 계정·전적은 실제 기록이다.

## 3. 앱 전용 기능

| 기능 | 어디 | 내용 |
|---|---|---|
| 전체 화면 | `MainActivity.hideSystemBars` | 상태 표시줄·내비게이션 바를 숨기고, 화면 끝을 쓸어내리면 잠깐 보인다. 노치 여백은 Capacitor `SystemBars`가 `safe-area-inset`으로 넘긴다 |
| 세로·가로 | `AndroidManifest.xml` `screenOrientation="fullUser"` | 폰을 돌리는 대로 바뀐다(폰의 자동 회전 잠금을 따른다). 공원·경기 화면은 웹에서 이미 세로·가로 배치를 따로 가진다 |
| 뒤로가기 | `lobby/park.js` `nativeApp` 블록, `game/screen/match.js` `park-back` | 열린 창 닫기 → 결과 화면·시설에서 공원으로 → 경기 중이면 일시정지 메뉴(하위 메뉴는 한 단계씩, 일시정지 메뉴에서는 경기 계속), 경기 시작 전이면 공원으로 → 공원에서는 2초 안에 한 번 더 누르면 앱 종료. 매치 로딩(VS) 중에는 무시 |
| 진동 | `game/screen/match.js` `buzz` | 내가 친 타구마다 짧게(LIGHT), PERFECT면 강하게(HEAVY, 서브는 항상 LIGHT). `@capacitor/haptics`. 경기 화면은 공원의 iframe 안이고, iframe의 Capacitor는 앱까지 닿지 않아 **최상위 창(`window.top`)의 Capacitor**를 쓴다(에뮬레이터에서 확인) |
| 오프라인 안내 | `app/www/offline.html` | 처음 열 때 연결이 없거나 서버 오류면 이 화면(앱 안에 들어 있음). 4초마다 서버가 응답하는지 확인해 자동으로 다시 연다(http PC 서버는 확인할 수 없어 '다시 시도'). 사용 중 끊기면 공원에 안내 문구 |
| 화면 꺼짐 방지 | `MainActivity` `FLAG_KEEP_SCREEN_ON` | 앱이 앞에 있는 동안 |
| 글자 크기 고정 | `MainActivity` `setTextZoom(100)` | 폰의 큰 글꼴 설정이 경기 화면 배치를 깨지 않게 |
| 시작 화면 | `res/values/styles.xml` | 공원과 같은 어두운 색(#10171D)에 앱 아이콘 |
| 아이콘 | `app/scripts/icons.py` | 웹 아이콘(`lobby/icons/mwg-512.png`)으로 두 앱 아이콘을 만든다(테스트 앱은 TEST 띠) |

Capacitor에서는 App 플러그인이 시스템 뒤로가기를 보내고, 모바일 웹·설치형 PWA·TWA에서는 브라우저 이력의 `popstate`가 시설·창·경기 탐색을 처리한다. 앱에서 웹 문서를 연 뒤에는 모바일 공원 로고와 배경이 담긴 시작 화면이 실제 공원 원화 준비까지 표시된다. 앱이나 브라우저가 웹을 그리기 전에 보여 주는 시스템 시작 화면은 각 패키지의 리소스가 정한다.

일반 모바일 브라우저에서 연 링크는 해당 브라우저가 주소 표시줄을 관리한다. 설치형 PWA에는 `manifest.webmanifest`의 `display: standalone`이 적용된다. 별도 TWA 패키지(`app.shuttlepark.game`)는 운영 도메인의 `.well-known/assetlinks.json`과 앱 패키지명·설치본 서명이 일치하면 전체 화면으로 열리고, 검증 실패 시 Chrome Custom Tab으로 열린다.

화면 모양(시설 세로 영상, 신청서 위치, 터치 설정, 키 안내 숨김, 경기 상단 아이콘 등)은 앱 전용이 아니라 **휴대폰 공통**이다(사용자 결정 12-08: 앱 = 모바일 웹. 12-11: 기능은 PC 웹과 모바일 웹/앱 양쪽에 넣되, 화면 디자인은 환경별로 따로 - AGENTS.md). 앱을 고치면 같은 주소를 여는 모바일 웹도 함께 바뀐다. 자세한 목록은 DEVELOPER_GUIDE 4절 '휴대폰 화면'.

- 앱 안의 로컬 페이지(`offline.html`, 주소 `https://localhost/offline.html`)에는 Capacitor가 연결 코드를 넣지 않는다. 그래서 이 페이지는 `window.ShuttleNative`(MainActivity의 `WebMessageListener`, `https://localhost`에서만 열림)로 앱과 대화한다: `{type:'info'}` → 앱 종류·서버 주소, `{type:'setServer', url}`(테스트 앱만, `''`=기본), `{type:'reload'}`.
- 공원의 안내 문구(`#toast`)는 12-08부터 모든 화면 밖(`index.html` 맨 아래)에 있다. 시설 화면(`#dest`) 안에 있어 공원에서는 보이지 않던 문제를 앱 확인 중 발견해 고쳤다(웹에도 적용).

## 4. 빌드

필요한 것: Node 22, Android SDK(36), **JDK 21**(Android Studio에 들어 있는 `jbr` 사용).

```bash
cd app
npm install
npx cap sync android                      # app/www, capacitor.config.json, 플러그인을 android/에 복사
python scripts/icons.py                   # 아이콘을 바꿨을 때만
cd android
# JDK 21: 예) JAVA_HOME="C:/Program Files/Android/Android Studio/jbr"
./gradlew assembleStagingDebug            # 테스트 앱 APK → app/build/outputs/apk/staging/debug/app-staging-debug.apk
./gradlew assembleProdDebug               # 정식 앱(디버그) APK
./gradlew bundleProdRelease               # 스토어 업로드용 AAB (서명 키 필요)
```

- `android/local.properties`에 `sdk.dir=C:/Users/<사용자>/AppData/Local/Android/Sdk`가 필요하다(커밋하지 않음).
- 저장소 경로에 한글이 있어서 `android/gradle.properties`에 `android.overridePathCheck=true`를 두었다.
- Capacitor 9는 Node 24가 필요해서 8.6.3을 쓴다(12-08 기준 PC는 Node 22).

### 폰에 설치

- APK 파일을 폰으로 옮겨 열고 "출처를 알 수 없는 앱" 설치를 허용한다. 또는 USB 디버깅을 켜고 `adb install -r <apk>`를 실행한다.
- 테스트 앱과 정식 앱은 id가 달라서 같이 설치된다.

### 에뮬레이터로 확인 (12-08, 이 PC에 설치됨)

- 가상 폰 `shuttle`(Pixel 7, Android 16 API 36 기본 이미지, WebView 133, 데이터 2 GB): `%LOCALAPPDATA%/Android/Sdk/emulator/emulator.exe -avd shuttle`
- 설치·실행: `adb install -r <apk>`, `adb shell am start -n app.shuttlepark.game.test/com.shuttlepark.app.MainActivity`
- 에뮬레이터 안에서 PC는 `10.0.2.2`다. 테스트 앱 서버 메뉴에 `10.0.2.2:5173`을 넣으면 PC 개발 서버가 열린다. 서버 메뉴는 `adb shell am start -a com.shuttlepark.app.SERVER_MENU -n app.shuttlepark.game.test/com.shuttlepark.app.MainActivity`로도 연다.
- 페이지 디버깅: `adb forward tcp:9333 localabstract:webview_devtools_remote_<pid>` 후 `http://localhost:9333/json`(디버그 빌드만). PC Chrome의 `chrome://inspect`에서도 보인다.
- 회전: `adb shell settings put system accelerometer_rotation 0` 다음 `user_rotation 1`(가로) / `0`(세로).

## 5. 출시 (Google Play)

1. Play Console 개발자 계정(개인 25달러, 본인 인증)을 만든다.
2. 업로드 키를 만든다: `keytool -genkeypair -v -keystore shuttlepark-upload.jks -keyalg RSA -keysize 2048 -validity 10000 -alias upload`. 키 파일과 비밀번호는 저장소 밖에 안전하게 보관한다(잃으면 업데이트를 못 올린다).
3. `app/android/keystore.properties`(커밋하지 않음):
   ```
   storeFile=../../../shuttlepark-upload.jks
   storePassword=...
   keyAlias=upload
   keyPassword=...
   ```
4. `versionCode`(1씩 올림)와 `versionName`을 `app/android/app/build.gradle`에서 올리고 `./gradlew bundleProdRelease`를 실행한다.
5. Play Console: 내부 테스트 → **비공개 테스트(2023-11 이후 만든 개인 계정은 테스터 12명 이상, 14일 이상)** → 프로덕션.
6. 등급 분류(IARC 설문), 개인정보 처리방침 주소(웹의 처리방침), 데이터 보안 양식(계정 아이디·닉네임·경기 기록 저장, 쿠키 세션)을 작성한다.

## 6. 하지 않은 것 / 다음 단계

- iOS: Mac이 있어야 빌드할 수 있다. Capacitor로 `ios/`를 추가하면 같은 구조를 쓸 수 있다.
- 진동 끄기 설정, 푸시 알림, 앱 버전 강제 업데이트 안내는 아직 없다.
