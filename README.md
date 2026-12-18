# ⚔️ Eclipse Raid — Releases

> **라그나로크가 신들을 삼킨 뒤, 무지개다리 비프로스트는 두 동강 났다.**
> 버려진 미드가르드의 전사들이 끊어진 다리를 건너 아스가르드 성채로 향한다.
> 신화의 유물을 손에 넣어라 — 폐허의 문을 지키는 것은, 사슬을 끊고 풀려난 거대 늑대 ‘펜리르’다.

| 버전 | 위치 | 스택 | Release / APK |
|---|---|---|---|
| **v0.3.0-asgard (현재, 최신)** | [`asgard/`](asgard/README.md) | **HTML5 Canvas 2D 쿼터뷰** + Vite + Capacitor 7 (WebGL 의존 0) | Release `v0.3.0-asgard` → `eclipse-raid-v0.3.0-asgard-debug.apk` |
| v0.2.1-3d | [`3d/`](3d/README.md) | Three.js WebGL 3D + Vite + Capacitor 7 | Release `v0.2.1-3d` → `eclipse-raid-v0.2.1-3d-debug.apk` |
| v0.1.0-proto | 루트 (`app/`, Gradle Kotlin DSL) | Kotlin + SurfaceView 네이티브 프로토타입 | Release `v0.1.0-proto` |

## ⚔️ v0.3.0-asgard — 아스가르드풍 2D 쿼터뷰 전면 개편 (현재)

3D(WebGL) 빌드를 **순수 HTML5 Canvas 2D 쿼터뷰 액션 RPG**로 전면 새로 만들었습니다.
**WebGL 의존성이 0**이라 피클 미니앱 WebView와 Android APK 모두에서 부드럽게 동작합니다.

- **6직업 × 4포즈 투명 스프라이트 시트**(대검 여전사 · 쌍검 어쌔신 · 배틀 메이지 · 궁수 · 방패 탱커 · 전투 성직자) + 2포즈 「사슬 끊긴 펜리르」 보스 스프라이트
- **미드가르드 광장**(승인된 2D 쿼터뷰 마을 맵): 🔨 대장간 · 🧪 잡화상점 · 👗 옷장 · 🌀 차원문(원정 출격)
- **원정 1 · 아스가르드 성채 폐허**: 4인 AI 파티 vs 펜리르 — 부위 파괴 3곳(송곳니/사슬 갑옷/앞발 사슬), 그로기, 50% 광폭화, 장판 예고 4종, 공격·스킬·회피·궁극기·포션·부활, 데미지 숫자, localStorage 저장
- **2.5D 입체감**: 발 기준 Y축 깊이 정렬(등불·차원문 링·동료·보스·전경 요소 가림), 접지 그림자·스쿼시/스트레치, 화로·등불·차원문 조명과 불티/먼지 파티클, 슬래시 궤적·히트스톱·카메라 셰이크·등각 투영 장판
- **반응형**: 세로 390×844(피클 미니앱) · 가로 1280×720(APK·데스크톱)
- 빌드: `asgard/dist/` (APK용 module) · `asgard/dist-mini/` (피클 미니앱용 IIFE 단일 번들, 약 2.9MB)
- APK: Release **`v0.3.0-asgard`** → `eclipse-raid-v0.3.0-asgard-debug.apk` (패키지 `com.eclipse.raid3d` — 기존 Eclipse Raid 앱 업데이트, 세로/가로 자동 회전)

자세한 내용·구조·E2E 검증은 [`asgard/README.md`](asgard/README.md) 를 참고하세요.

---

## 이전 버전

- **v0.2.1-3d** — Three.js 3D 액션 RPG (애니메이션풍 3D 피규어 개편, 피클 미니앱 IIFE·세로 화면 대응) → [`3d/README.md`](3d/README.md)
- **v0.1.0-proto** — Kotlin + SurfaceView 네이티브 2D 쿼터뷰 4인 파티 보스 레이드 프로토타입 (루트 `app/` 모듈, `com.eclipse.raid`, 가로 고정)
  - 스테이지: 원정 1 · 아스가르드 성채 폐허 / 보스: 사슬 끊긴 펜리르 (Fenrir, Unbound)
  - 부위 파괴: 송곳니 · 사슬 갑옷 · 앞발 사슬 / 패턴: 사슬 물어뜯기 · 파멸의 할퀴기 · 사슬 끊긴 돌진 · 사냥감 표식 / 그로기 · 50% 광폭화
  - 옷장(무기 스킨·갑옷 테마·날개/오라), 360° 플로팅 조이스틱, 4인 파티

## CI (GitHub Actions)

- `.github/workflows/build-asgard.yml` — `asgard/**` 푸시 시 Canvas 2D 웹 빌드 + Android debug APK 빌드 → Release `v0.3.0-asgard`
- `.github/workflows/build-3d.yml` — `3d/**` 푸시 시 Three.js 빌드 + APK → Release `v0.2.1-3d`
- `.github/workflows/android-build.yml` — 루트 네이티브 프로토타입 (`./gradlew test assembleDebug`) → Release `v0.1.0-proto`
