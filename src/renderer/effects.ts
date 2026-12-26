// draw.io에 없는 그리기와 동작: 글자 간격·줄 간격·회전·그림자, 배경 그림, 마우스 오버, 클릭 팝업, 끌어서 화면 옮기기, 다른 도형에 맞춰 붙기
// 값은 모두 도형 스타일에 둔다: letterSpacing, lineHeight(%), labelAngle, textShadow*, imageScale(%), imageAspect, hoverColor, hoverScale(%)

const TEXT_KEYS = ['letterSpacing', 'lineHeight', 'labelAngle', 'textShadow', 'textShadowColor', 'textShadowOffsetX', 'textShadowOffsetY', 'textShadowBlur', 'textShadowOpacity'];
const SHADOW_KEYS: [string, string][] = [['dx', 'OffsetX'], ['dy', 'OffsetY'], ['blur', 'Blur'], ['color', 'Color'], ['opacity', 'Opacity']];
const POPUP = 'data:dd/popup,';
const num = (v: unknown, d: number): number => { const n = parseFloat(String(v)); return Number.isFinite(n) ? n : d; };

export const popupLink = (text: string): string => POPUP + encodeURIComponent(text);
export function popupText(link: string | null): string | null {
  if (!link?.startsWith(POPUP)) return null;
  try { return decodeURIComponent(link.slice(POPUP.length)); } catch { return link.slice(POPUP.length); }
}
export function textCss(style: any): string {
  const gap = num(style?.letterSpacing, 0), line = num(style?.lineHeight, 0);
  return (gap ? `letter-spacing: ${gap}px; ` : '') + (line > 0 ? `line-height: ${line / 100}; ` : '');
}

/** 편집기가 만들어지기 전에 그리기 방식을 넓힌다. 화면, 인쇄, 그림 내보내기가 모두 이 코드를 쓴다. */
export function patchDrawing(): void {
  const configure = mxText.prototype.configureCanvas;
  mxText.prototype.configureCanvas = function (this: any, c: any): void { configure.apply(this, arguments); if (c?.state) c.state.ddText = textCss(this.style); };
  const css = mxSvgCanvas2D.prototype.getTextCss;
  mxSvgCanvas2D.prototype.getTextCss = function (this: any): string { return css.apply(this, arguments) + (this.state.ddText ?? ''); };
  const angle = mxText.prototype.getTextRotation;
  mxText.prototype.getTextRotation = function (this: any): number { return angle.apply(this, arguments) + num(this.style?.labelAngle, 0); };
  const shadow = mxText.prototype.getShadowStyle;
  mxText.prototype.getShadowStyle = function (this: any): any {
    const out = shadow.apply(this, arguments);
    for (const [k, name] of SHADOW_KEYS) out[k] = this.style?.['textShadow' + name] ?? out[k];
    return out;
  };
  // draw.io는 아는 속성이 바뀔 때만 글자를 다시 그린다.
  const invalid = mxCellRenderer.prototype.isTextShapeInvalid;
  mxCellRenderer.prototype.isTextShapeInvalid = function (this: any, state: any, text: any): boolean {
    const key = TEXT_KEYS.map((k) => state.style[k]).join('|'), changed = text.ddKey !== key;
    text.ddKey = key;
    return invalid.apply(this, arguments) || changed;
  };
  // 보통 네모(mxLabel)는 같은 그림을 작은 아이콘으로도 그리므로 막는다.
  const icon = mxLabel.prototype.paintImage;
  mxLabel.prototype.paintImage = function (this: any): void { if (!this.style?.imageScale) icon.apply(this, arguments); };
  const paint = mxShape.prototype.paintShape;
  mxShape.prototype.paintShape = function (this: any, c: any, x: number, y: number, w: number, h: number): void {
    paint.apply(this, arguments);
    const s = this.style, k = num(s?.imageScale, 0) / 100;
    if (!s?.image || !(k > 0) || this.points) return;
    const src = String(s.image).replace(/^data:image\/([\w.+-]+),/, 'data:image/$1;base64,');
    c.image(x + w * (1 - k) / 2, y + h * (1 - k) / 2, w * k, h * k, src, String(s.imageAspect ?? 1) !== '0', false, false);
  };
  const edit = mxCellEditor.prototype.startEditing;
  mxCellEditor.prototype.startEditing = function (this: any, cell: any): void {
    edit.apply(this, arguments);
    const s = this.graph.view.getState(cell)?.style, t = this.textarea?.style;
    if (!s || !t) return;
    t.letterSpacing = num(s.letterSpacing, 0) ? num(s.letterSpacing, 0) + 'px' : '';
    if (num(s.lineHeight, 0) > 0) t.lineHeight = String(num(s.lineHeight, 0) / 100);
  };
}

const SNAP = 8; // 화면 픽셀
/** 도형을 끌 때 다른 도형의 왼쪽, 가운데, 오른쪽, 위, 아래에 붙는 거리를 확대율과 상관없이 같게 하고, 다른 영역 안의 도형에도 붙게 한다. */
export function patchSnap(): void {
  mxConstants.GUIDE_COLOR = '#e5484d'; mxConstants.GUIDE_STROKEWIDTH = 2;
  mxGuide.prototype.getGuideTolerance = function (this: any): number { return SNAP / this.graph.view.scale; };
  // 같은 간격 맞춤은 줄 맞춤보다 먼저 적용되므로 아주 가까울 때만 쓴다.
  const spacing = mxGuide.prototype.moveDistance;
  mxGuide.prototype.moveDistance = function (this: any, bounds: any, delta: any): any { return spacing.call(this, bounds, delta, 2); };
  const start = mxGraphHandler.prototype.start;
  mxGraphHandler.prototype.start = function (this: any): void {
    start.apply(this, arguments);
    const guide = this.guide;
    if (!guide) return;
    // 같은 간격은 전처럼 같은 영역 안에서만 본다. 영역 상자까지 넣으면 엉뚱한 간격에 붙는다.
    const near = guide.isStateIgnored, moving = (s: any): boolean => !!s.cell && !this.cloning && this.isCellMoving(s.cell);
    guide.isStateIgnored = moving;
    guide.moveDistance = function (...a: any[]): any {
      this.isStateIgnored = near;
      try { return mxGuide.prototype.moveDistance.apply(this, a); } finally { this.isStateIgnored = moving; }
    };
  };
  // draw.io는 방향마다 줄 하나만, 도형 끝까지만 그어 테두리에 묻힌다. 맞은 줄을 모두, 도형 밖까지 긋는다.
  const clear = (g: any): void => { g.ddLines?.remove(); g.ddLines = null; };
  for (const name of ['setVisible', 'destroy']) {
    const was = mxGuide.prototype[name];
    mxGuide.prototype[name] = function (this: any): void { clear(this); was.apply(this, arguments); };
  }
  const move = mxGuide.prototype.move, exact = mxGuide.prototype.moveExact;
  mxGuide.prototype.move = function (this: any, bounds: any): any { const d = move.apply(this, arguments); drawSnap(this, bounds, d); return d; };
  mxGuide.prototype.moveExact = function (this: any, bounds: any, delta: any): void { exact.apply(this, arguments); drawSnap(this, bounds, delta); };
}

/** 옮기는 도형과 왼쪽·가운데·오른쪽, 위·중간·아래가 맞은 모든 도형을 잇는 줄을 긋는다. */
function drawSnap(guide: any, bounds: any, delta: any): void {
  guide.ddLines?.remove(); guide.ddLines = null;
  if (!bounds || !delta || !guide.states) return;
  const { graph } = guide, NS = 'http://www.w3.org/2000/svg', layer = document.createElementNS(NS, 'g');
  layer.setAttribute('class', 'ddSnap');
  const me = { x: bounds.x + delta.x - graph.panDx, y: bounds.y + delta.y - graph.panDy, width: bounds.width, height: bounds.height };
  const others = guide.states.filter((s: any) => s?.cell && !guide.isStateIgnored(s));
  for (const [at, size, from, length, stock] of [['x', 'width', 'y', 'height', guide.guideX], ['y', 'height', 'x', 'width', guide.guideY]] as const) {
    let found = false;
    for (const k of [0, 0.5, 1]) {
      const p = me[at] + me[size] * k;
      const hits = others.filter((s: any) => (k === 0.5 ? [0.5] : [0, 1]).some((j) => Math.abs(s[at] + s[size] * j - p) < 0.5));
      if (!hits.length) continue;
      found = true;
      const all = [me, ...hits], line = document.createElementNS(NS, 'line');
      const ends = [Math.min(...all.map((s) => s[from])) - 16, Math.max(...all.map((s) => s[from] + s[length])) + 16];
      for (const i of [0, 1]) { line.setAttribute(at + (i + 1), String(p)); line.setAttribute(from + (i + 1), String(ends[i])); }
      layer.append(line);
    }
    if (stock) stock.node.style.opacity = found ? '0' : ''; // 용지에 맞은 줄은 draw.io가 그은 것을 그대로 쓴다.
  }
  if (layer.firstChild) { graph.view.getOverlayPane().append(layer); guide.ddLines = layer; }
}

export function installEffects(ui: any): void {
  const graph = ui.editor.graph, pan = graph.panningHandler;
  // 빈 곳을 끌면 화면이 움직인다. Shift나 Alt를 누르고 끌면 전처럼 여러 도형을 고른다.
  const trigger = pan.isPanningTrigger;
  pan.isPanningTrigger = function (me: any): boolean {
    const e = me.getEvent();
    return trigger.apply(this, arguments) || (mxEvent.isLeftMouseButton(e) && !e.shiftKey && !e.altKey && !e.ctrlKey && !me.getState() && !graph.isEditing() && !ui.isDrawing?.() && !graph.freehand?.isDrawing?.());
  };

  let over: any = null;
  const leave = (): void => { over?.classList.remove('ddHover'); over = null; };
  graph.addMouseListener({
    mouseDown: () => undefined, mouseUp: () => undefined,
    mouseMove: (_s: any, me: any) => {
      const state = me.getState(), node = state?.text?.node, s = state?.style;
      const on = node && (s.hoverColor || s.hoverScale) ? node : null;
      if (on === over) return;
      leave();
      if (!on) return;
      on.style.setProperty('--dd-hover-color', s.hoverColor ?? s.fontColor ?? 'inherit');
      on.style.setProperty('--dd-hover-scale', String(num(s.hoverScale, 100) / 100));
      on.classList.add('ddHover'); over = on;
    },
  });
  graph.container.addEventListener('mouseleave', leave);

  const follow = ui.handleCustomLink;
  ui.handleCustomLink = function (link: string): void {
    const text = popupText(link);
    if (text === null) { follow.apply(this, arguments); return; }
    ui.alert(mxUtils.htmlEntities(text).replace(/\n/g, '<br>'));
  };
  const title = graph.getLinkTitle;
  graph.getLinkTitle = function (link: string): string { return popupText(link) !== null ? '팝업 보기' : title.apply(this, arguments); };
}
