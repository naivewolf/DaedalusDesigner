// 글로 그리기 패널의 종류별 예시와 문법 보기(시퀀스는 sequenceExamples.ts, sequenceGuide.ts). 예문은 그대로 넣어도 그려지게 완결된 글로 쓴다.
import { EXAMPLES } from './sequenceExamples.ts';
import { GUIDE } from './sequenceGuide.ts';
import type { KindId } from './textKinds.ts';

export type Guide = [group: string, items: [title: string, about: string, code: string][]][];
type Examples = [name: string, text: string][];
const comment = (code: string): [string, string, string] => ['그림에 안 나오는 줄', '%% 로 시작하는 줄은 그리지 않습니다. 설명을 적거나 잠시 빼 둘 때 씁니다.', '%% 나중에 고칠 부분\n' + code];

const FLOW: Guide = [
  ['처음이라면', [
    ['상자 두 개와 화살표', '“이름[보이는 글]” 이 상자이고 --> 가 화살표입니다. 이름은 짧게 쓰고, 다음 줄부터는 이름만 쓰면 됩니다.', 'A[주문 접수] --> B[결제]\nB --> C[배송]'],
    ['그리는 방향', '첫 줄에 정합니다. TD는 위에서 아래, LR은 왼쪽에서 오른쪽, BT는 아래에서 위, RL은 오른쪽에서 왼쪽입니다.', 'flowchart LR\nA[신청] --> B[검토] --> C[승인]'],
    ['예 / 아니오로 갈라지기', '{ } 는 마름모입니다. 화살표 뒤 | | 사이에 갈래 이름을 씁니다.', 'A{재고 있음?} -->|예| B[출고]\nA -->|아니오| C[품절 안내]'],
  ]],
  ['상자 모양', [
    ['둥근 상자', '( ) 는 모서리가 둥근 상자, ([ ]) 는 시작과 끝에 쓰는 긴 상자입니다.', 'A([시작]) --> B(준비) --> C([끝])'],
    ['원과 겹친 원', '(( )) 는 원, ((( ))) 는 겹친 원입니다.', 'A((접점)) --> B(((종료)))'],
    ['DB와 하위 작업', '[( )] 는 DB, [[ ]] 는 따로 정의한 작업입니다.', 'A[[재고 확인]] --> B[(재고 DB)]'],
    ['육각형과 깃발', '{{ }} 는 준비 단계의 육각형, > ] 는 깃발 모양입니다.', 'A{{준비}} --> B>알림]'],
    ['입력과 출력, 사다리꼴', '[/ /] 와 [\\ \\] 는 기울인 상자, [/ \\] 와 [\\ /] 는 사다리꼴입니다.', 'A[/입력/] --> B[\\출력\\]\nC[/수동 작업\\] --> D[\\수동 입력/]'],
    ['이름으로 고르는 모양', '@{ } 안의 shape에 doc(문서), docs(여러 문서), cloud(구름), delay(대기) 같은 이름을 씁니다.', 'A@{ shape: doc, label: "보고서" } --> B@{ shape: cloud, label: "외부망" }'],
    ['괄호나 기호가 있는 글', '글에 괄호 같은 기호가 있으면 따옴표로 감쌉니다.', 'A["결제 (카드)"] --> B["완료"]'],
    ['두 줄로 쓰기', '글 안에서 줄을 바꾸려면 <br/> 를 씁니다.', 'A["주문 서비스<br/>(서울)"] --> B[완료]'],
  ]],
  ['연결선', [
    ['선 종류', '--> 는 화살표, --- 는 선만, -.-> 는 점선, ==> 는 굵은 선입니다.', 'A --> B\nB --- C\nC -.-> D\nD ==> E'],
    ['선에 글 쓰기', '| | 사이에 쓰거나 선 가운데에 바로 씁니다.', 'A[웹] -->|요청| B[서버]\nB -- 조회 --> C[(DB)]\nC -. 복제 .-> D[(백업)]'],
    ['끝 모양과 양쪽 화살표', '--o 는 동그라미, --x 는 X, <--> 는 양쪽 화살표입니다.', 'A --o B\nB --x C\nC <--> D'],
    ['여러 개를 한 번에', '& 로 묶으면 모두 이어집니다.', 'A[접수] --> B[심사] & C[보관]\nB & C --> D[완료]'],
    ['더 멀리 놓기', '줄표를 더 쓸수록 멀리 놓입니다.', 'A --> B\nA ----> C'],
  ]],
  ['묶기와 꾸미기', [
    ['상자 묶기', 'subgraph와 end 사이의 상자를 묶습니다. 묶음 이름으로도 화살표를 이을 수 있습니다.', 'subgraph S[내부망]\n  A[서버] --> B[(DB)]\nend\nC[사용자] --> A'],
    ['묶음 안의 방향', '묶음 안에서 direction으로 따로 정합니다.', 'subgraph S[처리]\n  direction LR\n  A[검사] --> B[승인]\nend\nC[접수] --> S'],
    ['상자 색', 'style 뒤에 이름과 색을 씁니다. fill은 바탕, stroke는 테두리, color는 글자입니다.', 'A[정상] --> B[오류]\nstyle B fill:#ffdddd,stroke:#cc0000,color:#990000'],
    ['같은 꾸밈을 여러 곳에', 'classDef로 꾸밈을 정하고 ::: 나 class로 붙입니다.', 'A[접수]:::warn --> B[완료]\nC[보류] --> B\nclassDef warn fill:#fff3c4,stroke:#d9a400\nclass C warn'],
    ['선 색', 'linkStyle 뒤에 몇 번째 선인지 씁니다. 0부터 셉니다.', 'A --> B\nB --> C\nlinkStyle 1 stroke:#cc0000'],
    ['누르면 열리는 주소', 'click 뒤에 이름과 주소를 씁니다.', 'A[운영 문서] --> B[절차]\nclick A "https://example.com"'],
    comment('A[시작] --> B[끝]'),
  ]],
];
const CLASS: Guide = [
  ['처음이라면', [
    ['클래스와 내용', '{ } 안에 한 줄씩 씁니다. ( ) 가 있으면 아래 칸(기능), 없으면 위 칸(값)에 들어갑니다.', 'class 주문 {\n  +int 번호\n  +결제() bool\n}'],
    ['한 줄씩 덧붙이기', '“이름 : 내용” 으로 써도 됩니다.', 'class 주문\n주문 : +int 번호\n주문 : +결제()'],
    ['공개 범위', '+ 는 공개, - 는 비공개, # 은 물려받은 쪽만, ~ 는 같은 꾸러미입니다.', 'class 계정 {\n  +이름\n  -비밀번호\n  #상태\n  ~기록()\n}'],
  ]],
  ['관계', [
    ['물려받기', '<|-- 의 세모 쪽이 부모입니다.', '동물 <|-- 개\n동물 <|-- 고양이'],
    ['가지고 있기', '*-- 는 함께 없어지는 부분, o-- 는 따로 있어도 되는 부분입니다.', '주문 *-- 주문항목\n부서 o-- 직원'],
    ['쓰기와 기대기', '--> 는 연결, ..> 는 기대기, ..|> 는 구현, -- 와 .. 는 선만입니다.', '화면 --> 서비스\n서비스 ..> 설정\n카드결제 ..|> 결제수단\n가 -- 나\n다 .. 라'],
    ['양쪽 표시', '양쪽에 모두 붙일 수 있습니다.', '학생 <--> 강의'],
    ['관계 이름과 개수', '개수는 따옴표로 이름 옆에, 관계 이름은 : 뒤에 씁니다.', '고객 "1" --> "0..*" 주문 : 넣는다'],
    ['인터페이스 동그라미', '() 쪽이 동그라미로 그려집니다.', '결제 ()-- 카드결제'],
  ]],
  ['종류와 묶기', [
    ['종류 적기', '<< >> 안에 interface, abstract, enumeration, service 같은 종류를 씁니다.', 'class 결제수단 {\n  <<interface>>\n  +승인()\n}\nclass 상태 {\n  <<enumeration>>\n  대기\n  완료\n}'],
    ['화면에 보일 이름', '[" "] 안에 쓴 글이 화면에 보입니다.', 'class Order["주문 (온라인)"]\nOrder : +번호'],
    ['자료형 이름', '~ ~ 사이가 < > 로 나옵니다.', 'class 목록~주문~ {\n  +추가(주문)\n  +List~주문~ 전체()\n}'],
    ['묶기', 'namespace로 클래스를 묶습니다.', 'namespace 결제 {\n  class 카드\n  class 계좌\n}\n카드 --> 계좌'],
  ]],
  ['꾸미기', [
    ['메모', 'note for 뒤에 클래스 이름을 쓰면 그 옆에 붙습니다.', 'class 주문\nnote for 주문 "하루에 한 번 정산"\nnote "전체 설명"'],
    ['그리는 방향', 'TB(위→아래), LR(왼쪽→오른쪽), BT, RL 가운데 하나입니다.', 'direction LR\n주문 --> 결제\n결제 --> 배송'],
    ['색', 'style이나 classDef로 색을 정합니다.', 'class 주문\nclass 결제:::warn\nstyle 주문 fill:#e1f0ff,stroke:#2a6fb0\nclassDef warn fill:#fff3c4,stroke:#d9a400'],
    ['누르면 열리는 주소', 'link 뒤에 이름과 주소를 씁니다.', 'class 주문\nlink 주문 "https://example.com"'],
    comment('주문 --> 결제'),
  ]],
];
const STATE: Guide = [
  ['처음이라면', [
    ['상태와 바뀌는 화살표', '“앞 상태 --> 뒤 상태 : 까닭” 순서로 씁니다.', '대기 --> 처리 : 접수\n처리 --> 완료 : 승인'],
    ['시작과 끝', '[*] 는 앞에 쓰면 시작 점, 뒤에 쓰면 끝 점입니다.', '[*] --> 대기\n대기 --> [*]'],
    ['상태 설명', '“상태 : 설명” 으로 화면에 보일 글을 정합니다.', 's1 : 결제를 기다리는 중\n[*] --> s1'],
    ['짧게 쓰고 길게 보이기', 'state " " as 뒤에 짧은 이름을 씁니다.', 'state "결제 확인 중" as pay\n[*] --> pay\npay --> [*]'],
  ]],
  ['갈라지고 모이기', [
    ['조건으로 갈라지기', '<<choice>> 는 마름모입니다.', 'state 판단 <<choice>>\n검사 --> 판단\n판단 --> 합격 : 60점 이상\n판단 --> 불합격 : 60점 미만'],
    ['동시에 하고 모이기', '<<fork>> 에서 갈라지고 <<join>> 에서 모입니다.', 'state 나눔 <<fork>>\nstate 모음 <<join>>\n[*] --> 나눔\n나눔 --> 포장\n나눔 --> 결제\n포장 --> 모음\n결제 --> 모음\n모음 --> [*]'],
  ]],
  ['상태 안의 상태', [
    ['묶기', 'state 이름 { } 안에 다시 상태를 씁니다.', '[*] --> 처리\nstate 처리 {\n  [*] --> 검사\n  검사 --> 승인\n  승인 --> [*]\n}\n처리 --> [*]'],
    ['동시에 도는 상태', '{ } 안을 -- 로 나누면 따로 돌아갑니다.', 'state 운전 {\n  [*] --> 주행\n  주행 --> 정지\n  --\n  [*] --> 불꺼짐\n  불꺼짐 --> 불켜짐\n}'],
  ]],
  ['꾸미기', [
    ['메모', 'right of는 오른쪽, left of는 왼쪽에 붙습니다. 여러 줄은 end note로 닫습니다.', '대기 --> 처리\nnote right of 대기 : 최대 10분\nnote left of 처리\n  담당자 확인\n  두 번째 줄\nend note'],
    ['그리는 방향', 'TB(위→아래), LR(왼쪽→오른쪽), BT, RL 가운데 하나입니다.', 'direction LR\n[*] --> 대기\n대기 --> 처리\n처리 --> [*]'],
    ['색', 'classDef로 꾸밈을 정하고 class나 ::: 로 붙입니다.', '대기 --> 오류:::bad\n대기 --> 완료\nclassDef bad fill:#ffdddd,stroke:#cc0000\nclassDef good fill:#ddffdd,stroke:#2e8b57\nclass 완료 good'],
    comment('[*] --> 대기'),
  ]],
];
const ARCH: Guide = [
  ['처음이라면', [
    ['장비 놓기', '“service 이름(그림)[보이는 글]” 순서입니다. 이름은 영어와 숫자로만 쓰고, 보이는 글은 한글로 씁니다.', 'service web(server)[웹 서버]\nservice db(database)[회원 DB]\nweb:R -- L:db'],
    ['그림 고르기', 'cloud(구름), database(DB), disk(저장소), internet(인터넷), server(서버) 다섯 가지입니다.', 'service a(cloud)[구름]\nservice b(database)[DB]\nservice c(disk)[저장소]\nservice d(internet)[인터넷]\nservice e(server)[서버]\na:R -- L:b\nb:R -- L:c\nc:R -- L:d\nd:R -- L:e'],
    ['잇는 쪽 정하기', '이름 뒤의 L은 왼쪽, R은 오른쪽, T는 위, B는 아래입니다. 이 방향대로 자리가 정해집니다.', 'service a(server)[가운데]\nservice b(server)[오른쪽]\nservice c(disk)[아래]\na:R -- L:b\na:B -- T:c'],
  ]],
  ['연결선', [
    ['화살표', '-- 는 선만, --> 는 화살표, <--> 는 양쪽 화살표입니다.', 'service a(server)[보내는 쪽]\nservice b(server)[받는 쪽]\nservice c(database)[DB]\na:R --> L:b\nb:R <--> L:c'],
    ['선에 글 쓰기', '줄표 사이의 [ ] 안에 씁니다.', 'service a(server)[서버]\nservice b(database)[DB]\na:R -[조회]-> L:b'],
    ['선 갈라지는 점', 'junction은 그림 없이 선만 모으는 점입니다.', 'service a(server)[왼쪽]\nservice b(server)[오른쪽]\nservice c(database)[아래]\njunction j\na:R -- L:j\nj:R -- L:b\nj:B -- T:c'],
  ]],
  ['묶기', [
    ['묶음', 'group으로 묶음을 만들고, 장비 끝에 “in 묶음 이름” 을 붙입니다.', 'group api(cloud)[내부망]\nservice web(server)[웹 서버] in api\nservice db(database)[DB] in api\nweb:R -- L:db'],
    ['묶음 안의 묶음', 'group에도 in을 붙입니다.', 'group idc(cloud)[전산실]\ngroup dbnet(database)[DB망] in idc\nservice web(server)[웹 서버] in idc\nservice db(database)[DB] in dbnet\nweb:R --> L:db'],
    ['묶음만 든 묶음', '장비를 바로 넣지 않고 묶음만 넣어도 됩니다.', 'group idc(cloud)[전산실]\ngroup a(server)[앞단] in idc\ngroup b(database)[뒷단] in idc\nservice web(server)[웹 서버] in a\nservice db(database)[DB] in b\nweb:R --> L:db'],
    ['묶음 테두리에서 잇기', '장비 이름 뒤에 {group}을 붙이면 묶음 테두리에서 선이 시작합니다.', 'group a(cloud)[서울]\ngroup b(cloud)[부산]\nservice s(server)[운영 서버] in a\nservice t(server)[예비 서버] in b\ns{group}:R --> L:t{group}'],
    comment('service web(server)[웹 서버]'),
  ]],
];
const PACKET: Guide = [
  ['처음이라면', [
    ['칸 하나', '“시작-끝: "이름"” 순서로 비트 자리를 씁니다. 한 줄에 32비트씩 놓입니다.', '0-15: "출발 포트"\n16-31: "도착 포트"'],
    ['길이로 쓰기', '+ 뒤에 비트 수만 쓰면 앞 칸 다음에 이어집니다.', '+8: "종류"\n+8: "코드"\n+16: "검사합"'],
    ['한 비트 칸', '자리 하나만 쓰면 한 비트입니다. 칸이 좁으니 이름을 짧게 씁니다.', '0-3: "길이"\n4-9: "예약"\n10: "U"\n11: "A"\n12: "P"\n13: "R"\n14: "S"\n15: "F"\n16-31: "창 크기"'],
  ]],
  ['더 쓰기', [
    ['여러 줄에 걸친 칸', '32비트를 넘으면 다음 줄로 이어서 그립니다.', '0-31: "순서 번호"\n32-95: "내용"'],
    ['제목', 'title 뒤에 쓴 글이 그림 아래에 나옵니다.', 'title UDP 머리\n+16: "출발 포트"\n+16: "도착 포트"\n+16: "길이"\n+16: "검사합"'],
    comment('+32: "주소"'),
  ]],
];
const REQ: Guide = [
  ['처음이라면', [
    ['요구사항 하나', '{ } 안에 id(번호), text(내용), risk(위험), verifymethod(확인 방법)를 씁니다.', 'requirement 로그인 {\n  id: R1\n  text: 비밀번호로 로그인한다\n  risk: high\n  verifymethod: test\n}'],
    ['요구사항을 맡은 것', 'element에 type(종류)과 docref(문서)를 씁니다.', 'element 인증서버 {\n  type: 서버\n  docref: 설계서 3장\n}'],
    ['잇기', '“이름 - 관계 -> 이름” 순서입니다. 줄표 앞뒤를 띄어 씁니다.', 'requirement 로그인 {\n  id: R1\n  text: 비밀번호로 로그인한다\n}\nelement 인증서버 {\n  type: 서버\n}\n인증서버 - satisfies -> 로그인'],
  ]],
  ['고를 수 있는 말', [
    ['위험과 확인 방법', 'risk는 low(낮음), medium(보통), high(높음), verifymethod는 analysis(분석), inspection(검사), test(시험), demonstration(시연)입니다.', 'requirement 백업 {\n  id: R2\n  text: 매일 새벽에 백업한다\n  risk: medium\n  verifymethod: inspection\n}'],
    ['요구사항 종류', 'functionalRequirement(기능), performanceRequirement(성능), interfaceRequirement(연결), physicalRequirement(물리), designConstraint(설계 제한)도 씁니다.', 'functionalRequirement 검색 {\n  id: F1\n  text: 이름으로 찾는다\n}\nperformanceRequirement 속도 {\n  id: P1\n  text: 1초 안에 찾는다\n}\ndesignConstraint 환경 {\n  id: D1\n  text: 내부망에서만 쓴다\n}'],
    ['관계 종류', 'contains(포함), copies(복사), derives(파생), satisfies(만족), verifies(확인), refines(구체화), traces(추적)입니다.', 'requirement 전체 {\n  id: 1\n  text: 안전하게 쓴다\n}\nrequirement 부분 {\n  id: 1.1\n  text: 암호로 지킨다\n}\nelement 시험 {\n  type: 시험 절차\n}\n전체 - contains -> 부분\n시험 - verifies -> 부분'],
    ['거꾸로 잇기', '<- 로 쓰면 오른쪽에서 왼쪽으로 이어집니다.', 'requirement 로그인 {\n  id: R1\n  text: 비밀번호로 로그인한다\n}\nelement 시험서 {\n  type: 문서\n}\n로그인 <- verifies - 시험서'],
  ]],
  ['꾸미기', [
    ['띄어 쓴 이름', '이름에 빈칸이 있으면 따옴표로 감쌉니다.', 'requirement "자동 로그아웃" {\n  id: R3\n  text: 10분 뒤에 끊는다\n}'],
    ['그리는 방향', 'TB(위→아래), LR(왼쪽→오른쪽), BT, RL 가운데 하나입니다.', 'direction LR\nrequirement 로그인 {\n  id: R1\n  text: 비밀번호로 로그인한다\n}\nelement 서버 {\n  type: 장비\n}\n서버 - satisfies -> 로그인'],
    ['색', 'style이나 classDef로 색을 정합니다.', 'requirement 로그인 {\n  id: R1\n  text: 꼭 필요함\n}\nstyle 로그인 fill:#ffdddd,stroke:#cc0000'],
    comment('element 서버 {\n  type: 장비\n}'),
  ]],
];
const BLOCK: Guide = [
  ['처음이라면', [
    ['칸 놓기', 'columns로 한 줄에 놓을 칸 수를 정하고 “이름["보이는 글"]” 을 차례로 씁니다. 이름은 영어와 숫자로만 씁니다.', 'columns 3\na["화면"] b["서버"] c["DB"]'],
    ['넓은 칸', '이름 뒤에 :숫자를 붙이면 그만큼 칸을 차지합니다.', 'columns 3\na["화면"] b["서버"] c["DB"]\nd["공통 기반"]:3'],
    ['빈칸', 'space는 한 칸, space:2는 두 칸을 비웁니다.', 'columns 3\na["왼쪽"] space b["오른쪽"]\nspace:2 c["아래"]'],
    ['화살표', '칸을 먼저 놓고 이름으로 잇습니다.', 'columns 3\na["화면"] space b["서버"]\na --> b'],
  ]],
  ['모양', [
    ['둥근 모양', '( ) 는 둥근 상자, ([ ]) 는 긴 상자입니다.', 'columns 2\na("둥근 상자") b(["긴 상자"])'],
    ['원', '(( )) 는 원, ((( ))) 는 겹친 원입니다.', 'columns 2\na(("원")) b((("겹친 원")))'],
    ['DB와 하위 작업', '[( )] 는 DB, [[ ]] 는 양옆에 줄이 있는 상자입니다.', 'columns 2\na[("DB")] b[["하위 작업"]]'],
    ['각진 모양', '{ } 마름모, {{ }} 육각형, > ] 깃발입니다.', 'columns 3\na{"판단"} b{{"준비"}} c>"알림"]'],
    ['기울인 모양', '[/ /] 와 [\\ \\] 는 기울인 상자, [/ \\] 와 [\\ /] 는 사다리꼴입니다.', 'columns 2\na[/"입력"/] b[\\"출력"\\]\nc[/"위가 좁음"\\] d[\\"아래가 좁음"/]'],
    ['큰 화살표', '<[ ]> 뒤 괄호에 right, left, up, down, x(양옆), y(위아래)를 씁니다.', 'columns 3\na["앞"] go<["다음"]>(right) b["뒤"]'],
  ]],
  ['연결선과 묶기', [
    ['선에 글 쓰기', '-- "글" --> 로 씁니다.', 'columns 3\na["화면"] space b["서버"]\na -- "요청" --> b'],
    ['선 종류', '--- 는 선만, -.-> 는 점선, ==> 는 굵은 선입니다.', 'columns 3\na["1"] space b["2"]\nspace:3\nc["3"] space d["4"]\na --- b\na -.-> c\nc ==> d'],
    ['칸 묶기', 'block과 end 사이가 한 칸으로 묶입니다. block:이름:칸수로 이름과 너비를 정합니다.', 'columns 3\nblock:grp:2\n  columns 2\n  a["서버 1"] b["서버 2"]\nend\nc["DB"]'],
    ['색', 'style이나 classDef로 색을 정합니다.', 'columns 2\na["정상"] b["오류"]\nstyle b fill:#ffdddd,stroke:#cc0000\nclassDef good fill:#ddffdd,stroke:#2e8b57\nclass a good'],
    comment('columns 2\na["화면"] b["서버"]'),
  ]],
];
const C4: Guide = [
  ['처음이라면', [
    ['사람과 시스템', 'Person(이름, "보이는 글", "설명")과 System으로 놓고 Rel(보내는 쪽, 받는 쪽, "하는 일")로 잇습니다. 설명은 빼도 됩니다.', 'Person(user, "고객", "물건을 사는 사람")\nSystem(shop, "쇼핑몰", "주문과 결제")\nRel(user, shop, "주문")'],
    ['바깥 시스템', '이름 끝에 _Ext를 붙이면 회색으로 그립니다.', 'Person_Ext(help, "외부 상담원")\nSystem(shop, "쇼핑몰")\nSystem_Ext(pay, "결제 대행사")\nRel(shop, pay, "승인 요청")\nRel(help, shop, "상담")'],
    ['경계로 묶기', 'Enterprise_Boundary(회사), System_Boundary(시스템), Boundary(그 밖) 뒤의 { } 안에 씁니다.', 'Enterprise_Boundary(co, "우리 회사") {\n  System(shop, "쇼핑몰")\n  System(erp, "사내 관리")\n}\nRel(shop, erp, "매출 전달")'],
    ['제목', 'title 뒤에 씁니다.', 'title 쇼핑몰 전체 그림\nPerson(user, "고객")\nSystem(shop, "쇼핑몰")\nRel(user, shop, "주문")'],
  ]],
  ['다섯 가지 그림(첫 줄로 고릅니다)', [
    ['C4Context: 전체 그림', '사람과 시스템의 관계만 크게 봅니다. 첫 줄을 쓰지 않으면 이것으로 그립니다.', 'C4Context\nPerson(user, "고객")\nSystem(shop, "쇼핑몰")\nSystemDb(db, "회원 DB")\nSystemQueue(mq, "주문 대기열")\nRel(user, shop, "주문")\nRel(shop, db, "저장")\nRel(db, mq, "변경 알림")'],
    ['C4Container: 시스템 안', 'Container(이름, "보이는 글", "기술", "설명")로 시스템 안의 프로그램과 DB를 봅니다.', 'C4Container\nPerson(user, "고객")\nSystem_Boundary(shop, "쇼핑몰") {\n  Container(web, "웹 화면", "React", "주문 화면")\n  Container(api, "API 서버", "Java")\n  ContainerDb(db, "DB", "PostgreSQL")\n}\nRel(user, web, "접속", "HTTPS")\nRel(web, api, "호출", "JSON")\nRel(api, db, "저장")'],
    ['C4Component: 프로그램 안', 'Component로 프로그램 안의 부품을 봅니다.', 'C4Component\nContainer_Boundary(api, "API 서버") {\n  Component(login, "로그인", "Spring", "본인 확인")\n  Component(order, "주문", "Spring", "주문 처리")\n}\nContainerDb(db, "DB", "PostgreSQL")\nRel(login, order, "확인된 고객")\nRel(order, db, "저장")'],
    ['C4Dynamic: 일어나는 순서', '선마다 쓴 순서대로 번호가 붙습니다.', 'C4Dynamic\nPerson(user, "고객")\nContainer(web, "웹 화면", "React")\nContainer(api, "API 서버", "Java")\nRel(user, web, "주문 누름")\nRel(web, api, "주문 보냄")'],
    ['C4Deployment: 설치된 곳', 'Deployment_Node(이름, "보이는 글", "종류") { } 로 장비 안에 놓인 프로그램을 봅니다.', 'C4Deployment\nDeployment_Node(idc, "전산실", "서울") {\n  Deployment_Node(vm, "서버 1", "Linux") {\n    Container(api, "API 서버", "Java")\n  }\n  Deployment_Node(dbs, "서버 2", "Linux") {\n    ContainerDb(db, "DB", "PostgreSQL")\n  }\n}\nRel(api, db, "저장")'],
  ]],
  ['연결선', [
    ['양쪽 화살표', 'BiRel은 양쪽 화살표입니다.', 'System(a, "주문")\nSystem(b, "재고")\nBiRel(a, b, "맞춤")'],
    ['거꾸로 가는 화살표', 'Rel_Back은 화살표가 반대쪽에 붙습니다. Rel_U, Rel_D, Rel_L, Rel_R도 쓸 수 있습니다.', 'System(a, "주문")\nSystem(b, "재고")\nRel_Back(a, b, "알림")'],
    ['방법 적기', '네 번째에 HTTPS 같은 통신 방법을 쓰면 [ ] 로 나옵니다.', 'System(a, "웹")\nSystem(b, "서버")\nRel(a, b, "요청", "HTTPS")'],
  ]],
  ['꾸미기', [
    ['한 줄에 놓는 수', 'UpdateLayoutConfig로 한 줄에 놓을 도형 수를 정합니다.', 'System(a, "가")\nSystem(b, "나")\nSystem(c, "다")\nSystem(d, "라")\nUpdateLayoutConfig($c4ShapeInRow="2", $c4BoundaryInRow="1")'],
    ['색', 'UpdateElementStyle은 도형, UpdateRelStyle은 선의 색을 바꿉니다.', 'System(a, "주문")\nSystem(b, "재고")\nRel(a, b, "확인")\nUpdateElementStyle(a, $bgColor="#2e8b57", $borderColor="#1d5c39")\nUpdateRelStyle(a, b, $lineColor="#cc0000", $textColor="#cc0000")'],
    comment('Person(user, "고객")'),
  ]],
];

/** 여러 기능을 함께 쓴 예시. 기능별 예시는 문법 보기의 예문을 그대로 쓴다. */
const WHOLE: Record<Exclude<KindId, 'sequence'>, Examples> = {
  flow: [['기본: 주문 처리', `flowchart TD
start([주문 접수]) --> stock{재고 있음?}
stock -->|예| pay[결제 요청]
stock -->|아니오| none[품절 안내]
pay --> ok{승인?}
ok -->|승인| db[(주문 DB)]
ok -->|거절| none
subgraph ship[배송]
  pack[포장] --> out[출고]
end
db --> pack
out --> done([완료])
none --> done`]],
  class: [['기본: 쇼핑몰', `classDiagram
class 고객 {
  +String 이름
  -String 비밀번호
  +주문하기() 주문
}
class 주문 {
  +int 번호
  +Date 날짜
  +합계() int
}
class 결제수단 {
  <<interface>>
  +승인(int 금액) bool
}
class 카드 {
  +String 카드번호
}
class 계좌 {
  +String 계좌번호
}
고객 "1" --> "0..*" 주문 : 넣는다
주문 ..> 결제수단 : 쓴다
결제수단 <|.. 카드
결제수단 <|.. 계좌
note for 주문 "취소는 하루 안에"`]],
  state: [['기본: 주문 상태', `stateDiagram-v2
[*] --> 접수
접수 --> 결제대기 : 주문 확인
state 확인 <<choice>>
결제대기 --> 확인 : 결제
확인 --> 배송 : 승인
확인 --> 취소 : 거절
state 배송 {
  [*] --> 포장
  포장 --> 이동중 : 출고
  이동중 --> [*]
}
배송 --> 완료 : 받음
취소 --> [*]
완료 --> [*]
note right of 결제대기 : 30분 지나면 취소`]],
  arch: [['기본: 웹 서비스', `architecture-beta
service net(internet)[인터넷]
group idc(cloud)[전산실]
group dbnet(database)[DB망] in idc
service web(server)[웹 서버] in idc
service was(server)[업무 서버] in idc
service db(database)[운영 DB] in dbnet
service bak(disk)[백업] in dbnet
net:R --> L:web
web:R -[요청]-> L:was
was:R --> L:db
db:B --> T:bak`]],
  packet: [['기본: TCP 머리', `packet-beta
title TCP 머리
0-15: "출발 포트"
16-31: "도착 포트"
32-63: "순서 번호"
64-95: "확인 번호"
96-99: "길이"
100-105: "예약"
106: "U"
107: "A"
108: "P"
109: "R"
110: "S"
111: "F"
112-127: "창 크기"
128-143: "검사합"
144-159: "긴급 위치"
160-191: "선택 항목"
192-255: "내용"`]],
  req: [['기본: 로그인', `requirementDiagram
requirement 보안 {
  id: R1
  text: 허락된 사람만 쓴다
  risk: high
  verifymethod: inspection
}
functionalRequirement 로그인 {
  id: R1.1
  text: 비밀번호로 본인을 확인한다
  risk: high
  verifymethod: test
}
performanceRequirement 응답속도 {
  id: R1.2
  text: 1초 안에 답한다
  risk: medium
  verifymethod: test
}
element 인증서버 {
  type: 서버
  docref: 설계서 3장
}
element 시험절차 {
  type: 문서
}
보안 - contains -> 로그인
로그인 - derives -> 응답속도
인증서버 - satisfies -> 로그인
시험절차 - verifies -> 응답속도`]],
  block: [['기본: 시스템 구성', `block-beta
columns 5
user(("고객")) space web["웹 서버"] space was["업무 서버"]
space:5
cache{{"캐시"}} space db[("운영 DB")] space bak[("백업")]
base["공통 기반: 감시와 기록"]:5
user -- "접속" --> web
web --> was
was --> db
db -.-> bak
db --> cache
style base fill:#eef3f8,stroke:#7a93ad`]],
  c4: [['기본: 쇼핑몰', `C4Container
title 쇼핑몰 구성
Person(user, "고객", "물건을 사는 사람")
System_Boundary(shop, "쇼핑몰") {
  Container(web, "웹 화면", "React", "주문 화면")
  Container(api, "API 서버", "Java", "주문 처리")
  ContainerDb(db, "주문 DB", "PostgreSQL", "주문 기록")
}
System_Ext(pay, "결제 대행사", "카드 승인")
Rel(user, web, "접속", "HTTPS")
Rel(web, api, "호출", "JSON")
Rel(api, db, "저장")
Rel(api, pay, "승인 요청", "HTTPS")`]],
};

export const GUIDES: Record<KindId, Guide> = { sequence: GUIDE, flow: FLOW, class: CLASS, state: STATE, arch: ARCH, packet: PACKET, req: REQ, block: BLOCK, c4: C4 };
export const examplesOf = (id: KindId): Examples => (id === 'sequence' ? EXAMPLES : [...WHOLE[id], ...GUIDES[id].flatMap(([, items]) => items.map(([title, , code]): [string, string] => [title, code]))]);
