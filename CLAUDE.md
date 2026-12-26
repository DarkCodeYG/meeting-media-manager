# CLAUDE.md — meeting-media-manager 프로젝트 규칙

## 프로젝트 개요

- **앱**: Meeting Media Manager (M³) — 여호와의 증인 회중 모임용 미디어 관리 Electron 앱
- **기술 스택**: Electron + Vue 3 + Quasar 2 + TypeScript + Yarn 4 (Node 24)
- **출력물**: `dist/electron/Packaged/meeting-media-manager-*.dmg`
- **포크의 구조**: 원본 v26.12.5 위에 포크 기능만 얹은 형태다. 포크 코드는 [src/fork/](src/fork/README.md)에 모으고, 원본 파일에는 그것을 부르는 짧은 코드만 둔다
- **코드 규칙**: 원본의 [AGENTS.md](AGENTS.md)를 따른다. 이 문서와 다르면 이 문서가 우선한다

@AGENTS.md

## 작업 규칙 (반드시 준수)

### 1. 질문과 요청을 구분하라

- "~할 수 있니?", "~가능해?" 같은 질문에는 **가능 여부만 답변**하라. 바로 구현하지 마라.
- "~해줘", "~구현해줘", "~만들어줘" 같은 명시적 요청이 있을 때만 구현을 시작하라.
- 애매한 경우 반드시 먼저 물어보라: "구현을 진행할까요?"

### 2. 계획 먼저, 승인 후 구현

- 코드 변경이 필요한 작업은 **먼저 계획을 제시**하고 승인을 받아라.
- 계획에 포함할 내용:
  - 변경할 파일 목록
  - 각 파일에서 변경할 내용 요약
  - 기존 기능에 미치는 영향
- 사소한 수정(오타, 한 줄 변경 등)은 예외로 바로 진행 가능.

### 3. 구현 후 코드 리뷰

- 구현 완료 후 변경 사항을 **요약하여 리뷰용으로 제시**하라.
- 리뷰 내용:
  - 변경된 파일과 핵심 변경 내용
  - 부작용(side effect) 가능성
  - 테스트 필요 여부

### 4. 기존 코드 존중

- 새 기능 추가 전에 **이미 구현된 기능인지 먼저 확인**하라.
- 기존 코드의 패턴과 컨벤션을 따르라.
- 불필요한 리팩터링, 주석 추가, 타입 어노테이션 추가 금지.

### 5. 한국어 사용

- 사용자와의 대화는 **한국어**로 진행하라.
- 코드와 커밋 메시지는 영어로 작성하라.

## 빌드 방법

```sh
export PATH="/opt/homebrew/opt/node@24/bin:$PATH"
yarn install
yarn generate:icons   # 최초 1회
yarn generate:logos   # 최초 1회 또는 로고 변경 시
yarn build
```

- 테스트 빌드: `TEST_VERSION=true yarn build` — 「Meeting Media Manager - Test」라는 별도 앱이 되며 데이터도 따로 쓴다. **일반 빌드를 실행하면 실제 데이터를 바꾸므로**, 확인용으로는 테스트 빌드를 쓴다
- Windows·macOS 설치 파일은 GitHub Actions의 **Custom Build**([custom-build.yml](.github/workflows/custom-build.yml))로 만든다. 수동으로만 실행된다
- 자세한 내용: [LOCAL_BUILD_MACOS.md](LOCAL_BUILD_MACOS.md)

## 검사

```sh
export TZ=UTC                    # 시간대에 따라 실패하는 원본 테스트가 있다
yarn lint                        # eslint + vue-tsc
yarn vitest run --project quasar --project electron
yarn depcheck
```

- `yarn build` 뒤에는 `src-electron/node_modules`가 생겨 electron 테스트가 실패한다. 테스트 전에 치운다
- 전체 테스트는 저장소 안에 `C:` 폴더를 남긴다. 내용을 확인하고 지운 뒤 eslint를 실행한다

## 릴리스 방법

1. `package.json`의 버전을 올린다. 형식은 `X.Y.Z-custom.N`이고, X.Y.Z는 기반이 된 원본 버전, N은 1부터 시작한다(custom.0은 릴리스할 수 없다)
2. `.github/custom-release-notes.md`(GitHub 릴리스 본문)와 `release-notes/{ko,en,cmn-hans}.md`(앱의 업데이트 내역)를 쓴다
3. master에 푸시한 뒤 Custom Build를 실행한다. 두 설치 파일과 린트·테스트가 모두 성공해야 릴리스가 만들어진다

- 앱은 포크 저장소의 릴리스만 확인한다. 릴리스에 `latest.yml`이 없어 **자동으로 설치되지는 않는다**
- 원본에서 온 다른 워크플로는 GitHub에서 꺼 둔다. 원본과 합치면 새 워크플로가 생길 수 있으니 확인한다

## 기술적 참고 사항

- **창 간 통신**: `BroadcastChannel`을 사용 (메인 윈도우 ↔ 미디어 플레이어 윈도우)
- **설정 이름**: 포크 설정의 이름은 바꾸지 않는다. 사용자 프로필에 저장되어 있다
- **번역**: 포크 번역은 `src/fork/i18n/`에 둔다. `src/i18n/`은 원본의 것이므로 고치지 않는다
- **시계 배치**: `#yeartext`의 위치는 건드리지 않고, 시계만 absolute로 배치한다
