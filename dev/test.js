/* 排好的全部自动检查：node dev/test.js
   在模拟的 iPhone / 安卓 / 电脑上真的点一遍，每一项不对就算失败（退出码 1）。
   只打印汇总；想看每一步的细节加 -v，想存截图加 --shots（存到 $SHOTS 或 /tmp/paihao-shots）。
   1. 排程算法（sched_test.js）
   2. 首页：添加、过期的划掉 / 改截止、完成、纵轴按做事顺序、上下拖点改先后、零碎事（有空时亮起来）、缩放、深色
   3. 旧数据迁移（v2 数据、旧的「项目」拆成任务）
   4. 开始时间：以前开始、以后开始、截止早于开始、装不下的提醒、展开全部
   5. 按小时看：双击放大、粗段和名字、固定安排、缩回
   5b. 事情多的时候：总览每行一样高；上下放大像滚歌词，上下划移动、松手吸到一行
   6. 添加到桌面：各种手机和浏览器 */
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const ROOT = path.join(__dirname, '..'), V = process.argv.includes('-v'), SHOTS = process.argv.includes('--shots') ? (process.env.SHOTS || '/tmp/paihao-shots') : '';
if (SHOTS) fs.mkdirSync(SHOTS, { recursive: true });
const res = [], errors = [];
const ok = (c, name, info = '') => { res.push([!!c, name, info]); if (V || !c) console.log(`${c ? '✓' : '✗'} ${name}${info ? '  ' + info : ''}`); };

// 1. 排程算法
try { const out = execFileSync('node', [path.join(__dirname, 'sched_test.js')], { encoding: 'utf8' }); ok(!/FAIL/.test(out), '排程算法', `${(out.match(/^ok/mg) || []).length} 项`); }
catch (e) { ok(false, '排程算法', (e.stdout || '').split('\n').filter(l => /FAIL/.test(l)).join(' / ')); }

const srv = http.createServer((q, r) => {
  const f = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); return r.end(); } r.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html; charset=utf-8' : f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream' }); r.end(b); });
}).listen(0);
const URL_ = () => `http://127.0.0.1:${srv.address().port}/index.html`;
const T0 = '2026-12-12T10:05:00+08:00'; // 周六上午
const OLD = { v: 2, tasks: [
  { id: 'a', title: '旧：交周报', mins: 90, total: 90, imp: 3, dueDate: '2026-12-15', dueTime: '', split: true, created: new Date(2026, 11, 8).getTime() },
  { id: 'b', title: '旧：洗车', mins: 60, total: 60, imp: 1, dueDate: '2026-12-14', dueTime: '', split: true, created: new Date(2026, 11, 10).getTime() },
  { id: 'c', title: '旧：做完的', mins: 0, total: 30, imp: 2, dueDate: '2026-12-11', dueTime: '', split: true, created: new Date(2026, 11, 9).getTime(), doneAt: new Date(2026, 11, 11, 15).getTime() }],
  events: [{ id: 'e', title: '上课', date: '2026-12-07', start: '14:00', end: '16:00', repeat: 'weekdays' }],
  projects: [{ id: 'p', title: '毕业论文', created: new Date(2026, 11, 5).getTime(), stages: [
    { id: 's1', title: '开题报告', hours: 20, dueDate: '2026-12-25', doneMins: 300, log: {} }, { id: 's2', title: '文献综述', hours: 20, dueDate: '2027-01-10', doneMins: 0, log: {} },
    { id: 's3', title: '建模', hours: 15, dueDate: '2027-01-25', doneMins: 0, log: {} }, { id: 's4', title: '答辩', hours: 0, dueDate: '2027-05-20', doneMins: 0, log: {} },
    { id: 's5', title: '致谢', hours: 2, dueDate: '', doneMins: 0, log: {} }] }],
  habits: [{ id: 'h', title: '背单词', kind: 'fixed', time: '08:00', mins: 30, part: 'any', days: [1, 1, 1, 1, 1, 1, 1], start: '2026-12-01', log: {} }],
  dayPins: {}, settings: { windows: [{ s: '08:00', e: '23:00' }], days: [1, 1, 1, 1, 1, 1, 1], mode: 'imp', minBlock: 15, overrides: {}, appearance: 'system', palette: 'orange' } };

(async () => {
  const browser = await chromium.launch();
  async function open(label, o = {}) {
    const ctx = await browser.newContext({ ...(o.device || devices['iPhone 13']), timezoneId: 'Asia/Shanghai', locale: 'zh-CN', colorScheme: o.scheme || 'light', ...(o.ua ? { userAgent: o.ua } : {}) });
    const page = await ctx.newPage();
    page.on('pageerror', e => errors.push(`${label}: ${e.message}`));
    page.on('console', m => { if (m.type() === 'error') errors.push(`${label}: ${m.text()}`); });
    await page.clock.install({ time: new Date(o.time || T0) });
    if (o.data) await page.addInitScript(s => { if (!localStorage.getItem('paihao.v1')) localStorage.setItem('paihao.v1', s); }, JSON.stringify(o.data));
    if (o.tab) await page.addInitScript(t => localStorage.setItem('paihao.v1.tab', t), o.tab);
    if (o.raw) await page.addInitScript(r => { if (!sessionStorage.getItem('raw')) { sessionStorage.setItem('raw', '1'); for (const k in r) localStorage.setItem(k, r[k]); } }, o.raw); // 原样写进存档（只在第一次打开时）
    if (o.standalone) await page.addInitScript(() => Object.defineProperty(navigator, 'standalone', { get: () => true }));
    await page.goto(URL_()); await page.waitForTimeout(400);
    return page;
  }
  const shot = (page, n, full = false) => SHOTS ? page.screenshot({ path: path.join(SHOTS, n + '.png'), fullPage: full }) : null;
  const txt = (page, s) => page.textContent(s).catch(() => '');
  const axis = page => page.$$eval('.plane svg > text', a => a.map(e => e.textContent).join(' '));
  const plane = page => page.$eval('.plane', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const todayX = page => page.evaluate(() => { const t = [...document.querySelectorAll('.plane svg > text')].find(e => e.textContent === '今天'); const r = t.getBoundingClientRect(); return r.left + r.width / 2; });
  const stored = page => page.evaluate(() => JSON.parse(localStorage.getItem('paihao.v1')));
  // 图上看得见的点，按从上到下：t 名字、y 目标位置（不等动画）、fs 名字的字号；cy 是图的正中
  const mdots = page => page.$$eval('.mdot[data-k=task]:not(.gone)', a => a.map(e => { const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px/.exec(e.style.transform); return { t: e.getAttribute('aria-label').replace(/^第 \d+ 件：/, '').replace(/，[^，]*$/, ''), y: +m[2], fs: parseFloat(e.style.getPropertyValue('--fs')), cy: 34 + 12 + (e.parentNode.clientHeight - 64 - 18) / 2 }; }).sort((p, q) => p.y - q.y));

  // 2. 首页（示例数据）
  let page = await open('首页');
  await shot(page, '1-home', true);
  ok(/先做这件/.test(await txt(page, '.orow.first')), '首页第 1 件展开成卡片');
  { const pill = await page.$eval('#clrs', e => { const r = e.getBoundingClientRect(), h = document.querySelector('#h1').getBoundingClientRect(); return !e.hidden && r.top < h.bottom && r.bottom > h.top && r.right > innerWidth - 40; }), chartTop = await page.$eval('.plane', e => e.getBoundingClientRect().top + scrollY);
    ok(pill && !(await page.$('#view .note')) && chartTop < 180, '「清除示例」放在大标题右边，不单独占一行；图往上提', `图顶 ${chartTop.toFixed(0)}px`); }
  { const pg = await open('清除示例');
    await pg.click('#clrs'); await pg.waitForTimeout(500);
    const st = await stored(pg);
    ok(/已清除示例/.test(await txt(pg, '#toast')) && !st.tasks.some(t => t.sample) && await pg.$eval('#clrs', e => e.hidden) && !(await pg.$('.rnote')), '点「清除示例」：示例、规矩和这颗按钮一起消失');
    await pg.context().close(); }
  { const sq = await page.$$eval('.mdot.sq:not(.gone)', a => a.map(e => e.getAttribute('aria-label')));
    const rl = await page.$$eval('.rules li', a => a.map(e => e.getBoundingClientRect().height));
    const chartTop = await page.$eval('.plane', e => e.getBoundingClientRect().top), rulesTop = await page.$eval('.rnote', e => e.getBoundingClientRect().top);
    ok(sq.length === 1 && /退掉不合适的鞋/.test(sq[0]) && !/^第 1 件/.test(sq[0]), '第一次打开：「退鞋」被拖到最后，正好一个点泛波纹，不是第 1 件', sq.join(' | '));
    ok(rl.length === 3 && Math.max(...rl) < 26 && rulesTop > chartTop, '三条规矩在图下面，每条一行', rl.map(h => h.toFixed(0)).join(','));
    ok(/最重要|截止|顺序/.test(await txt(page, '.orow.first p')) && /泛波纹/.test(await txt(page, '.orow.first p')), '第 1 张卡片的理由顺带说明波纹是谁', await txt(page, '.orow.first p')); }
  for (const t of ['08:05', '15:40', '21:50', '23:30']) { // 一天里什么时候第一次打开，都正好一个点泛波纹，第 1 张卡片不是过期的
    const pg = await open('示例 ' + t, { time: `2026-12-12T${t}:00+08:00`, device: devices['Galaxy S8'] });
    const n = await pg.$$eval('.mdot.sq:not(.gone)', a => a.length), rl = await pg.$$eval('.rules li', a => a.map(e => e.getBoundingClientRect().height));
    ok(n === 1 && (await pg.$$eval('.orow.first .acts2 button', a => a.map(e => e.textContent).join('/'))) === '做完了/调整' && Math.max(...rl) < 26, `${t} 第一次打开（窄屏）：一个波纹、第 1 件是先做这件、规矩每条一行`, `${n} · ${rl.map(h => h.toFixed(0)).join(',')}`);
    await pg.context().close(); }
  ok(!(await page.$('.nudge')), '只有示例时，不提示加到桌面');
  let b = await plane(page);
  await page.mouse.click(b.x + b.w * .72, b.y + b.h * .25); await page.waitForTimeout(300);
  ok(await page.$eval('#sheet', s => s.hidden), '点图上空白处不弹面板');
  await page.click('#fab'); await page.waitForTimeout(300);
  await page.fill('#f-title', '给车做漆面检测'); await page.click('#f-save'); await page.waitForTimeout(400);
  ok(/^已添加/.test(await txt(page, '#toast')), '用 + 添加任务', await txt(page, '#toast'));
  ok(!!(await page.$('.nudge [data-install]')), '加完第一件自己的事：首页提示加到桌面');
  await page.click('.nudge [data-install]'); await page.waitForTimeout(400);
  ok(/三步加到桌面/.test(await txt(page, '.panel h2')), '点提示里的「添加」：弹出引导');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('.nudge [data-nudgeoff]'); await page.waitForTimeout(300);
  const goneNow = !(await page.$('.nudge')); await page.reload(); await page.waitForTimeout(400);
  ok(goneNow && !(await page.$('.nudge')), '点 ×：提示不再出现（刷新后也不出现）');
  const first = await txt(page, '.orow.first .ot');
  ok((await page.$$eval('.orow.first .acts2 button', a => a.map(e => e.textContent).join('/'))) === '做完了/调整' && /最重要|截止|顺序/.test(await txt(page, '.orow.first p')), '示例的第 1 件：先做这件和理由（示例里没有过期的事）', first);
  await page.click('.orow.first .go'); await page.waitForTimeout(700);
  ok((await txt(page, '#toast')).includes(`已完成「${first}」`) && (await txt(page, '.orow.first .ot')) !== first, '点「做完了」后换下一件');
  { const dots = await mdots(page), list = await page.$$eval('.orow .ot', a => a.map(e => e.textContent));
    ok(list.length >= 3 && list.every((t, k) => dots[k] && dots[k].t === t), '纵轴按做事顺序：图上从上到下 = 下面的列表', dots.slice(0, 4).map(d => d.t).join(' / '));
    const live = await page.evaluate(() => JSON.parse(localStorage.getItem('paihao.v1')).tasks.filter(t => !t.doneAt && !(t.start > Date.now())).length);
    ok(dots.length === live && !(await page.$('.mclu')), '不合并：每件没做完的事一个点', `${dots.length} 个点 / ${live} 件`); }
  await page.click('.park'); await page.waitForTimeout(450);
  const odds = await page.$$eval('.oit:not(.off)', a => a.length);
  await page.click('.oit:not(.off)'); await page.waitForTimeout(300); await page.click('#o-done'); await page.waitForTimeout(300);
  ok(odds === 3 && (await txt(page, '.park i')) === '2' && await page.$eval('.park i', e => e.classList.contains('bump')), '零碎事展开、做掉一件：圆圈里的数字跟着变，还弹一下');
  // 2c. 「现在」竖线所在的时刻有空：零碎事亮起来；排着事、拖回过去、不在排任务的时段里（半夜）都不亮
  { const keep = page, mk = tasks => ({ v: 3, tasks, events: [], habits: [], odds: [{ id: 'z1', title: '买牙膏', created: 0 }, { id: 'z2', title: '给自行车打气', created: 0 }], dayPins: {}, projects: [], settings: OLD.settings });
    const t = o => Object.assign({ id: 'f1', title: '交房租', mins: 15, total: 15, imp: .9, dueDate: '2026-12-12', dueTime: '18:00', split: true, created: new Date(2026, 11, 11).getTime() }, o);
    let pg = await open('现在有空', { data: mk([t({ pinDate: '2026-12-12', pinTime: '11:00' })]) });
    const lab = await pg.$eval('.park', e => e.getAttribute('aria-label'));
    ok(await pg.$eval('.park', e => e.classList.contains('free')) && /还有 5\d 分钟/.test(lab), '现在空着：零碎事亮起来', lab);
    await pg.click('.park'); await pg.waitForTimeout(450);
    ok(await pg.$eval('.plane', e => e.classList.contains('oddfree')) && (await pg.$$eval('.oit:not(.off)', a => a.length)) === 2, '亮着时展开，每件都带颜色');
    pg = await open('现在没空', { data: mk([t({})]) });
    ok(!(await pg.$eval('.park', e => e.classList.contains('free'))), '现在排着事：零碎事不亮');
    const lit = () => pg.$eval('.park', e => e.classList.contains('free'));
    await pg.focus('.tpill'); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(300);
    ok(await lit() && /12:00 那时空着/.test(await pg.$eval('.park', e => e.getAttribute('aria-label'))), '把「现在」拖到明天中午（没碰到粗段）：亮');
    await pg.keyboard.press('ArrowLeft'); await pg.keyboard.press('ArrowLeft'); await pg.waitForTimeout(300);
    ok(!(await lit()), '拖回昨天（过去没有排程）：不亮');
    await pg.click('.rnow'); await pg.waitForTimeout(700);
    ok(!(await lit()), '回到现在（正排着事）：又不亮');
    pg = await open('半夜', { data: mk([]), time: '2026-12-12T23:40:00+08:00' });
    ok(!(await pg.$eval('.park', e => e.classList.contains('free'))), '不在排任务的时段里（半夜）：不亮');
    page = keep; }
  b = await plane(page);
  await page.mouse.move(b.x + b.w / 2, b.y + b.h / 2); await page.keyboard.down('Control'); for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -60); await page.keyboard.up('Control'); await page.waitForTimeout(200);
  const hadBack = !!(await page.$('.rnow'));
  await page.click('.rnow'); await page.waitForTimeout(500);
  ok(hadBack && !(await page.$('.rnow')), '放大后「回到今天」能复位');
  page = await open('深色', { scheme: 'dark' }); await shot(page, '2-dark', true);
  ok(!!(await page.$('.orow.first')), '深色模式正常显示');

  // 2d. 上下拖点：拖到哪就排在哪（你拖过的，听你的）；拖着时别的行滑开、行距不变；挤得别的事超期就泛波纹、点名；能撤销；横着划还是挪时间
  { const pts = pg => pg.$$eval('.mdot[data-k=task]:not(.gone)', a => a.map(e => { const m = /translate\(([-\d.]+)px,\s*([-\d.]+)px/.exec(e.style.transform), r = e.getBoundingClientRect(); return { id: e.dataset.id, t: e.getAttribute('aria-label').replace(/^第 \d+ 件：/, '').replace(/，[^，]*$/, ''), y: +m[2], x: r.left + r.width / 2, sy: r.top + r.height / 2, lab: e.textContent, sq: e.classList.contains('sq') }; }).sort((p, q) => p.y - q.y));
    const mdrag = async (pg, a, b) => { await pg.mouse.move(a.x, a.sy); await pg.mouse.down(); for (let i = 1; i <= 12; i++) { await pg.mouse.move(a.x, a.sy + (b.sy - a.sy) * i / 12); await pg.waitForTimeout(16); } };
    page = await open('拖点');
    await page.$eval('.plane', e => e.scrollIntoView({ block: 'center' }));
    let d = await pts(page); const src = d[5], dst = d[1];
    await mdrag(page, src, dst); await page.waitForTimeout(300);
    const mid = await pts(page), gp = mid.slice(1).map((q, k) => q.y - mid[k].y);
    ok(mid.findIndex(q => q.t === src.t) === 1 && mid[2].t === dst.t && Math.max(...gp) - Math.min(...gp) < .8 && /→ 第 2 件/.test(mid[1].lab), '拖着点往上：别的行滑开让位，行距不变，名字后写「→ 第 2 件」', mid.slice(0, 3).map(q => q.t).join(' / '));
    await page.mouse.up(); await page.waitForTimeout(900);
    d = await pts(page);
    const list = await page.$$eval('.orow .ot', a => a.map(e => e.textContent)), st1 = (await stored(page)).tasks.find(t => t.title === src.t);
    ok(d[1].t === src.t && list[1] === src.t && st1.before === dst.id && /^排到第 2 件/.test(await txt(page, '#toast')), '松手：就排在第 2 件，下面的列表跟着变，记下「排在哪件前面」', await txt(page, '#toast'));
    await page.click('#toast button'); await page.waitForTimeout(900);
    ok((await pts(page))[5].t === src.t && !(await stored(page)).tasks.find(t => t.title === src.t).before, '撤销：回到原来的位置');
    const cdp = await page.context().newCDPSession(page), T = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 0 }] });
    d = await pts(page); const a0 = d[3], b0 = d[0];
    await T('touchStart', a0.x, a0.sy); for (let i = 1; i <= 10; i++) { await T('touchMove', a0.x, a0.sy + (b0.sy - a0.sy - 4) * i / 10); await page.waitForTimeout(16); } await T('touchEnd'); await page.waitForTimeout(900);
    ok((await pts(page))[0].t === a0.t && /^排到第 1 件/.test(await txt(page, '#toast')), '手指按住点往上拖也行', await txt(page, '#toast'));
    const ax0 = await axis(page), ord = () => page.$$eval('.orow .ot', a => a.map(e => e.textContent).join('/')), o0 = await ord(); d = await pts(page);
    await T('touchStart', d[3].x, d[3].sy); for (let i = 1; i <= 10; i++) { await T('touchMove', d[3].x - 15 * i, d[3].sy); await page.waitForTimeout(16); } await T('touchEnd'); await page.waitForTimeout(500);
    ok((await axis(page)) !== ax0 && (await ord()) === o0, '按在点上横着划：还是挪时间，不改先后');
    // 挤得别人超期：照放，被挤的点泛波纹，提示条和列表点名；截止优先也一样能拖
    const sq = (mode) => ({ v: 3, events: [], habits: [], odds: [], dayPins: {}, projects: [], settings: Object.assign({}, OLD.settings, { mode }), tasks: [
      { id: 'u1', title: '交表格', mins: 45, total: 45, imp: .3, dueDate: '2026-12-12', dueTime: '11:00', split: true, created: 0 },
      { id: 'u2', title: '写报告', mins: 180, total: 180, imp: .8, dueDate: '2026-12-16', dueTime: '', split: true, created: 0 },
      { id: 'u3', title: '整理照片', mins: 60, total: 60, imp: .5, dueDate: '2026-12-15', dueTime: '', split: true, created: 0 }] });
    for (const mode of ['imp', 'due']) {
      const pg = await open('挤超期 ' + mode, { data: sq(mode) });
      await pg.$eval('.plane', e => e.scrollIntoView({ block: 'center' }));
      d = await pts(pg); const w = d.find(q => q.id === 'u2');
      ok(d[0].id === 'u1' && !d.some(q => q.sq), `没拖：赶 11:00 的「交表格」排第 1，没有波纹（${mode === 'imp' ? '重要优先' : '截止优先'}）`, d.map(q => q.t).join(' / '));
      await mdrag(pg, w, d[0]); await pg.mouse.up(); await pg.waitForTimeout(900);
      d = await pts(pg);
      ok(d[0].id === 'u2' && d.find(q => q.id === 'u1').sq && /「交表格」会因此超期/.test(await txt(pg, '#toast')) && /被挤得会超期/.test(await txt(pg, '.orow:not(.first)')) && /你拖到这里/.test(await txt(pg, '.orow.first')), `把「写报告」拖到最前：照放；「交表格」被挤得超期，点泛波纹、提示条和列表都点名（${mode === 'imp' ? '重要优先' : '截止优先'}）`, `${await txt(pg, '#toast')}`);
      if (mode === 'imp') await shot(pg, '2d-squeeze');
    } }

  // 2e. 整页不缩放：在列表上两指张开，页面不放大；在图上两指张开，图照样放大
  { const pg = await open('整页不缩放'), cdp = await pg.context().newCDPSession(pg);
    const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], i) => ({ x, y, id: i })) });
    const pinchAt = async (cx, cy) => { await T('touchStart', [[cx - 30, cy], [cx + 30, cy]]); for (let i = 1; i <= 12; i++) { await T('touchMove', [[cx - 30 - 10 * i, cy], [cx + 30 + 10 * i, cy]]); await pg.waitForTimeout(16); } await T('touchMove', [[cx - 150, cy]]); await T('touchEnd', []); await pg.waitForTimeout(500); };
    await pg.evaluate(() => scrollTo(0, 700)); await pg.waitForTimeout(200);
    await pinchAt(195, 500);
    const sc = await pg.evaluate(() => visualViewport.scale);
    const q = await plane(pg), ax0 = await axis(pg);
    await pinchAt(q.x + q.w * .6, q.y + q.h * .5);
    ok(sc === 1 && (await axis(pg)) !== ax0 && /user-scalable=no/.test(await pg.$eval('meta[name=viewport]', m => m.content)), '整页不能捏合放大，只有态势图能缩放', `页面 ${sc}×`);
    // iPhone 的 Safari 不认 user-scalable=no：两根手指落在页面上（列表、面板里）都要被拦下；一根手指照常（能滚、能点）
    const blocked = await pg.evaluate(() => { const mk = (el, n) => { const r = el.getBoundingClientRect(), ts = [...Array(n)].map((_, i) => new Touch({ identifier: i, target: el, clientX: r.left + 10 + i * 20, clientY: r.top + 10 })); const ev = new TouchEvent('touchstart', { touches: ts, targetTouches: ts, changedTouches: ts, bubbles: true, cancelable: true }); el.dispatchEvent(ev); return ev.defaultPrevented; }; const el = document.querySelector('.orow'); return [mk(el, 2), mk(el, 1)]; });
    ok(blocked[0] && !blocked[1], '两指落在列表上被拦下（iPhone 不会放大），一指照常', JSON.stringify(blocked));
    await pg.click('[data-tab=set]'); await pg.click('[data-export]'); await pg.waitForTimeout(300);
    const fsz = await pg.evaluate(() => [...document.querySelectorAll('#panel input, #panel textarea, #view input')].map(e => parseFloat(getComputedStyle(e).fontSize)));
    ok(fsz.length && fsz.every(v => v >= 16), '输入框的字都不小于 16px（iPhone 点进去不会自动放大）', fsz.join(','));
    const art = fs.readFileSync(path.join(__dirname, 'artifact/paihao.html'), 'utf8');
    ok(/name="viewport"[^>]*user-scalable=no/.test(art) && /e\.touches\.length > 1 && e\.cancelable/.test(art), '试用版也带上不缩放的设置');
    await pg.context().close(); }

  // 存档读不出来：不能被示例盖掉。原样另存、打开就告诉你；以后的版本能读了，而且还没加新东西，就自动换回来
  { const broken = JSON.stringify({ tasks: [{ id: 'mine', title: '我自己的事', dueDate: '2026-12-20', mins: 30 }], settings: { windows: null } });
    const pg = await open('存档读不出来', { raw: { 'paihao.v1': broken } });
    const st = await pg.evaluate(() => ({ cur: localStorage.getItem('paihao.v1'), bad: localStorage.getItem('paihao.v1.bad') }));
    ok(st.bad === broken && /存档读不出来/.test(await txt(pg, '#panel h2')) && (await pg.$eval('#bad-t', e => e.value)) === broken, '存档读不出来：原样另存、不被示例盖掉，打开就提示', st.bad === broken ? '' : String(st.bad).slice(0, 60));
    await pg.click('#bad-ok'); await pg.waitForTimeout(300);
    // 第二次打开（还是读不出来的那份已经另存了）：不再提示，也不会重复另存
    await pg.reload(); await pg.waitForTimeout(400);
    ok(await pg.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith('paihao.v1.bad')).length) === 1 && await pg.$eval('#sheet', e => e.hidden), '再打开不重复提示、不重复另存');
    await pg.context().close(); }
  { const mineData = JSON.parse(JSON.stringify(OLD)); mineData.tasks[0].title = '旧：交周报（另存过的）';
    const pg = await open('另存的存档能读了', { raw: { 'paihao.v1.bad': JSON.stringify(mineData) } });
    await pg.waitForTimeout(500); const st = await stored(pg), info = { titles: st.tasks.map(t => t.title).join('/'), bad: await pg.evaluate(() => localStorage.getItem('paihao.v1.bad')), toast: await txt(pg, '#toast') };
    ok(st.tasks.some(t => t.title === '旧：交周报（另存过的）') && !st.tasks.some(t => t.sample) && await pg.evaluate(() => localStorage.getItem('paihao.v1.bad')) === null && /已经恢复/.test(info.toast), '以后的版本能读了：还没加新东西就自动换回来', JSON.stringify(info));
    await pg.context().close(); }
  { const pg = await open('另存的存档能读了，但已经有新东西', { data: Object.assign(JSON.parse(JSON.stringify(OLD)), { v: 3 }), raw: { 'paihao.v1.bad': JSON.stringify({ tasks: [{ id: 'z', title: '另存的', dueDate: '2026-12-20', mins: 30 }] }) } });
    const st = await stored(pg);
    ok(!st.tasks.some(t => t.title === '另存的') && st.tasks.some(t => t.title === '旧：交周报') && await pg.evaluate(() => localStorage.getItem('paihao.v1.bad')) !== null, '已经有你自己加的东西：不自动换，另存的那份留着');
    await pg.context().close(); }

  // 2f. 三套配色：暖橙 / 干邑 / 墨，设置里一行放下；旧的「蓝图」「宣纸」自动换成干邑（12-15 宣纸删了：和干邑太像）
  for (const dev of [devices['iPhone 13'], devices['Galaxy S8']]) {
    const pg = await open('配色 ' + dev.viewport.width, { tab: 'set', device: dev });
    const btns = await pg.$$eval('[data-palette]', a => a.map(e => { const r = e.getBoundingClientRect(); return [e.textContent, r.top, r.height]; }));
    ok(btns.map(b => b[0]).join('/') === '暖橙/干邑/墨' && new Set(btns.map(b => Math.round(b[1]))).size === 1 && btns.every(b => b[2] < 44), `设置里三套配色放在一行（${dev.viewport.width} 宽）`, btns.map(b => b[0]).join('/'));
    // 12-15：「怎么排普通任务」两个选项左右并排、等宽，高度约等于原来上下两行；备份和数据合成一栏
    const op = await pg.$$eval('.opt button', a => a.map(e => { const r = e.getBoundingClientRect(); return [Math.round(r.top), Math.round(r.width), Math.round(r.height), e.querySelectorAll('.ov em').length]; }));
    ok(op.length === 2 && op[0][0] === op[1][0] && Math.abs(op[0][1] - op[1][1]) <= 1 && op.every(o => o[2] >= 165 && o[3] === 3), `重要优先 / 截止优先左右并排、一样宽一样高，各带一张小图（${dev.viewport.width} 宽）`, JSON.stringify(op));
    const dz = await pg.evaluate(() => { const g = document.querySelector('[data-export]').closest('.grp'), gr = g.getBoundingClientRect(), r = s => document.querySelector(s).getBoundingClientRect(); return { same: g === document.querySelector('[data-clearall]').closest('.grp') && g.querySelector('h3').textContent === '数据', row: Math.round(r('[data-export]').top) === Math.round(r('[data-import]').top), right: gr.right - r('[data-clearall]').right, sample: !!g.querySelector('[data-clearsample]') }; });
    ok(dz.same && dz.row && dz.right > 10 && dz.right < 24 && dz.sample, `备份和清空在同一栏「数据」：导出 / 导入并排，清空全部靠右（${dev.viewport.width} 宽）`, JSON.stringify(dz));
    const bgs = [];
    for (const k of ['cognac', 'ink', 'orange']) { await pg.click(`[data-palette="${k}"]`); await pg.waitForTimeout(150); bgs.push([await pg.evaluate(() => document.documentElement.getAttribute('data-pal') || 'orange'), await pg.evaluate(() => getComputedStyle(document.body).backgroundColor), await pg.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--acc').trim())]); }
    ok(bgs.map(b => b[0]).join('/') === 'cognac/ink/orange' && bgs[0][1] === 'rgb(255, 253, 249)' && bgs[0][2] === '#8f4a1c' && bgs[1][2] === '#15171b' && (await stored(pg)).settings.palette === 'orange', '点哪套就换哪套：干邑是暖白底配棕，墨的主色是黑', bgs.map(b => b.join(' ')).join(' | '));
    await pg.context().close(); }
  for (const old of ['blue', 'paper']) { const pg = await open('配色迁移 ' + old, { data: Object.assign(JSON.parse(JSON.stringify(OLD)), { settings: Object.assign({}, OLD.settings, { palette: old }) }), scheme: 'dark' });
    ok((await stored(pg)).settings.palette === 'cognac' && await pg.evaluate(() => document.documentElement.getAttribute('data-pal')) === 'cognac' && await pg.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--acc').trim()) === '#cf9461', `以前选了「${old === 'blue' ? '蓝图' : '宣纸'}」的：自动换成干邑（深色是焦糖色）`);
    await pg.context().close(); }

  // 2b. 过期的事：第 1 张卡片只有 划掉 / 改截止
  { const over = { v: 3, tasks: [{ id: 'o1', title: '寄回车辆合同', mins: 30, total: 30, imp: .7, dueDate: '2026-12-10', dueTime: '', split: true, created: new Date(2026, 11, 8).getTime() },
      { id: 'o2', title: '整理报价单', mins: 30, total: 30, imp: .5, dueDate: '2026-12-15', dueTime: '', split: true, created: new Date(2026, 11, 11).getTime() }],
      events: [], habits: [], odds: [], dayPins: {}, projects: [], settings: OLD.settings };
    page = await open('过期', { data: over });
    ok((await page.$$eval('.orow.first .acts2 button', a => a.map(e => e.textContent).join('/'))) === '划掉/改截止' && /划掉/.test(await txt(page, '.orow.first p')), '过期的第 1 件：按钮是 划掉 / 改截止');
    await page.click('.orow.first .adj'); await page.waitForTimeout(350);
    ok(/编辑/.test(await txt(page, '.panel h2')), '点「改截止」打开这件事');
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    await page.click('.orow.first .go'); await page.waitForTimeout(700);
    ok((await txt(page, '#toast')).includes('已划掉「寄回车辆合同」') && (await txt(page, '.orow.first .ot')) === '整理报价单', '点「划掉」后换下一件'); }

  // 3. 旧数据迁移
  page = await open('迁移', { data: OLD, tab: 'list' });
  let st = await stored(page);
  const tk = n => st.tasks.find(t => t.title === n) || {};
  ok(st.v === 3 && tk('旧：交周报').imp === .85 && tk('旧：洗车').imp === .25, '旧的 高/中/低 换成 0–1');
  ok(st.projects.length === 0 && st.projectsArchive.length === 1, '项目拆掉，原样存进备份');
  ok(tk('毕业论文·开题报告').mins === 900 && !tk('毕业论文·开题报告').start && new Date(tk('毕业论文·文献综述').start).getDate() === 26, '定了日期的阶段变成任务，开始接上一阶段');
  ok(st.odds.some(o => o.title === '毕业论文·答辩（5/20）') && st.odds.some(o => o.title === '毕业论文·致谢（还没定日期）'), '时间节点和没定日期的阶段进零碎事');
  ok(/项目已经拆成/.test(await txt(page, '#toast')) || (await page.waitForTimeout(500), /项目已经拆成/.test(await txt(page, '#toast'))), '第一次打开提示项目拆开了');
  ok((await txt(page, '#h1')) === '今天', '停在旧清单页的人回到今天');
  ok((await page.$$eval('.tabs button', a => a.map(e => e.textContent.trim()).join(''))) === '今天日历设置', '底部只有 今天 / 日历 / 设置');
  await page.click('.tabs [data-tab=set]'); await page.waitForTimeout(200);
  ok((await page.$$eval('#view .grp h3', a => a.map(e => e.textContent).join(' / '))) === '什么时候排任务 / 怎么排普通任务 / 外观 / 添加到桌面 / 数据', '设置的顺序：添加到桌面在数据上面');
  await page.click('.tabs [data-tab=cal]'); await page.waitForTimeout(200);
  await page.click('[data-cal="2026-12-14"]'); await page.waitForTimeout(200);
  const rows = await page.$$eval('#view .row[data-blk]', a => a.length);
  await page.click('#view .row[data-blk]'); await page.waitForTimeout(300);
  const bh = await txt(page, '.panel h2'); await page.click('#b-edit'); await page.waitForTimeout(300);
  ok(rows > 0 && bh && /编辑/.test(await txt(page, '.panel h2')), '日历：点某天的一项 → 调整 → 编辑', `${rows} 项 · ${bh}`);
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.click('.tabs [data-tab=today]'); await page.waitForTimeout(200);
  { const pb = await page.$eval('.tpill', e => { e.scrollIntoView({ block: 'center' }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
    const ppd = await page.evaluate(() => (document.querySelector('.plane').clientWidth - 36) / 21);
    await page.mouse.move(pb.x, pb.y); await page.mouse.down(); await page.mouse.move(pb.x + ppd * 12, pb.y, { steps: 10 }); await page.mouse.up(); await page.waitForTimeout(400); }
  ok(/12 天后/.test(await txt(page, '.rinfo')), '拖把手看未来', await txt(page, '.rinfo'));
  await page.click('.rnow'); await page.waitForTimeout(500);

  // 4. 开始时间
  await page.click('#fab'); await page.waitForTimeout(300);
  ok((await txt(page, '#f-sv')) === '今天' && (await txt(page, '#f-ev')) === '明天' && (await txt(page, '#f-durl')) === '需要多久', '添加面板：开始默认今天');
  ok((await page.$$eval('.panel [data-kind]', a => a.map(e => e.textContent).join(' '))) === '任务 固定 零碎 每日', '添加的类型顺序');
  await page.click('[data-end=s]'); await page.waitForTimeout(100);
  ok((await page.$$eval('#f-quick button', a => a.map(e => e.textContent).join(' '))) === '一周前 昨天 今天 明天 下周一' && await page.$eval('#f-time', e => e.hidden), '点开始：换成开始的快捷按钮，不选几点');
  await page.click('#f-quick [data-d="2026-12-05"]'); await page.waitForTimeout(100);
  ok((await txt(page, '#f-durl')) === '还需要多久', '开始在以前：改叫「还需要多久」');
  await shot(page, '3-span');
  await page.fill('#f-title', '剪上周的视频'); await page.click('#f-save'); await page.waitForTimeout(400);
  st = await stored(page);
  ok(new Date(tk('剪上周的视频').start).getDate() === 5, '以前开始：开始日期存下来');
  await page.click('#fab'); await page.waitForTimeout(300);
  await page.fill('#f-title', '下周拍新到的车'); await page.$eval('#f-dur', e => { e.value = 11; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('[data-end=s]'); await page.click('#f-quick [data-d="2026-12-14"]');
  ok(/截止早于开始/.test(await txt(page, '#f-th')), '开始晚于截止：马上提醒');
  await page.click('#f-save'); await page.waitForTimeout(200);
  ok(/截止不能早于开始/.test(await txt(page, '#f-err')), '开始晚于截止：保存不了');
  await page.click('[data-end=e]'); await page.fill('#f-date', '2026-12-16'); await page.$eval('#f-date', e => e.dispatchEvent(new Event('input', { bubbles: true })));
  await page.click('#f-save'); await page.waitForTimeout(400);
  st = await stored(page);
  const fut = tk('下周拍新到的车');
  ok(fut.id && (await page.$$eval(`.mdot[data-id="${fut.id}"]:not(.gone)`, a => a.length)) === 0 && !(await page.$$eval('.orow', a => a.map(e => e.textContent).join(''))).includes('下周拍新到的车') && (await page.$$eval('.plane svg text.fl', a => a.map(e => e.textContent).join('|'))).includes('下周拍新到的车'), '以后开始：之前图上没点、今天不排，图上淡淡写着名字');
  await page.click('#fab'); await page.waitForTimeout(300);
  await page.$eval('#f-dur', e => { e.value = 25; e.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.click('#f-quick [data-d="2026-12-12"]');
  ok(/装不下/.test(await txt(page, '#f-th')), '时间不够：添加时就提醒', await txt(page, '#f-th'));
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);
  await page.$eval('.plane', e => e.scrollIntoView({ block: 'center' })); await page.click('[data-omore]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => { let d = [...document.querySelectorAll('.orow')].find(e => e.textContent.includes('下周拍新到的车')); while (d && !d.classList.contains('oday')) d = d.previousElementSibling; return d && /12月14日/.test(d.textContent); }), '展开全部：以后开始的事排在开始那天');
  await shot(page, '4-all', true);
  await page.$eval('.mdot[data-id=a]', e => e.click()); await page.waitForTimeout(350);
  ok((await txt(page, '#f-sv')) === '12月8日', '编辑旧任务：开始显示添加那天');
  await page.keyboard.press('Escape'); await page.waitForTimeout(400);

  // 5. 按小时看
  for (const scheme of ['light', 'dark']) {
    page = await open('按小时看 ' + scheme, { scheme });
    b = await plane(page);
    await page.mouse.dblclick(await todayX(page), b.y + b.h - 12); await page.waitForTimeout(650);
    const ax = await axis(page), bars = await page.$$eval('.plane svg rect.mb', a => a.length), names = await page.$$eval('.plane svg text.bl', a => a.length) + await page.$$eval('.mdot:not(.gone) .mdl', a => a.filter(e => e.textContent).length); // 名字写在粗段旁边，或者这一行的点旁边
    ok(/今天/.test(ax) && /:00/.test(ax) && bars >= 5 && names >= 3, `双击放大到今天（${scheme}）`, `刻度 ${ax.slice(0, 40)} · 粗段 ${bars} · 名字 ${names}`);
    await shot(page, `5-hours-${scheme}`);
    await page.mouse.move(b.x + b.w * .8, b.y + b.h * .5); await page.mouse.down(); await page.mouse.move(b.x + b.w * .1, b.y + b.h * .5, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(400);
    ok(/明天/.test(await axis(page)), `往左划到明天（${scheme}）`);
    await page.mouse.move(b.x + b.w / 2, b.y + b.h / 2); await page.keyboard.down('Control'); for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -80); await page.keyboard.up('Control'); await page.waitForTimeout(200);
    ok(await page.$eval('.plane', e => e.classList.contains('zy')) && !/重要程度/.test(await axis(page)), `再放大：上下也放大（${scheme}）`);
    await page.mouse.dblclick(b.x + b.w * .5, b.y + b.h * .95); await page.waitForTimeout(650);
    ok(!/:00/.test(await axis(page)), `再双击缩回三周（${scheme}）`);
  }
  page = await open('固定安排', { scheme: 'dark', time: '2026-12-12T21:40:00+08:00' });
  b = await plane(page);
  await page.mouse.dblclick(await todayX(page) + 17, b.y + b.h - 12); await page.waitForTimeout(650);
  ok((await page.$$eval('text.evl', a => a.map(e => e.textContent).join('|'))).includes('朋友聚餐'), '按小时看：固定安排灰底上写名字', await page.$$eval('text.evl', a => a.map(e => e.textContent).join('|')));

  // 5b. 事情多的时候：30 件
  { const many = JSON.parse(JSON.stringify(OLD)); many.v = 3; many.projects = []; many.events = []; many.habits = [];
    many.tasks = Array.from({ length: 30 }, (_, k) => ({ id: 'm' + k, title: `第${k + 1}件事`, mins: 60, total: 60, imp: [.85, .55, .25][k % 3], dueDate: `2026-12-${String(13 + Math.floor(k / 2)).padStart(2, '0')}`, dueTime: '', split: true, created: new Date(2026, 11, 11).getTime() }));
    page = await open('事情多', { data: many });
    let d = await mdots(page);
    const gaps = d.slice(1).map((q, k) => q.y - d[k].y);
    ok(d.length === 30 && Math.max(...gaps) - Math.min(...gaps) < .6, '30 件事：总览每件一行、一样高', `${d.length} 个点 · 行距 ${Math.min(...gaps).toFixed(1)}–${Math.max(...gaps).toFixed(1)}`);
    b = await plane(page);
    const nowX = await page.$eval('.tpill', e => { const r = e.getBoundingClientRect(); return r.left + r.width / 2; });
    await page.mouse.move(nowX, b.y + b.h / 2); await page.keyboard.down('Control'); for (let i = 0; i < 12; i++) await page.mouse.wheel(0, -80); await page.keyboard.up('Control'); await page.waitForTimeout(300);
    d = await mdots(page);
    const near = q => q.reduce((a, x) => Math.abs(x.y - x.cy) < Math.abs(a.y - a.cy) ? x : a);
    const g2 = d.slice(1).map((q, k) => q.y - d[k].y), mid = near(d);
    ok(Math.max(...g2) > 2.5 * Math.min(...g2) && mid.fs >= Math.max(...d.map(x => x.fs)) - .01 && mid.fs > Math.min(...d.map(x => x.fs)), '上下放大：正中那行最大，往上往下渐渐变小', `行距 ${Math.min(...g2).toFixed(1)}–${Math.max(...g2).toFixed(1)} · 正中「${mid.t}」字号 ${mid.fs}`);
    await shot(page, '5b-lyric');
    await page.mouse.move(b.x + b.w * .85, b.y + b.h * .6); await page.mouse.down(); await page.mouse.move(b.x + b.w * .85, b.y + b.h * .6 - 100, { steps: 8 }); await page.mouse.up(); await page.waitForTimeout(700);
    d = await mdots(page); const mid2 = near(d);
    ok(mid2.t !== mid.t && Math.abs(mid2.y - mid2.cy) < 1.5, '上下划：在队伍里移动，松手吸到最近一行', `${mid.t} → ${mid2.t}`);
  }

  // 6. 添加到桌面
  const UA = {
    wx: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.50(0x1800322d) NetType/WIFI Language/zh_CN',
    crios: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/131.0.6778.73 Mobile/15E148 Safari/604.1',
    huawei: 'Mozilla/5.0 (Linux; Android 12; NOH-AN00; HMSCore 6.13) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/114.0.5735.196 HuaweiBrowser/15.0.4.312 Mobile Safari/537.36',
    mac: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15'
  };
  const cases = [['iPhone Safari', {}, '三步加到桌面'], ['iPhone 微信', { ua: UA.wx }, '先换到浏览器'], ['iPhone Chrome', { ua: UA.crios }, '加到桌面'],
    ['华为浏览器', { device: devices['Pixel 7'], ua: UA.huawei }, '加到桌面'], ['Mac Safari', { device: { viewport: { width: 1200, height: 800 } }, ua: UA.mac }, '加到程序坞']];
  for (const [name, o, want] of cases) {
    page = await open(name, { ...o, tab: 'set' });
    await page.click('[data-install]'); await page.waitForTimeout(450);
    const h = await txt(page, '.panel h2'), n = await page.$$eval('.isteps li', a => a.length);
    ok(h.includes(want) && n >= 2, `添加到桌面：${name}`, `${h} · ${n} 步`);
    if (name === 'iPhone Safari') await shot(page, '6-install-ios');
  }
  page = await open('安卓 Chrome', { device: devices['Pixel 7'], tab: 'set' });
  await page.evaluate(() => { const e = new Event('beforeinstallprompt'); e.prompt = async () => { window.__prompted = true; }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); }); await page.waitForTimeout(200);
  const label = await txt(page, '[data-install]');
  await page.click('[data-install]'); await page.waitForTimeout(400);
  ok(label === '一键添加到桌面' && await page.evaluate(() => !!window.__prompted) && (await txt(page, '.grp.inst h3')) === '已经加到桌面了', '添加到桌面：安卓 Chrome 直接弹安装框');
  page = await open('已在桌面', { tab: 'set', standalone: true, data: OLD });
  ok(!(await page.$('.grp.inst')), '已经从桌面打开：设置里不显示添加按钮');
  await page.click('.tabs [data-tab=today]'); await page.waitForTimeout(300);
  ok(!(await page.$('.nudge')), '已经从桌面打开：首页也不提示');

  ok(!errors.length, '整个过程没有报错', errors.slice(0, 3).join(' / '));
  await browser.close(); srv.close();
  const bad = res.filter(r => !r[0]);
  console.log(bad.length ? `\n✗ ${bad.length} 项没通过（共 ${res.length} 项）` : `✓ ${res.length} 项全部通过`);
  process.exitCode = bad.length ? 1 : 0;
})().catch(e => { console.error('✗ 检查脚本自己出错了：', e.message); srv.close(); process.exit(1); });
