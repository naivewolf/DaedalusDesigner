// 왼쪽 도형 목록과 양식에서 함께 쓰는 도형 정의
import { fitSize } from './stencils.ts';

export interface Item { key: string; name: string; tags: string; w: number; h: number; style: string; value: string; edge?: boolean; cell?: number }
export interface Group { id: string; title: string; open: boolean; items: Item[] }

/** 속성창의 색 견본, 도형 목록, 양식이 함께 쓰는 색. zone은 넓은 구역의 바탕, line은 연한 선, deep은 진한 선과 채우기, font는 글자. */
export const HUES = {
  gray: { name: '회색', fill: '#f1f5f9', zone: '#f8fafc', line: '#94a3b8', deep: '#475569', font: '#334155' },
  blue: { name: '파랑', fill: '#e8f1fd', zone: '#f5f9fe', line: '#7aa7e0', deep: '#2563b0', font: '#1e4a80' },
  teal: { name: '청록', fill: '#e0f5f3', zone: '#f2fbfa', line: '#5fb8ae', deep: '#0f766e', font: '#115e59' },
  green: { name: '초록', fill: '#e8f6ec', zone: '#f4fbf6', line: '#7cc094', deep: '#2f7d4a', font: '#1f6038' },
  amber: { name: '호박', fill: '#fef5dc', zone: '#fffbf0', line: '#e0b04a', deep: '#a35a08', font: '#7a4b0a' },
  red: { name: '빨강', fill: '#fdecee', zone: '#fef6f7', line: '#e5929c', deep: '#c0394b', font: '#9b2335' },
  purple: { name: '보라', fill: '#f1ecfc', zone: '#f9f6fe', line: '#a991dd', deep: '#6d4bb8', font: '#52368f' },
} as const;
type Color = keyof typeof HUES;
export const FONT = 'fontFamily=Malgun Gothic;fontSize=14;';
const paint = (c: Color): string => `fillColor=${HUES[c].fill};strokeColor=${HUES[c].deep};`;
/** 넓은 구역: 옅은 바탕에 연한 선 */
const area = (c: Color): string => `fillColor=${HUES[c].zone};strokeColor=${HUES[c].line};fontColor=${HUES[c].font};`;
const icon = (key: string, name: string, tags: string, c: Color, size = 60): Item => ({
  key, name, tags, w: fitSize(key, size)[0], h: fitSize(key, size)[1], cell: size, value: name,
  style: `shape=daedalus.${key};html=1;whiteSpace=nowrap;aspect=fixed;verticalLabelPosition=bottom;verticalAlign=top;align=center;labelBackgroundColor=none;${paint(c)}${FONT}`,
});
const inside = (key: string, name: string, tags: string, c: Color, w: number, h: number, extra = ''): Item => ({
  key, name, tags, w, h, value: name, style: `shape=daedalus.${key};html=1;whiteSpace=wrap;${extra}${paint(c)}${FONT}`,
});
const zone = (key: string, name: string, tags: string, c: Color, dashed = true): Item => ({
  key: 'zone-' + key, name, tags: '구역 zone ' + tags, w: 320, h: 220, value: name,
  style: `rounded=0;whiteSpace=wrap;html=1;container=1;collapsible=0;recursiveResize=0;dropTarget=1;${dashed ? 'dashed=1;' : ''}strokeWidth=1.5;align=left;verticalAlign=top;spacingLeft=10;spacingTop=6;fontStyle=1;${area(c)}${FONT}`,
});
const ORTHO = 'edgeStyle=orthogonalEdgeStyle;rounded=0;orthogonalLoop=1;jettySize=auto;jumpStyle=arc;html=1;labelBackgroundColor=#ffffff;';
const wire = (key: string, name: string, tags: string, style: string, value = ''): Item => ({ key: 'edge-' + key, name, tags: '연결선 ' + tags, w: 120, h: 0, value, edge: true, style: ORTHO + 'fontFamily=Malgun Gothic;fontSize=12;' + style });

export const LIBRARY: Group[] = [
  { id: 'dd-server', title: '서버·저장 장치', open: true, items: [
    icon('server', '서버', 'server 물리', 'blue'), icon('web', '웹 서버', 'web nginx apache', 'blue'), icon('was', 'WAS', '애플리케이션 app tomcat', 'blue'), icon('dbserver', 'DB 서버', 'database', 'teal'),
    icon('db', '데이터베이스', 'db mysql oracle', 'teal'), icon('fileserver', '파일 서버', 'nas file', 'blue'), icon('auth', '인증 서버', 'ldap sso 로그인', 'blue'), icon('mail', '메일 서버', 'mail smtp', 'blue'),
    icon('storage', '스토리지', 'san nas disk 저장', 'teal'), icon('backup', '백업', 'tape 테이프', 'teal'), icon('vm', '가상 머신', 'vm 가상화', 'purple'), icon('container', '컨테이너', 'docker', 'purple'),
  ] },
  { id: 'dd-network', title: '네트워크·보안', open: true, items: [
    icon('l2switch', 'L2 스위치', 'switch', 'green'), icon('l3switch', 'L3 스위치', 'switch 백본', 'green'), icon('l4switch', 'L4 스위치', 'switch 부하분산 로드밸런서 lb', 'green'), icon('router', '라우터', 'router', 'green'),
    icon('ap', '무선 AP', 'wifi', 'green'), icon('internet', '인터넷', 'internet', 'gray', 80), icon('cloud', '외부망', 'wan cloud 클라우드', 'gray', 80), icon('firewall', '방화벽', 'firewall fw', 'red'),
    icon('ips', 'IPS/IDS', '침입 방지 탐지', 'red'), icon('waf', '웹 방화벽', 'waf', 'red'), icon('vpn', 'VPN', 'vpn 암호화', 'red'), icon('oneway', '망연계(일방향)', '단방향 자료전송', 'amber'),
    icon('twoway', '망연계(양방향)', '자료전송', 'amber'), icon('key', '키 관리', 'hsm kms key 인증서', 'red'),
  ] },
  { id: 'dd-zone', title: '망·구역', open: true, items: [
    zone('internet', '인터넷망', '외부', 'gray'), zone('dmz', 'DMZ', '비무장', 'amber'), zone('internal', '업무망', '내부망 사내', 'blue'), zone('server', '서버망', '서버팜', 'green'),
    zone('closed', '폐쇄망', '분리망 air gap', 'red'), zone('site', '물리 위치(건물·IDC)', '장소', 'gray', false),
    { key: 'zone-rack', name: '랙', tags: 'rack 구역', w: 160, h: 300, value: '랙 #1', style: `swimlane;whiteSpace=wrap;html=1;startSize=30;container=1;collapsible=0;recursiveResize=0;fontStyle=1;${paint('gray')}swimlaneFillColor=#ffffff;${FONT}` },
    { key: 'zone-ha', name: '이중화 묶음', tags: 'ha active standby 클러스터', w: 220, h: 130, value: 'Active / Standby', style: `rounded=1;arcSize=8;whiteSpace=wrap;html=1;container=1;collapsible=0;recursiveResize=0;dashed=1;dashPattern=8 4;verticalAlign=bottom;spacingBottom=4;fillColor=none;strokeColor=${HUES.purple.deep};fontColor=${HUES.purple.font};${FONT}` },
  ] },
  { id: 'dd-msa', title: 'MSA·애플리케이션', open: true, items: [
    inside('service', '서비스', 'microservice 마이크로서비스', 'blue', 120, 70), inside('gateway', 'API 게이트웨이', 'api gateway', 'purple', 140, 70, 'spacingRight=14;'), inside('queue', '메시지 큐', 'rabbitmq kafka broker 브로커', 'amber', 150, 50, 'spacingRight=16;'),
    inside('bus', '이벤트 버스', 'event bus', 'amber', 300, 50), inside('process', '프로세스', 'daemon systemd', 'gray', 130, 80, 'spacingTop=14;'),
    { key: 'svcdb', name: '서비스 DB', tags: 'database', w: 80, h: 70, value: '서비스 DB', style: `shape=cylinder3;whiteSpace=wrap;html=1;boundedLbl=1;backgroundOutline=1;size=10;${paint('teal')}${FONT}` },
    icon('cache', '캐시', 'redis cache', 'red'), icon('registry', '서비스 레지스트리', 'discovery eureka consul', 'purple'), icon('config', '설정 서버', 'config', 'gray'), icon('batch', '배치', 'batch scheduler 스케줄러', 'gray'),
    icon('log', '로그 수집', 'log', 'gray'), icon('monitor', '모니터링', 'monitoring', 'gray'),
    { key: 'pod', name: 'Pod·배포 단위', tags: 'kubernetes k8s 컨테이너 묶음', w: 240, h: 140, value: 'Pod', style: `rounded=1;arcSize=6;whiteSpace=wrap;html=1;container=1;collapsible=0;recursiveResize=0;dashed=1;align=left;verticalAlign=top;spacingLeft=8;spacingTop=4;${area('blue')}${FONT}` },
    { key: 'external', name: '외부 시스템', tags: 'external 연계', w: 130, h: 60, value: '외부 시스템', style: `rounded=0;whiteSpace=wrap;html=1;dashed=1;${paint('gray')}${FONT}` },
  ] },
  { id: 'dd-client', title: '단말·사용자', open: false, items: [
    icon('pc', 'PC', 'desktop 단말', 'gray'), icon('laptop', '노트북', 'laptop', 'gray'), icon('phone', '휴대폰', 'mobile 모바일', 'gray'), icon('printer', '프린터', 'printer 복합기', 'gray'),
    icon('user', '사용자', 'user', 'blue', 50), icon('users', '사용자 그룹', 'users 부서', 'blue'), icon('building', '건물', 'office 지사 본사', 'gray'),
  ] },
  { id: 'dd-edge', title: '연결선', open: true, items: [
    wire('basic', '연결', '화살표', 'endArrow=block;endFill=1;'), wire('both', '양방향 연결', '', 'endArrow=block;endFill=1;startArrow=block;startFill=1;'), wire('line', '회선', '선 케이블 유선', 'endArrow=none;strokeWidth=2;'),
    wire('async', '비동기 호출', '점선 event', 'endArrow=open;dashed=1;'), wire('ha', '상태 확인(Heartbeat)', '이중화 ha', 'endArrow=oval;startArrow=oval;dashed=1;dashPattern=1 3;strokeColor=' + HUES.purple.deep + ';', 'Heartbeat'),
    wire('secure', '암호화 구간', 'tls vpn 보안', 'endArrow=block;endFill=1;strokeWidth=2;strokeColor=' + HUES.red.deep + ';fontColor=' + HUES.red.deep + ';', 'TLS'), wire('wireless', '무선', 'wifi', 'endArrow=none;dashed=1;dashPattern=1 3;strokeWidth=2;strokeColor=' + HUES.green.deep + ';'),
  ] },
];

const index = new Map(LIBRARY.flatMap((g) => g.items).map((i) => [i.key, i]));
export function item(key: string): Item { const i = index.get(key); if (!i) throw new Error('없는 도형: ' + key); return i; }
