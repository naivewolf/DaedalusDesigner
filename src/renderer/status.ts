// 화면 맨 아래 줄: 마우스 좌표와, 가리키거나 고른 것의 속성 공유 개수

export function installStatus(ui: any, sharing: (cells: any[]) => string): void {
  const graph = ui.editor.graph, bar = document.createElement('div'), at = document.createElement('span'), share = document.createElement('span');
  bar.className = 'ddStatus'; bar.append(at, share); ui.container.append(bar);
  let over: any = null;
  // 속성창의 왼쪽·위쪽 값과 같은 기준(용지 왼쪽 위)과 단위로 적는다.
  const unit = (v: number): string => BaseFormatPanel.prototype.getUnit.call({ editorUi: ui }, String(graph.view.formatUnitText(Math.round(v)) || 0));
  const point = (x?: number, y?: number): void => { at.textContent = x === undefined || y === undefined ? '좌표 –' : `좌표 X ${unit(x)}, Y ${unit(y)}`; };
  const count = (): void => { share.textContent = sharing(over && graph.model.contains(over) ? [over] : []) || sharing(graph.getSelectionCells()); };
  const hover = (cell: any): void => { if (cell !== over) { over = cell; count(); } };
  graph.addMouseListener({
    mouseDown: () => undefined, mouseUp: () => undefined,
    mouseMove: (_s: any, me: any) => { const { scale, translate } = graph.view; point(me.graphX / scale - translate.x, me.graphY / scale - translate.y); hover(me.getCell() ?? null); },
  });
  graph.container.addEventListener('mouseleave', () => { point(); hover(null); });
  graph.selectionModel.addListener(mxEvent.CHANGE, count); graph.model.addListener(mxEvent.CHANGE, count);
  point();
}
