# ⚔️ Eclipse Raid — ASGARD (v0.3.0-asgard)

> **라그나로크가 신들을 삼킨 뒤, 무지개다리 비프로스트는 두 동강 났다.**
> 버려진 미드가르드의 전사들이 끊어진 다리를 건너 아스가르드 성채로 향한다.
> 신화의 유물을 손에 넣어라 — 폐허의 문을 지키는 것은, 사슬을 끊고 풀려난 거대 늑대 ‘펜리르’다.

WebGL(Three.js) 3D 빌드를 **순수 HTML5 Canvas 2D 쿼터뷰(아이소메트릭) 액션 RPG**로 전면 새로 만든 버전입니다.
`Vite + Capacitor 7 (Android)` + **Canvas 2D 렌더러(WebGL 의존 0)** — 피클 미니앱 WebView와 Android APK 모두에서 60fps로 동작합니다.

- 패키지: `com.eclipse.raid3d` · 앱 이름: **Eclipse Raid** · 버전: `0.3.0-asgard` (`versionCode 4`)
- 웹 번들: `dist/` (`npm run build`, module 빌드 · APK용) / `dist-mini/` (`npm run build:mini`, IIFE 단일 번들 · 피클 미니앱용, 약 2.9MB)
- APK: GitHub Release `v0.3.0-asgard` → `eclipse-raid-v0.3.0-asgard-debug.apk`

---

## 1. 구성

### 🎨 비주얼 — 아스가르드풍 2D 쿼터뷰
- **캐릭터 스프라이트 6직업 × 4포즈**(대기 / 걷기 A / 걷기 B / 공격): 대검 여전사 · 쌍검 어쌔신 · 배틀 메이지 · 궁수 · 방패 탱커 · 전투 성직자
  - `scripts/process_sprites.py`: 그린스크린(#00FF00) 생성 시트 → 크로마키 제거(내부 구멍 포함) + 가장자리 디스필/소프트 알파 → 연결요소 기반 포즈 분할 → 직업별 균일 스케일 · 발밑 기준선 정렬 → 고정 셀(280×300) 시트 `src/assets/sprites/*.png`
  - 보스 「사슬 끊긴 펜리르」 2포즈(위협/돌진) `fenrir.png` (560×360 셀 ×2)
  - UI 초상화 6직업(`src/assets/portraits/*.webp`, 기존 고해상도 2D 아트 재사용)
- **미드가르드 광장**: 승인된 2D 쿼터뷰 마을 일러스트(`asgard_style_village.png`)를 맵으로 사용 — 왼쪽 대장간, 오른쪽 잡화상점, 위쪽 재봉사(옷장), 중앙 푸른 룬 차원문. 걸을 수 있는 영역(타원·사각형 합집합)과 NPC 상호작용 반경을 좌표로 정의.
- **아스가르드 성채 폐허 레이드 아레나**: 새로 생성한 2D 쿼터뷰 성채 폐허 배경. 룬 원이 그려진 타원형 바닥에 맞춰 아이소 투영 상수 측정(`sx = cx + (x−z)·ax`, `sy = cy + (x+z)·ay`, `ax=19.34, ay=6.71`).
- **2.5D 입체감**
  - 발 기준 **Y축 깊이 정렬**: 광장의 등불 기둥·차원문 링·주민·플레이어, 레이드의 동료·플레이어·보스·투사체·전경 잔해가 앞뒤로 자연스럽게 가려짐
  - **접지 그림자**(타원형, 점프/회피/공격 시 스케일 변화) + 걷기 바운스 · 공격 런지 틸트 · 스쿼시/스트레치
  - **레이어드 조명**: 대장간 화로·등불·차원문(광원+바닥 빛 웅덩이), 레이드의 화로·식월·룬 링, 불티/재/먼지 파티클
  - **전투 연출**: 슬래시 궤적(등각 투영 타원호/레인), 히트스톱, 카메라 셰이크, 화면 플래시, 보스 장판 예고를 **등각 투영 타원/부채꼴/레인**으로 렌더링

### 🎮 게임 루프
1. **캐릭터 생성** — 이름 · 남/여 · 6직업(난이도·능력치·초상화·중앙 2D 프리뷰의 대기→걷기→공격 애니메이션), 저장된 전사 이어하기
2. **미드가르드 광장** — 가상 조이스틱/WASD/방향키 + **땅 탭 자동 이동**, 4프레임 걷기 사이클 + 좌우 반전 + 발밑 그림자, 거점 접근 시 프롬프트(`상호작용` 버튼/E/Enter/탭)
3. **거점**
   - 🔨 **대장간** — 직업 전용 무기 제작 · 공용 방어구 3종 제작 · **강화 +1~+5**
   - 🧪 **잡화상점** — 체력 포션(45%) · 스태미나 물약(+80) · 부활 깃털(자동 부활)
   - 👗 **옷장** — 무기 스킨 5종(직업별) · 갑옷 컬러 테마 6종 · 날개/오라 8종(마을·전투 외형에 즉시 반영)
   - 🌀 **차원문** — 원정 1 선택, **4인 AI 파티 / 솔로**, **파티 코드** 발급·합류(로컬 시뮬레이션) → 출격
4. **원정 1 · 아스가르드 성채 폐허 — 「사슬 끊긴 펜리르 (Fenrir, Unbound)」**
   - 플레이어 + AI 동료 3인(탱커·근접/원거리 딜러·힐러): 이동 · 장판 회피 구르기 · 콤보/스킬/궁극기 · 쓰러진 아군에게 달려가 부활
   - **부위 파괴 3곳**: 🦷 송곳니 · 🛡️ 사슬 갑옷 · ⛓️ 앞발 사슬 (파괴 시 경직·추가 피해·추가 전리품)
   - **그로기 게이지**(5초 무력화, 피해 ×1.5), **50% 광폭화**(예고 단축·피해 증가·사냥감 표식 해금)
   - **장판 예고 4종**: 🦷 사슬 물어뜯기(부채꼴) · 💥 파멸의 할퀴기(원형) · 🐺 사슬 끊긴 돌진(레인) · 🎯 사냥감 표식(3인 지정)
   - 공격 · 스킬(쿨다운) · 회피(무적 프레임) · 궁극기(게이지 100%) · 포션 3종 · 부활, 데미지 숫자, 토스트
   - 클리어 보상(골드 + 송곳니·사슬·마정석) → 결과 화면(MVP·피해량·부위 파괴·부활) → 마을 귀환 → 대장간 강화 순환
   - **localStorage 저장** (`eclipse-raid-asgard-save-v1`)

### 📱 반응형
- **세로 390×844**(피클 미니앱): 생성 화면 상단 요약 카드 + 하단 시트, 광장은 플레이어를 따라가는 가로 카메라(K=세로높이/756), 레이드 아레나는 폭에 맞춘 줌 + 하늘/바닥 확장. HUD·모달 세로 스택.
- **가로 1280×720**(APK·데스크톱): 광장·아레나 전체가 한 화면에 들어오는 16:9 스케일.

---

## 2. 실행 · 빌드

```bash
npm install
npm run dev          # http://127.0.0.1:5173
npm run build        # dist/  (APK용 module 빌드)
npm run build:mini   # dist-mini/  (피클 미니앱용 IIFE 단일 번들, type="module"·crossorigin 없음)
npm run preview
```

### Android APK (GitHub Actions)
`.github/workflows/build-asgard.yml` 이 `asgard/**` 푸시 시 자동 실행됩니다.
`npm ci → vite build → vite build --config vite.mini.config.js → npx cap add android → node scripts/patch-android.mjs → npx cap sync android → ./gradlew assembleDebug`
→ Artifact `eclipse-raid-asgard-debug-apk` + Release **`v0.3.0-asgard`** 에 APK 첨부.

```bash
npx cap add android
node scripts/patch-android.mjs     # 풀스크린·fullSensor 회전·아이콘/스플래시·버전 0.3.0-asgard
npx cap sync android
cd android && ./gradlew assembleDebug
```

---

## 3. 구조

```
asgard/
  index.html                 화면 골격 (생성/광장/레이드 HUD/모달/결과)
  vite.config.js             dist/ (module, APK + 웹 프리뷰)
  vite.mini.config.js        dist-mini/ (IIFE app.js + defer, crossorigin 제거, data-wide)
  capacitor.config.json      appId com.eclipse.raid3d · webDir dist
  scripts/process_sprites.py 그린스크린 시트 → 투명 스프라이트 시트 (PIL/numpy)
  scripts/patch-android.mjs  Android 패치 (CI)
  android-res/               런처 아이콘·스플래시
  src/
    main.js                  캔버스 루프·화면 전환·입력(조이스틱/키보드/탭)·HUD·모달·저장·window.__ER
    style.css                가로/세로 반응형 UI
    assets/
      village.webp           미드가르드 광장 맵 (1344×756)
      arena.webp             아스가르드 성채 폐허 레이드 아레나 (1344×756)
      sprites/*.png          직업 6종·펜리르 스프라이트 시트 + sprites.json 메타
      portraits/*.webp       직업 초상화 6종(+크롭)
    game/
      data.js                6직업·공격 테이블·스킨/테마/날개·제작/강화/상점·밸런스
      state.js               프로필 저장·경제·제작/강화·보상
      sprites.js             이미지 로더, 발밑 앵커 스프라이트 그리기
      fx.js                  그림자·글로우·파티클·등각 타원·텍스트 헬퍼
      village2d.js           광장 이동/카메라/거점/깊이 정렬 렌더러
      raid2d.js              레이드 시뮬레이션(플레이어·AI·보스 패턴·부위·그로기·광폭화) + Canvas 2D 렌더러
  e2e/
    test_e2e.py              Playwright 전체 수용 테스트 (생성→광장→4거점→레이드→보상→저장)
    smoke.py                 빠른 화면 확인용
```

## 4. 검증 (Playwright E2E)
```bash
export LD_LIBRARY_PATH=/workspace/.local/chromelibs/usr/lib/x86_64-linux-gnu
python3 e2e/test_e2e.py --dist ./dist      --width 1280 --height 720 --port 4195
python3 e2e/test_e2e.py --dist ./dist      --width 390  --height 844 --port 4196
python3 e2e/test_e2e.py --dist ./dist-mini --width 1280 --height 720 --port 4197
python3 e2e/test_e2e.py --dist ./dist-mini --width 390  --height 844 --port 4198
```
4개 구성(1280×720 / 390×844 × dist / dist-mini) 모두 **49개 체크 통과 · 콘솔 에러 0**:
캐릭터 생성(6직업·성별) → 광장 조이스틱 이동·4프레임 걷기·탭 이동 → 대장간 제작/강화+1 → 상점 구매 → 옷장 스킨/테마/날개 → 차원문 파티코드·출격 → 레이드 전투(4인 파티, 부위 3곳 파괴, 그로기, 광폭화, 장판 4종, MVP/보상) → 결과 → 귀환 → 새로고침 후 이어하기(골드·강화·장비 유지).

## 5. 참고
- `window.__ER.debug()` 로 모드·프로필·광장 좌표/카메라/걷기 프레임·레이드 보스/부위/장판/파티 상태를 JSON으로 확인할 수 있습니다.
- 파티 코드·친구 합류는 서버 없이 로컬 시뮬레이션이며, 빈 자리는 AI 동료가 채웁니다.
- 이전 3D 버전(`v0.2.1-3d`)은 저장소의 `3d/` 폴더에 그대로 남아 있습니다.
