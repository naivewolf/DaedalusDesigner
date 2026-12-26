// 화면을 띄워 그림으로 남긴다: node test/ui.mjs <폴더>
import { start } from './lib.mjs'; import fs from 'node:fs';
const out = process.argv[2] ?? 'test-out/ui'; fs.mkdirSync(out, { recursive: true });
const { app, page, log } = await start({ DAEDALUS_NO_START: '' });
const shot = (n) => page.screenshot({ path: `${out}/${n}.png` });
await page.waitForTimeout(3000); await shot('1-start');
await page.click('[data-key=network]'); await page.waitForTimeout(2500); await shot('2-network');
for (const [i, m] of ['파일', '편집', '보기', '배치', '설정', '도움말'].entries()) { await page.click(`.geMenubar >> text="${m}"`); await page.waitForTimeout(500); await shot(`3-menu${i}`); await page.keyboard.press('Escape'); await page.mouse.click(700, 20); await page.waitForTimeout(200); }
console.log(log.join('\n').slice(0, 3000)); await app.close();
