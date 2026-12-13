const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const OUT = '/tmp/claude-0/s/845137672990/scratchpad/v6';
fs.mkdirSync(OUT, { recursive: true });
const DIST = path.join(__dirname, 'dist');
const srv = http.createServer((q, r) => { const f = path.join(DIST, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html')); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(b); }); }).listen(8766);
const OLD = { v: 2, tasks: [
  { id: 'a', title: '旧：交周报', mins: 90, total: 90, imp: 3, dueDate: '2026-12-15', dueTime: '', split: true, created: new Date(2026, 11, 8).getTime() },
  { id: 'b', title: '旧：洗车', mins: 60, total: 60, imp: 1, dueDate: '2026-12-14', dueTime: '', split: true, created: new Date(2026, 11, 10).getTime() },
  { id: 'c', title: '旧：做完的', mins: 0, total: 30, imp: 2, dueDate: '2026-12-11', dueTime: '', split: true, created: new Date(2026, 11, 9).getTime(), doneAt: new Date(2026, 11, 11, 15).getTime() }],
  events: [{ id: 'e', title: '上课', date: '2026-12-07', start: '14:00', end: '16:00', repeat: 'weekdays' }],
  projects: [{ id: 'p', title: '毕业论文', created: new Date(2026, 11, 5).getTime(), stages: [
    { id: 's1', title: '开题报告', hours: 20, dueDate: '2026-12-25', doneMins: 300, log: {} }, { id: 's2', title: '文献综述', hours: 20, dueDate: '2027-01-10', doneMins: 0, log: {} },
    { id: 's3', title: '建模', hours: 15, dueDate: '2027-01-25', doneMins: 0, log: {} }, { id: 's4', title: '答辩', hours: 0, dueDate: '2027-05-20', doneMins: 0, log: {} }] }],
  habits: [{ id: 'h', title: '背单词', kind: 'fixed', time: '08:00', mins: 30, part: 'any', days: [1, 1, 1, 1, 1, 1, 1], start: '2026-12-01', log: {} }],
  dayPins: {}, settings: { windows: [{ s: '08:00', e: '23:00' }], days: [1, 1, 1, 1, 1, 1, 1], mode: 'imp', minBlock: 15, overrides: {}, appearance: 'system', palette: 'orange' } };
(async () => {
  const browser = await chromium.launch(), errors = [], log = [];
  async function open(label, scheme, preload, time = '2026-12-12T10:05:00+08:00') {
    const ctx = await browser.newContext({ ...devices['iPhone 13'], timezoneId: 'Asia/Shanghai', locale: 'zh-CN', colorScheme: scheme });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${label}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`); });
    await page.clock.install({ time: new Date(time) });
    if (preload) await page.addInitScript(s => { if (!localStorage.getItem('paihao.v1')) localStorage.setItem('paihao.v1', s); }, JSON.stringify(preload));
    await page.goto('http://127.0.0.1:8766/index.html'); await page.waitForTimeout(400);
    return page;
  }
  const shot = (page, n, full = true) => page.screenshot({ path: path.join(OUT, n + '.png'), fullPage: full });
  // 1. 新装：示例
  let page = await open('fresh', 'light');
  await shot(page, '1-fresh');
  log.push('下一件：' + (await page.textContent('.orow.first')).replace(/\s+/g, ' ').slice(0, 120));
  log.push('图上的点：' + (await page.$$eval('.mdot', a => a.map(e => e.dataset.k + ':' + e.textContent + (e.classList.contains('nx') ? '(下一件)' : '')).join(' | '))));
  // 点空白处加一件事
  const box = await page.$eval('.plane', e => { const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.mouse.click(box.x + box.w * .72, box.y + box.h * .25); await page.waitForTimeout(300);
  log.push('点空白处：弹出面板=' + await page.$eval('#sheet', s => !s.hidden));
  await page.click('#fab'); await page.waitForTimeout(300);
  await page.$eval('#f-dur', e => { e.value = 9; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await shot(page, '2-add', false);
  await page.fill('#f-title', '给车做漆面检测'); await page.click('#f-save'); await page.waitForTimeout(400);
  log.push('用 + 加上后：' + await page.textContent('#toast'));
  // 下一件：做完了
  const before = await page.textContent('.orow.first .ot');
  await page.click('.orow.first .go'); await page.waitForTimeout(700);
  log.push(`点「${before}」的完成后：` + await page.textContent('#toast') + ' → 新的下一件：' + await page.textContent('.orow.first .ot'));
  // 拖点改重要程度
  await page.$eval('.plane', e => e.scrollIntoView({ block: 'start' })); await page.waitForTimeout(200);
  const dot = await page.$('.mdot[data-k=task]:not(.gone)');
  const db = await dot.boundingBox(); const id = await dot.getAttribute('data-id');
  await page.mouse.move(db.x + db.width / 2, db.y + db.height / 2); await page.mouse.down(); await page.mouse.move(db.x + db.width / 2, db.y + db.height / 2 - 60, { steps: 6 }); await page.mouse.up(); await page.waitForTimeout(400);
  log.push('拖动后：' + await page.textContent('#toast'));
  // 零碎事
  await page.click('.park'); await page.waitForTimeout(450);
  log.push('零碎事展开：' + (await page.$$eval('.oit:not(.off)', a => a.map(e => e.textContent).join('、'))));
  await shot(page, '3-odd-open', false);
  await page.click('.oit:not(.off)'); await page.waitForTimeout(300);
  await page.click('#o-done'); await page.waitForTimeout(300);
  log.push('零碎事做了：' + await page.textContent('#toast') + '，剩 ' + await page.textContent('.park i'));
  // 缩放
  const box2 = await page.$eval('.plane', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  await page.mouse.move(box2.x + box2.w / 2, box2.y + box2.h / 2); await page.keyboard.down('Control');
  for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -60);
  await page.keyboard.up('Control'); await page.waitForTimeout(200);
  log.push('放大后按钮：' + await page.textContent('.rnow'));
  await page.click('.rnow'); await page.waitForTimeout(500);
  log.push('复位后按钮消失=' + !(await page.$('.rnow')));
  // 2. 深色
  page = await open('dark', 'dark'); await shot(page, '4-dark');
  // 3. 旧数据迁移
  page = await open('old', 'light', OLD);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('paihao.v1')));
  log.push('迁移：v=' + st.v + ' 重要程度 ' + st.tasks.map(t => t.title + '=' + t.imp).join(', ') + ' 项目 imp=' + st.projects[0].imp + ' odds=' + JSON.stringify(st.odds));
  log.push('旧数据下一件：' + (await page.textContent('.orow.first')).replace(/\s+/g, ' ').slice(0, 100));
  log.push('旧数据图上：' + (await page.$$eval('.mdot:not(.gone)', a => a.map(e => e.dataset.k + ':' + (e.textContent || '·')).join(' | '))));
  { const pb = await page.$eval('.tpill', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const ppd = await page.evaluate(() => (document.querySelector('.plane').clientWidth - 36) / 21);
    await page.mouse.move(pb.x, pb.y); await page.mouse.down(); await page.mouse.move(pb.x + ppd * 12, pb.y, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(400); }
  log.push('旧数据 拖到未来：' + (await page.textContent('.rinfo')) + ' 图上：' + (await page.$$eval('.mdot:not(.gone)', a => a.map(e => e.dataset.k + ':' + (e.textContent || '·')).join(' | '))));
  await shot(page, '5-old');
  // 其它页面不报错
  for (const t of ['cal', 'list', 'set', 'today']) { await page.click(`.tabs [data-tab=${t}]`); await page.waitForTimeout(150); }
  await page.click('.tabs [data-tab=list]'); await shot(page, '7-list');
  console.log(log.join('\n')); console.log(errors.length ? 'ERRORS:\n' + errors.join('\n') : 'no errors');
  await browser.close(); srv.close();
})();
