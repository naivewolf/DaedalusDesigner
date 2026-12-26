// 창 크기 기억 시험: 첫 실행은 최대 크기, 그다음부터는 마지막에 닫은 크기로 열린다.
import { start } from './lib.mjs'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
let fail = 0; const ok = (n, c, x = '') => { console.log(c ? '통과' : '실패', n, x); if (!c) fail++; };
const data = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-user-'));
/** 창을 열어 상태를 읽고, 바꿀 것을 바꾼 뒤 닫는다. */
const run = async (change = '') => {
  const { app, page } = await start({ DAEDALUS_USERDATA: data, DAEDALUS_NO_MAXIMIZE: '' }); await page.waitForTimeout(500);
  const read = () => app.evaluate(({ BrowserWindow }) => { const w = BrowserWindow.getAllWindows()[0], b = w.getNormalBounds(); return { max: w.isMaximized(), size: `${b.width}x${b.height}` }; });
  const was = await read();
  await app.evaluate(({ BrowserWindow }, c) => { const w = BrowserWindow.getAllWindows()[0]; if (c === 'size') { w.unmaximize(); w.setSize(1000, 700); } if (c === 'max') w.maximize(); }, change);
  await page.waitForTimeout(500); const now = await read(); await app.close(); return { was, now };
};
const a = await run('size'); ok('첫 실행은 최대 크기', a.was.max, JSON.stringify(a));
const b = await run('max'); ok('줄인 크기로 다시 열림', !b.was.max && b.was.size === a.now.size && b.was.size === '1000x700', JSON.stringify(b));
const c = await run(); ok('최대 크기로 닫으면 최대 크기로, 원래 크기도 기억', c.was.max && c.was.size === '1000x700', JSON.stringify(c));
fs.writeFileSync(path.join(data, 'window.json'), '{망가짐'); const d = await run(); ok('망가진 기록이면 최대 크기', d.was.max, JSON.stringify(d));
console.log(fail ? `실패 ${fail}` : '모두 통과'); process.exit(fail ? 1 : 0);
