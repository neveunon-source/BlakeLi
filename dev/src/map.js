/* ---------- 态势图 ----------
   横轴是日历（单位：天，0 = 今天零点），纵轴是重要程度。
   每件事是一条横线：从开始那天画到截止那天，两头不画点。开始在以后的事，到那天之前只画一条淡虚线，没有圆点。
   会跑的点在「现在」这条竖线和横线相交的地方：时间往前走，点就沿着自己的线往右滑；
   滑过截止还没做完，后面拖一段红线。按住「现在」顶上的把手往右拖，看一直不动手会怎样；往左拖回看过去。
   缩放像看照片：双指捏合整体放大缩小，单指左右划在时间上前后移动（带惯性），放大后才能上下移动。
   时间能一直放大到一屏 6 小时；上下最多放大 4 倍，再捏只放大时间。双击空白处：放大到那一天（按小时看），再双击缩回去。
   放大到按小时看时，线上会长出粗的一段：那是排好去做这件事的时间；灰底是不排事的时间（休息、固定安排）。
   线的粗细按屏幕像素画，不会跟着放大变粗。
   颜色看「还能拖几天」：从截止往前倒着数真正空着的时间，攒够要做的量的那天就是最晚开工日。 */
const MM = { l: 24, r: 12, t: 34, b: 30 };
const RC = { ok: 'var(--ok)', warn: 'var(--mid)', bad: 'var(--hi)' };
const riskOf = (over, sl) => over || sl < 0 ? 'bad' : sl < 1 ? 'warn' : 'ok';
const BASE = 21, KMIN = .25, KMAX = 84, KY = 4, PAST = 60; // KMAX：一屏最少 6 小时；KY：上下最多放大 4 倍
let PAL = [[22, 163, 74], [233, 161, 0], [229, 55, 44]];
const hexRgb = h => { h = String(h).trim().replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return isNaN(n) ? null : [n >> 16 & 255, n >> 8 & 255, n & 255]; };
function readPal() { const cs = getComputedStyle(document.documentElement); PAL = ['--ok', '--mid', '--hi'].map((v, i) => hexRgb(cs.getPropertyValue(v)) || PAL[i]); }
/* u：0 = 一点不急（绿），1 = 到截止了（红）；中间是黄 */
function ucol(u) { u = Math.max(0, Math.min(1, u)); const [a, b, t] = u < .5 ? [PAL[0], PAL[1], u * 2] : [PAL[1], PAL[2], (u - .5) * 2]; return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * t)).join(',')})`; }
/* 有多急：沿着这条线走了多远（越接近截止越急），和「还能拖几天」（工作量大、空闲少也算急），取更急的那个 */
const urg = (C, s, e, sl, over) => over ? 1 : Math.max(e > s ? (C - s) / (e - s) : 1, sl == null ? 0 : sl >= 3 ? 0 : sl <= 0 ? 1 : 1 - sl / 3); // 工作量这一项只在最后 3 天起作用
const mapEl = document.createElement('div');
mapEl.className = 'pl';
mapEl.innerHTML = '<div class="plane"><svg aria-hidden="true"></svg><span class="ghost" hidden></span>'
  + '<div class="tcur"><i></i><button type="button" class="tpill" aria-label="拖动看过去和未来"></button></div>'
  + '<button class="park" type="button"><i>0</i><span>零碎事</span></button><button class="mreset" type="button" hidden>回到今天</button></div>'
  + '<div class="rinfo"></div>';
const plane = $('.plane', mapEl), msvg = $('svg', mapEl), park = $('.park', mapEl), mreset = $('.mreset', mapEl), ghost = $('.ghost', mapEl);
const tcur = $('.tcur', mapEl), tpill = $('.tpill', mapEl), rinfo = $('.rinfo', mapEl);
let view = null, oddOpen = false, mtw = 0, inert = 0, PW = 0, PH = 0, C = null, follow = true, XMIN = -30, XMAX = 45;
let fcache = {}, freeCache = {}, slotDay = {}, blk = {};
const dotEls = {}, oddEls = {};
const NX = () => (P.now - sod(P.now)) / 864e5;           // 现在在今天里的位置（0–1）
const xOf = ms => (ms - sod(P.now)) / 864e5;             // 时刻 → 横轴上的天数
const xs = () => BASE / view.k, ys = () => 1 / view.ky;
const mX = t => MM.l + (t - view.x0) / xs() * PW;
const mY = i => MM.t + (view.y0 + ys() - i) / ys() * PH;
const invX = px => view.x0 + (px - MM.l) / PW * xs();
const invY = py => view.y0 + ys() - (py - MM.t) / PH * ys();
const dayOf = ms => dayDiff(ms, P.now);
const dStart = k => addDays(sod(P.now), k);
const trunc = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
// 第 d 天看到的样子：过去 = 那天结束时；今天 = 此刻；未来 = 那天早上（一直没动手）
/* 一件事从哪天开始：自己选了开始日期就用它（可以在以前，也可以在以后），没选就是添加的那一刻 */
function tStart(t) { return t.start || t.created || P.now; }
const Tof = d => d < 0 ? dStart(d + 1) - 1 : d === 0 ? P.now : dStart(d);

/* 过去某天的空闲时间：按可用时段扣掉固定安排和固定时间的每日计划 */
function pastFree(k) {
  if (freeCache[k]) return freeCache[k];
  const day = new Date(dStart(k));
  const wins = S.merge(S.windowsFor(day, Object.assign({}, state.settings, { overrides: {} })).map(w => [S.at(day, S.hm(w.s)), S.at(day, S.hm(w.e))]));
  const busy = S.eventsOn(day, state.events).map(x => [x.s, x.e]);
  state.habits.forEach(h => { if (h.kind === 'fixed' && h.time && S.habitActive(h, day)) { const s = S.at(day, S.hm(h.time)); busy.push([s, s + h.mins * 6e4]); } });
  return freeCache[k] = S.subtract(wins, busy);
}
/* 第 k 天里、在 [lo, hi] 之间真正空着的时间：现在以后用排程算出的空闲（已扣掉项目份额、每日计划），之前用上面的估算 */
function freeIn(k, lo, hi) {
  lo = Math.max(lo, dStart(k)); hi = Math.min(hi, dStart(k + 1));
  if (hi <= lo) return 0;
  let f = 0;
  if (lo < P.now) for (const [s, e] of pastFree(k)) f += Math.max(0, Math.min(e, hi, P.now) - Math.max(s, lo));
  if (hi > P.now) for (const [s, e] of slotDay[k] || []) f += Math.max(0, Math.min(e, hi) - Math.max(s, lo, P.now));
  return f;
}
/* 还能拖几天：从截止往前倒着攒空闲时间，攒够 need 的那天就是最晚开工日；攒不够就是负数（差几天的量） */
function slackDays(T, due, need) {
  const t0 = (T - dStart(0)) / 864e5;
  let acc = 0, days = 0;
  for (let k = dayOf(due); k >= dayOf(T); k--) {
    const f = freeIn(k, T, due);
    if (f > 0) days++;
    if (acc + f >= need) return k + (f - (need - acc)) / Math.max(f, 1) * Math.min(1, f / 864e5 * 24 / 15) - t0;
    acc += f;
  }
  const perDay = days ? acc / days : 0;
  return perDay > 0 ? -(need - acc) / perDay : -3;
}
const lerp = (a, b, k) => a + (b - a) * Math.max(0, Math.min(1, k));
function frameAt(d) {
  if (fcache[d]) return fcache[d];
  const T = Tof(d), out = {}, live = [];
  for (const t of state.tasks) {
    const c = tStart(t), due = S.dueMs(t.dueDate, t.dueTime), total = t.total || t.lastMins || t.mins || 30;
    if (c > T) continue;
    if (t.doneAt && t.doneAt <= T) {
      if (T - t.doneAt < 3 * 864e5) out['task' + t.id] = { k: 'task', id: t.id, title: t.title, imp: t.imp, fin: true, late: t.doneAt > due, doneAt: t.doneAt };
      continue;
    }
    let rem;
    if (T >= P.now) rem = t.mins;
    else if (t.doneAt) rem = lerp(total, t.lastMins || 0, (T - c) / Math.max(1, t.doneAt - c));
    else rem = lerp(total, t.mins, (T - c) / Math.max(1, P.now - c));
    live.push({ t, due, rem: Math.max(1, rem) });
  }
  for (const o of live) {
    const over = o.due < T, need = live.filter(q => q.due <= o.due).reduce((a, q) => a + q.rem, 0) * 6e4;
    const sl = over ? -9 : slackDays(T, o.due, need);
    out['task' + o.t.id] = { k: 'task', id: o.t.id, title: o.t.title, imp: o.t.imp, rem: o.rem, due: o.due, over, sl, risk: riskOf(over, sl) };
  }
  for (const p of state.projects) {
    if ((p.created || 0) > T) continue;
    const st = p.stages.filter(s => s.dueDate && +s.hours > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const remAt = s => { let r = stageRemain(s); if (T < P.now) for (const k in s.log || {}) if (keyMs(k) > T) r += s.log[k]; return Math.min(Math.round(+s.hours * 60), r); };
    const cur = st.find(s => !(s.doneAt && s.doneAt <= T) && remAt(s) > 0);
    if (!cur) continue;
    const due = S.dueMs(cur.dueDate), rem = remAt(cur), over = due < T, sl = over ? -9 : slackDays(T, due, rem * 6e4);
    out['stage' + cur.id] = { k: 'stage', id: cur.id, pid: p.id, title: `${short(p.title)}·${cur.title}`, imp: p.imp == null ? .8 : p.imp, rem, due, over, sl, risk: riskOf(over, sl) };
  }
  return fcache[d] = out;
}

/* 看第几天的状态：现在以前用当天结束时的记录，今天用此刻，以后用那天早上（一直不动手） */
const frameFor = c => c >= NX() && c < 1 ? frameAt(0) : frameAt(Math.floor(c) === 0 ? 0 : Math.floor(c));

/* 视图：k 是放大倍数（1 = 看 21 天、全部重要程度），像看照片一样整体缩放 */
function defView() { return mClamp({ k: 1, ky: 1, x0: NX() - 6.5, y0: 0 }); } // 现在落在左边三分之一处：左边放名字，右边看还剩多少天
function mClamp(v) {
  v.k = Math.min(KMAX, Math.max(KMIN, v.k)); v.ky = Math.min(KY, Math.max(1, v.ky || 1));
  const w = BASE / v.k, h = 1 / v.ky;
  v.x0 = Math.max(XMIN, Math.min(XMAX - w, v.x0));
  v.y0 = Math.max(0, Math.min(1 - h, v.y0));
  return v;
}
const atHome = () => follow && Math.abs(view.k - 1) < .01 && Math.abs(view.ky - 1) < .01 && Math.abs(view.x0 - defView().x0) < .5 && view.y0 < .005;
function mAnimate(v1, c1) {
  cancelAnimationFrame(mtw); cancelAnimationFrame(inert);
  const v0 = Object.assign({}, view), c0 = C, t0 = performance.now();
  if (reduced()) { view = v1; if (c1 != null) C = c1; return mDraw(); }
  plane.classList.add('live');
  const step = t => {
    const q = Math.min(1, (t - t0) / 320), e = 1 - (1 - q) ** 3;
    view = { k: v0.k + (v1.k - v0.k) * e, ky: v0.ky + (v1.ky - v0.ky) * e, x0: v0.x0 + (v1.x0 - v0.x0) * e, y0: v0.y0 + (v1.y0 - v0.y0) * e };
    if (c1 != null) C = c0 + (c1 - c0) * e;
    mDraw();
    if (q < 1) mtw = requestAnimationFrame(step); else { view = v1; if (c1 != null) C = c1; mDraw(); plane.classList.remove('live'); }
  };
  mtw = requestAnimationFrame(step);
}

/* 每次重新排程后调用：清掉旧的计算结果，按新的空闲时间重建 */
function prepMap() {
  fcache = {}; freeCache = {}; slotDay = {}; blk = {};
  for (const b of P.blocks || []) if (b.kind === 'task' || b.kind === 'stage') (blk[b.kind + b.id] = blk[b.kind + b.id] || []).push([b.s, b.e]); // 排好去做的时段
  for (const [s0, e0] of P.slots || []) for (let s = s0; s < e0;) { const k = dayOf(s), e = Math.min(e0, dStart(k + 1)); (slotDay[k] = slotDay[k] || []).push([s, e]); s = e; }
  readPal();
}
/* 现在这一刻某件事有多急（0 绿 … 1 红），首页的顺序列表和图上用同一套算法 */
function uNow(kind, id) {
  const fr = frameAt(0), nx = NX();
  if (kind === 'task') {
    const t = byId[id]; if (!t) return 0;
    const s = xOf(tStart(t)), e = xOf(S.dueMs(t.dueDate, t.dueTime)), it = fr['task' + id];
    return urg(nx, Math.min(s, e), e, it ? it.sl : null, nx > e);
  }
  const x = sById[id]; if (!x) return 0;
  const st = x.p.stages.filter(q => q.dueDate && +q.hours > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate)), i = st.findIndex(q => q.id === id);
  const s = i > 0 ? xOf(S.dueMs(st[i - 1].dueDate)) : xOf(x.p.created || P.now), e = xOf(S.dueMs(x.s.dueDate)), it = fr['stage' + id];
  return urg(nx, s, e, it ? it.sl : null, nx > e);
}
function drawMap() {
  if (!plane.isConnected) return;
  prepMap();
  let lo = -30, hi = 45; // 能划到的范围：最早一件事开始前一周 … 最晚截止后一个半月
  state.tasks.forEach(t => { if (!t.doneAt || t.doneAt > P.now - PAST * 864e5) { lo = Math.min(lo, xOf(tStart(t)) - 7); hi = Math.max(hi, xOf(S.dueMs(t.dueDate, t.dueTime)) + 45); } });
  state.projects.forEach(p => { lo = Math.min(lo, xOf(p.created || P.now) - 7); p.stages.forEach(s => { if (s.dueDate) hi = Math.max(hi, xOf(keyMs(s.dueDate)) + 45); }); });
  XMIN = Math.max(lo, -PAST); XMAX = Math.min(hi, 400);
  if (follow || C == null) C = NX();
  view = view ? mClamp(view) : defView();
  mDraw();
}
/* 每件事的横线：开始 → 截止；做完的到完成那一刻为止 */
function mLines() {
  const out = [], back = P.now - PAST * 864e5;
  for (const t of state.tasks) {
    if (t.doneAt && t.doneAt < back) continue;
    const s = xOf(tStart(t)), e = xOf(S.dueMs(t.dueDate, t.dueTime));
    out.push({ k: 'task', id: t.id, title: t.title, imp: t.imp, s: Math.min(s, e), e, dn: t.doneAt ? xOf(t.doneAt) : null, rem: t.mins });
  }
  for (const p of state.projects) {
    const st = p.stages.filter(s => s.dueDate && +s.hours > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    if (!st.length) continue;
    const last = st[st.length - 1], allDone = st.every(s => s.doneAt || stageRemain(s) === 0);
    const dn = allDone ? Math.max(...st.map(s => s.doneAt || 0)) : 0;
    out.push({ k: 'proj', id: p.id, pid: p.id, title: p.title, imp: p.imp == null ? .8 : p.imp, s: xOf(p.created || P.now), e: xOf(S.dueMs(last.dueDate)), dn: dn ? xOf(dn) : null, stages: st });
  }
  return out;
}
/* 不排事的时间：可用时段以外 + 固定安排 + 固定时间的每日计划，画成灰底；固定安排的名字收进 labs，写在图顶上 */
function offTime(hf, cx, labs) {
  let o = '';
  for (let k = Math.floor(view.x0); k <= view.x0 + xs(); k++) {
    const day = new Date(dStart(k)), a0 = dStart(k), a1 = dStart(k + 1);
    const wins = S.merge(S.windowsFor(day, state.settings).map(w => [S.at(day, S.hm(w.s)), S.at(day, S.hm(w.e))]));
    const busy = S.eventsOn(day, state.events).map(x => ({ s: x.s, e: x.e, t: x.ev.title }));
    state.habits.forEach(h => { if (h.kind === 'fixed' && h.time && S.habitActive(h, day)) { const a = S.at(day, S.hm(h.time)); busy.push({ s: a, e: a + h.mins * 6e4, t: h.title }); } });
    const band = (a, b, op) => { const p = cx(mX(xOf(a))), q = cx(mX(xOf(b))); return q - p > .5 ? `<rect x="${p.toFixed(1)}" y="${MM.t}" width="${(q - p).toFixed(1)}" height="${PH}" fill="var(--mut)" fill-opacity="${(op * hf).toFixed(3)}"/>` : ''; };
    for (const [a, b] of S.subtract([[a0, a1]], wins)) o += band(a, b, .07);
    for (const b of busy) {
      o += band(b.s, b.e, .12);
      const p = cx(mX(xOf(b.s))), q = cx(mX(xOf(b.e)));
      if (q - p >= 6 && hf > .5) labs.push({ x: (p + q) / 2, t: trunc(b.t, 5) });
    }
  }
  return o;
}
/* 按小时看时的刻度：每 1/2/3/6/12 小时一条线；每天的名字（今天/明天/12/15）贴在那天露出来的那段中间，小时数字给它让位 */
function hourAxis(ppd, d0, H, x0, x1, grid) {
  const hs = [1, 2, 3, 6, 12].find(n => n * ppd / 24 >= 42) || 12, k0 = Math.floor(view.x0), k1 = Math.floor(view.x0 + xs());
  let ax = ''; const dl = [];
  for (let k = k0; k <= k1; k++) {
    const a = Math.max(x0, mX(k)), b = Math.min(x1, mX(k + 1)), xm = mX(k);
    if (xm > x0 && xm < x1) grid(`<line x1="${xm.toFixed(1)}" y1="${MM.t}" x2="${xm.toFixed(1)}" y2="${MM.t + PH}" stroke="var(--line2)" stroke-width="1.5"/>`);
    if (b - a < 34) continue;
    const xc = Math.min(Math.max(mX(k + .5), a + 22), b - 22), d = new Date(addDays(d0, k));
    dl.push(xc);
    ax += `<text x="${xc.toFixed(1)}" y="${H - 9}" text-anchor="middle" style="fill:${k === 0 ? 'var(--acc)' : 'var(--ink)'};font-weight:700">${k === 0 ? '今天' : k === 1 ? '明天' : k === -1 ? '昨天' : `${d.getMonth() + 1}/${d.getDate()}`}</text>`;
  }
  for (let k = k0; k <= k1; k++) for (let h = hs; h < 24; h += hs) {
    const x = mX(k + h / 24); if (x <= x0 || x >= x1) continue;
    grid(`<line x1="${x.toFixed(1)}" y1="${MM.t}" x2="${x.toFixed(1)}" y2="${MM.t + PH}" stroke="var(--line2)" stroke-opacity=".55"/>`);
    if (x - 18 >= x0 && x + 18 <= x1 && !dl.some(q => Math.abs(q - x) < 44)) ax += `<text x="${x.toFixed(1)}" y="${H - 9}" text-anchor="middle">${h}:00</text>`;
  }
  return ax;
}
/* 按小时看时，给粗的那段写上名字：写在同一行、粗段的右边（右边没地方就左边），一件事只写一次；
   会压到点、点的名字、别的粗段或别的名字，就不写 */
let labBoxes = [];
function barLabels(bars) {
  const boxes = labBoxes.concat(bars.map(b => [b.p, b.y - 4, b.q - b.p, 8])), done = new Set(); let o = '';
  const hit = r => r[0] < MM.l || r[0] + r[2] > MM.l + PW || boxes.some(q => r[0] < q[0] + q[2] && r[0] + r[2] > q[0] && r[1] < q[1] + q[3] && r[1] + r[3] > q[1]);
  for (const b of bars.slice().sort((u, v) => u.p - v.p)) {
    if (done.has(b.k)) continue;
    const txt = trunc(b.t, 6), w = [...txt].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 11.5 : 6.5), 0) + 2;
    const r = [[b.q + 4, b.y - 6, w, 12], [b.p - 4 - w, b.y - 6, w, 12]].find(c => !hit(c));
    if (!r) continue;
    boxes.push(r); done.add(b.k);
    o += `<text class="bl" x="${(r[0] + 1).toFixed(1)}" y="${(b.y + 4).toFixed(1)}">${esc(txt)}</text>`;
  }
  return o;
}
function mDraw() {
  const W = plane.clientWidth, H = plane.clientHeight; PW = W - MM.l - MM.r; PH = H - MM.t - MM.b;
  if (PW < 60 || PH < 60) return;
  plane.classList.toggle('zy', ys() < .999);
  const x0 = MM.l, x1 = MM.l + PW, y0 = MM.t, y1 = MM.t + PH, ppd = PW / xs(), d0 = sod(P.now);
  readPal();
  const cx = x => Math.min(x1, Math.max(x0, x)), fr = frameFor(C), nx = NX();
  let s = '';
  const tA = cx(mX(0)), tB = cx(mX(1));
  if (tB > tA) s += `<rect x="${tA}" y="${y0}" width="${tB - tA}" height="${PH}" fill="var(--acc)" fill-opacity=".06"/>`;
  /* 刻度随缩放切换：按月 → 每两周 → 每周 → 隔几天 → 每天 → 每几个小时；离「今天」太近的让位 */
  const HM = ppd >= 92, step = HM ? 0 : [1, 2, 3, 7, 14].find(n => n * ppd >= 42) || 0, xt = mX(.5);
  const bf = Math.max(0, Math.min(1, (ppd - 50) / 50)), hf = Math.max(0, Math.min(1, (ppd - 80) / 60)); // 放大时慢慢显出：做事时段、不排事的时间
  let ax = '';
  const evl = [];
  if (hf > 0) s += offTime(hf, cx, evl);
  if (HM) ax += hourAxis(ppd, d0, H, x0, x1, g => { s += g; });
  else for (let k = Math.floor(view.x0); k <= view.x0 + xs() + 1; k++) {
    const x = mX(k), d = new Date(addDays(d0, k)), mStart = d.getDate() === 1;
    if ((ppd >= 14 || (step ? k % step === 0 : mStart)) && x > x0 && x < x1) s += `<line x1="${x}" y1="${y0}" x2="${x}" y2="${y1}" stroke="var(--line2)" stroke-opacity=".55"/>`;
    if (k === 0) continue;
    const lab = (xx, t, a) => Math.abs(xx - xt) < 40 ? '' : `<text x="${xx}" y="${H - 9}" text-anchor="${a}">${t}</text>`;
    if (step && k % step === 0) { const xc = step === 1 ? mX(k + .5) : x, wl = step === 1 ? 20 : 0, wr = step === 1 ? 20 : 42; if (xc - wl >= x0 && xc + wr <= W - MM.r) ax += lab(xc, `${d.getMonth() + 1}/${d.getDate()}`, step === 1 ? 'middle' : 'start'); }
    else if (!step && mStart && x >= x0 && x + 30 <= W - MM.r) ax += lab(x + 3, `${d.getMonth() + 1}月`, 'start');
  }
  if (!HM && xt - 16 >= x0 && xt + 16 <= W - MM.r) ax += `<text x="${xt}" y="${H - 9}" text-anchor="middle" style="fill:var(--acc);font-weight:700">今天</text>`;
  ax += `<text transform="translate(14 ${(y0 + y1) / 2}) rotate(-90)" text-anchor="middle">越往上越重要 →</text>`;
  { const used = [[mX(C) - 46, mX(C) + 46]]; // 固定安排的名字写在灰底正上方，让开把手、「重要程度」和彼此
    if (ys() < .999) used.push(mX(C) < W / 2 ? [x1 - 115, x1] : [x0, x0 + 115]);
    for (const e of evl) { const w = [...e.t].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 11.5 : 6.5), 0), a = Math.max(x0, e.x - w / 2), b = a + w;
      if (b > x1 || used.some(([u, v]) => a < v + 4 && b > u - 4)) continue;
      used.push([a, b]); ax += `<text class="evl" x="${a.toFixed(1)}" y="${y0 - 8}">${esc(e.t)}</text>`; } }
  if (ys() < .999) { const rt = mX(C) < W / 2; ax += `<text x="${rt ? x1 - 4 : x0 + 4}" y="${y0 - 10}" text-anchor="${rt ? 'end' : 'start'}">重要程度 ${Math.round(view.y0 * 100)}–${Math.round((view.y0 + ys()) * 100)}%</text>`; } // 放在把手的另一边
  const seg = (a, b, y, c, o, w, dash) => { const p = cx(mX(a)), q = cx(mX(b)); return q - p > .5 ? `<line x1="${p}" y1="${y}" x2="${q}" y2="${y}" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"${dash ? ' stroke-dasharray="3 5"' : ''}/>` : ''; };
  const tick = (x, y, c) => x >= x0 - 4 && x <= x1 + 4 ? `<text x="${x - 5}" y="${y + 5}" style="fill:${c};font-weight:800">✓</text>` : '';
  const pts = [], lines = mLines(), bars = [], atNow = Math.abs(C - nx) < .02;
  for (const L of lines) {
    const y = mY(L.imp);
    if (y < y0 - 2 || y > y1 + 2) continue;
    const key = L.k === 'proj' ? (() => { const it = Object.values(fr).find(q => q.k === 'stage' && q.pid === L.pid); return it ? 'stage' + it.id : ''; })() : 'task' + L.id;
    const it = key && fr[key];
    let ss = L.s, ee = L.e; // 项目按当前阶段那一段算
    if (L.k === 'proj' && it) { const i = L.stages.findIndex(q => q.id === it.id); ss = i > 0 ? xOf(S.dueMs(L.stages[i - 1].dueDate)) : L.s; ee = xOf(S.dueMs(L.stages[i].dueDate)); }
    const u = urg(C, ss, ee, it ? it.sl : null, C > (L.k === 'proj' && it ? ee : L.e)), c = ucol(u);
    if (L.dn != null && L.dn <= C) { const lc = L.dn > L.e ? 'var(--hi)' : 'var(--ok)'; s += seg(L.s, L.dn, y, lc, .3, 3) + tick(mX(L.dn), y, lc); continue; }
    let bs = ''; // 粗的一段 = 排好去做的时间；不是现在时（拖着看过去未来）淡一点
    if (bf > 0) for (const [a, b] of blk[L.k === 'proj' ? (it ? 'stage' + it.id : '') : 'task' + L.id] || []) {
      const p = cx(mX(xOf(a))), q = cx(mX(xOf(b)));
      if (q - p < 1) continue;
      bs += `<rect class="mb" x="${p.toFixed(1)}" y="${(y - 4).toFixed(1)}" width="${(q - p).toFixed(1)}" height="8" rx="${Math.min(2.5, (q - p) / 2).toFixed(1)}" fill="${L.s > C ? 'var(--mut)' : c}" fill-opacity="${(.85 * bf * (atNow ? 1 : .4)).toFixed(2)}"/>`;
      bars.push({ p, q, y, t: L.title, k: L.k + L.id });
    }
    if (L.s > C) { s += seg(L.s, L.e, y, 'var(--mut)', .4, 2, true) + bs; continue; }
    s += seg(L.s, Math.min(C, L.e), y, c, .45, 3);
    if (C < L.e) s += seg(C, L.e, y, c, .75, 2, true);
    else s += seg(L.e, C, y, 'var(--hi)', .9, 4);
    s += bs;
    if (L.k === 'proj') for (const st of L.stages) { const sx = mX(xOf(S.dueMs(st.dueDate))); if (sx > x0 && sx < x1 && xOf(S.dueMs(st.dueDate)) < L.e) s += `<line x1="${sx}" y1="${y - 4}" x2="${sx}" y2="${y + 4}" stroke="var(--mut)" stroke-opacity=".6"/>`; }
    if (L.k === 'proj' && !it) continue; // 项目这会儿没有进行中的阶段
    pts.push({ key: key || 'proj' + L.id, k: L.k === 'proj' ? 'stage' : 'task', id: it ? it.id : L.id, title: it ? it.title : L.title, imp: L.imp, rem: it ? it.rem : (L.rem || 60), risk: u >= .999 ? 'bad' : u >= .5 ? 'warn' : 'ok', over: C > L.e, u, color: c });
  }
  const xn = mX(nx);
  if (Math.abs(C - nx) > .02 && xn > x0 && xn < x1) s += `<line x1="${xn}" y1="${y0}" x2="${xn}" y2="${y1}" stroke="var(--acc)" stroke-opacity=".45" stroke-dasharray="2 4"/>`;
  msvg.innerHTML = `<defs><clipPath id="mclip"><rect x="${x0}" y="${y0 - 4}" width="${PW}" height="${PH + 8}"/></clipPath></defs><g clip-path="url(#mclip)">${s}</g>${ax}`;
  placeCursor();
  placeDots(pts);
  if (ppd >= 150 && bars.length) msvg.insertAdjacentHTML('beforeend', barLabels(bars)); // 点和点的名字放好以后再写，避开它们
  renderInfo(pts);
}
/* 「现在」竖线和把手；拖出视野时把手贴在边上 */
function placeCursor() {
  const x = mX(C), W = plane.clientWidth, inView = x >= MM.l - 1 && x <= MM.l + PW + 1;
  tcur.style.transform = `translateX(${Math.min(W - 30, Math.max(30, x))}px)`;
  tcur.classList.toggle('out', !inView);
  const d = Math.floor(C), dt = new Date(dStart(d)), now = Math.abs(C - NX()) < .02, hrs = PW / xs() >= 92;
  const tm = hrs ? ' ' + hhmm(dStart(0) + Math.round(C * 288) / 288 * 864e5) : ''; // 按小时看时带上几点（5 分钟一格）
  tpill.textContent = now ? '现在' : `${inView ? '' : x < MM.l ? '← ' : ''}${d === 0 ? (hrs ? '' : '今天') : d === 1 ? '明天' : d === -1 ? '昨天' : `${dt.getMonth() + 1}/${dt.getDate()}`}${tm}${inView ? '' : x > MM.l ? ' →' : ''}`.trim();
  tpill.classList.toggle('now', now);
}
/* 标签：先试右边、再左边、再上面；和已放好的标签或别的点重叠就不放（红的、黄的、下一件一定要有名字） */
function placeLabels(items, pos, nxKey) {
  const W = plane.clientWidth, H = plane.clientHeight, boxes = [], dots = [];
  for (const it of items) { const q = pos[it.key]; if (q.vis) dots.push([q.x - q.s / 2, q.y - q.s / 2, q.s, q.s, it.key]); }
  const hit = (r, self) => r[0] < MM.l - 2 || r[0] + r[2] > W - 2 || r[1] < 2 || r[1] + r[3] > H - 26
    || boxes.some(b => r[0] < b[0] + b[2] && r[0] + r[2] > b[0] && r[1] < b[1] + b[3] && r[1] + r[3] > b[1])
    || dots.some(b => b[4] !== self && r[0] < b[0] + b[2] && r[0] + r[2] > b[0] && r[1] < b[1] + b[3] && r[1] + r[3] > b[1]);
  const rank = it => (it.key === nxKey ? 0 : it.over ? 1 : it.risk === 'bad' ? 2 : it.risk === 'warn' ? 3 : 5) - it.imp / 2;
  const out = {};
  for (const it of items.slice().sort((a, b) => rank(a) - rank(b))) {
    const q = pos[it.key];
    if (!q.vis) continue;
    const txt = trunc(it.title, 9), w = [...txt].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 13 : 7.5), 0) + 2, r = q.s / 2;
    const cand = { r: [q.x + r + 6, q.y - 8, w, 16], l: [q.x - r - 6 - w, q.y - 8, w, 16], u: [q.x - r, q.y - r - 18, w, 16] };
    const order = q.x - r - 6 - w >= MM.l ? ['l', 'r', 'u'] : ['r', 'l', 'u']; // 名字尽量放在左边（过去那一侧），别挡住右边还剩的日子
    const inside = c => c[0] >= MM.l - 2 && c[0] + c[2] <= W - 2 && c[1] >= 2;
    const side = order.find(k => !hit(cand[k], it.key)) || (rank(it) < 4 ? order.find(k => inside(cand[k])) : null);
    if (!side) continue;
    boxes.push(cand[side]); out[it.key] = { side, txt };
  }
  labBoxes = boxes.concat(dots.map(d => d.slice(0, 4)));
  return out;
}
let openCl = '';
const cluEls = {};
function placeDots(items) {
  const nx = Math.abs(C - NX()) < .02 && P.next, nxKey = nx && (nx.b.kind === 'task' || nx.b.kind === 'stage') ? nx.b.kind + nx.b.id : '';
  const pos = {}, x = mX(C), inX = x >= MM.l - 1 && x <= MM.l + PW + 1;
  const maxW = Math.max(60, ...items.map(it => it.rem || 0));
  for (const it of items) pos[it.key] = { x, y: mY(it.imp), s: Math.round(12 + 12 * Math.sqrt(Math.max(0, it.rem || 0) / maxW)), vis: inX && it.imp >= view.y0 - .01 && it.imp <= view.y0 + ys() + .01 };
  /* 从上往下扫：和上一个点挨得太近（会叠在一起）就并进同一堆 */
  const groups = [];
  for (const it of items.filter(q => pos[q.key].vis).sort((a, b) => pos[a.key].y - pos[b.key].y)) {
    const q = pos[it.key], g = groups[groups.length - 1];
    if (g && q.y - g.y < (q.s + g.s) / 2 + 2) { g.m.push(it); g.y = q.y; g.s = q.s; } else groups.push({ m: [it], y: q.y, s: q.s });
  }
  const shown = [], clus = [];
  for (const g of groups) {
    if (g.m.length === 1) { shown.push(g.m[0]); continue; }
    const top = g.m.slice().sort((a, b) => b.imp - a.imp)[0], key = 'clu' + top.key; // 一堆的颜色和位置跟最重要的那件
    pos[key] = { x, y: pos[top.key].y, s: Math.max(26, ...g.m.map(m => pos[m.key].s + 4)), vis: true };
    const c = { key, k: 'clu', title: `${trunc(top.title, 5)}等${g.m.length}件`, imp: top.imp, color: top.color, risk: top.risk, over: g.m.some(m => m.over), m: g.m.slice().sort((a, b) => b.imp - a.imp), nx: g.m.some(m => m.key === nxKey) };
    shown.push(c); clus.push(c);
  }
  const open = clus.find(c => c.key === openCl);
  if (!open) openCl = '';
  if (open) { // 点开的那一堆：成员在右边排成一列，各自带名字，可以点开、可以竖着拖
    const n = open.m.length, gap = 30, cy = pos[open.key].y, top = MM.t + 12, bot = MM.t + PH - 12;
    let y0 = Math.min(Math.max(cy - (n - 1) * gap / 2, top), Math.max(top, bot - (n - 1) * gap));
    open.m.forEach((m, i) => { pos[m.key] = Object.assign({}, pos[m.key], { x: x + 44, y: y0 + i * gap, vis: true, fan: true }); });
  }
  const labs = placeLabels(shown, pos, nxKey);
  const seen = new Set();
  for (const it of items) {
    const q = pos[it.key], fan = !!q.fan, single = shown.includes(it), lb = labs[it.key]; seen.add(it.key);
    let el = dotEls[it.key];
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'mdot'; el.innerHTML = '<span class="mdl"></span>'; el.style.transform = `translate(${q.x}px,${q.y}px)`; plane.insertBefore(el, tcur); dotEls[it.key] = el; bindDot(el); }
    el.dataset.k = it.k; el.dataset.id = it.id;
    el.style.setProperty('--s', q.s + 'px');
    el.style.setProperty('--c', it.color);
    el.style.transform = `translate(${q.x}px,${q.y}px)`;
    el.classList.toggle('gone', !q.vis || (!single && !fan));
    el.classList.toggle('fan', fan);
    el.classList.toggle('nx', it.key === nxKey);
    el.classList.remove('pop');
    el.classList.toggle('l', !fan && !!lb && lb.side === 'l');
    el.classList.toggle('u', !fan && !!lb && lb.side === 'u');
    el.firstChild.textContent = fan ? trunc(it.title, 9) : lb ? lb.txt : '';
    el.setAttribute('aria-label', `${it.title}，${it.over ? '已超期' : it.risk === 'bad' ? '来不及' : it.risk === 'warn' ? '有点紧' : '来得及'}`);
  }
  for (const key in dotEls) if (!seen.has(key)) dotEls[key].classList.add('gone'); // 做完的点弹完就不能再点
  const cseen = new Set();
  for (const c of clus) {
    const q = pos[c.key], lb = labs[c.key]; cseen.add(c.key);
    let el = cluEls[c.key];
    if (!el) {
      el = document.createElement('button'); el.type = 'button'; el.className = 'mclu'; el.innerHTML = '<b></b><span class="mdl"></span>';
      el.style.transform = `translate(${q.x}px,${q.y}px)`; plane.insertBefore(el, tcur); cluEls[c.key] = el;
      el.addEventListener('pointerdown', e => e.stopPropagation());
      el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
      el.addEventListener('click', () => { openCl = openCl === el.dataset.key ? '' : el.dataset.key; mDraw(); });
    }
    el.dataset.key = c.key;
    el.style.setProperty('--s', q.s + 'px');
    el.style.setProperty('--c', c.color);
    el.style.transform = `translate(${q.x}px,${q.y}px)`;
    el.firstChild.textContent = c.m.length;
    el.classList.remove('gone');
    el.classList.toggle('on', c.key === openCl);
    el.classList.toggle('nx', c.nx);
    el.classList.toggle('l', !!lb && lb.side === 'l');
    el.classList.toggle('u', !!lb && lb.side === 'u');
    el.lastChild.textContent = c.key === openCl ? '' : lb ? lb.txt : '';
    el.setAttribute('aria-label', `${c.m.length} 件事叠在一起：${c.m.map(m => m.title).join('、')}，点开看`);
  }
  for (const key in cluEls) if (!cseen.has(key)) { cluEls[key].remove(); delete cluEls[key]; }
  plane.classList.toggle('cluon', !!openCl);
  $('i', park).textContent = state.odds.length;
  park.classList.toggle('on', oddOpen);
  mreset.hidden = true;
  placeOdd();
}
function renderInfo(items) {
  const now = Math.abs(C - NX()) < .02, back = atHome() ? '' : '<button type="button" class="rnow">回到今天</button>';
  if (now) { rinfo.innerHTML = `<span><i class="lgg"></i>越接近截止越红</span>${back}`; return; }
  const d = Math.floor(C), dt = new Date(dStart(d)), bad = items.filter(it => it.risk === 'bad').length;
  const when = `${d === 0 ? '今天' : d === 1 ? '明天' : d === -1 ? '昨天' : d > 0 ? `${d} 天后` : `${-d} 天前`} ${dt.getMonth() + 1}/${dt.getDate()}`;
  rinfo.innerHTML = `<span><b>${when}</b> · ${C > NX() ? (bad ? `不动手的话 <em>${bad} 件来不及</em>` : '不动手也都来得及') : '按当时的记录推算'}</span>${back}`;
}
function placeOdd() { // 零碎事从右下角的圆点向左上方展开
  if (!state.odds.length) oddOpen = false;
  plane.classList.toggle('oddon', oddOpen);
  const pk = $('i', park), pr = plane.getBoundingClientRect(), kr = pk.getBoundingClientRect();
  const c0 = kr.left + kr.width / 2 - pr.left, c1 = kr.top + kr.height / 2 - pr.top;
  state.odds.forEach((o, i) => {
    let el = oddEls[o.id];
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'oit off'; el.dataset.odd = o.id; el.innerHTML = '<span></span>'; el.style.transform = `translate(${c0}px,${c1}px) scale(.3)`; plane.insertBefore(el, park); oddEls[o.id] = el; }
    el.firstChild.textContent = trunc(o.title, 8);
    const ring = Math.floor(i / 5), inRing = Math.min(5, state.odds.length - ring * 5), j = i % 5;
    const a = (inRing === 1 ? 130 : 100 + 62 * j / (inRing - 1)) * Math.PI / 180, R = 92 + ring * 44;
    el.style.transform = oddOpen ? `translate(${c0 + R * Math.cos(a)}px,${c1 - R * Math.sin(a)}px)` : `translate(${c0}px,${c1}px) scale(.3)`;
    el.classList.toggle('off', !oddOpen);
    el.setAttribute('aria-label', `零碎事：${o.title}`);
  });
  for (const id in oddEls) if (!state.odds.some(o => o.id === id)) { oddEls[id].remove(); delete oddEls[id]; }
}
function popDot(k, id) { const el = dotEls[k + id]; if (el && !reduced()) el.classList.add('pop'); }
function hideGhost() { ghost.hidden = true; }

/* 竖着拖点改重要程度；轻点打开 */
function bindDot(el) {
  let sy = 0, moved = false, on = false, imp = .5;
  const open = () => (el.dataset.k === 'task' ? openTask : openStage)(el.dataset.id);
  el.addEventListener('pointerdown', e => { if (pinch) return; on = true; moved = false; sy = e.clientY; imp = invY(sy - plane.getBoundingClientRect().top); try { el.setPointerCapture(e.pointerId); } catch (x) {} e.stopPropagation(); });
  el.addEventListener('pointermove', e => {
    if (!on || pinch) return;
    if (!moved && Math.abs(e.clientY - sy) < 5) return;
    moved = true; el.classList.add('drag');
    imp = Math.min(.99, Math.max(.01, invY(e.clientY - plane.getBoundingClientRect().top)));
    const m = /translate\(([-\d.]+)px/.exec(el.style.transform);
    el.style.transform = `translate(${m ? m[1] : 0}px,${mY(imp)}px)`;
  });
  const end = e => {
    if (!on) return; on = false; el.classList.remove('drag');
    if (!moved) { if (e.type === 'pointerup') open(); return; }
    const v = Math.round(imp * 100) / 100, k = el.dataset.k, id = el.dataset.id;
    act(`重要程度改成 ${Math.round(v * 100)}%`, () => {
      if (k === 'task') { const t = state.tasks.find(z => z.id === id); if (t) t.imp = v; }
      else { const p = state.projects.find(z => z.stages.some(s => s.id === id)); if (p) p.imp = v; }
    });
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
  el.addEventListener('click', e => { if (e.detail === 0) open(); });
}

/* 把手：按住左右拖，所有点沿着自己的线跑；松手离「现在」很近就吸回去 */
let tdrag = null;
tpill.addEventListener('pointerdown', e => { e.stopPropagation(); cancelAnimationFrame(inert); tdrag = { x: e.clientX, moved: false }; try { tpill.setPointerCapture(e.pointerId); } catch (x) {} plane.classList.add('live'); });
tpill.addEventListener('pointermove', e => {
  if (!tdrag) return;
  if (Math.abs(e.clientX - tdrag.x) > 3) tdrag.moved = true;
  if (!tdrag.moved) return;
  const r = plane.getBoundingClientRect();
  C = Math.max(XMIN, Math.min(XMAX, invX(e.clientX - r.left)));
  follow = Math.abs(mX(C) - mX(NX())) < 12; if (follow) C = NX(); // 离「现在」不到 12 像素就吸回去
  mDraw();
});
const tEnd = () => {
  if (!tdrag) return;
  const m = tdrag; tdrag = null; plane.classList.remove('live');
  if (!m.moved) { const x = mX(C); if (x < MM.l || x > MM.l + PW) mAnimate(mClamp(Object.assign({}, view, { x0: C - 6.5 / view.k }))); }
  mDraw();
};
tpill.addEventListener('pointerup', tEnd); tpill.addEventListener('pointercancel', tEnd);
tpill.addEventListener('touchstart', e => e.stopPropagation(), { passive: true });
tpill.addEventListener('keydown', e => { if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return; e.preventDefault(); C = Math.max(XMIN, Math.min(XMAX, Math.floor(C) + (e.key === 'ArrowLeft' ? -1 : 1) + .5)); follow = false; mDraw(); });

/* 点空白处不做任何事；只在零碎事或叠在一起的点展开时，把它们收起来（加事情用右下角的 +） */
function bgTap() {
  if (openCl) { openCl = ''; return mDraw(); }
  if (oddOpen) { oddOpen = false; park.classList.remove('on'); placeOdd(); }
}

/* 像看照片：双指整体缩放（以两指中间为中心，同时能挪），单指左右划在时间上移动（带惯性）；放大后上下也能挪 */
let pinch = null, g = null, mpan = null;
/* 双击空白处：放大到那一天，正好铺满能排事的时段（前后各留半小时），上下不放大；已经放大了就缩回三周 */
function dblZoom(px) {
  const t = invX(px);
  if (view.k < 10) {
    const k0 = Math.floor(t), ws = S.windowsFor(new Date(dStart(k0)), state.settings);
    let a = 0, b = 1;
    if (ws.length) { a = Math.max(0, Math.min(...ws.map(w => S.hm(w.s))) / 1440 - 1 / 48); b = Math.min(1, Math.max(...ws.map(w => S.hm(w.e))) / 1440 + 1 / 48); }
    mAnimate(mClamp({ k: BASE / (b - a), ky: 1, x0: k0 + a, y0: 0 }));
  } else mAnimate(mClamp({ k: 1, ky: 1, x0: t - (px - MM.l) / PW * BASE, y0: 0 }));
}
let lastTap = null;
const fling = v => {
  cancelAnimationFrame(inert);
  let last = performance.now();
  const step = t => {
    const dt = t - last; last = t; v *= Math.pow(.94, dt / 16);
    if (Math.abs(v) < .03) return;
    const before = view.x0; view.x0 -= v * dt / PW * xs(); mClamp(view); mDraw();
    if (Math.abs(view.x0 - before) < 1e-6) return;
    inert = requestAnimationFrame(step);
  };
  inert = requestAnimationFrame(step);
};
const onBg = e => !e.target.closest('.mdot,.mclu,.park,.mreset,.oit,.tpill');
plane.addEventListener('touchstart', e => {
  cancelAnimationFrame(inert); cancelAnimationFrame(mtw);
  if (e.touches.length === 2) {
    e.preventDefault(); g = null;
    const [a, b] = e.touches, r = plane.getBoundingClientRect(), fx = (a.clientX + b.clientX) / 2 - r.left, fy = (a.clientY + b.clientY) / 2 - r.top;
    pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k: view.k, ky: view.ky, ax: invX(fx), ay: invY(fy) };
    plane.classList.add('live');
  } else if (e.touches.length === 1 && onBg(e)) {
    const t = e.touches[0];
    g = { x: t.clientX, y: t.clientY, at: Date.now(), x0: view.x0, y0: view.y0, lock: '', vx: 0, lx: t.clientX, lt: performance.now() };
  }
}, { passive: false });
plane.addEventListener('touchmove', e => {
  if (pinch && e.touches.length === 2) {
    e.preventDefault();
    const [a, b] = e.touches, r = plane.getBoundingClientRect(), fx = (a.clientX + b.clientX) / 2 - r.left, fy = (a.clientY + b.clientY) / 2 - r.top;
    const r2 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / Math.max(10, pinch.d);
    const k = Math.min(KMAX, Math.max(KMIN, pinch.k * r2)), ky = Math.min(KY, Math.max(1, pinch.ky * r2));
    const w = BASE / k, h = 1 / ky;
    view = mClamp({ k, ky, x0: pinch.ax - (fx - MM.l) / PW * w, y0: pinch.ay - h + (fy - MM.t) / PH * h });
    mDraw(); return;
  }
  if (!g || e.touches.length !== 1) return;
  const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
  if (!g.lock && Math.hypot(dx, dy) > 6) g.lock = Math.abs(dx) > Math.abs(dy) ? 'h' : ys() < .999 ? 'v' : 'page';
  if (g.lock !== 'h' && g.lock !== 'v') return;
  if (e.cancelable) e.preventDefault();
  const now = performance.now(); g.vx = .7 * g.vx + .3 * ((t.clientX - g.lx) / Math.max(1, now - g.lt)); g.lx = t.clientX; g.lt = now;
  view = mClamp({ k: view.k, ky: view.ky, x0: g.x0 - dx / PW * xs(), y0: ys() < .999 ? g.y0 + dy / PH * ys() : 0 });
  plane.classList.add('live'); mDraw();
}, { passive: false });
plane.addEventListener('touchend', e => {
  if (g && !g.lock && !e.touches.length && Date.now() - g.at < 500) {
    const t = e.changedTouches[0], r = plane.getBoundingClientRect(); e.preventDefault(); bgTap(t.clientX, t.clientY);
    if (lastTap && Date.now() - lastTap.at < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) { lastTap = null; dblZoom(t.clientX - r.left); }
    else lastTap = { at: Date.now(), x: t.clientX, y: t.clientY };
  }
  else if (g && g.lock && Math.abs(g.vx) > .25 && performance.now() - g.lt < 80) fling(g.vx);
  if (e.touches.length < 2) pinch = null;
  if (!e.touches.length) { g = null; plane.classList.remove('live'); mDraw(); }
}, { passive: false });
plane.addEventListener('gesturestart', e => e.preventDefault());
plane.addEventListener('wheel', e => {
  const r = plane.getBoundingClientRect(), fx = e.clientX - r.left, fy = e.clientY - r.top;
  if (e.ctrlKey) {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * .01), ax = invX(fx), ay = invY(fy), k = Math.min(KMAX, Math.max(KMIN, view.k * f)), ky = Math.min(KY, Math.max(1, view.ky * f)), w = BASE / k, h = 1 / ky;
    view = mClamp({ k, ky, x0: ax - (fx - MM.l) / PW * w, y0: ay - h + (fy - MM.t) / PH * h }); mDraw();
  } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); view = mClamp({ k: view.k, ky: view.ky, x0: view.x0 + e.deltaX / PW * xs(), y0: view.y0 }); mDraw(); }
}, { passive: false });
plane.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || !onBg(e)) return;
  cancelAnimationFrame(inert);
  mpan = { x: e.clientX, y: e.clientY, x0: view.x0, y0: view.y0, moved: false };
  try { plane.setPointerCapture(e.pointerId); } catch (x) {}
});
plane.addEventListener('pointermove', e => {
  if (!mpan) return;
  const dx = e.clientX - mpan.x, dy = e.clientY - mpan.y;
  if (Math.hypot(dx, dy) > 4) mpan.moved = true;
  if (!mpan.moved) return;
  plane.classList.add('live');
  view = mClamp({ k: view.k, ky: view.ky, x0: mpan.x0 - dx / PW * xs(), y0: ys() < .999 ? mpan.y0 + dy / PH * ys() : 0 }); mDraw();
});
plane.addEventListener('pointerup', e => { if (!mpan) return; const m = mpan; mpan = null; plane.classList.remove('live'); if (!m.moved) bgTap(e.clientX, e.clientY); else mDraw(); });
plane.addEventListener('dblclick', e => { if (e.pointerType === 'touch' || !onBg(e) || (lastTap && Date.now() - lastTap.at < 1000)) return; dblZoom(e.clientX - plane.getBoundingClientRect().left); });
park.addEventListener('click', () => { if (!state.odds.length) return openOdd(); oddOpen = !oddOpen; park.classList.toggle('on', oddOpen); placeOdd(); });
rinfo.addEventListener('click', e => { if (e.target.closest('.rnow')) { follow = true; mAnimate(defView(), NX()); } });
const mro = new ResizeObserver(() => { if (plane.isConnected && P && view) mDraw(); });
mro.observe(plane);
