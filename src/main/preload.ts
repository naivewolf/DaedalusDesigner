import { contextBridge, ipcRenderer, webUtils } from 'electron';

// 화면 쪽 코드가 쓸 수 있는 기능은 여기 적힌 것뿐이다.
contextBridge.exposeInMainWorld('daedalusHost', {
  open: () => ipcRenderer.invoke('open'),
  openPath: (p: string) => ipcRenderer.invoke('open-path', p),
  save: (path: string, data: Uint8Array) => ipcRenderer.invoke('save', path, data),
  saveDialog: (name: string, kind: string) => ipcRenderer.invoke('save-dialog', name, kind),
  saveFolder: (names: string[]) => ipcRenderer.invoke('save-folder', names),
  recent: () => ipcRenderer.invoke('recent'),
  initialFile: () => ipcRenderer.invoke('initial-file'),
  newWindow: () => ipcRenderer.invoke('new-window'),
  print: (pages: unknown, toPath: string | null) => ipcRenderer.invoke('print', pages, toPath),
  setState: (s: unknown) => ipcRenderer.send('state', s),
  writeRecovery: (s: unknown) => ipcRenderer.invoke('recovery-write', s),
  readRecovery: () => ipcRenderer.invoke('recovery-read'),
  clearRecovery: () => ipcRenderer.invoke('recovery-clear'),
  closeNow: () => ipcRenderer.send('close-now'),
  info: () => ipcRenderer.invoke('info'),
  showDocs: (name: string) => ipcRenderer.invoke('show-docs', name),
  pathForFile: (f: File) => webUtils.getPathForFile(f),
  onCloseRequest: (cb: () => void) => { ipcRenderer.on('close-request', () => cb()); },
});
