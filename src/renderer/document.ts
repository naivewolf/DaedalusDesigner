// 도면 파일을 만들고, 열고, 저장하는 부분
import { collect } from './collect.ts';
import { importVisio, renameOldShapes } from './importer.ts';
import { writeVsdx } from '../vsdx/writer.ts';
import { writePptx } from '../pptx/writer.ts';
import { TEMPLATES } from '../it/templates.ts';
import { withFont } from './font.ts';
import { aboutDialog, ask, pagesDialog, startDialog, tell } from './dialogs.ts';
import { designFile } from './design.ts';
import { pngFile, svgFile, fileXml, printPages } from './pages.ts';

const BLANK = '<mxfile><diagram id="page-1" name="페이지-1"><mxGraphModel grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="1" pageScale="1" pageWidth="1169" pageHeight="827"><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>';
const UNTITLED = '제목 없음.vsdx';
const message = (e: unknown): string => String((e as any)?.message ?? e).replace(/^Error invoking remote method '[^']*': (Error: )?/, '');

export async function toVsdx(ui: any, xml: string, title: string): Promise<{ data: Uint8Array; warnings: string[] }> {
  const r = await collect(ui, mxUtils.parseXml(xml).documentElement, title);
  return { data: writeVsdx(r.doc), warnings: r.warnings };
}

export async function toPptx(ui: any, xml: string, title: string): Promise<{ data: Uint8Array; warnings: string[] }> {
  const r = await collect(ui, mxUtils.parseXml(xml).documentElement, title);
  return { data: writePptx(r.doc), warnings: r.warnings.filter((w) => !w.includes('Visio')) }; // Visio에서만 다르게 보이는 것은 알리지 않는다.
}

let DrawingFile: any = null;
/** draw.io의 파일 객체를 이어받아 저장 경로만 우리 것으로 바꾼다. */
function defineFile(doc: Documents): any {
  const F: any = function (this: any, ui: any, data: string, title: string, path: string | null) { LocalFile.call(this, ui, data, title); this.path = path; this.version = 0; };
  mxUtils.extend(F, LocalFile);
  F.prototype.isAutosave = () => false;
  F.prototype.isAutosaveOptional = () => false;
  F.prototype.isRenamable = () => false;
  F.prototype.isSyncSupported = () => false;
  F.prototype.addUnsavedStatus = function (): void { this.ui.editor.setStatus('저장하지 않은 내용이 있습니다'); };
  F.prototype.fileChanged = function (this: any): void {
    this.version++; this.lastChanged = new Date(); this.setModified(true); this.addUnsavedStatus(); doc.pushState(); doc.scheduleRecovery(); doc.scheduleAutosave();
  };
  F.prototype.save = function (_rev: unknown, success?: () => void, error?: (e: unknown) => void): void { doc.save().then((ok) => { if (ok) success?.(); }, (e) => error?.(e)); };
  F.prototype.saveAs = F.prototype.saveFile = function (_t: unknown, _a: unknown, success?: () => void): void { doc.saveAs().then((ok) => { if (ok && typeof success === 'function') success(); }, () => undefined); };
  return F;
}

export class Documents {
  private timer: ReturnType<typeof setTimeout> | null = null;
  private busy = false;
  private autoTimer: ReturnType<typeof setTimeout> | undefined;
  private autosaving: Promise<boolean> | null = null;
  constructor(readonly ui: any) { DrawingFile = defineFile(this); }

  get file(): any { return this.ui.getCurrentFile(); }
  pushState(): void { const f = this.file; if (f) daedalusHost.setState({ path: f.path ?? null, modified: f.isModified(), title: f.getTitle() }); }
  scheduleRecovery(): void {
    if (this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      const f = this.file;
      if (f?.isModified()) void daedalusHost.writeRecovery({ xml: fileXml(this.ui), title: f.getTitle(), path: f.path ?? null }).catch(() => undefined);
    }, 5000);
  }
  private clearRecovery(): void { if (this.timer) clearTimeout(this.timer); this.timer = null; void daedalusHost.clearRecovery().catch(() => undefined); }

  /** 자동 저장 간격(초). 0이면 끈 것이다. */
  get autosave(): number { const v = localStorage.getItem('dd-autosave'); return v === 'off' ? 0 : Number(v) || 5; }
  set autosave(sec: number) { localStorage.setItem('dd-autosave', sec ? String(sec) : 'off'); this.stopAutosave(); this.scheduleAutosave(); }
  private stopAutosave(): void { clearTimeout(this.autoTimer); this.autoTimer = undefined; }
  /** 고친 뒤 정한 시간이 지나면 저장한다. Visio 원본을 묻지 않고 덮어쓰지 않도록, 이번에 직접 한 번 저장한 파일만 한다. */
  scheduleAutosave(sec = this.autosave): void {
    if (this.autoTimer || !sec) return;
    this.autoTimer = setTimeout(() => {
      this.autoTimer = undefined;
      const f = this.file, g = this.ui.editor.graph;
      if (!this.autosave || !f?.saved || !f.isModified()) return;
      if (this.busy || this.ui.dialog || g.isEditing() || g.isMouseDown) this.scheduleAutosave(5);
      else this.autosaving = this.write(f.path, f.getTitle(), true);
    }, sec * 1000);
  }

  /** 도면을 화면에 올린다. */
  show(xml: string, title: string, path: string | null, modified = false): void {
    const f = new DrawingFile(this.ui, xml, title, path);
    this.ui.fileLoaded(f);
    f.setModified(modified);
    if (modified) f.addUnsavedStatus(); else this.ui.editor.setStatus('');
    this.clearRecovery();
    this.pushState();
    // 용지 전체가 보이게 맞춘다.
    setTimeout(() => { try { this.ui.actions.get('fitPage')?.funct(); } catch { /* 화면 맞춤이 안 돼도 열기는 끝났다 */ } }, 50);
  }

  /** 저장하지 않은 내용이 있으면 물어본다. 계속해도 되면 true. */
  async settle(): Promise<boolean> {
    await this.autosaving;
    const f = this.file;
    if (!f?.isModified()) return true;
    const a = await ask(this.ui, '저장할까요?', [`"${f.getTitle()}"에 저장하지 않은 내용이 있습니다.`], [{ label: '저장', value: 'save', main: true }, { label: '저장 안 함', value: 'drop' }, { label: '취소', value: 'no' }] as const as any);
    if (a === 'save') return this.save();
    if (a === 'drop') this.stopAutosave(); // 버리기로 한 내용이 파일 고르는 사이에 저장되지 않게 한다.
    return a === 'drop';
  }

  async start(closable = true): Promise<void> {
    if (!(await this.settle())) return;
    const c = await startDialog(this.ui, closable);
    if (!c) return;
    if (c.kind === 'blank') this.show(BLANK, UNTITLED, null);
    else if (c.kind === 'template') { const t = TEMPLATES.find((x) => x.id === c.id)!; this.show(withFont(t.xml()), t.title.replace(/[\\/:*?"<>|·]/g, ' ') + '.vsdx', null); }
    else if (c.kind === 'recent') await this.openPath(c.path, true);
    else await this.open(true);
  }
  blank(): void { this.show(BLANK, UNTITLED, null); }

  async open(settled = false): Promise<void> {
    if (!settled && !(await this.settle())) return;
    try { const r = await daedalusHost.open(); if (r) await this.load(r); } catch (e) { await tell(this.ui, '파일을 열지 못했습니다', [message(e)]); }
  }
  async openPath(p: string, settled = false): Promise<void> {
    if (!settled && !(await this.settle())) return;
    try { await this.load(await daedalusHost.openPath(p)); } catch (e) { await tell(this.ui, '파일을 열지 못했습니다', [p, message(e)]); }
  }
  async load(r: OpenResult): Promise<void> {
    const ext = (/\.([^.]+)$/.exec(r.name)?.[1] ?? '').toLowerCase();
    const zip = r.data[0] === 0x50 && r.data[1] === 0x4b;
    if (/^vs/.test(ext) || zip) {
      this.ui.spinner.spin(document.body, '여는 중…');
      let xml: string;
      try { xml = await importVisio(this.ui, r.data, r.name); } finally { this.ui.spinner.stop(); }
      if (!/<diagram/.test(xml)) throw new Error('이 파일에는 읽을 수 있는 페이지가 없습니다.');
      const same = ext === 'vsdx';
      this.show(xml, same ? r.name : r.name.replace(/\.[^.]+$/, '') + '.vsdx', same ? r.path : null);
      if (!same) await tell(this.ui, '새 .vsdx 파일로 저장됩니다', [ext === 'vsdm' ? '매크로는 읽지 않았고 저장되지도 않습니다. 원래 파일은 바뀌지 않습니다.' : `.${ext} 파일은 열기만 하고, 저장할 때는 .vsdx 파일을 새로 만듭니다. 원래 파일은 바뀌지 않습니다.`]);
      return;
    }
    const xml = new TextDecoder().decode(r.data).replace(/^\uFEFF/, '').trim();
    const root = mxUtils.parseXml(xml).documentElement?.nodeName;
    if (root !== 'mxfile' && root !== 'mxGraphModel') throw new Error('도면 파일이 아니거나 내용이 손상되었습니다.');
    this.show(renameOldShapes(xml), r.name, r.path);
  }

  save(): Promise<boolean> { const f = this.file; return f?.path ? this.write(f.path, f.getTitle()) : this.saveAs(); }
  async saveAs(): Promise<boolean> {
    const f = this.file;
    if (!f) return false;
    const to = await daedalusHost.saveDialog(f.getTitle(), /\.(drawio|xml)$/i.test(f.getTitle()) ? 'drawio' : 'vsdx');
    return to ? this.write(to.path, to.name) : false;
  }
  private async write(path: string, name: string, auto = false): Promise<boolean> {
    if (!auto) await this.autosaving;
    const f = this.file;
    if (!f || this.busy) return false;
    this.busy = true;
    try {
      this.ui.editor.graph.stopEditing(false); // 입력 중이던 글자까지 저장한다.
      const version = f.version;
      if (!auto) this.ui.editor.setStatus('저장하는 중…');
      const xml = fileXml(this.ui);
      let warnings: string[] = [], data: Uint8Array;
      if (/\.vsdx$/i.test(path)) ({ data, warnings } = await toVsdx(this.ui, xml, name.replace(/\.vsdx$/i, ''))); else data = new TextEncoder().encode(xml);
      await daedalusHost.save(path, data);
      f.path = path; f.title = name; f.saved = true;
      const changed = f.version !== version;
      f.setModified(changed);
      if (changed) f.addUnsavedStatus(); else { this.clearRecovery(); this.ui.editor.setStatus(`${auto ? '자동 ' : ''}저장했습니다 (${new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })})`); }
      this.ui.updateDocumentTitle(); f.descriptorChanged();
      this.pushState();
      if (warnings.length && !auto) await tell(this.ui, '저장했습니다. Visio에서는 다르게 보일 수 있습니다', warnings);
      return true;
    } catch (e) {
      f.addUnsavedStatus?.();
      if (auto) { this.ui.editor.setStatus('자동 저장하지 못했습니다. Ctrl+S를 눌러 확인해 주세요'); return false; }
      const m = message(e);
      await tell(this.ui, '저장하지 못했습니다', [/EBUSY|EPERM|EACCES/.test(m) ? '이 파일이 Visio에서 열려 있거나 쓰기가 막혀 있습니다. Visio에서 파일을 닫고 다시 저장하거나, 다른 이름으로 저장해 주세요.' : /ENOSPC/.test(m) ? '디스크에 남은 공간이 없습니다.' : m, path]);
      return false;
    } finally { this.busy = false; }
  }

  async exportAs(kind: 'png' | 'svg' | 'pdf' | 'pptx' | 'md'): Promise<void> {
    const f = this.file; if (!f) return;
    try {
      const many = this.ui.pages?.length > 1, whole = kind !== 'png' && kind !== 'svg';
      const keep = many ? await pagesDialog(this.ui, whole ? 'all' : 'now', whole ? '' : '둘 이상 고르면 페이지마다 파일을 하나씩 만듭니다.') : undefined;
      if (keep === null) return;
      const clean = (s: string): string => s.replace(/[\\/:*?"<>|\x00-\x1f]/g, ' '), base = f.getTitle().replace(/\.[^.]*$/, '');
      const pageName = (i: number): string => clean(String(this.ui.pages[i].getName())).slice(0, 80);
      const image = async (i?: number): Promise<Uint8Array> => (kind === 'svg' ? new TextEncoder().encode(svgFile(this.ui, i)) : pngFile(this.ui, 2, i));
      if (!whole && keep && keep.length > 1) {
        const paths = await daedalusHost.saveFolder(keep.map((i) => `${clean(base)}_${i + 1}_${pageName(i)}.${kind}`)); // 번호가 있어 이름이 같은 페이지도 겹치지 않는다.
        if (!paths) return;
        for (const [n, i] of keep.entries()) await daedalusHost.save(paths[n]!, await image(i));
        this.ui.editor.setStatus(`파일 ${paths.length}개를 만들었습니다`);
        return;
      }
      const to = await daedalusHost.saveDialog(base + (!whole && keep ? '_' + pageName(keep[0]!) : '') + '.' + kind, kind);
      if (!to) return;
      if (kind === 'pdf') await daedalusHost.print(printPages(this.ui, keep), to.path);
      else if (kind === 'md') await daedalusHost.save(to.path, new TextEncoder().encode(designFile(this.ui, base, keep)));
      else if (kind === 'pptx') {
        const r = await toPptx(this.ui, fileXml(this.ui, keep), to.name.replace(/\.pptx$/i, ''));
        await daedalusHost.save(to.path, r.data);
        if (r.warnings.length) await tell(this.ui, '파일을 만들었습니다. PowerPoint에서는 다르게 보일 수 있습니다', r.warnings);
      } else await daedalusHost.save(to.path, await image(keep?.[0]));
      this.ui.editor.setStatus(`${to.name} 파일을 만들었습니다`);
    } catch (e) { const m = message(e); await tell(this.ui, '내보내지 못했습니다', [/EBUSY|EPERM|EACCES/.test(m) ? '이 파일이 다른 프로그램에서 열려 있거나 쓰기가 막혀 있습니다. 파일을 닫고 다시 해 주세요.' : m]); }
  }
  async print(): Promise<void> { try { await daedalusHost.print(printPages(this.ui), null); } catch (e) { await tell(this.ui, '인쇄하지 못했습니다', [message(e)]); } }
  async close(): Promise<void> { if (await this.settle()) daedalusHost.closeNow(); }
  about(): Promise<void> { return aboutDialog(this.ui); }

  /** 지난번에 비정상으로 끝나 남은 내용이 있으면 되살린다. */
  async recover(): Promise<boolean> {
    const r = await daedalusHost.readRecovery();
    if (!r?.data?.xml) return false;
    const a = await ask(this.ui, '저장하지 못한 도면이 있습니다', [`"${r.data.title}" (${new Date(r.time).toLocaleString('ko-KR')})`, '되살릴까요? 되살린 도면은 새 파일로 저장됩니다.'], [{ label: '되살리기', value: true, main: true }, { label: '버리기', value: false }]);
    if (!a) return false;
    this.show(r.data.xml, r.data.title, null, true); this.scheduleRecovery();
    return true;
  }
}
