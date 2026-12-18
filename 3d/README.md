# ⚔️ Eclipse Raid 3D — v0.2.0-3d

> **라그나로크가 신들을 삼킨 뒤, 무지개다리 비프로스트는 두 동강 났다.**
> 버려진 미드가르드의 전사들이 끊어진 다리를 건너 아스가르드 성채로 향한다.
> 신화의 유물을 손에 넣어라 — 폐허의 문을 지키는 것은, 사슬을 끊고 풀려난 거대 늑대 ‘펜리르’다.

기존 2D 네이티브 프로토타입(`v0.1.0-proto`, Kotlin + SurfaceView)을 **Three.js 3D 액션 RPG**로 전면 개편한 버전입니다.
**Vite + Three.js + Capacitor Android** 구성이며, 가로 고정(`sensorLandscape`) 풀스크린 APK 와 웹 프리뷰(`dist/`)로 동작합니다.

- 패키지: `com.eclipse.raid3d` · 앱 이름: **Eclipse Raid 3D** · 버전: `0.2.0-3d` (`versionCode 2`)
- 웹 번들: `dist/` (`npm run build`) — 정적 서버로 바로 서빙 가능 (피클 미니앱 배포용)
- APK: GitHub Release `v0.2.0-3d` → `eclipse-raid-v0.2.0-3d-debug.apk`

---

## 1. 게임 구성

### 🏰 시작하면 바로 3D 마을 광장 — 미드가르드 전초기지
- **캐릭터 생성**: 이름 · **6직업** · 남/여 성별 선택 → 3D 프리뷰 즉시 반영 (기존 2D 고해상도 아바타 6종을 생성 화면·초상화·대화창·상점·파티 슬롯에 활용)
  - 대검 전사/여전사 · 쌍검 어쌔신 · 배틀 메이지 · 궁수 · 방패 탱커 · 전투 성직자
- **조작**: 좌측 조이스틱 이동 · 우측 화면 드래그 3D 카메라 회전 · 거점 근처에서 `상호작용` 버튼
- **4개 거점**:
  1. 🔨 **대장간 (대장장이 브룬힐드)** — 보스 전리품(펜리르의 송곳니 · 끊어진 사슬 · 어둠의 마정석) + 골드로 **직업별 전용 무기** & **공용 방어구 3종(흉갑·투구·각반)** 제작·강화(**+1~+5**)
  2. 🧪 **잡화상점 (토르비욘)** — 체력 포션(45% 회복) · 스태미나 물약(+80) · 부활 깃털(쓰러지면 자동 부활) — 전투 중 HUD 버튼으로 사용
  3. 👗 **옷장 (재봉사 프레이아)** — 무기 스킨(직업별 5종) · 갑옷 컬러 테마 6종 · 날개/오라 8종 → 마을·전투 3D 캐릭터에 즉시 반영
  4. ⛵ **선착장 (선장 시그룬)** — 원정 1 · 사슬 끊긴 펜리르 선택, **솔로 / 4인 AI 파티**, **파티 코드 시뮬레이션**(발급·입력 합류)

### 🐺 3D 레이드 — 원정 1 · 아스가르드 성채 폐허 「사슬 끊긴 펜리르」
- 3D 원형 아레나(횃불·폐허 기둥·끊어진 비프로스트 무지개다리·아스가르드 성채 실루엣·붉은 식월)
- **3D 관절 캐릭터**: 머리·몸통·양팔(어깨/팔꿈치)·양다리(엉덩이/무릎)·직업별 무기·망토·날개/오라를 계층적 조인트로 구성, 셀 셰이딩(툰 머티리얼) + 아웃라인
  - 걷기/달리기(양다리·양팔 교차 + 상하 바운스 + 몸통 비틀림 + 망토 흔들림), 대기 호흡, 공격 콤보(무기 휘두르기 + 3D 슬래시 궤적 + 히트스톱 + 카메라 흔들림), 회피 구르기(무적 프레임), 피격·쓰러짐·부활 모션
- **보스 펜리르 3D 관절 모델**: 몸통·머리·목·턱·네 다리·꼬리·송곳니·사슬 갑옷·앞발 사슬 — 네 다리로 달리기, 물기, 앞발 내려찍기, 돌진, 울부짖음(광폭화), 그로기, 쓰러짐
- **패턴**: 🦷 사슬 물어뜯기(부채꼴) · 💥 파멸의 할퀴기(원형) · 🐺 사슬 끊긴 돌진(레인) · 🎯 사냥감 표식(2페이즈, 3인 표식)
- **기믹**: 붉은 3D 장판 예고 → 발동, **부위 파괴 3곳**(송곳니·사슬 갑옷·앞발 사슬 → 경직 + 추가 피해 + 추가 전리품), **그로기 게이지**(5초 무력화, 피해 ×1.5), **50% 광폭화**(예고 단축·피해 증가·사냥감 표식 해금)
- **파티**: 플레이어 + AI 동료 3인(탱커·근접/원거리 딜러·힐러) — 3D 이동, 장판 감지 회피 구르기, 콤보·스킬·궁극기, 쓰러진 아군에게 달려가 부활
- **클리어 보상**: 골드(기본+부위+시간+첫 토벌) + 전리품 → 결과 화면(MVP·피해량·부위 파괴·부활) → 마을 귀환 → 대장간 제작/강화 순환

---

## 2. 실행 · 빌드

```bash
npm install
npm run dev        # http://127.0.0.1:5173 로컬 개발
npm run build      # dist/ 프로덕션 번들 (웹 프리뷰)
npm run preview    # dist 미리보기
```

### Android APK (GitHub Actions)
`.github/workflows/build-3d.yml` 이 `3d/**` 푸시 시 자동 실행됩니다.
`npm ci → vite build → npx cap add android → node scripts/patch-android.mjs → npx cap sync android → ./gradlew assembleDebug`
→ Artifact `eclipse-raid-3d-debug-apk` + Release **`v0.2.0-3d`** 에 APK 첨부.

로컬에서 Android 프로젝트를 만들 때:
```bash
npx cap add android
node scripts/patch-android.mjs     # sensorLandscape, 풀스크린, 아이콘/스플래시, 버전, MainActivity
npx cap sync android
cd android && ./gradlew assembleDebug   # Java 21 + Android SDK 35 필요
```

---

## 3. 구조

```
3d/
  index.html                화면 골격 (생성/마을/레이드 HUD/모달/결과)
  vite.config.js
  capacitor.config.json     appId com.eclipse.raid3d · webDir dist
  src/
    main.js                 렌더러·카메라·모드 전환·입력·HUD·모달·게임플로우·window.__ER(디버그)
    style.css               가로 모바일 UI 스타일 (vmin 스케일)
    assets/avatars/         기존 고해상도 2D 아바타 6종 webp + 초상화 크롭
    game/
      data.js               6직업·공격 테이블·스킨/테마/날개·제작/강화/상점·밸런스
      state.js              프로필 저장(localStorage)·경제·제작/강화·보상 계산
      toon.js               셀 셰이딩 머티리얼·아웃라인 헐·스프라이트·장판 헬퍼·절차 텍스처
      character.js          3D 관절 캐릭터 빌더(직업별 무기·망토·날개/오라) + 절차 애니메이션
      fenrir.js             펜리르 3D 관절 보스 모델 + 애니메이션 + 부위 파괴 상태
      village.js            미드가르드 전초기지 3D 씬 (4거점·NPC·환경·충돌·마커)
      raid.js               레이드 전투 시뮬레이션 (플레이어/AI/보스 패턴/장판/부위/그로기/광폭화/보상)
  scripts/patch-android.mjs Android 프로젝트 패치 (CI)
  android-res/              커스텀 런처 아이콘·스플래시 (CI에서 리소스로 복사)
  e2e/                      Playwright 헤드리스(WebGL/SwiftShader) E2E 검수 스크립트
```

## 4. 검증 (Playwright E2E)
```bash
export LD_LIBRARY_PATH=/workspace/.local/chromelibs/usr/lib/x86_64-linux-gnu
python3 e2e/test_e2e.py
```
- 캐릭터 생성 → 3D 마을 광장 보행(조이스틱 이동 전후 좌표·관절 각도 변화) → 대장간 제작/강화 → 상점 구매 → 옷장 스킨·테마·날개 장착(3D 외형 반영) → 선착장 파티 코드·4인 출격 → 레이드 이동·공격·회피·스킬·궁극기·장판·피해 수치 → 클리어/보상/귀환 → 콘솔 에러 0건
- 스크린샷: `downloads/3d_lobby_char.png`, `3d_village.png`, `3d_forge.png`, `3d_battle.png`

## 5. 참고
- `window.__ER.debug()` 로 현재 모드·프로필·마을 좌표/관절 각도·레이드 보스/부위/장판/캐릭터 관절 상태를 JSON 으로 확인 가능 (E2E 및 튜닝용).
- 파티 코드·친구 합류는 서버 없이 로컬 시뮬레이션이며, 빈 자리는 AI 동료가 채웁니다.
- `v0.1.0-proto` (루트의 네이티브 Kotlin 프로토타입)는 그대로 유지됩니다.
