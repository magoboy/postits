// Gera assets/icon.png (256) e assets/tray.png (64) desenhando um post-it com HTML.
const { app, BrowserWindow } = require('electron');
const fs = require('fs'), path = require('path');
const html = (s, tray) => `<html><body style="margin:0;background:transparent;width:${s}px;height:${s}px;display:grid;place-items:center">
<div style="position:relative;width:${s*.74}px;height:${s*.74}px;transform:rotate(-7deg)">
 <div style="position:absolute;right:${s*.04}px;bottom:${s*.04}px;width:60%;height:30%;box-shadow:${s*.02}px ${s*.05}px ${s*.06}px rgba(58,42,0,.45);transform:rotate(4deg) skewX(10deg)"></div>
 <div style="position:absolute;inset:0;border-radius:${s*.03}px ${s*.03}px ${s*.16}px ${s*.03}px / ${s*.03}px ${s*.03}px ${s*.06}px ${s*.03}px;background:linear-gradient(162deg,#ffe873 45%,#ffdf4d);box-shadow:0 ${s*.01}px ${s*.03}px rgba(60,42,0,.35)"></div>
 <div style="position:absolute;left:30%;top:-${s*.05}px;width:40%;height:${s*.12}px;background:rgba(255,255,255,.7);transform:rotate(-3deg);box-shadow:0 1px 2px rgba(0,0,0,.15)"></div>
 <div style="position:absolute;left:14%;right:14%;top:${tray?44:42}%;height:${s*.025}px;background:#2b2414;border-radius:9px"></div>
 <div style="position:absolute;left:14%;top:${tray?44:42}%;margin-top:-${s*.045}px;width:${s*.11}px;height:${s*.11}px;border-radius:50%;background:#2b2414;margin-left:-${s*.02}px"></div>
 <div style="position:absolute;left:50%;top:${tray?44:42}%;margin-top:-${s*.075}px;width:${s*.17}px;height:${s*.17}px;margin-left:-${s*.085}px;border-radius:50%;background:#d9480f;box-shadow:0 0 0 ${s*.02}px #ffe873"></div>
 <div style="position:absolute;right:14%;top:${tray?44:42}%;margin-top:-${s*.045}px;width:${s*.11}px;height:${s*.11}px;border-radius:50%;background:#ffe873;border:${s*.022}px solid #2b2414;box-sizing:border-box;margin-right:-${s*.02}px"></div>
 ${tray?'':`<div style="position:absolute;left:14%;right:22%;top:66%;height:${s*.02}px;background:rgba(107,93,46,.5);border-radius:9px"></div>`}
</div></body></html>`;
app.on('window-all-closed', () => {});
app.whenReady().then(async () => {
  for (const [s, f, tray] of [[256, 'icon.png', false], [64, 'tray.png', true], [48, 'icon48.png', false], [128, 'icon128.png', false]]) {
    const w = new BrowserWindow({ width: s, height: s, show: false, transparent: true, frame: false, webPreferences: { offscreen: true } });
    await w.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html(s, tray)));
    await new Promise(r => setTimeout(r, 300));
    const img = await w.webContents.capturePage();
    fs.writeFileSync(path.join(__dirname, '..', 'assets', f), img.resize({ width: s, height: s }).toPNG());
    w.destroy();
  }
  app.quit();
});
