// docs.mjs가 Electron으로 실행한다: 입력.html 출력.pdf 쌍을 차례로 바꾼다.
const { app, BrowserWindow } = require('electron'); const fs = require('fs'); const path = require('path');
app.commandLine.appendSwitch('disable-background-networking');
app.whenReady().then(async () => {
  const args = process.argv.slice(process.argv.findIndex((a) => a.endsWith('pdf.cjs')) + 1);
  for (let i = 0; i + 1 < args.length; i += 2) {
    const w = new BrowserWindow({ show: false }); await w.loadFile(path.resolve(args[i])); await new Promise((r) => setTimeout(r, 800));
    fs.writeFileSync(args[i + 1], await w.webContents.printToPDF({ printBackground: true, preferCSSPageSize: true, displayHeaderFooter: true, headerTemplate: '<span></span>', footerTemplate: '<div style="font-size:8px;width:100%;text-align:center;color:#777"><span class="pageNumber"></span> / <span class="totalPages"></span></div>', generateDocumentOutline: true, generateTaggedPDF: true }));
    console.log('만듦', args[i + 1]);
  }
  app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
