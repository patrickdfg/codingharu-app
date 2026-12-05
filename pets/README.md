# 내 친구 · 코드마루

학생 화면: https://codemaru.kr/pets.html . 학원 소개 > 내 펫 · 꾸미기, 공개 친구 소개의 ‘펫으로 데려가기’, 수업 머리줄 ‘내 펫’에서 들어간다. 학생 인증을 거치면 교안 비밀번호 없이 옷장으로 돌아온다. 교안 열쇠와 `/v/` 접근 제어는 그대로다.

## 기능과 기록

- 여섯 친구 선택/변경 무료, 별명 1~12글자, 저장 전 미리보기/되돌리기.
- 머리·옷/리본·손 소품·배경. 아이템은 모든 친구가 공유하며 영구 보유, 확률/현금 결제/배고픔·출석 벌점 없음.
- 카탈로그 `catalog.json`이 가격·무료 선물·성장 조건·7개 자격증 종류의 원본. `python tools/build-pet-catalog.py` 후 `python tools/build-pet-addon.py`로 서버 두 배포 형태를 함께 갱신한다.
- 포인트 상점은 서버에서 가격/잔액/보유 여부를 검사한다. `pet-shop / pet:<itemId>` 차감 장부 한 줄이 보유 증서이므로 응답 유실·중복 클릭·다른 기기 재시도에도 같은 아이템은 다시 차감하지 않는다. 기존 포인트 지급 규칙은 변경하지 않는다.
- 서로 다른 포인트 지급 학습 활동 0/5/15/30개로 4단계. 교사 잔액 정정·상점 구매는 성장에서 제외, 포인트를 써도 성장 유지. 3단계에 구름 배경 무료.
- 자격증 7종: COS 3·2·1급, COS Pro 3·2급, CTAA 2·1급. 선행 급수 조건 없이 각각 독립된 훈장 하나. 교사만 취득일을 확인해 등록/정정/취소, 학생은 취득한 훈장 중 하나를 펫에 표시한다. 훈장은 공식 발급기관 로고가 아닌 자체 축하 도안이며 추가 점수를 지급하지 않는다.
- 수업 머리줄의 작은 펫·응원 대사·꾸미기 링크·숨기기. 화면 아래에 게임 오버레이를 추가하지 않는다. 움직임 끄기/OS reduced-motion/인쇄 숨기기 지원.
- 학생 계정별 `코드마루 펫`(프로필/착용/설정/revision), `자격증 훈장`(자격증/취득일/등록 교사) 시트를 필요할 때 만든다. 학생 삭제 시 두 종류 기록도 삭제한다. 워크북 답안·원본 교안·기존 장부는 수정하지 않는다.

## 배포 상태와 기존 서버 호환

**웹 파일 배포만으로 새 Apps Script 기능이 배포되지는 않는다.** 새 서버의 `petGet`이 연결되면 상점·성장·훈장이 자동 활성화된다. 연결 전에는 기존 `load/save`를 사용해 무료 펫·별명·기본 꾸미기·함께 다니기를 사용할 수 있다. 이때 상점/성장/훈장은 ‘곧 열려요’로 표시하며 포인트 차감 요청을 하지 않는다.

호환 기록은 `codemaru-pet-v1`, 진행 0/0이며 수업 완료/점수 기록이 아니다. 관리자 워크북 목록에서 제외한다. 신규 서버는 이 기록의 친구·별명·무료 아이템·숨김 설정을 이어받는다. 이전 기록의 임의 유료 아이템이나 자격증은 신뢰하지 않는다. 호환 저장은 기존 저장 방식의 제약으로 최종 기록을 다시 확인하지만 원자적 다중 기기 충돌 방지는 신규 서버에서만 제공한다.

## 기존 서버를 보존하는 최소 업데이트

원격 배포 편집기 연결이 `the gaas-browser node_repl sandbox cannot be disabled` 오류로 두 번 실패하여 자동 반영하지 못했다. 실제 학생을 이용한 시험 쓰기·포인트 차감·훈장 등록은 하지 않았다.

1. [기존 Apps Script 편집기](https://script.google.com/u/0/home/projects/1kalF06ONHxkea4xASFeicYvqYTo_8E2kGm-bfztjJtx5-vqHh3ltGHqR/edit)를 연다.
2. 새 스크립트 파일 `Pets.gs`를 만들고 [server/pets-addon.gs 원문](https://raw.githubusercontent.com/patrickdfg/codingharu-app/main/server/pets-addon.gs)을 넣는다. 기존 Code.gs 전체를 덮어쓰지 않는다.
3. 기존 `doPost` 안의 이 한 줄:
   ```js
   const fn = ACTIONS_[req.action];
   ```
   을 다음으로 바꾼다:
   ```js
   const fn = (typeof petAction_ === 'function' && petAction_(req.action)) || ACTIONS_[req.action];
   ```
4. 저장 → **배포 > 배포 관리 > 기존 웹 앱의 수정(연필) > 버전: 새 버전 > 배포**. 기존 URL/실행 사용자/액세스 권한을 유지한다. `setup`이나 임의 학생 지급 함수를 실행하지 않는다.
5. [회원 관리](https://codemaru.kr/admin.html#members)에서 학생 ‘관리’ → ‘자격증 훈장’에 7종과 취득일 입력이 보이는지 확인한다. 등록은 실제 취득 확인 후에만 한다.

`server/record.gs`는 전체 기준 구현, `server/pets-addon.gs`는 현재 서버에 추가하는 같은 동작의 독립 배포본이다. 추가 배포본은 기존 Code.gs 함수와 충돌하지 않도록 별도 이름을 쓰고, 학생 삭제도 기존 처리를 먼저 거쳐 펫 정보를 정리한다.

## 검증

```sh
node test/pets.test.cjs
PET_TEST_ADDON=1 node test/pets.test.cjs
node test/pet-addon-integration.test.cjs
node test/points.test.cjs
node test/member-delete.test.cjs
node test/record-auth.test.cjs
python tools/test-pets.py
```

추가 배포본 검사는 `PET_SERVER_BASE`로 지정한 서버 원본(기본: 작업 시작 033d042)과 조합한다. 브라우저는 가상 학생과 로컬 실제 서버 액션만 사용한다. 375/800/1280폭·6친구·구매/실패재시도·착용/저장/두 기기/충돌·응원/숨김·계정분리·로그인복귀·교사7훈장/착용·구서버 무료저장/업그레이드 검사. 암호화 interop/gallery/lesson-check 및 admin/report 회귀 통과. 기존 portfolio.test는 이 작업 전부터 PropertiesService 가짜 환경이 누락되어 실패(신규 동작과 무관); 실계정 쓰기·실물 터치 기기는 미검증이다.

## 친구라는 이름으로 표시

화면에서는 ‘내 친구’·‘함께하기’로 표시한다. 기존 `pets.html` 주소, API 이름, 시트 이름, 워크북 ID, 학생별 저장 값은 유지하여 이미 고른 친구와 꾸미기·훈장을 그대로 이어간다.
