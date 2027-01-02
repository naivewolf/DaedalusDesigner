# 다이달로스 (DaedalusDesigner)

서버, 네트워크, MSA 구성도와 업무 흐름도를 그려 **Visio 형식(.vsdx)으로 저장하는** Windows용 IT 설계 편집기입니다. draw.io 편집기를 바탕으로 만들었고, 인터넷이 없는 PC에서도 동작합니다.

![망 구성도 양식을 연 다이달로스 화면](docs/img/main.png)

## 주요 기능

- **.vsdx를 바로 저장하고 다시 열기**: 내보내기를 따로 거치지 않고 `Ctrl+S`로 저장합니다. `.drawio`로도 저장할 수 있습니다.
- **IT 도형 50여 종**: 서버, WAS, L2/L3/L4 스위치, 방화벽, 망연계, DMZ·업무망·폐쇄망 구역, API 게이트웨이, 메시지 큐 등을 한글 이름으로 찾습니다.
- **양식**: 서버 구성도, 망 구성도, MSA 구성도, 업무 흐름도
- **글로 그리기**: Mermaid 문법으로 시퀀스, 순서도, 클래스, 상태, 아키텍처, 패킷, 요구사항, 블록, C4 다이어그램을 그립니다. 도면에서 글자를 고치면 원래 글도 함께 바뀝니다.
- **속성 공유**: 묶어 둔 도형 하나의 색, 선, 글꼴을 바꾸면 다른 페이지의 도형까지 함께 바뀝니다.
- **내보내기**: PNG, SVG, PDF, PowerPoint(.pptx). PowerPoint에서는 도형, 글자, 선을 고칠 수 있습니다.
- **Claude Code에 설계 넘기기**: 구성 요소, 포함 관계, 연결, 속성, Mermaid 글을 설계 문서(.md)로 내보내 코딩을 맡깁니다.
- **자동 저장과 복구**: 한 번 저장한 도면은 고친 뒤 자동으로 저장하고, 프로그램이 갑자기 꺼지면 다음에 켤 때 되살릴지 묻습니다.

## 다른 그리기 도구와 비교

2026년 12월에 각 도구의 공개 문서를 보고 정리했습니다.

| | 다이달로스 | draw.io Desktop | Excalidraw |
|---|---|---|---|
| 잘 맞는 일 | Visio 파일로 주고받는 IT 설계도 | 여러 분야의 범용 다이어그램 | 손그림 느낌의 스케치, 함께 그리기 |
| 기본 저장 형식 | **.vsdx** | .drawio | .excalidraw |
| Visio(.vsdx) | 열기, 바로 저장, 자동 저장 | 가져오기, 내보내기 | 공식 기능 목록에 없음 |
| PowerPoint(.pptx) | **편집할 수 있는 도형으로 내보내기** | 공식 내보내기 목록에 없음 | 유료 Excalidraw+의 발표 기능에서 내보내기 |
| 외부 통신 | **모두 차단, 막은 횟수 표시** | 도면은 보내지 않음. 업데이트 확인(끌 수 있음)과 도면에 든 외부 그림·글꼴은 접속 | 웹 앱. 오프라인 사용 가능 |
| Mermaid | 9종, 도면에서 고친 글자를 원래 글에 반영 | 지원, 미리보기 제공 | 붙여 넣어 도형으로 변환 |
| 운영체제 | Windows x64 | Windows, macOS, Linux | 웹 브라우저 |

### 다이달로스가 나은 경우

- 결과물을 **.vsdx로 내야 하는데** 매번 내보내기를 하고 싶지 않을 때
- **폐쇄망이나 망분리 PC**에서 외부로 나가는 접속이 없어야 할 때
- 망연계, 폐쇄망, 이중화처럼 **국내 전산 환경의 구성도**를 한글 도형과 양식으로 바로 그리고 싶을 때
- 설계도를 PowerPoint 보고서에 넣고 **거기서 도형을 고쳐야** 할 때

### 다른 도구가 나은 경우

- macOS나 Linux에서 쓰거나, Confluence와 Jira에 연결해야 하면 draw.io
- 여러 명이 동시에 그리거나 가볍게 스케치하려면 Excalidraw

<sub>출처: [draw.io ChangeLog](https://github.com/jgraph/drawio/blob/dev/ChangeLog), [draw.io 내보내기 형식](https://www.drawio.com/doc/faq/export-diagram.html), [drawio-desktop](https://github.com/jgraph/drawio-desktop), [Excalidraw](https://github.com/excalidraw/excalidraw)</sub>

## 아직 확인하지 못한 것

- **Microsoft Visio에서 열기**: 저장한 파일을 Microsoft 공개 형식 문서(MS-VSDX)의 규칙으로 검사하고 LibreOffice로 열어 보았지만, 실제 Visio로는 확인하지 못했습니다.
- **Windows 설치 파일**: 설치와 제거를 Wine에서만 확인했습니다. 전자 서명이 없어 Windows가 경고를 띄울 수 있습니다.
- **옛 형식(.vsd) 열기**: 시험할 파일이 없어 확인하지 못했습니다.

Visio 파일의 매크로, 메모, 데이터 연결, 수식으로 움직이는 도형은 읽지 않습니다. 중요한 파일은 다른 이름으로 저장해 원본을 남겨 두세요. 문제가 있으면 [이슈](https://github.com/naivewolf/DaedalusDesigner/issues)로 알려 주세요.

## 소스에서 실행하기

Windows 10 또는 11(x64)과 Node.js 22.12 이상이 필요합니다. 처음 준비할 때는 인터넷에 연결되어 있어야 합니다.

```bat
git clone https://github.com/naivewolf/DaedalusDesigner.git
cd DaedalusDesigner
npm ci
npm run setup
npm start
```

PowerShell이 `npm`을 막으면 `npm.cmd`를 쓰세요.

| 명령 | 하는 일 |
|---|---|
| `npm start` | 빌드하고 실행 |
| `npm run typecheck` | 타입 검사 |
| `npm test` | 전체 시험. 창이 여러 번 열리므로 끝날 때까지 PC를 만지지 마세요. |
| `npm run dist` | `dist` 폴더에 설치 파일과 압축본 만들기 |
| `npm run dist:linux` | `dist` 폴더에 리눅스용 `.deb` 만들기(리눅스나 WSL에서만) |
| `npm run docs` | HTML 설명서로 PDF 만들기 |

### 리눅스용 deb 만들기

데비안 계열 리눅스(x64)나 WSL에서 만듭니다. `node_modules`에는 운영체제별 파일이 들어 있으니, Windows에서 쓰던 폴더를 그대로 쓰지 말고 리눅스 쪽에 소스를 새로 받으세요.

```sh
npm ci
npm run dist:linux
sudo apt install ./dist/DaedalusDesigner-0.9.2-linux-x64.deb
```

지울 때는 `sudo apt remove daedalusdesigner`를 실행합니다.

## 폴더

| 위치 | 내용 |
|---|---|
| `src/main` | 창, 파일, 외부 통신 차단 |
| `src/renderer` | 편집 화면, `.vsdx` 열기, 글로 그리기 |
| `src/vsdx`, `src/pptx` | Visio와 PowerPoint 파일 쓰기 |
| `src/it` | IT 도형과 양식 |
| `vendor/drawio-webapp` | draw.io 33.0.9 편집기. 고치지 않습니다. |

자세한 사용법은 [사용 설명서(PDF)](resources/docs/다이달로스_사용설명서.pdf), 개발 방법은 [VS Code 작업 안내서(PDF)](docs/다이달로스_VSCode_작업안내서.pdf)에 있습니다.

## 라이선스

자체 코드는 [Apache License 2.0](resources/docs/LICENSES/drawio-LICENSE.txt)입니다. 포함된 오픈소스의 라이선스는 [LICENSES](resources/docs/LICENSES/읽어주세요.txt)에 있습니다.

draw.io의 아이콘과 도형 묶음은 Atlassian 제품이나 마켓플레이스에 넣는 용도로 쓸 수 없습니다. 이 도형으로 그린 도면에는 제한이 없습니다.

다이달로스는 draw.io, Excalidraw, Microsoft와 관계가 없는 프로그램입니다. Visio와 PowerPoint는 Microsoft의 상표입니다.
