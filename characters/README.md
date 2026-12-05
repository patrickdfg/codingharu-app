# 코드마루 친구들

학원 소개의 `#/about/friends`에서 로그인 없이 읽는 코드마루 자체 캐릭터 소개와 동화다. 교안·정답·학생 정보는 포함하지 않는다.

- 여섯 친구의 설정: `cast.json`.
- 각 친구의 소제목별 8가지 행동: `poses/<id>.webp`(4열×2행), 좌표/대체 설명은 `poses.json`.
- 반짝숲 이야기 여섯 편, 각 6장: `episodes.json`. 대사, 장면, 선택지와 결말을 함께 편집한다.
- 화면/동작: 루트 `home-friends.css`, `home-friends.js`. 에피소드 주소는 `#/about/friends/ep/<id>`, 친구 소개는 `#/about/friends/friend/<id>`.

원화와 설정의 원본은 비공개 class의 `assets/entry-original/` 및 `work/codemaru_friends.py`다. 원본에서 공개 브랜드 자료만 다시 만들려면:

```sh
python tools/build-public-friends.py /path/to/class
```

이 명령은 교안이나 `.ent`, 계정 정보를 내보내지 않는다. 기존 캐릭터 원화·기존 프로젝트는 보존한다. 새 에피소드는 이 저장소에서 관리한다. 현재 그림은 이 캐릭터 설정을 바탕으로 생성한 새 일러스트이며 특정 기존 애니메이션 캐릭터를 사용하지 않았다.

검증: `python tools/test-public-friends.py`(Pillow, Playwright, Chromium 필요). 375/800/1280폭에서 48개 소제목 삽화, 36장/선택지/앞뒤 이동, Escape·초점 복귀, 직접 링크·재로딩, 오프라인, 데이터 오류 재시도, 열쇠 없는 교안 401을 검사한다. 선택은 화면 메모리에만 남으며 학생 기록·점수와 연결하지 않는다.

기존 `tools/test-home.cjs`는 모바일 메뉴를 열지 않고 숨겨진 로그인 버튼을 찾는 기존 가정 때문에 실패한다(변경 전 HEAD에서도 재현). 이번 검사는 실제 모바일 메뉴를 열어 로그인·소개 이동도 확인한다. 실물 태블릿은 별도 확인이 필요하다.
