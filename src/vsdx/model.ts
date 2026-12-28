// 화면(그래프)과 .vsdx 파일 사이의 중간 모델. 길이는 모두 인치, y축은 아래 방향(화면 기준)이다.

/** 0~1로 정규화한 좌표(원점은 상자의 왼쪽 위). */
export type Cmd =
  | { t: 'M'; x: number; y: number }
  | { t: 'L'; x: number; y: number }
  | { t: 'Q'; x1: number; y1: number; x: number; y: number }
  | { t: 'C'; x1: number; y1: number; x2: number; y2: number; x: number; y: number }
  | { t: 'E'; x: number; y: number; w: number; h: number }
  | { t: 'Z' };

export interface Gradient { color: string; dir: 'south' | 'north' | 'east' | 'west' | 'radial' }
export interface Fill { color: string; alpha: number; gradient?: Gradient }
export type Dash = 'solid' | 'dash' | 'dot' | 'dashdot' | 'dashdotdot' | 'longdash';
export interface Line { color: string; alpha: number; weight: number; dash: Dash; round?: boolean }

export interface Geo { cmds: Cmd[]; fill: boolean; line: boolean }

export interface Picture { bytes: Uint8Array; ext: 'png' | 'jpeg' | 'gif' | 'bmp'; x: number; y: number; w: number; h: number }

/** 같은 색·선으로 그려지는 한 덩어리. */
export interface Part { geos: Geo[]; fill: Fill | null; line: Line | null; rounding: number; picture?: Picture }

export interface Run {
  text: string; font: string; size: number; color: string; alpha: number;
  bold: boolean; italic: boolean; underline: boolean; strike: boolean; pos: 'normal' | 'sup' | 'sub';
  /** 글자 사이에 더하는 간격(인치) */
  gap: number;
}
export interface Para { runs: Run[]; align: 'left' | 'center' | 'right' | 'justify'; bullet: number; indent: number; /** 줄 간격(글자 크기의 배수) */ line: number }

export type HSide = 'left' | 'center' | 'right';
export type VSide = 'top' | 'middle' | 'bottom';

export interface TextBlock {
  paras: Para[];
  /** 글상자(도형 왼쪽 위 기준, 인치) */
  x: number; y: number; w: number; h: number;
  /** 글상자가 도형 안인지, 바깥 어느 쪽인지 */
  hside: HSide; vside: VSide;
  valign: VSide;
  /** 반시계 방향 각도(도) */
  angle: number;
  /** 세로쓰기: 글상자의 너비와 높이를 맞바꾼다 */
  vertical?: boolean;
  margins: [number, number, number, number]; // left, top, right, bottom
  background: string | null;
  /** 정해진 폭에서 줄을 바꾸는지 */
  wrap: boolean;
  /** 실제로 그려진 글자의 크기 */
  measured: { w: number; h: number };
}

export interface Prop { name: string; value: string }
export interface Link { address: string; sub: string; description: string }

export interface Common {
  id: string;
  name: string;
  text: TextBlock | null;
  props: Prop[];
  link: Link | null;
  tooltip: string;
  /** 쪽 레이어 목록의 번호(없으면 빈 배열) */
  layers: number[];
  /** 다시 열 때 원래 모양을 되살리는 데 쓰는 값(User 셀로 저장) */
  user: Record<string, string>;
}

/** 길이는 인치, dy는 아래 방향. blur는 따로 정했을 때만 적는다. */
export interface Shadow { color: string; alpha: number; dx: number; dy: number; blur: number | null }

export interface VShape extends Common {
  kind: 'shape';
  x: number; y: number; w: number; h: number;
  /** 시계 방향 각도(도) */
  angle: number;
  parts: Part[];
  shadow: Shadow | null;
  children: VNode[];
  /** 자식을 담는 상자(구역, 묶음) */
  container: boolean;
}

export interface GluePoint { x: number; y: number }
export interface End {
  x: number; y: number;
  shape: string | null;
  /** 도형의 정해진 자리에 붙은 경우: 도형 상자 안의 상대 위치 */
  at: GluePoint | null;
  arrow: number; arrowSize: number;
}
export type Route = 'orthogonal' | 'straight' | 'curved' | 'free';
export interface VConnector extends Common {
  kind: 'connector';
  begin: End; end: End;
  /** 페이지 좌표(인치) */
  path: Cmd[];
  line: Line;
  rounding: number;
  route: Route;
  /** 사용자가 꺾는 자리를 직접 정했는지 */
  fixed: boolean;
  /** 다른 선을 뛰어넘는 모양(없으면 뛰어넘지 않음) */
  jump?: 'arc' | 'gap' | 'sharp';
  /** 화면에 그려진 그대로의 선과 화살표(시작점 기준, 인치). .pptx로 쓸 때만 쓴다. */
  drawn?: Part[];
}
export type VNode = VShape | VConnector;

export interface VLayer { name: string; visible: boolean; locked: boolean }
export interface VPage {
  name: string; w: number; h: number; landscape: boolean;
  background: string | null;
  layers: VLayer[]; nodes: VNode[];
  /** 직접 그은 안내선: 왼쪽(v) 또는 위쪽(h)에서 잰 거리 */
  guides: { dir: 'v' | 'h'; at: number }[];
  user: Record<string, string>;
  props: Prop[];
}
export interface VDoc { title: string; creator: string; pages: VPage[] }
