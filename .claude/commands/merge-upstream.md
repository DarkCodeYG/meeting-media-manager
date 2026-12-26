# /merge-upstream — 업스트림 머지 스킬

이 스킬은 포크(DarkCodeYG/meeting-media-manager)에 원본(sircharlo/meeting-media-manager)의 새 버전을 합친다.

포크 코드는 `src/fork/`에 모여 있고, 원본 파일에는 그것을 부르는 짧은 코드만 있다. 그래서 충돌은 그 호출 지점에서만 난다. **`-X ours`를 쓰지 않는다.** 충돌한 곳의 원본 수정이 조용히 사라진다.

## 실행 절차

### 1단계: 합칠 버전 정하기

```bash
git fetch upstream --tags
git describe --tags --abbrev=0 upstream/master
git log --oneline master..<태그> | wc -l
```

베타가 아닌 정식 태그를 고른다. 규모를 사용자에게 알리고 승인을 받는다.

### 2단계: 새 브랜치에서 합치기

```bash
git switch -c sync/<태그> master
git merge --no-commit <태그>
```

master에서 직접 합치지 않는다. 충돌한 파일은 **원본의 새 코드를 받아들인 다음 포크의 호출을 다시 넣는다.** 포크의 호출이 무엇이었는지는 다음으로 본다.

```bash
git diff $(git merge-base master <태그>) master -- <충돌한 파일>
```

포크의 설정값은 다음과 같아야 한다.

| 파일               | 값                                                                 |
| ------------------ | ------------------------------------------------------------------ |
| `package.json`     | `version`은 `X.Y.Z-custom.0`, `repository.url`은 DarkCodeYG        |
| `quasar.config.ts` | `APP_ID`는 `darkcodeyg.…`, macOS `identity: '-'`, Windows는 nsis만 |

`custom-build.yml`은 원본의 `build.yml`이 바뀌었으면 비교해서 맞춘다.

### 3단계: 연결이 남아 있는지 확인

충돌 없이 합쳐진 파일에서도 호출이 엉뚱한 곳으로 가거나 의미를 잃을 수 있다.

```bash
git grep -n "src/fork" -- src ':!src/fork'
```

합치기 전 master의 결과와 비교한다. `src/fork/__tests__/`의 테스트 중 원본 파일과의 연결을 확인하는 것이 실패하면, 연결이 끊긴 것이다.

### 4단계: 원본에 같은 기능이 생겼는지 확인

원본의 릴리스 노트에서 포크 기능과 겹치는 것을 찾는다. 겹치면 포크 코드를 줄일 수 있는지 사용자에게 묻는다.

### 5단계: 검사

`CLAUDE.md`의 「검사」 절에 있는 것을 모두 실행한다.

### 6단계: 포크 기능 회귀 검토

**커밋 전에 반드시 한다.** 다음 기능을 하나씩 코드로 따라가며 확인하고, 결과를 사용자에게 보고한다.

1. 강연 연제 카드와 미디어 창 표시
2. 집회 전 시계, 카운트다운, 안내 문구
3. 베델 연사 방문(봉사 강연 섹션, 시계와 배경 음악의 시간)
4. 직접 추가한 동영상과 공유 폴더 동영상의 자막
5. 설정, 번역(한국어, 영어, 중국어 간체), 프로필에 저장된 값

### 7단계: 커밋, 테스트 빌드, 릴리스

각각 사용자의 승인을 받고 진행한다. 릴리스 방법은 `CLAUDE.md`에 있다. 원본에서 새로 들어온 워크플로는 master에 푸시한 뒤 GitHub에서 끈다.
