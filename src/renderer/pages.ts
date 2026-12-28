// 인쇄, PDF, 그림 파일로 내보내기
import { PX } from './recorder.ts';

/** 압축하지 않은 도면 XML. keep(0부터 세는 쪽 번호)을 주면 그 쪽만 남긴다. */
export function fileXml(ui: any, keep?: number[]): string {
  const file: Element = ui.getXmlFileData(true, false, true);
  if (keep) [...file.getElementsByTagName('diagram')].forEach((d, i) => { if (!keep.includes(i)) d.remove(); });
  return mxUtils.getXml(file);
}

export function withPage<T>(ui: any, node: Element, fn: (graph: any, attr: (n: string, d: number) => number, bg: string | null) => T): T {
  const own: Document = mxUtils.parseXml(mxUtils.getXml(node.getElementsByTagName('mxGraphModel')[0]));
  const root = own.documentElement;
  const g = Graph.createOffscreenGraph(ui.editor.graph.getStylesheet());
  document.body.appendChild(g.container);
  try {
    new mxCodec(own).decode(root, g.getModel());
    g.view.scaleAndTranslate(1, 0, 0);
    g.view.validate();
    const bg = root.getAttribute('background');
    return fn(g, (n, d) => Number(root.getAttribute(n)) || d, bg && bg !== 'none' && bg !== 'default' ? bg : null);
  } finally { g.container.remove(); g.destroy?.(); }
}

export const mxfileOf = (ui: any, keep?: number[]): Element[] => [...(mxUtils.parseXml(fileXml(ui, keep)) as Document).getElementsByTagName('diagram')];

/** 용지 한 장씩 자른 SVG. 용지를 넘어간 그림은 여러 장이 된다. */
export function printPages(ui: any, keep?: number[]): PrintPage[] {
  const out: PrintPage[] = [];
  for (const d of mxfileOf(ui, keep)) withPage(ui, d, (g, attr, bg) => {
    const w = attr('pageWidth', 827), h = attr('pageHeight', 1169);
    const add = (x: number, y: number, inner: SVGElement | null): void => {
      const ns = 'http://www.w3.org/2000/svg';
      const s = document.createElementNS(ns, 'svg');
      s.setAttribute('viewBox', `0 0 ${w} ${h}`); s.setAttribute('width', String(w)); s.setAttribute('height', String(h));
      if (bg) { const r = document.createElementNS(ns, 'rect'); r.setAttribute('width', String(w)); r.setAttribute('height', String(h)); r.setAttribute('fill', bg); s.append(r); }
      if (inner) { inner.setAttribute('x', String(-x)); inner.setAttribute('y', String(-y)); s.append(inner); }
      out.push({ svg: mxUtils.getXml(s), width: w / PX, height: h / PX });
    };
    const b = g.getGraphBounds();
    if (!b.width && !b.height) { add(0, 0, null); return; }
    const svg = g.getSvg(null, 1, 2, false, null, true, true, null, null, false, null, 'light');
    svg.style.overflow = 'visible';
    const o = svg.diagramOrigin as { x: number; y: number };
    const x0 = Math.floor((b.x + 1) / w), y0 = Math.floor((b.y + 1) / h), x1 = Math.max(x0 + 1, Math.ceil((b.x + b.width - 1) / w)), y1 = Math.max(y0 + 1, Math.ceil((b.y + b.height - 1) / h));
    const boxes: { x: number; y: number; r: number; b: number }[] = [];
    g.view.states.visit((_k: unknown, st: any) => { const r = st.shape?.boundingBox ?? st; if (g.model.isVertex(st.cell) || g.model.isEdge(st.cell)) boxes.push({ x: r.x, y: r.y, r: r.x + r.width, b: r.y + r.height }); });
    for (let j = y0; j < y1; j++) for (let i = x0; i < x1; i++) {
      // 아무것도 없는 장은 건너뛴다.
      if (!boxes.some((q) => q.x < (i + 1) * w - 1 && q.r > i * w + 1 && q.y < (j + 1) * h - 1 && q.b > j * h + 1)) continue;
      add(i * w + o.x, j * h + o.y, svg.cloneNode(true) as SVGElement);
    }
  });
  return out;
}

/** 쪽 하나의 그림. index(0부터)를 주지 않으면 지금 보는 쪽이다. */
function pageSvg(ui: any, index: number | undefined, blank: string | null): SVGElement {
  const draw = (g: any, bg: string | null): SVGElement => g.getSvg(bg ?? blank, 1, 10, false, null, true, true, null, null, false, null, 'light', 'diagram'); // 'diagram': 배경 그림까지 넣어 크기를 잰다.
  const live = ui.editor.graph;
  if (index === undefined || ui.pages[index] === ui.currentPage) return draw(live, live.background && live.background !== 'none' ? live.background : null);
  const node = mxfileOf(ui, [index])[0]!;
  return withPage(ui, node, (g, _attr, bg) => {
    const view = live.createViewState(node.getElementsByTagName('mxGraphModel')[0]);
    g.backgroundImage = view.backgroundImage; g.shadowVisible = view.shadowVisible;
    return draw(g, bg);
  });
}

export function svgFile(ui: any, index?: number): string {
  const svg = pageSvg(ui, index, null);
  return '<?xml version="1.0" encoding="UTF-8"?>\n' + mxUtils.getXml(svg);
}

export async function pngFile(ui: any, scale: number, index?: number): Promise<Uint8Array> {
  const svg = pageSvg(ui, index, '#ffffff');
  await new Promise<void>((ok) => ui.editor.convertImages(svg, () => ok()));
  const w = parseFloat(svg.getAttribute('width')!), h = parseFloat(svg.getAttribute('height')!);
  const s = Math.min(scale, 16000 / Math.max(w, h), Math.sqrt(2e8 / (w * h)));
  const img = new Image();
  await new Promise<void>((ok, no) => { img.onload = () => ok(); img.onerror = () => no(new Error('그림을 만들지 못했습니다.')); img.src = Editor.createSvgDataUri(mxUtils.getXml(svg)); });
  const c = document.createElement('canvas'); c.width = Math.ceil(w * s); c.height = Math.ceil(h * s);
  const x = c.getContext('2d')!; x.fillStyle = '#ffffff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise<Blob | null>((r) => c.toBlob(r, 'image/png'));
  if (!blob) throw new Error('그림이 너무 커서 PNG로 만들지 못했습니다.');
  return new Uint8Array(await blob.arrayBuffer());
}
