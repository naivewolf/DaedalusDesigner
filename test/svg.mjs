import fs from 'node:fs'; import { start } from './lib.mjs';
const { app, page } = await start(); const [src, out] = process.argv.slice(2);
await page.evaluate((x) => { ui.openLocalFile(x, 't.drawio', true); }, fs.readFileSync(src, 'utf8')); await page.waitForTimeout(2500);
const s = await page.evaluate(() => { const g = ui.editor.graph; return mxUtils.getXml(g.getSvg('#ffffff', 1, 0, false, null, true)); }); fs.writeFileSync(out + '.svg', s);
await page.setViewportSize({ width: 1700, height: 1200 }); await page.evaluate((s) => { document.body.innerHTML = s; document.body.style.overflow = 'visible'; }, s); await page.screenshot({ path: out }); await app.close();
