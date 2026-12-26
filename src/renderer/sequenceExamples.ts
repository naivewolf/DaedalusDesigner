// 시퀀스 다이어그램 패널의 예시. 변환기가 그리는 문법을 기능별로 하나씩 보이고, 마지막에 모두 모은다.
export const EXAMPLES: [name: string, text: string][] = [
  ['기본: 로그인', `actor 사용자
participant 웹 as 웹 서버
participant DB

사용자->>웹: 로그인 요청
activate 웹
웹->>DB: 계정 조회
DB-->>웹: 결과
alt 성공
  웹-->>사용자: 메인 화면
else 실패
  웹-->>사용자: 오류 안내
end
deactivate 웹`],
  ['참여자 종류와 이름', `actor 사람
participant 상자
participant 별칭 as 화면에 보일<br/>긴 이름
participant 경계@{ "type": "boundary" }
participant 제어@{ "type": "control" }
participant 개체@{ "type": "entity" }
participant 저장소@{ "type": "database" } as 회원 DB
participant 묶음@{ "type": "collections" }
participant 대기열@{ "type": "queue" }

사람->>상자: 시작
상자->>별칭: 전달
별칭->>경계: 화면
경계->>제어: 처리
제어->>개체: 읽기
개체->>저장소: 조회
저장소->>묶음: 복제
묶음->>대기열: 알림
"띄어 쓴 이름"->>사람: 따옴표로 감싸기`],
  ['화살표 종류', `가->>나: 실선 화살표
나-->>가: 점선 화살표
가->나: 실선(화살촉 없음)
나-->가: 점선(화살촉 없음)
가-)나: 비동기 실선
나--)가: 비동기 점선
가-x나: 실패(실선 X)
나--x가: 실패(점선 X)
가->>()나: 받는 쪽에 동그라미
가()->>나: 보내는 쪽에 동그라미
가->>가: 자기 호출`],
  ['활성 막대', `사용자->>서버: 요청
activate 서버
서버->>+DB: +는 받는 쪽 켜기
DB->>+DB: 겹쳐 켜기
DB-->>-DB: 안쪽 끄기
DB-->>-서버: -는 보내는 쪽 끄기
서버-->>사용자: 응답
deactivate 서버`],
  ['조건: alt, opt', `사용자->>서버: 결제
alt 잔액 충분
  서버-->>사용자: 완료
else 잔액 부족
  서버-->>사용자: 충전 안내
else 점검 중
  서버-->>사용자: 나중에 다시
end
opt 영수증 신청
  서버-)사용자: 영수증 발송
end`],
  ['반복: loop', `loop 1분마다
  감시->>서버: 상태 확인
  서버-->>감시: 정상
  loop 실패하면 3번까지
    감시->>서버: 다시 확인
  end
end`],
  ['동시에: par', `par 재고 확인
  주문->>재고: 수량 조회
and 결제 확인
  주문->>결제: 승인 요청
and 알림
  주문-)알림: 접수 안내
end`],
  ['필수와 중단: critical, break', `critical DB 연결
  서버->>DB: 연결
option 시간 초과
  서버->>기록: 시간 초과 기록
option 인증 실패
  서버->>기록: 인증 실패 기록
end
break 연결하지 못함
  서버-->>사용자: 점검 안내
end`],
  ['메모', `사용자->>서버: 요청
Note left of 사용자: 왼쪽 메모
Note right of 서버: 오른쪽 메모
Note over 서버: 위에 놓는 메모
Note over 사용자,서버: 여러 참여자에 걸친 메모<br/>두 번째 줄`],
  ['참여자 묶기: box', `box rgb(225,240,255) 외부망
  actor 사용자
  participant 웹
end
box lightyellow 내부망
  participant WAS
  participant DB
end
사용자->>웹: 접속
웹->>WAS: 전달
WAS->>DB: 조회`],
  ['배경색: rect', `rect rgb(225,240,255)
  사용자->>서버: 로그인
  서버-->>사용자: 토큰
end
rect rgba(255,220,180,0.5)
  사용자->>서버: 주문
  rect lightyellow
    서버-->>사용자: 주문 번호
  end
end`],
  ['번호 붙이기: autonumber', `autonumber
가->>나: 1부터 1씩
나-->>가: 다음 번호
autonumber 10 5
가->>나: 10부터 5씩
나-->>가: 다음 번호
autonumber off
가->>나: 번호 없음`],
  ['만들기와 없애기: create, destroy', `사용자->>서버: 작업 요청
create participant 작업자
서버->>작업자: 만들기
작업자-->>서버: 진행 상황
destroy 작업자
작업자-x서버: 끝나고 사라짐
서버-->>사용자: 완료
create actor 담당자
서버->>담당자: 결과 보고`],
  ['참여자에 링크: link', `participant 서버
participant DB
link 서버: 운영 문서 @ https://example.com/server
links DB: {"표 정의": "https://example.com/tables", "백업": "https://example.com/backup"}
서버->>DB: 조회
DB-->>서버: 결과`],
  ['설명 줄: %%', `%% 이 줄은 그림에 나오지 않습니다.
사용자->>서버: 요청
%% 잠시 빼 둘 줄에도 붙입니다.
%% 서버->>DB: 조회
서버-->>사용자: 응답`],
  ['전체 모음', `%% 모든 기능을 모은 주문 처리 예시
autonumber
box rgb(225,240,255) 외부
  actor 고객
  participant 화면@{ "type": "boundary" } as 주문 화면
end
box lightyellow 내부
  participant 주문@{ "type": "control" } as 주문<br/>서비스
  participant 상품@{ "type": "entity" }
  participant DB@{ "type": "database" } as 주문 DB
  participant 창고@{ "type": "collections" }
  participant 알림@{ "type": "queue" }
end

link 주문: 운영 문서 @ https://example.com/order
Note left of 고객: 로그인한 상태
고객->>+화면: 주문하기
화면->>+주문: 주문 접수
주문->>주문: 입력 확인
loop 상품마다
  주문->>상품: 가격 조회
  상품-->>주문: 가격
end
break 입력이 잘못됨
  주문--x화면: 거절
end
critical 주문 저장
  주문->>DB: 저장
  DB-->>주문: 주문 번호
option 저장 실패
  주문-x화면: 다시 시도 안내
end
par 출고
  주문-)창고: 출고 요청
and 안내
  주문--)알림: 접수 알림
end
rect rgb(235,250,235)
  create participant 결제
  주문->>결제: 승인 요청
  activate 결제
  결제-->>주문: 승인 결과
  deactivate 결제
  destroy 결제
  주문-x결제: 연결 종료
end
Note over 주문,DB: 같은 트랜잭션
alt 승인
  주문-->>화면: 완료
else 거절
  주문-->>화면: 실패 사유
end
deactivate 주문
opt 영수증
  화면->>()고객: 영수증 알림
  화면->고객: 영수증 보기
end
autonumber off
화면-->고객: 화면 유지
deactivate 화면
Note right of 알림: 나중에 발송`],
];
