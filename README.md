# ⚔️ Eclipse Raid — v0.1.0-proto

> **라그나로크가 신들을 삼킨 뒤, 무지개다리 비프로스트는 두 동강 났다.**
> 버려진 미드가르드의 전사들이 끊어진 다리를 건너 아스가르드 성채로 향한다.
> 신화의 유물을 손에 넣어라 — 폐허의 문을 지키는 것은, 사슬을 끊고 풀려난 거대 늑대 ‘펜리르’다.

순수 안드로이드 네이티브(**Kotlin + SurfaceView/Canvas + Android View/XML**, 웹뷰/Capacitor 없음)로 만든
2D 쿼터뷰 4인 파티 보스 레이드 프로토타입.

- 가로 고정(`sensorLandscape`) · `minSdk 26` · `targetSdk 35` · Gradle Kotlin DSL
- 패키지: `com.eclipse.raid`

## 첫 레이드

| 항목 | 내용 |
|---|---|
| 스테이지 | 원정 1 · 아스가르드 성채 폐허 |
| 보스 | **사슬 끊긴 펜리르 (Fenrir, Unbound)** — 아스가르드 성채 폐허를 지키는 거대 늑대 괴수 |
| 부위 파괴 | 송곳니 · 사슬 갑옷 · 앞발 사슬 |
| 붉은 장판 패턴 | 사슬 물어뜯기(부채꼴 베기) · 파멸의 할퀴기(원형 충격파) · 사슬 끊긴 돌진(돌진 경로) · 사냥감 표식(추격 강습, 2페이즈) |
| 기믹 | 그로기 게이지, 부위 파괴 시 경직+피해 증가, 50% 이하 광폭화(2페이즈) |

## 구현된 기능

### 1. 아바타 & 옷장
- 고해상도 애니메이션풍 전신 아바타 3종(`app/src/main/res/drawable/raid_avatar_*.png`)을 로비·직업 선택·파티 방·HUD 초상화에 사용
- 같은 아트에서 배경을 제거해 만든 투명 전장 스프라이트(`battle_*.png`)와 초상화 크롭(`portrait_*.png`)
- **옷장/장비 탭** — 무기 스킨(클래스별 5종, 일반~신화 등급), 갑옷 컬러 테마 6종, 날개/오라 8종을 바꾸면
  로비 초상화 프레임/오라/날개와 인게임 캐릭터 외형·오라·공격 이펙트 색에 즉시 반영

### 2. 전투 (마영전 스타일 쿼터뷰 보스 레이드)
- 좌측 **360° 플로팅 가상 조이스틱**, 우측 버튼 4종
  - 기본 공격(대검 3연타 / 쌍검 4연타 / 메이지 원거리 비전탄)
  - 회피 구르기(스태미나 소모 · 무적 프레임 · 잔상)
  - 스킬 1 '부위 파괴' 강공격(쿨다운)
  - 스킬 2 '궁극기'(게이지 100%)
- 보스 HUD: HP 바 · 그로기 게이지 · 부위별 내구도 칩(파괴 시 ✕)
- 붉은 장판 예고 → 발동 타격, 피격/크리티컬 데미지 플로팅 텍스트, 경직, 화면 흔들림

### 3. 4인 파티
- **즉시 출격**: 플레이어 1명 + AI 파티원 3명(대검 탱커 · 쌍검 근접 딜러 · 메이지 원거리 딜러)
- AI: 직업별 역할 위치(전면 탱 / 측면 딜 / 후방 원거리 + 카이팅), 장판 감지 → 이탈·구르기 회피, 연타·스킬·궁극기 사용,
  쓰러진 아군(플레이어 포함)에게 달려가 부활
- **파티 방**: 방 만들기(6자리 코드 발급, `0/O/1/I` 제외 알파벳) · 코드로 참가 · 코드 복사 · AI 용병 채우기 · 레이드 시작
  (프로토타입에서는 서버 없이 기기 로컬에서 방을 시뮬레이션)

### 4. 화면 구성
- `LobbyActivity` — 라이브 아바타 쇼케이스 + 3줄 프롤로그 + 즉시 출격/파티 방/직업 선택/옷장
- `ClassSelectActivity` — 3직업 카드(아트·역할·스탯·스킬)
- `WardrobeActivity` — 무기/갑옷/날개 칩 + 실시간 아바타 미리보기
- `PartyRoomActivity` — 파티 코드 발급/참가 + 4인 슬롯
- `BattleActivity` — `BattleSurfaceView`(게임 루프) + 일시정지/결과 다이얼로그(XML)
- 프로필(직업·장비·골드·클리어 기록)은 SharedPreferences에 저장

## 구조

```
app/src/main/java/com/eclipse/raid/
  core/        순수 Kotlin 게임 시뮬레이션 (Android 의존 없음 → JVM 단위 테스트)
    Vec2.kt Geometry.kt          좌표·아레나·장판 도형(부채꼴/원/직선 레인)
    Models.kt                    클래스·스탯·공격 테이블·밸런스 상수·스토리 텍스트
    Wardrobe.kt                  코스메틱(무기 스킨/갑옷 테마/날개·오라)·색조 행렬
    Fighter.kt Boss.kt Events.kt 전투원·펜리르(부위)·이벤트/파티클
    RaidWorld.kt                 전투 시뮬레이션(스태거·그로기·부위 파괴·부활·승패)
    AIController.kt              AI 파티원(역할 위치·장판 회피·부활·스킬)
    PartyRoom.kt ProfileCodec.kt 파티 방 코드/슬롯·프로필 직렬화
  battle/
    Art.kt                       비트맵 로딩/캐시
    BattleRenderer.kt            SurfaceView/Canvas 렌더러(아레나·캐릭터·이펙트·HUD)
    BattleSurfaceView.kt         60fps 게임 루프 + 멀티터치 입력
    VectorIcons.kt Hud.kt        HUD 벡터 아이콘·터치 상태
  ui/
    LobbyActivity.kt ClassSelectActivity.kt WardrobeActivity.kt
    PartyRoomActivity.kt BattleActivity.kt AvatarShowcaseView.kt BaseGameActivity.kt
  data/ProfileStore.kt
app/src/test/java/com/eclipse/raid/   JVM 유닛 테스트 35개
```

## 빌드 · 테스트

```bash
./gradlew test            # JVM 유닛 테스트 (core 시뮬레이션·기하·옷장·파티방·AI)
./gradlew assembleDebug   # app/build/outputs/apk/debug/app-debug.apk
```

GitHub Actions(`.github/workflows/android-build.yml`)가 `main` 푸시마다
`./gradlew test assembleDebug`를 실행하고, APK를 아티팩트와 Release **v0.1.0-proto** 에 첨부합니다.
