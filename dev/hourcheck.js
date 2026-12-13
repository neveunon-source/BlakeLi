const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const OUT = '/tmp/claude-0/s/845137672990/scratchpad/v6', DIST = '/home/claude/paihao/dist';
const srv = http.createServer((q, r) => { const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : 'text/javascript' }); r.end(b); }); }).listen(8767);
(async () => {
  const browser = await chromium.launch(), errors = [];
  for (const scheme of ['light', 'dark']) {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], timezoneId: 'Asia/Shanghai', locale: 'zh-CN', colorScheme: scheme });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(e.message)); page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    await page.clock.install({ time: new Date('2026-12-12T10:05:00+08:00') });
    await page.goto('http://127.0.0.1:8767/index.html'); await page.waitForTimeout(400);
    const box = await page.$eval('.plane', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await page.screenshot({ path: `${OUT}/h0-${scheme}.png`, clip: { x: box.x, y: box.y, width: box.w, height: box.h + 40 } });
    // 双击今天
    await page.mouse.dblclick(box.x + box.w * .33, box.y + box.h * .9); await page.waitForTimeout(600);
    console.log(scheme, '双击后刻度：', await page.$$eval('.plane svg > text', a => a.map(e => e.textContent).join(' ')));
    console.log('  把手=', await page.textContent('.tpill'), ' rinfo=', await page.textContent('.rinfo'));
    await page.screenshot({ path: `${OUT}/h1-${scheme}.png`, clip: { x: box.x, y: box.y, width: box.w, height: box.h + 40 } });
    console.log('  粗段：', await page.$$eval('.plane svg rect.mb', a => a.length), ' 名字：', await page.$$eval('.plane svg text.bl', a => a.map(e => e.textContent).join(' | ')), ' 固定：', await page.$$eval('.plane svg text.evl', a => a.map(e => e.textContent).join(' | ')));
    // 往右划一天看明天
    await page.mouse.move(box.x + box.w * .8, box.y + box.h * .5); await page.mouse.down(); await page.mouse.move(box.x + box.w * .1, box.y + box.h * .5, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
    console.log('  往左划：', await page.$$eval('.plane svg > text', a => a.map(e => e.textContent).join(' ')), ' 名字：', await page.$$eval('.plane svg text.bl', a => a.map(e => e.textContent).join(' | ')), ' 固定：', await page.$$eval('.plane svg text.evl', a => a.map(e => e.textContent).join(' | ')));
    await page.screenshot({ path: `${OUT}/h2-${scheme}.png`, clip: { x: box.x, y: box.y, width: box.w, height: box.h + 40 } });
    // 拖把手
    const pb = await page.$eval('.tpill', e => { const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    console.log('  把手位置', pb);
    // ctrl 滚轮再放大到最大
    await page.mouse.move(box.x + box.w / 2, box.y + box.h / 2); await page.keyboard.down('Control'); for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -80); await page.keyboard.up('Control'); await page.waitForTimeout(200);
    console.log('  放到最大：', await page.$$eval('.plane svg > text', a => a.map(e => e.textContent).join(' ')));
    await page.screenshot({ path: `${OUT}/h3-${scheme}.png`, clip: { x: box.x, y: box.y, width: box.w, height: box.h + 40 } });
    // 双击缩回
    await page.mouse.dblclick(box.x + box.w * .5, box.y + box.h * .95); await page.waitForTimeout(600);
    console.log('  再双击：', await page.$$eval('.plane svg > text', a => a.map(e => e.textContent).join(' ')));
    await page.click('.rnow').catch(() => {}); await page.waitForTimeout(500);
    console.log('  回到今天后 rnow 还在=', !!(await page.$('.rnow')));
    await ctx.close();
  }
  console.log(errors.length ? 'ERRORS ' + errors.join('\n') : 'no errors');
  await browser.close(); srv.close();
})();
