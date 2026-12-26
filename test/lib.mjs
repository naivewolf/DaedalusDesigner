import '../scripts/env.mjs'; import { _electron } from 'playwright-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export async function start(env = {}, args = []) {
  const app = await _electron.launch({ args: ['--no-sandbox', '--user-data-dir=' + (env.DAEDALUS_USERDATA || fs.mkdtempSync(path.join(os.tmpdir(), 'dd-test-'))), process.env.DAEDALUS_APP || '.', ...args], env: { ...process.env, DAEDALUS_NO_MAXIMIZE: '1', DAEDALUS_NO_START: '1', ...env } });
  const page = await app.firstWindow(); const log = [];
  page.on('console', (m) => log.push(m.text())); page.on('pageerror', (e) => log.push('PAGEERROR ' + e.message));
  await page.waitForFunction(() => window.Daedalus, null, { timeout: 40000 });
  // 시험 창 위에 놓인 진짜 마우스가 끌기 시험에 섞이지 않게 한다.
  await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().forEach((w) => w.setIgnoreMouseEvents(true)));
  await page.evaluate(() => { window.b64 = (b) => { let s = ''; for (const x of b) s += String.fromCharCode(x); return btoa(s); }; window.unb64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0)); });
  // 저장하지 않은 내용이 있어도 시험이 끝나면 바로 닫는다.
  const close = app.close.bind(app); app.close = async () => { await page.evaluate(() => daedalusHost.closeNow()).catch(() => undefined); await close().catch(() => undefined); };
  return { app, page, log };
}
