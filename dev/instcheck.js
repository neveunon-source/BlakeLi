// 3.8：设置里的「添加到桌面」在各种设备上的样子
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const OUT = '/tmp/claude-0/s/845137672990/scratchpad/v6', DIST = path.join(__dirname, 'dist');
const srv = http.createServer((q, r) => { const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript' }); r.end(b); }); }).listen(8769);
const WX = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x1800322d) NetType/WIFI Language/zh_CN';
const CRIOS = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1';
const HUAWEI = 'Mozilla/5.0 (Linux; Android 12; NOH-AN00; HMSCore 6.13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.4.312 Mobile Safari/537.36';
const MAC = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15';
const cases = [
  ['iPhone Safari', { ...devices['iPhone 13'] }],
  ['iPhone 微信', { ...devices['iPhone 13'], userAgent: WX }],
  ['iPhone Chrome', { ...devices['iPhone 13'], userAgent: CRIOS }],
  ['华为浏览器', { ...devices['Pixel 7'], userAgent: HUAWEI }],
  ['安卓 Chrome（能弹安装框）', { ...devices['Pixel 7'] }, 'bip'],
  ['Mac Safari', { viewport: { width: 1200, height: 800 }, userAgent: MAC }],
  ['已经装在桌面上', { ...devices['iPhone 13'] }, 'standalone']
];
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const [name, opt, mode] of cases) {
    const ctx = await browser.newContext({ ...opt, timezoneId: 'Asia/Shanghai', locale: 'zh-CN' });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(name + ': ' + e.message));
    if (mode === 'standalone') await page.addInitScript(() => { Object.defineProperty(navigator, 'standalone', { get: () => true }); });
    await page.addInitScript(() => localStorage.setItem('paihao.v1.tab', 'set'));
    await page.goto('http://127.0.0.1:8769/index.html'); await page.waitForTimeout(400);
    if (mode === 'bip') {
      await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
      await page.waitForTimeout(200);
    }
    const grp = await page.$('.grp.inst');
    if (!grp) { console.log(`${name}：设置里没有这一块`); await ctx.close(); continue; }
    const btn = await page.textContent('[data-install]');
    await page.click('[data-install]'); await page.waitForTimeout(450);
    if (mode === 'bip') { console.log(`${name}：按钮「${btn}」→ 弹了系统安装框=${await page.evaluate(() => !!window.__prompted)}，之后显示「${await page.textContent('.grp.inst h3')}」`); await ctx.close(); continue; }
    const h = await page.textContent('.panel h2'), st = await page.$$eval('.isteps li', a => a.map(e => e.textContent.replace(/\s+/g, ' ').trim()));
    console.log(`${name}：按钮「${btn}」→ ${h}\n   ` + st.join('\n   ') + ((await page.$('#i-url')) ? '\n   [网址+复制]' : ''));
    if (name === 'iPhone Safari' || name === '华为浏览器') await page.screenshot({ path: `${OUT}/i-${name === 'iPhone Safari' ? 'ios' : 'and'}.png` });
    await ctx.close();
  }
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'no errors');
  await browser.close(); srv.close();
})();
