import { app, BrowserWindow, dialog, ipcMain, net, protocol, screen, session, shell, Menu } from 'electron';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { pathToFileURL } from 'node:url';

const APP_NAME = '다이달로스';
const ORIGIN = 'app://daedalus';
const WEB_ROOT = path.join(__dirname, 'webapp');

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

// 폐쇄망용: 크로미움이 스스로 하는 통신(업데이트 확인, 이름 풀이 예열 등)도 끈다.
app.commandLine.appendSwitch('disable-background-networking');
app.commandLine.appendSwitch('disable-component-update');
app.commandLine.appendSwitch('disable-domain-reliability');
app.commandLine.appendSwitch('disable-sync');
app.commandLine.appendSwitch('no-pings');
app.commandLine.appendSwitch('no-proxy-server');
app.commandLine.appendSwitch('dns-prefetch-disable');
app.commandLine.appendSwitch('host-resolver-rules', 'MAP * ~NOTFOUND');
app.commandLine.appendSwitch('disable-features', 'SpareRendererForSitePerProcess,OptimizationHints,MediaRouter,AutofillServerCommunication,CertificateTransparencyComponentUpdater');

interface WinState { path: string | null; modified: boolean; title: string; allowed: Set<string>; closing: boolean; initial: string | null; recoveryId: string }
const states = new Map<number, WinState>();
const blockedRequests: string[] = [];
const OPEN_EXT = /\.(vsdx|vsd|vsdm|vstx|drawio|xml)$/i;

function csp(): string {
  return "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; " +
    "img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; media-src 'none'; " +
    "object-src 'none'; frame-src 'self' blob: data:; worker-src 'self' blob:; form-action 'none'; base-uri 'self'";
}

function setupSession(): void {
  const ses = session.defaultSession;
  protocol.handle('app', async (req) => {
    const u = new URL(req.url);
    const rel = decodeURIComponent(u.pathname).replace(/^\/+/, '') || 'index.html';
    const file = path.normalize(path.join(WEB_ROOT, rel));
    if (u.host !== 'daedalus' || !file.startsWith(WEB_ROOT + path.sep) || !fs.existsSync(file)) {
      return new Response('not found', { status: 404 });
    }
    const res = await net.fetch(pathToFileURL(file).toString());
    const headers = new Headers(res.headers);
    headers.set('Content-Security-Policy', csp());
    return new Response(res.body, { status: 200, headers });
  });
  // 프로그램 안의 파일이 아닌 주소는 모두 막는다.
  ses.webRequest.onBeforeRequest((d, cb) => {
    const ok = /^(app|data|blob|devtools|file|chrome-extension|chrome):/.test(d.url);
    if (!ok) blockedRequests.push(d.url);
    cb({ cancel: !ok });
  });
  ses.setPermissionRequestHandler((_w, perm, cb) => cb(['clipboard-read', 'clipboard-sanitized-write', 'fullscreen'].includes(perm)));
  ses.setSpellCheckerEnabled(false);
}

const recentFile = () => path.join(app.getPath('userData'), 'recent.json');
const windowFile = () => path.join(app.getPath('userData'), 'window.json');
const recoveryDir = () => path.join(app.getPath('userData'), 'recovery');

async function readRecent(): Promise<string[]> {
  try { return (JSON.parse(await fsp.readFile(recentFile(), 'utf8')) as string[]).filter((p) => fs.existsSync(p)); } catch { return []; }
}
async function addRecent(p: string): Promise<void> {
  const list = [p, ...(await readRecent()).filter((x) => x !== p)].slice(0, 10);
  await fsp.writeFile(recentFile(), JSON.stringify(list));
}

async function load(st: WinState, p: string) {
  const data = await fsp.readFile(p);
  st.allowed.add(path.resolve(p));
  await addRecent(p);
  return { path: p, name: path.basename(p), data: new Uint8Array(data) };
}

function stateOf(e: Electron.IpcMainInvokeEvent | Electron.IpcMainEvent): { win: BrowserWindow; st: WinState } {
  const win = BrowserWindow.fromWebContents(e.sender);
  const st = win && states.get(win.id);
  if (!win || !st || !e.senderFrame?.url.startsWith(ORIGIN + '/')) throw new Error('허용되지 않은 요청입니다.');
  return { win, st };
}

/** 마지막으로 닫은 창의 크기. 기록이 없거나 망가졌으면 최대 크기로 연다. */
function readWindowSize(): { width: number; height: number; maximized: boolean } {
  const area = screen.getPrimaryDisplay().workAreaSize;
  try {
    const s = JSON.parse(fs.readFileSync(windowFile(), 'utf8'));
    if (s.width > 0 && s.height > 0) return { width: Math.min(Math.round(s.width), area.width), height: Math.min(Math.round(s.height), area.height), maximized: s.maximized === true };
  } catch { /* 첫 실행이거나 망가진 기록 */ }
  return { width: 1440, height: 900, maximized: true };
}
function saveWindowSize(win: BrowserWindow): void {
  if (win.isMinimized()) return; // 최소화한 창은 최대 크기였는지 알 수 없다.
  const { width, height } = win.getNormalBounds();
  try { fs.writeFileSync(windowFile(), JSON.stringify({ width, height, maximized: win.isMaximized() })); } catch { /* 크기를 못 남겨도 닫기는 막지 않는다 */ }
}

function createWindow(file: string | null): BrowserWindow {
  const { width, height, maximized } = readWindowSize();
  const win = new BrowserWindow({
    width, height, minWidth: 900, minHeight: 600, title: APP_NAME, show: false, backgroundColor: '#ffffff',
    icon: path.join(WEB_ROOT, 'icon.png'),
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: true, nodeIntegration: false, spellcheck: false },
  });
  const st: WinState = { path: null, modified: false, title: '', allowed: new Set(), closing: false, initial: file,
    recoveryId: `${process.pid}-${win.id}` };
  states.set(win.id, st);
  const id = win.id;
  win.on('page-title-updated', (e) => e.preventDefault());
  win.once('ready-to-show', () => { if (maximized && !process.env.DAEDALUS_NO_MAXIMIZE) win.maximize(); win.show(); });
  win.on('close', (e) => {
    saveWindowSize(win);
    if (st.closing || !st.modified) return;
    e.preventDefault();
    win.webContents.send('close-request');
  });
  win.on('closed', () => {
    states.delete(id);
    fs.rm(path.join(recoveryDir(), st.recoveryId + '.json'), { force: true }, () => undefined);
  });
  // 글 칸과 고른 글의 오른쪽 클릭 메뉴(도면은 편집기가 자기 메뉴를 띄우므로 여기로 오지 않는다).
  win.webContents.on('context-menu', (_e, p) => {
    if (!p.isEditable && !p.selectionText.trim()) return;
    const f = p.editFlags;
    Menu.buildFromTemplate([
      ...(p.isEditable ? [{ label: '잘라내기', enabled: f.canCut, click: () => win.webContents.cut() }] : []),
      { label: '복사', enabled: f.canCopy, click: () => win.webContents.copy() },
      ...(p.isEditable ? [{ label: '붙여넣기', enabled: f.canPaste, click: () => win.webContents.paste() }, { type: 'separator' as const }, { label: '모두 선택', enabled: f.canSelectAll, click: () => win.webContents.selectAll() }] : []),
    ]).popup({ window: win });
  });
  win.webContents.on('will-prevent-unload', (e) => e.preventDefault());
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith(ORIGIN + '/')) e.preventDefault(); });
  // 그림에 넣은 링크를 눌렀을 때만 PC의 기본 브라우저로 넘긴다.
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https?:\/\//i.test(url)) {
      void dialog.showMessageBox(win, { type: 'question', buttons: ['열기', '취소'], cancelId: 1, defaultId: 1, title: APP_NAME,
        message: '이 링크를 PC의 기본 브라우저로 열까요?', detail: url, noLink: true }).then((r) => { if (r.response === 0) void shell.openExternal(url); });
    }
    return { action: 'deny' };
  });
  void win.loadURL(`${ORIGIN}/index.html?offline=1&stealth=1&lang=ko&ui=kennedy&splash=0&gapi=0&db=0&od=0&tr=0&gh=0&gl=0&math=0&plugins=0&browser=0&pwa=0&dark=0${process.env.DAEDALUS_NO_START ? '&nostart=1' : ''}`);
  return win;
}

const KINDS: Record<string, { name: string; ext: string }> = {
  vsdx: { name: 'Visio 도면', ext: 'vsdx' }, drawio: { name: 'draw.io 도면', ext: 'drawio' },
  png: { name: 'PNG 그림', ext: 'png' }, svg: { name: 'SVG 그림', ext: 'svg' }, pdf: { name: 'PDF 문서', ext: 'pdf' },
  pptx: { name: 'PowerPoint 문서', ext: 'pptx' }, md: { name: '설계 문서', ext: 'md' },
};

interface PrintPage { svg: string; width: number; height: number }

function setupIpc(): void {
  ipcMain.handle('open', async (e) => {
    const { win, st } = stateOf(e);
    const r = await dialog.showOpenDialog(win, { title: '도면 열기', properties: ['openFile'], filters: [
      { name: '도면 파일', extensions: ['vsdx', 'vsd', 'vsdm', 'vstx', 'drawio', 'xml'] }, { name: '모든 파일', extensions: ['*'] }] });
    return r.canceled || !r.filePaths[0] ? null : load(st, r.filePaths[0]);
  });
  // 최근 파일이나 창에 끌어다 놓은 파일
  ipcMain.handle('open-path', async (e, p: unknown) => {
    const { st } = stateOf(e);
    if (typeof p !== 'string' || !OPEN_EXT.test(p)) throw new Error('열 수 없는 파일 형식입니다.');
    return load(st, p);
  });
  ipcMain.handle('initial-file', async (e) => {
    const { st } = stateOf(e);
    const p = st.initial; st.initial = null;
    return p ? load(st, p) : null;
  });
  ipcMain.handle('save-dialog', async (e, name: unknown, kind: unknown) => {
    const { win, st } = stateOf(e);
    const k = KINDS[String(kind)];
    if (!k) throw new Error('지원하지 않는 형식입니다.');
    const base = String(name).replace(/\.[^.\\/]*$/, '');
    const dir = st.path ? path.dirname(st.path) : app.getPath('documents');
    const filters = kind === 'vsdx' ? [KINDS.vsdx!, KINDS.drawio!] : [k];
    const r = await dialog.showSaveDialog(win, { title: '저장', defaultPath: path.join(dir, `${base}.${k.ext}`),
      filters: filters.map((f) => ({ name: f.name, extensions: [f.ext] })) });
    if (r.canceled || !r.filePath) return null;
    let p = r.filePath;
    if (!filters.some((f) => p.toLowerCase().endsWith('.' + f.ext))) p += '.' + k.ext;
    st.allowed.add(path.resolve(p));
    return { path: p, name: path.basename(p) };
  });
  // 페이지마다 그림 파일을 하나씩 만들 때: 폴더를 고르고, 덮어쓸 파일이 있으면 묻는다.
  ipcMain.handle('save-folder', async (e, names: unknown) => {
    const { win, st } = stateOf(e);
    if (!Array.isArray(names) || !names.length || !names.every((n) => typeof n === 'string' && /^[^\\/:*?"<>|\x00-\x1f]+\.(png|svg)$/.test(n))) throw new Error('파일 이름이 올바르지 않습니다.');
    const r = await dialog.showOpenDialog(win, { title: `그림 ${names.length}개를 저장할 폴더`, buttonLabel: '여기에 저장', properties: ['openDirectory', 'createDirectory'],
      defaultPath: st.path ? path.dirname(st.path) : app.getPath('documents') });
    const dir = r.filePaths[0];
    if (r.canceled || !dir) return null;
    const old = names.filter((n) => fs.existsSync(path.join(dir, n)));
    if (old.length && (await dialog.showMessageBox(win, { type: 'warning', buttons: ['덮어쓰기', '취소'], cancelId: 1, defaultId: 1, title: APP_NAME, noLink: true,
      message: `이미 있는 파일 ${old.length}개를 덮어쓸까요?`, detail: old.slice(0, 10).join('\n') + (old.length > 10 ? '\n…' : '') })).response !== 0) return null;
    const paths = names.map((n) => path.join(dir, n));
    for (const p of paths) st.allowed.add(path.resolve(p));
    return paths;
  });
  ipcMain.handle('save', async (e, p: unknown, data: unknown) => {
    const { st } = stateOf(e);
    if (typeof p !== 'string' || !(data instanceof Uint8Array) || !st.allowed.has(path.resolve(p))) throw new Error('이 위치에는 저장할 수 없습니다.');
    // 임시 파일에 다 쓴 뒤 바꿔치기해서, 저장 중에 꺼져도 원래 파일이 남게 한다.
    const tmp = p + '.dd-tmp';
    try {
      await fsp.writeFile(tmp, data);
      await fsp.rename(tmp, p);
    } catch (err) {
      await fsp.rm(tmp, { force: true });
      throw err;
    }
    if (/\.(vsdx|drawio)$/i.test(p)) await addRecent(p);
    return true;
  });
  ipcMain.handle('recent', () => readRecent());
  ipcMain.handle('new-window', () => { createWindow(null); });
  ipcMain.on('state', (e, s: { path: string | null; modified: boolean; title: string }) => {
    const { win, st } = stateOf(e);
    st.path = s.path; st.modified = !!s.modified; st.title = String(s.title);
    win.setTitle(`${s.modified ? '* ' : ''}${st.title} - ${APP_NAME}`);
  });
  ipcMain.on('close-now', (e) => { const { win, st } = stateOf(e); st.closing = true; win.close(); });
  ipcMain.handle('recovery-write', async (e, s: unknown) => {
    const { st } = stateOf(e);
    await fsp.mkdir(recoveryDir(), { recursive: true });
    await fsp.writeFile(path.join(recoveryDir(), st.recoveryId + '.json'), JSON.stringify(s));
  });
  ipcMain.handle('recovery-read', async (e) => {
    stateOf(e);
    // 살아 있는 창의 것은 빼고, 비정상 종료로 남은 것 중 가장 최근 것을 준다.
    const live = new Set([...states.values()].map((s) => s.recoveryId + '.json'));
    try {
      const found: { f: string; t: number }[] = [];
      for (const f of await fsp.readdir(recoveryDir())) {
        if (f.endsWith('.json') && !live.has(f)) found.push({ f, t: (await fsp.stat(path.join(recoveryDir(), f))).mtimeMs });
      }
      found.sort((a, b) => b.t - a.t);
      const first = found[0];
      if (!first) return null;
      const full = path.join(recoveryDir(), first.f);
      const data = JSON.parse(await fsp.readFile(full, 'utf8')) as unknown;
      await fsp.rm(full, { force: true });
      return { time: first.t, data };
    } catch { return null; }
  });
  ipcMain.handle('recovery-clear', async (e) => {
    const { st } = stateOf(e);
    await fsp.rm(path.join(recoveryDir(), st.recoveryId + '.json'), { force: true });
  });
  ipcMain.handle('info', () => ({ version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, blocked: [...blockedRequests] }));
  ipcMain.handle('show-docs', async (_e, name: unknown) => {
    const files: Record<string, string> = { manual: '다이달로스_사용설명서.pdf', licenses: 'LICENSES' };
    const f = files[String(name)];
    if (!f) return false;
    const base = app.isPackaged ? process.resourcesPath : path.join(__dirname, '..', 'resources');
    const p = path.join(base, 'docs', f);
    if (!fs.existsSync(p)) return false;
    return (await shell.openPath(p)) === '';
  });
  ipcMain.handle('print', async (e, pages: PrintPage[], toPath: string | null) => {
    const { win, st } = stateOf(e);
    if (toPath && !st.allowed.has(path.resolve(toPath))) throw new Error('이 위치에는 저장할 수 없습니다.');
    // 쪽마다 용지 크기가 다를 수 있어 이름 붙인 @page 로 나눈다.
    const css = pages.map((p, i) => `@page p${i}{size:${p.width}in ${p.height}in;margin:0}.p${i}{page:p${i};width:${p.width}in;height:${p.height}in}`).join('');
    const html = `<!DOCTYPE html><meta charset="utf-8"><title>${APP_NAME}</title><style>html,body{margin:0}${css}` +
      `div.pg{overflow:hidden;break-after:page;position:relative}div.pg:last-child{break-after:auto}div.pg>svg{width:100%;height:100%;display:block}</style>` +
      pages.map((p, i) => `<div class="pg p${i}">${p.svg}</div>`).join('');
    const tmp = path.join(os.tmpdir(), `daedalus-print-${Date.now()}.html`);
    await fsp.writeFile(tmp, html);
    const pw = new BrowserWindow({ show: false, webPreferences: { sandbox: true, javascript: false } });
    try {
      await pw.loadFile(tmp);
      if (toPath) {
        const pdf = await pw.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, margins: { top: 0, bottom: 0, left: 0, right: 0 } });
        await fsp.writeFile(toPath, pdf);
        return true;
      }
      return await new Promise<boolean>((resolve) => pw.webContents.print({ printBackground: true, margins: { marginType: 'none' } }, (ok) => resolve(ok)));
    } finally {
      pw.destroy();
      if (!win.isDestroyed()) win.focus();
      await fsp.rm(tmp, { force: true });
    }
  });
}

function fileArg(argv: string[], cwd: string): string | null {
  for (const a of argv.slice(1)) {
    if (!a.startsWith('-') && OPEN_EXT.test(a)) { const p = path.resolve(cwd, a); if (fs.existsSync(p)) return p; }
  }
  return null;
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on('second-instance', (_e, argv, cwd) => { createWindow(fileArg(argv, cwd)); });
  void app.whenReady().then(() => {
    app.setAppUserModelId('kr.daedalusdesigner.editor');
    Menu.setApplicationMenu(null);
    setupSession();
    setupIpc();
    createWindow(fileArg(process.argv, process.cwd()));
  });
  app.on('window-all-closed', () => app.quit());
}
