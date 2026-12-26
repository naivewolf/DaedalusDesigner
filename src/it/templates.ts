// 새 도면을 만들 때 고르는 양식. 좌표는 화면 px(100px = 1인치)이다.
import { item, FONT, HUES } from './library.ts';

const esc = (s: string): string => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/\n/g, '&#10;');

interface EdgeOpt { label?: string; points?: [number, number][]; exit?: [number, number]; entry?: [number, number]; style?: string }
class Sheet {
  private n = 2;
  private out = '';
  constructor(readonly name: string, readonly w: number, readonly h: number) {}
  raw(value: string, style: string, x: number, y: number, w: number, h: number, parent = '1', props?: Record<string, string>): string {
    const id = `s${this.n++}`;
    const cell = (inner: string): string => `<mxCell ${inner}style="${esc(style)}" vertex="1" parent="${parent}"><mxGeometry x="${x}" y="${y}" width="${w}" height="${h}" as="geometry"/></mxCell>`;
    this.out += props
      ? `<UserObject label="${esc(value)}" ${Object.entries(props).map(([k, v]) => `${k}="${esc(v)}"`).join(' ')} id="${id}">${cell('')}</UserObject>`
      : cell(`id="${id}" value="${esc(value)}" `);
    return id;
  }
  add(key: string, x: number, y: number, o: { label?: string; w?: number; h?: number; parent?: string; style?: string; props?: Record<string, string> } = {}): string {
    const i = item(key);
    // 아이콘은 크기가 조금씩 달라 정사각 칸의 가운데에 둔다.
    if (i.cell) { x += Math.round((i.cell - i.w) / 2); y += Math.round((i.cell - i.h) / 2); }
    return this.raw((o.label ?? i.value).replace(/\n/g, '<br>'), i.style + (o.style ?? ''), x, y, o.w ?? i.w, o.h ?? i.h, o.parent, o.props);
  }
  link(key: string, a: string, b: string, o: EdgeOpt = {}): string {
    const id = `s${this.n++}`, i = item('edge-' + key);
    let style = i.style;
    if (o.exit) style += `exitX=${o.exit[0]};exitY=${o.exit[1]};exitDx=0;exitDy=0;`;
    if (o.entry) style += `entryX=${o.entry[0]};entryY=${o.entry[1]};entryDx=0;entryDy=0;`;
    style += o.style ?? '';
    const pts = o.points ? `<Array as="points">${o.points.map(([x, y]) => `<mxPoint x="${x}" y="${y}"/>`).join('')}</Array>` : '';
    this.out += `<mxCell id="${id}" value="${esc(o.label ?? i.value)}" style="${esc(style)}" edge="1" parent="1" source="${a}" target="${b}"><mxGeometry relative="1" as="geometry">${pts}</mxGeometry></mxCell>`;
    return id;
  }
  /** 어디에도 붙지 않은 선(도형 목록 견본용) */
  wire(key: string, x: number, y: number, label: string): void {
    const i = item(key);
    this.out += `<mxCell id="s${this.n++}" value="${esc(label)}" style="${esc(i.style)}verticalAlign=bottom;" edge="1" parent="1"><mxGeometry relative="1" as="geometry"><mxPoint x="${x}" y="${y}" as="sourcePoint"/><mxPoint x="${x + 170}" y="${y}" as="targetPoint"/></mxGeometry></mxCell>`;
  }
  title(text: string, sub: string): void {
    this.raw(`<b>${text}</b>`, `text;html=1;align=left;verticalAlign=middle;fontFamily=Malgun Gothic;fontSize=24;`, 40, 24, 700, 40);
    this.raw(sub, `text;html=1;align=left;verticalAlign=middle;fontFamily=Malgun Gothic;fontSize=12;fontColor=${HUES.gray.deep};`, 40, 60, 700, 24);
  }
  xml(id: string): string {
    return `<diagram id="${id}" name="${esc(this.name)}"><mxGraphModel grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="${this.w}" pageHeight="${this.h}" math="0" shadow="0">` +
      `<root><mxCell id="0"/><mxCell id="1" parent="0"/>${this.out}</root></mxGraphModel></diagram>`;
  }
}
const file = (...s: Sheet[]): string => `<mxfile>${s.map((x, i) => x.xml(`page-${i + 1}`)).join('')}</mxfile>`;
const B: [number, number] = [0.5, 1], T: [number, number] = [0.5, 0], L: [number, number] = [0, 0.5], R: [number, number] = [1, 0.5];
const SIDE_R = 'labelPosition=right;align=left;verticalLabelPosition=middle;verticalAlign=middle;spacingLeft=4;';
const SIDE_T = 'verticalLabelPosition=top;verticalAlign=bottom;';
const NOTE = `shape=note;whiteSpace=wrap;html=1;size=14;align=left;verticalAlign=top;spacing=8;fillColor=${HUES.amber.zone};strokeColor=${HUES.amber.line};fontFamily=Malgun Gothic;fontSize=12;`;

function serverSheet(): Sheet {
  const s = new Sheet('서버 구성도', 1169, 827);
  s.title('서버 구성도', '웹·WAS·DB 이중화 구성 예시');
  const user = s.add('users', 50, 330, { label: '업무 사용자' });
  const fw = s.add('firewall', 170, 330);
  const l4 = s.add('l4switch', 290, 330);
  const web = s.add('zone-ha', 400, 130, { label: '웹 서버 Active / Active', w: 180, h: 460 });
  const w1 = s.add('web', 60, 80, { label: 'WEB #1', parent: web, props: { IP: '10.10.1.11', OS: '구름OS' } }), w2 = s.add('web', 60, 300, { label: 'WEB #2', parent: web, props: { IP: '10.10.1.12', OS: '구름OS' } });
  const was = s.add('zone-ha', 640, 130, { label: 'WAS Active / Active', w: 180, h: 460 });
  const a1 = s.add('was', 60, 80, { label: 'WAS #1', parent: was }), a2 = s.add('was', 60, 300, { label: 'WAS #2', parent: was });
  const db = s.add('zone-ha', 880, 130, { label: 'DB Active / Standby', w: 180, h: 460 });
  const d1 = s.add('dbserver', 60, 80, { label: 'DB #1 (Active)', parent: db }), d2 = s.add('dbserver', 60, 300, { label: 'DB #2 (Standby)', parent: db });
  const st = s.add('storage', 940, 650, { label: '공유 스토리지' }), bk = s.add('backup', 700, 650, { label: '백업 장비' });
  s.link('both', user, fw, { exit: R, entry: L }); s.link('both', fw, l4, { exit: R, entry: L });
  s.link('basic', l4, w1, { exit: R, entry: L, points: [[375, 240]], label: 'HTTPS' }); s.link('basic', l4, w2, { exit: R, entry: L, points: [[375, 460]] });
  s.link('basic', w1, a1, { exit: R, entry: L }); s.link('basic', w2, a2, { exit: R, entry: L });
  s.link('basic', a1, d1, { exit: R, entry: L }); s.link('basic', a2, d1, { exit: R, entry: L, points: [[850, 460]] });
  s.link('ha', d1, d2, { exit: R, entry: R, points: [[1080, 240], [1080, 460]] });
  s.link('line', db, st, { exit: B, entry: T }); s.link('async', st, bk, { exit: L, entry: R, label: '야간 백업' });
  s.raw('작성 기준<br>· 점선 묶음은 이중화 단위입니다.<br>· 서버를 누르고 [데이터 편집]에서 IP와 OS를 적을 수 있습니다.', NOTE, 50, 620, 360, 90);
  return s;
}

function networkSheet(): Sheet {
  const s = new Sheet('망 구성도', 1654, 1169);
  s.title('망 구성도', '인터넷망·DMZ·업무망·서버망·폐쇄망 분리 예시');
  const zi = s.add('zone-internet', 40, 120, { w: 260, h: 960 }), zd = s.add('zone-dmz', 340, 120, { w: 340, h: 420 }), zb = s.add('zone-internal', 340, 600, { w: 340, h: 480 }),
    zs = s.add('zone-server', 720, 120, { w: 440, h: 960 }), zc = s.add('zone-closed', 1330, 120, { w: 280, h: 960 });
  const net = s.add('internet', 30, 90, { parent: zi, style: SIDE_R }), rt = s.add('router', 40, 290, { parent: zi, label: '경계 라우터', style: SIDE_R }), fw = s.add('firewall', 40, 470, { parent: zi, label: '외부 방화벽', style: SIDE_T + 'align=left;labelPosition=right;spacingBottom=-18;' }), vpn = s.add('vpn', 40, 700, { parent: zi, label: '원격 접속 VPN', style: SIDE_R });
  const waf = s.add('waf', 60, 80, { parent: zd, style: SIDE_T }), web = s.add('web', 220, 80, { parent: zd, label: '홈페이지 서버' }), ml = s.add('mail', 220, 260, { parent: zd, label: '메일 중계 서버' }), ips = s.add('ips', 60, 260, { parent: zd });
  const l3 = s.add('l3switch', 70, 90, { parent: zb, label: '업무망 L3', style: SIDE_R }), l2 = s.add('l2switch', 70, 290, { parent: zb, label: '사무실 L2' }), pc = s.add('pc', 220, 180, { parent: zb, label: '업무용 PC' }), pr = s.add('printer', 220, 290, { parent: zb }), us = s.add('users', 220, 390, { parent: zb, label: '직원' });
  const ifw = s.add('firewall', 50, 420, { parent: zs, label: '내부 방화벽' }), bb = s.add('l3switch', 180, 420, { parent: zs, label: '백본 스위치', style: SIDE_T }), was = s.add('was', 330, 100, { parent: zs, label: '업무 WAS' }), dbs = s.add('db', 330, 260, { parent: zs, label: '업무 DB' }), au = s.add('auth', 330, 420, { parent: zs }), fs = s.add('fileserver', 330, 580, { parent: zs }), lg = s.add('log', 330, 740, { parent: zs, label: '로그 서버' });
  const ow = s.add('oneway', 1215, 540, { label: '망연계\n(일방향)' });
  const cs = s.add('l3switch', 40, 420, { parent: zc, label: '폐쇄망 L3' }), c1 = s.add('was', 170, 180, { parent: zc, label: '전용 WAS' }), c2 = s.add('db', 170, 420, { parent: zc, label: '전용 DB' }), c3 = s.add('pc', 170, 660, { parent: zc, label: '전용 단말' });
  s.link('line', net, rt); s.link('line', rt, fw); s.link('secure', vpn, fw, { exit: T, entry: B, label: '' });
  s.link('line', fw, ips, { exit: R, entry: L, points: [[320, 410]] }); s.link('basic', waf, web, { exit: R, entry: L }); s.link('basic', ips, ml, { exit: R, entry: L }); s.link('line', ips, waf, { exit: T, entry: B });
  s.link('line', fw, l3, { exit: R, entry: L, points: [[320, 720]] }); s.link('line', l3, l2); s.link('line', l2, pc, { exit: R, entry: L }); s.link('line', l2, pr, { exit: R, entry: L }); s.link('line', l2, us, { exit: R, entry: L });
  s.link('basic', web, ifw, { exit: R, entry: L }); s.link('line', l3, ifw, { exit: T, entry: L, points: [[440, 570]] }); s.link('line', ifw, bb, { exit: R, entry: L });
  [[was, 250], [dbs, 410], [au, 570], [fs, 730], [lg, 890]].forEach(([x, y]) => s.link('line', bb, String(x), { exit: R, entry: L, ...(y === 570 ? {} : { points: [[1010, Number(y)]] }) }));
  s.link('basic', bb, ow, { exit: B, entry: L, points: [[930, 1040], [1190, 1040]], label: '자료 전송' }); s.link('basic', ow, cs, { exit: R, entry: L });
  [[c1, 330], [c2, 570], [c3, 810]].forEach(([x, y]) => s.link('line', cs, String(x), { exit: R, entry: L, ...(y === 570 ? {} : { points: [[1465, Number(y)]] }) }));
  return s;
}

function msaSheet(): Sheet {
  const s = new Sheet('MSA 구성도', 1169, 827);
  s.title('MSA 구성도', '게이트웨이·서비스별 DB·메시지 큐 예시');
  const cl = s.add('pc', 50, 300, { label: '화면(클라이언트)' }), gw = s.add('gateway', 170, 295);
  const pod = s.add('pod', 370, 110, { label: '업무 서비스', w: 440, h: 470 });
  const names = ['인증 서비스', '주문 서비스', '결제 서비스', '알림 서비스'];
  const sv = names.map((n, i) => s.add('service', 60, 40 + i * 108, { label: n, parent: pod }));
  const dbs = ['인증 DB', '주문 DB', '결제 DB', '알림 DB'].map((n, i) => s.add('svcdb', 310, 40 + i * 108, { label: n, parent: pod }));
  const mq = s.add('queue', 500, 640, { label: '메시지 큐', w: 180 });
  const reg = s.add('registry', 210, 140, { style: SIDE_T }), cfg = s.add('config', 210, 460), lg = s.add('log', 940, 150), mon = s.add('monitor', 940, 310), bat = s.add('batch', 940, 470), ext = s.add('external', 905, 635);
  s.link('basic', cl, gw, { exit: R, entry: L, label: 'HTTPS' });
  sv.forEach((x, i) => { s.link('basic', gw, x, { exit: R, entry: L, points: [[340, 185 + i * 108]], ...(i === 0 ? { label: 'gRPC' } : {}) }); s.link('basic', x, dbs[i]!, { exit: R, entry: L }); });
  s.link('async', gw, reg, { exit: T, entry: B, label: '서비스 조회' }); s.link('async', cfg, gw, { exit: T, entry: B, label: '설정 배포' });
  s.link('async', pod, mq, { exit: B, entry: T, label: '이벤트 발행·구독' }); s.link('async', mq, ext, { exit: R, entry: L });
  s.link('async', pod, lg, { exit: [1, 0.15], entry: L }); s.link('async', pod, mon, { exit: [1, 0.49], entry: L, label: '지표' }); s.link('basic', bat, pod, { exit: L, entry: [1, 0.83] });
  return s;
}

function flowSheet(): Sheet {
  const s = new Sheet('업무 흐름도', 1169, 827);
  s.title('업무 흐름도', '신청·승인 처리 예시');
  const lane = (name: string, y: number, c: { fill: string; line: string; font: string }): string => s.raw(name, `swimlane;horizontal=0;whiteSpace=wrap;html=1;startSize=36;container=1;collapsible=0;recursiveResize=0;fillColor=${c.fill};strokeColor=${c.line};fontColor=${c.font};swimlaneFillColor=#ffffff;${FONT}`, 40, y, 1080, 190);
  const a = lane('신청자', 110, HUES.blue), b = lane('담당자', 300, HUES.green), c = lane('시스템', 490, HUES.amber);
  const step = (p: string, x: number, t: string, extra = 'rounded=1;'): string => s.raw(t, `${extra}whiteSpace=wrap;html=1;fillColor=#ffffff;strokeColor=${HUES.gray.deep};${FONT}`, x, 60, 130, 70, p);
  const s1 = step(a, 70, '시작', 'ellipse;'), s2 = step(a, 260, '신청서 작성'), s3 = step(b, 260, '접수·검토'), s4 = step(b, 450, '승인?', 'rhombus;'), s5 = step(c, 450, '계정 자동 생성'), s6 = step(c, 640, '결과 메일 발송'), s7 = step(a, 830, '결과 확인'), s8 = step(a, 640, '보완 요청 수신');
  s.link('basic', s1, s2, { exit: R, entry: L }); s.link('basic', s2, s3, { exit: B, entry: T }); s.link('basic', s3, s4, { exit: R, entry: L });
  s.link('basic', s4, s5, { exit: B, entry: T, label: '예' }); s.link('basic', s4, s8, { exit: R, entry: B, label: '아니요' }); s.link('basic', s8, s2, { exit: L, entry: R, style: 'dashed=1;', label: '다시 작성' });
  s.link('basic', s5, s6, { exit: R, entry: L }); s.link('basic', s6, s7, { exit: R, entry: B });
  return s;
}

export interface Template { id: string; title: string; desc: string; xml: () => string }
export const TEMPLATES: Template[] = [
  { id: 'server', title: '서버 구성도', desc: '웹·WAS·DB 이중화', xml: () => file(serverSheet()) },
  { id: 'network', title: '망 구성도', desc: 'A3, 망 분리와 망연계', xml: () => file(networkSheet()) },
  { id: 'msa', title: 'MSA 구성도', desc: '게이트웨이, 서비스별 DB, 메시지 큐', xml: () => file(msaSheet()) },
  { id: 'flow', title: '업무 흐름도', desc: '역할별 구획과 승인 흐름', xml: () => file(flowSheet()) },
  { id: 'all', title: '전체 묶음', desc: '위 네 가지를 한 파일 네 쪽으로', xml: () => file(serverSheet(), networkSheet(), msaSheet(), flowSheet()) },
];
/** 도형 목록 전체를 한 쪽에 늘어놓은 시험용 도면 */
export function catalogXml(groups: { title: string; items: { key: string; edge?: boolean }[] }[]): string {
  const s = new Sheet('도형 목록', 1654, 1169);
  let y = 20;
  for (const g of groups) {
    s.raw(g.title, `text;html=1;align=left;verticalAlign=middle;fontStyle=1;${FONT}`, 20, y, 300, 24); y += 34;
    let x = 30, rowH = 0;
    for (const it of g.items) {
      const i = item(it.key);
      if (i.edge) { s.wire(it.key, x, y + 20, i.name); x += 200; rowH = 40; continue; }
      const w = Math.min(i.w, 200), h = Math.min(i.h, 90);
      if (x + w > 1620) { x = 30; y += rowH + 34; rowH = 0; }
      s.add(it.key, x, y, { w, h }); x += Math.max(w, 90) + 24; rowH = Math.max(rowH, h);
    }
    y += rowH + 40;
  }
  return file(s);
}
