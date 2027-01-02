// 시퀀스 다이어그램 패널의 문법 보기. 예문은 그대로 넣어도 그려지게 완결된 글로 쓴다.
export const GUIDE: [group: string, items: [title: string, about: string, code: string][]][] = [
  ['처음이라면', [
    ['한 줄이 화살표 하나', '“보내는 쪽 ->> 받는 쪽 : 내용” 순서로 씁니다. 이름을 쓰면 상자는 저절로 생깁니다.', '사용자->>서버: 로그인 요청'],
    ['대답은 점선으로', '줄표를 하나 더 써서 -->> 로 하면 점선이 됩니다. 위에 쓴 줄이 먼저 일어난 일입니다.', '사용자->>서버: 로그인 요청\n서버-->>사용자: 환영합니다'],
    ['혼자 하는 일', '양쪽에 같은 이름을 씁니다.', '서버->>서버: 비밀번호 확인'],
  ]],
  ['참여자(위아래 상자)', [
    ['순서 정하기', '먼저 적은 참여자가 왼쪽에 놓입니다. 적지 않으면 처음 나온 순서대로 놓입니다.', 'participant DB\nparticipant 서버\n서버->>DB: 조회'],
    ['짧게 쓰고 길게 보이기', 'as 뒤가 화면에 보이는 이름입니다. 아래 줄에서는 짧은 이름만 쓰면 됩니다.', 'participant A as 회원 관리 서버\nparticipant B as 회원 DB\nA->>B: 조회'],
    ['이름 밑에 작은 설명', '이름 뒤에 한 칸 띄고 | 를 쓴 다음 설명을 적습니다. as로 보이는 이름을 정했으면 그 뒤에 씁니다. 설명에서 줄을 바꾸려면 \\n을 씁니다.', 'actor 고객 | 회원 가입한 사람\nparticipant A as 주문 서버 | 주문을 받아 저장\n고객->>A: 주문'],
    ['띄어쓰기가 있는 이름', '이름에 빈칸이 있으면 따옴표로 감쌉니다.', '"웹 서버"->>"회원 DB": 조회'],
    ['사람 모양', 'participant 대신 actor를 씁니다.', 'actor 고객\n고객->>서버: 주문'],
    ['DB 같은 다른 모양', 'type에 database(DB), queue(대기열), collections(여러 개), boundary(화면), control(처리), entity(자료) 가운데 하나를 씁니다.', 'participant 저장소@{ "type": "database" }\nparticipant 대기열@{ "type": "queue" }\n저장소->>대기열: 변경 알림'],
    ['참여자 묶기', 'box와 end 사이의 참여자를 색 바탕으로 묶습니다. 색은 빼도 됩니다.', 'box lightyellow 내부망\n  participant 서버\n  participant DB\nend\n서버->>DB: 조회'],
    ['중간에 생겼다 사라지기', 'create 바로 다음 줄에서 생기고, destroy 바로 다음 줄에서 사라집니다.', '사용자->>서버: 요청\ncreate participant 작업자\n서버->>작업자: 시작\ndestroy 작업자\n작업자-x서버: 끝'],
    ['링크 달기', '참여자에 웹 주소를 붙입니다. @ 앞이 링크 이름입니다.', 'participant 서버\nlink 서버: 운영 문서 @ https://example.com\n서버->>DB: 조회'],
  ]],
  ['글자 꾸미기(HTML 태그)', [
    ['굵게, 기울임, 밑줄, 취소선', '<b>, <i>, <u>, <s>로 시작하고 </b>처럼 /를 넣은 태그로 닫습니다. 참여자의 이름과 설명, 메시지, 메모, 조건, 묶음 이름에 쓸 수 있습니다. List<String>처럼 다른 꺾쇠는 메시지와 조건에서 글자 그대로 보입니다.', 'participant A as <b>서버</b> | <i>주문을 받아 저장</i>\nparticipant B as <u>DB</u> | <s>예전 이름</s>\nA->>B: <b>주문</b> 조회'],
    ['글자 색과 바탕색', '색은 red, blue 같은 영어 이름이나 #0070c0 같은 색 번호로 씁니다.', 'participant A as <font color="#0070c0">서버</font> | <font color="red">중요</font>\nparticipant B as <span style="background-color:yellow">DB</span>\nA->>B: 조회'],
    ['글자 크기와 글꼴', 'font-size는 글자 크기, font-family는 글꼴입니다. 크기 숫자 뒤에는 px를 붙입니다.', 'participant A as <span style="font-size:15px">서버</span> | <span style="font-size:8px">작은 설명</span>\nparticipant B as <span style="font-family:Gulim">DB</span>\nA->>B: 조회'],
    ['여러 가지를 한꺼번에', 'style 안에서 ; 로 이어 쓰거나 태그를 겹쳐 씁니다. 겹친 태그는 나중에 연 것부터 닫습니다.', 'participant A as <span style="font-size:15px;color:green;font-weight:bold">서버</span>\nparticipant B as <b><font color="red">DB</font></b>\nA->>B: 조회'],
    ['위 첨자와 아래 첨자', '<sup>은 위, <sub>는 아래에 작게 씁니다.', 'participant A as CO<sub>2</sub> 센서\nparticipant B as 면적(m<sup>2</sup>)\nA->>B: 측정값'],
  ]],
  ['화살표', [
    ['기다리지 않는 호출', '-) 는 답을 기다리지 않는 비동기 호출입니다. 점선은 --) 입니다.', '서버-)알림: 메일 보내기\n알림--)서버: 접수'],
    ['실패', '-x 는 끝에 X가 붙습니다. 점선은 --x 입니다.', '서버-x DB: 연결 실패\nDB--x서버: 응답 없음'],
    ['화살촉 없는 선', '-> 는 실선, --> 는 점선이고 끝에 아무것도 없습니다.', '서버->DB: 연결됨\nDB-->서버: 유지'],
    ['끝에 동그라미', '받는 쪽이나 보내는 쪽 이름 옆에 () 를 붙입니다.', '사용자->>()서버: 받는 쪽\n서버()->>DB: 보내는 쪽'],
    ['일하는 동안 막대', '받는 쪽 이름 앞의 + 에서 막대가 시작되고, 답하는 줄의 - 에서 끝납니다.', '사용자->>+서버: 요청\n서버-->>-사용자: 응답'],
    ['막대를 따로 켜고 끄기', '여러 줄에 걸칠 때는 activate와 deactivate로 켜고 끕니다.', '사용자->>서버: 요청\nactivate 서버\n서버->>DB: 조회\nDB-->>서버: 결과\ndeactivate 서버'],
  ]],
  ['조건과 반복(모두 end로 닫습니다)', [
    ['이럴 때 / 아닐 때', 'alt로 시작하고 다른 경우마다 else를 씁니다.', 'alt 비밀번호가 맞으면\n  서버-->>사용자: 메인 화면\nelse 틀리면\n  서버-->>사용자: 다시 입력\nend'],
    ['있을 때만', 'opt는 조건이 맞을 때만 하는 일입니다.', 'opt 영수증을 원하면\n  서버-->>사용자: 영수증\nend'],
    ['반복', 'loop 뒤에 언제까지, 몇 번인지 적습니다.', 'loop 1분마다\n  서버->>DB: 상태 확인\nend'],
    ['동시에', 'par로 시작하고 함께 하는 일마다 and를 씁니다.', 'par 재고\n  서버->>창고: 재고 확인\nand 결제\n  서버->>은행: 승인 요청\nend'],
    ['꼭 해야 하는 일', 'critical 안은 반드시 해야 하는 일이고, option은 잘못됐을 때 할 일입니다.', 'critical DB 연결\n  서버->>DB: 연결\noption 시간 초과\n  서버->>서버: 기록 남기기\nend'],
    ['여기서 멈추기', 'break 안의 일이 일어나면 나머지는 하지 않습니다.', 'break 점검 중이면\n  서버-->>사용자: 점검 안내\nend'],
  ]],
  ['꾸미기', [
    ['메모', 'over는 위에, left of는 왼쪽에, right of는 오른쪽에 붙입니다. 쉼표로 두 참여자에 걸칩니다.', '사용자->>서버: 요청\nNote over 사용자,서버: 암호화 구간\nNote right of 서버: 서울 센터'],
    ['번호 붙이기', '맨 위에 autonumber를 쓰면 화살표마다 번호가 붙습니다. autonumber 10 5는 10부터 5씩, autonumber off는 그만 붙이기입니다.', 'autonumber\n사용자->>서버: 요청\n서버-->>사용자: 응답'],
    ['배경색', 'rect와 end 사이에 색을 깝니다. lightyellow 같은 색 이름이나 rgb(빨강,초록,파랑)를 씁니다.', 'rect lightyellow\n  사용자->>서버: 로그인\n  서버-->>사용자: 완료\nend'],
    ['줄 바꾸기', '내용 안에서 줄을 바꾸려면 <br/> 를 씁니다.', '사용자->>서버: 첫 줄<br/>둘째 줄'],
    ['그림에 안 나오는 줄', '%% 로 시작하는 줄은 그리지 않습니다. 설명을 적거나 잠시 빼 둘 때 씁니다.', '%% 나중에 고칠 부분\n사용자->>서버: 요청'],
  ]],
];
