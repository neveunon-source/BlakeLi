/* ---------- 态势图 ----------
   横轴是日历（单位：天，0 = 今天零点），纵轴是先后次序：每件没做完的事占一行，按做事顺序从上往下排，不合并。
   每件事是一条横线：从开始那天画到截止那天，两头不画点。开始在以后的事，到那天之前只画一条淡虚线，没有圆点。
   会跑的点在「现在」这条竖线和横线相交的地方：时间往前走，点就沿着自己的线往右滑；
   滑过截止还没做完，后面拖一段红线。按住「现在」顶上的把手往右拖，看一直不动手会怎样；往左拖回看过去。
   缩放像看照片：双指捏合整体放大缩小，单指左右划在时间上前后移动（带惯性）。
   总览时每行一样高；上下捏放大后像滚歌词：正中那一行最大，往上往下渐渐变小，单指上下划在队伍里移动，松手吸到最近一行。
   时间能一直放大到一屏 6 小时；上下最多放大 4 倍，再捏只放大时间。双击空白处：放大到那一天（按小时看），再双击缩回去。
   放大到按小时看时，线上会长出粗的一段：那是排好去做这件事的时间；灰底是不排事的时间（休息、固定安排）。
   按住一个点上下拖，就是把这件事往前或往后挪：整行跟着手指走，别的行滑开让位，行距始终不变；
   松手后排好调它的重要程度，让它尽量排到松手的那一行（截止卡着就排到最近能到的地方），各行再滑到新位置。
   线的粗细按屏幕像素画，不会跟着放大变粗。
   颜色看「还能拖几天」：从截止往前倒着数真正空着的时间，攒够要做的量的那天就是最晚开工日。 */
const MM = { l: 24, r: 12, t: 34, b: 30 };
const riskOf = (over, sl) => over || sl < 0 ? 'bad' : sl < 1 ? 'warn' : 'ok';
const BASE = 21, KMIN = .25, KMAX = 84, KY = 4, PAST = 60; // KMAX：一屏最少 6 小时；KY：上下最多放大 4 倍
let PAL = [[22, 163, 74], [233, 161, 0], [229, 55, 44]];
const hexRgb = h => { h = String(h).trim().replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return isNaN(n) ? null : [n >> 16 & 255, n >> 8 & 255, n & 255]; };
function readPal() { const cs = getComputedStyle(document.documentElement); PAL = ['--ok', '--mid', '--hi'].map((v, i) => hexRgb(cs.getPropertyValue(v)) || PAL[i]); }
/* u：0 = 一点不急（绿），1 = 到截止了（红）；中间是黄 */
/* 绿 → 黄 → 红：按色相走（不是按 RGB 直线混），中间是干净的黄绿、橙，不会发灰发土 */
const toHsl = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const M = Math.max(r, g, b), m = Math.min(r, g, b), l = (M + m) / 2, d = M - m; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4; return [h * 60, s, l]; };
const hslStr = ([h, s, l]) => `hsl(${h.toFixed(1)},${(s * 100).toFixed(1)}%,${(l * 100).toFixed(1)}%)`;
function ucol(u) {
  u = Math.max(0, Math.min(1, u));
  const [a, b, t] = u < .5 ? [PAL[0], PAL[1], u * 2] : [PAL[1], PAL[2], (u - .5) * 2], A = toHsl(a), B = toHsl(b);
  let dh = B[0] - A[0]; if (dh > 180) dh -= 360; if (dh < -180) dh += 360;
  return hslStr([(A[0] + dh * t + 360) % 360, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}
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
const invX = px => view.x0 + (px - MM.l) / PW * xs();

/* 纵轴：view.ky 是上下放大的程度（1 = 总览，KY = 最大），view.y0 是屏幕正中对着第几行（可以带小数）。
   每行的高度 = 边上的行距 pe ×（1 + 正中放大的倍数 × 离正中越远越小的钟形），总览时倍数为 0，每行一样高。 */
let rows = [], rowIdx = {};
const SIG = 1.8, HC = 44, PE = 9; // SIG：放大的范围有几行宽；HC：正中那行最高多少像素；PE：边上的行最少多少像素
const RT = 12, RB = 6, PR = () => PH - RT - RB; // 行区上下留白：第一行让开「现在」的把手
const erf = x => { const sg = Math.sign(x), a = Math.abs(x), t = 1 / (1 + .3275911 * a); return sg * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - .284496736) * t + .254829592) * t * Math.exp(-a * a)); };
function lens(v = view) {
  const n = Math.max(1, rows.length), p0 = PR() / n, t = (v.ky - 1) / (KY - 1);
  const pe = p0 + (Math.max(p0, PE) - p0) * t, hc = p0 + (Math.max(p0, HC) - p0) * t;
  return { n, pe, M: hc / pe, f: v.y0 };
}
const Phi = (d, L) => L.pe * (d + (L.M - 1) * SIG * .8862269 * erf(d / SIG)); // 从正中往下数 d 行，一共多高
const rowY = (i, L) => MM.t + RT + PR() / 2 + Phi(i - L.f, L);                       // 第 i 行的中线
const rowH = (i, L) => Phi(i - L.f + .5, L) - Phi(i - L.f - .5, L);
const hcOf = L => L.pe * L.M;                                                  // 正中那行多高：手指划过这么多，队伍挪一行
/* 正中能对着的范围：总览时只能对着中间（整条队伍铺满）；越放大，越能把第一行或最后一行划到正中 */
function fRange(ky) { const c = (Math.max(1, rows.length) - 1) / 2, t = (ky - 1) / (KY - 1); return [c * (1 - t), c * (1 + t)]; }
function rowAt(py, L) { let lo = -1, hi = L.n; for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (rowY(m, L) < py) lo = m; else hi = m; } return (lo + hi) / 2; }
/* 调 y0，让第 r 行（连续值）停在屏幕上的 py：捏合时手指下面那一行不跑 */
function anchor(v, r, py) {
  let [lo, hi] = fRange(v.ky);
  for (let k = 0; k < 30; k++) { const m = (lo + hi) / 2; if (rowY(r, lens(Object.assign({}, v, { y0: m }))) > py) lo = m; else hi = m; }
  v.y0 = (lo + hi) / 2; return v;
}
/* 松手后吸到最近的一行，像歌词停在正中 */
function snapRow(target) {
  if (view.ky < 1.02) return;
  const [a, b] = fRange(view.ky), y = Math.max(a, Math.min(b, Math.round(Math.max(a, Math.min(b, target)))));
  if (Math.abs(y - view.y0) > .001) mAnimate(Object.assign({}, view, { y0: y }));
}
/* 做事顺序：每件事第一次出现在排程里的先后；排不进去的放最后，按截止早晚 */
function orderRows(Q = P) {
  const out = [], seen = new Set();
  for (const b of Q.blocks || []) if (b.kind === 'task' && b.e > Q.now && !seen.has(b.id) && byId[b.id] && !byId[b.id].doneAt) { seen.add(b.id); out.push(b.id); }
  state.tasks.filter(t => !t.doneAt && !seen.has(t.id)).sort((a, b) => S.dueMs(a.dueDate, a.dueTime) - S.dueMs(b.dueDate, b.dueTime) || b.imp - a.imp).forEach(t => out.push(t.id));
  return out;
}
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
/* 第 k 天里、在 [lo, hi] 之间真正空着的时间段（按先后）：现在以后用排程算出的空闲，之前用上面的估算 */
function freeIvs(k, lo, hi) {
  lo = Math.max(lo, dStart(k)); hi = Math.min(hi, dStart(k + 1));
  const out = [];
  if (hi <= lo) return out;
  if (lo < P.now) for (const [s, e] of pastFree(k)) { const a = Math.max(s, lo), b = Math.min(e, hi, P.now); if (b > a) out.push([a, b]); }
  if (hi > P.now) for (const [s, e] of slotDay[k] || []) { const a = Math.max(s, lo, P.now), b = Math.min(e, hi); if (b > a) out.push([a, b]); }
  return out;
}
const freeIn = (k, lo, hi) => freeIvs(k, lo, hi).reduce((f, [a, b]) => f + b - a, 0);
/* 还能拖几天：从截止往前，一段一段倒着攒真正空着的时间，攒够 need 的那一刻就是最晚开工时刻，减去现在就是还能拖多久；
   攒不够就是负数（差几天的量）。以前是按「第几天 + 那天空闲占多少」估的，晚上看今晚截止的事会误报「来不及」 */
function slackDays(T, due, need) {
  let acc = 0, days = 0;
  for (let k = dayOf(due); k >= dayOf(T); k--) {
    const iv = freeIvs(k, T, due);
    if (iv.length) days++;
    for (let j = iv.length - 1; j >= 0; j--) { const [a, b] = iv[j]; if (acc + b - a >= need) return (b - (need - acc) - T) / 864e5; acc += b - a; }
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
  return fcache[d] = out;
}

/* 看第几天的状态：现在以前用当天结束时的记录，今天用此刻，以后用那天早上（一直不动手） */
const frameFor = c => c >= NX() && c < 1 ? frameAt(0) : frameAt(Math.floor(c) === 0 ? 0 : Math.floor(c));

/* 视图：k 是放大倍数（1 = 看 21 天、整条队伍），像看照片一样整体缩放 */
function defView() { return mClamp({ k: 1, ky: 1, x0: NX() - 6.5, y0: 0 }); } // 现在落在左边三分之一处：左边放名字，右边看还剩多少天
function mClamp(v) {
  v.k = Math.min(KMAX, Math.max(KMIN, v.k)); v.ky = Math.min(KY, Math.max(1, v.ky || 1));
  const w = BASE / v.k, [a, b] = fRange(v.ky);
  v.x0 = Math.max(XMIN, Math.min(XMAX - w, v.x0));
  v.y0 = Math.max(a, Math.min(b, isFinite(v.y0) ? v.y0 : a));
  return v;
}
const atHome = () => follow && Math.abs(view.k - 1) < .01 && Math.abs(view.ky - 1) < .01 && Math.abs(view.x0 - defView().x0) < .5;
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
  for (const b of P.blocks || []) if (b.kind === 'task') (blk[b.id] = blk[b.id] || []).push([b.s, b.e]); // 排好去做的时段
  for (const [s0, e0] of P.slots || []) for (let s = s0; s < e0;) { const k = dayOf(s), e = Math.min(e0, dStart(k + 1)); (slotDay[k] = slotDay[k] || []).push([s, e]); s = e; }
  rows = orderRows(); rowIdx = {}; rows.forEach((id, i) => { rowIdx[id] = i; });
  readPal();
}
/* 现在这一刻某件事有多急（0 绿 … 1 红），首页的顺序列表和图上用同一套算法 */
function uNow(id) {
  const t = byId[id]; if (!t) return 0;
  const nx = NX(), s = xOf(tStart(t)), e = xOf(S.dueMs(t.dueDate, t.dueTime)), it = frameAt(0)['task' + id];
  return urg(nx, Math.min(s, e), e, it ? it.sl : null, nx > e);
}
function drawMap() {
  if (!plane.isConnected) return;
  syncPark();
  prepMap();
  let lo = -30, hi = 45; // 能划到的范围：最早一件事开始前一周 … 最晚截止后一个半月
  state.tasks.forEach(t => { if (!t.doneAt || t.doneAt > P.now - PAST * 864e5) { lo = Math.min(lo, xOf(tStart(t)) - 7); hi = Math.max(hi, xOf(S.dueMs(t.dueDate, t.dueTime)) + 45); } });
  XMIN = Math.max(lo, -PAST); XMAX = Math.min(hi, 400);
  if (follow || C == null) C = NX();
  view = view ? mClamp(view) : defView();
  mDraw();
}
/* 每件没做完的事一条横线：开始 → 截止。做完的不再占一行（在首页「今天完成」里看） */
function mLines() {
  const out = [];
  for (const t of state.tasks) {
    if (t.doneAt) continue;
    const s = xOf(tStart(t)), e = xOf(S.dueMs(t.dueDate, t.dueTime));
    out.push({ k: 'task', id: t.id, title: t.title, imp: t.imp, s: Math.min(s, e), e, dn: t.doneAt ? xOf(t.doneAt) : null, rem: t.mins });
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
  const hit = r => r[0] < MM.l || r[0] + r[2] > MM.l + PW || r[1] < MM.t || r[1] + r[3] > MM.t + PH || boxes.some(q => r[0] < q[0] + q[2] && r[0] + r[2] > q[0] && r[1] < q[1] + q[3] && r[1] + r[3] > q[1]);
  for (const b of bars.slice().sort((u, v) => u.p - v.p)) {
    if (done.has(b.k) || b.h < 13) continue; // 行太窄（放大后的上下边上）不写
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
  ax += `<text transform="translate(14 ${(y0 + y1) / 2}) rotate(-90)" text-anchor="middle">越往上越先做 →</text>`;
  { const used = [[mX(C) - 46, mX(C) + 46]]; // 固定安排的名字写在灰底正上方，让开把手和彼此；靠右边放不下就往左挪
    for (const e of evl) { const w = [...e.t].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 11.5 : 6.5), 0), a = Math.max(x0, Math.min(x1 - w, e.x - w / 2)), b = a + w;
      if (b > x1 + .5 || used.some(([u, v]) => a < v + 4 && b > u - 4)) continue;
      used.push([a, b]); ax += `<text class="evl" x="${a.toFixed(1)}" y="${y0 - 8}">${esc(e.t)}</text>`; } }
  const seg = (a, b, y, c, o, w, dash) => { const p = cx(mX(a)), q = cx(mX(b)); return q - p > .5 ? `<line x1="${p}" y1="${y.toFixed(1)}" x2="${q}" y2="${y.toFixed(1)}" stroke="${c}" stroke-opacity="${o}" stroke-width="${w.toFixed(1)}" stroke-linecap="round"${dash ? ' stroke-dasharray="3 5"' : ''}/>` : ''; };
  const pts = [], lines = mLines(), bars = [], atNow = Math.abs(C - nx) < .02, LZ = lens();
  const pr = plane.getBoundingClientRect(), kr = park.getBoundingClientRect(), pk = [kr.left - pr.left - 6, kr.top - pr.top - 6, kr.width + 12, kr.height + 12];
  const offPark = (a, b, yy) => b < pk[0] || a > pk[0] + pk[2] || yy + 8 < pk[1] || yy - 8 > pk[1] + pk[3]; // 淡名字不压在右下角的「零碎事」上
  for (const L of lines) {
    const i = rowPos && rowPos[L.id] != null ? rowPos[L.id] : rowIdx[L.id]; if (i == null) continue; // 拖点时各行的位置在动画里
    const y = rowY(i, LZ), h = rowH(i, LZ);
    if (y < y0 - h / 2 - 1 || y > y1 + h / 2 + 1) continue; // 划出去的行不画
    const key = 'task' + L.id, it = fr[key];
    const u = urg(C, L.s, L.e, it ? it.sl : null, C > L.e), c = ucol(u);
    const lw = w => Math.max(1, w * Math.min(1, h / 18)), bh = Math.max(3, Math.min(8, h * .55)); // 行越窄，线越细
    let bs = ''; // 粗的一段 = 排好去做的时间；不是现在时（拖着看过去未来）淡一点
    if (bf > 0) for (const [a, b] of blk[L.id] || []) {
      const p = cx(mX(xOf(a))), q = cx(mX(xOf(b)));
      if (q - p < 1) continue;
      bs += `<rect class="mb" x="${p.toFixed(1)}" y="${(y - bh / 2).toFixed(1)}" width="${(q - p).toFixed(1)}" height="${bh.toFixed(1)}" rx="${Math.min(2.5, (q - p) / 2).toFixed(1)}" fill="${L.s > C ? 'var(--mut)' : c}" fill-opacity="${(.85 * bf * (atNow ? 1 : .4)).toFixed(2)}"/>`;
      bars.push({ p, q, y, h, t: L.title, k: L.id });
    }
    if (L.s > C) { // 还没开始的：淡虚线，名字淡淡地写在线头前面（放不下就写在线尾后面）
      s += seg(L.s, L.e, y, 'var(--mut)', .4, lw(2), true) + bs;
      if (h >= 13 && !(bf > 0 && (blk[L.id] || []).length)) {
        const fs = Math.max(10.5, Math.min(13, h * .42)), t = trunc(L.title, 8), w = [...t].reduce((a2, ch) => a2 + (ch.charCodeAt(0) > 255 ? fs : fs * .6), 0);
        const ps = mX(L.s), pe = mX(L.e);
        if (ps - 6 - w >= Math.max(x0, mX(C) + 8) && ps - 6 <= x1 && offPark(ps - 6 - w, ps - 6, y)) ax += `<text class="fl" x="${(ps - 6).toFixed(1)}" y="${(y + fs * .36).toFixed(1)}" text-anchor="end" style="font-size:${fs.toFixed(1)}px">${esc(t)}</text>`;
        else if (pe + 6 + w <= x1 && pe + 6 >= x0 && offPark(pe + 6, pe + 6 + w, y)) ax += `<text class="fl" x="${(pe + 6).toFixed(1)}" y="${(y + fs * .36).toFixed(1)}" style="font-size:${fs.toFixed(1)}px">${esc(t)}</text>`;
        else if (ps + 6 >= Math.max(x0, mX(C) + 8) && ps + 6 + w <= x1 && offPark(ps + 6, ps + 6 + w, y)) ax += `<text class="fl" x="${(ps + 6).toFixed(1)}" y="${(y - fs * .5).toFixed(1)}" style="font-size:${fs.toFixed(1)}px">${esc(t)}</text>`; // 两头都放不下：写在线头上方
      }
      continue;
    }
    s += seg(L.s, Math.min(C, L.e), y, c, .45, lw(3));
    if (C < L.e) s += seg(C, L.e, y, c, .75, lw(2), true);
    else s += seg(L.e, C, y, 'var(--hi)', .9, lw(4));
    s += bs;
    pts.push({ key, k: 'task', id: L.id, title: L.title, y, h, rem: it ? it.rem : (L.rem || 60), risk: u >= .999 ? 'bad' : u >= .5 ? 'warn' : 'ok', over: C > L.e, u, color: c });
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
/* 点：每行一个，在「现在」这条竖线上。点的大小看还剩多少活，但不超过这一行的高度；
   名字写在点的左边（过去那一侧），放不下就写右边。行太窄（不到 11 像素）就不写名字，只给下一件写；
   名字的字号跟着行高渐变：放大后正中那几行字最大，往上往下慢慢变小 */
function placeDots(items) {
  const nx = Math.abs(C - NX()) < .02 && P.next, nxKey = nx && nx.b.kind === 'task' ? 'task' + nx.b.id : '';
  const x = mX(C), inX = x >= MM.l - 1 && x <= MM.l + PW + 1;
  const maxW = Math.max(60, ...items.map(it => it.rem || 0)), boxes = [], seen = new Set();
  for (const it of items) {
    const h = it.h, s = Math.round(Math.max(4, Math.min(12 + 12 * Math.sqrt(Math.max(0, it.rem || 0) / maxW), h - 3, 26)));
    const vis = inX && it.y >= MM.t - 2 && it.y <= MM.t + PH + 2;
    const fs = Math.max(10.5, Math.min(15, h * .42)), named = vis && (h >= 11 || it.key === nxKey);
    const txt = named ? trunc(it.title, 9) : '', tw = [...txt].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? fs : fs * .6), 0) + 2;
    const left = x - s / 2 - 6 - tw >= MM.l;
    if (named) boxes.push([left ? x - s / 2 - 6 - tw : x + s / 2 + 6, it.y - fs * .65, tw, fs * 1.3]);
    if (vis) boxes.push([x - s / 2, it.y - s / 2, s, s]);
    seen.add(it.key);
    let el = dotEls[it.key];
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'mdot'; el.innerHTML = '<span class="mdl"></span>'; el.style.transform = `translate(${x}px,${it.y}px)`; plane.insertBefore(el, tcur); dotEls[it.key] = el; bindDot(el); }
    el.dataset.k = it.k; el.dataset.id = it.id;
    el.style.setProperty('--s', s + 'px');
    el.style.setProperty('--c', it.color);
    el.style.setProperty('--fs', fs.toFixed(1) + 'px');
    el.style.setProperty('--hy', Math.max(0, (Math.min(40, h) - s) / 2).toFixed(1) + 'px'); // 能点到的范围：上下不超过自己这一行
    el.style.transform = `translate(${x}px,${it.y.toFixed(1)}px)`;
    el.classList.toggle('gone', !vis);
    el.classList.toggle('nx', it.key === nxKey);
    el.classList.toggle('sq', !!(it.k === 'task' && P.info[it.id] && P.info[it.id].squeezed)); // 被你拖的顺序挤得会超期：泛波纹
    el.classList.remove('pop');
    el.classList.toggle('l', left);
    if (!(dd && dd.on && dd.el === el)) el.firstChild.textContent = txt;
    el.setAttribute('aria-label', `第 ${rowIdx[it.id] + 1} 件：${it.title}，${it.over ? '已超期' : it.risk === 'bad' ? '来不及' : it.risk === 'warn' ? '有点紧' : '来得及'}`);
  }
  labBoxes = boxes;
  for (const key in dotEls) if (!seen.has(key)) dotEls[key].classList.add('gone'); // 做完的点弹完就不能再点
  syncPark();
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
/* 「现在」这条竖线所在的时刻有没有空：竖线没碰到任何粗段（排好安排去做的时间），就是那时没排事。
   细线是一件事从开始到截止的整段，碰到细线不算：那只说明这件事还没到截止，不是那一刻要做它。
   具体是：在「什么时候排任务」的时段里，那一刻没排任务、每日计划，也不在固定安排里，离下一件至少 5 分钟。
   竖线跟着现在走，或者被拖到以后，都按竖线所在的时刻算；拖回过去不算（过去没有排程）。返回空着的分钟数，没空返回 0 */
function freeAt(t) {
  if (!state.odds.length || !P.dmap || t < P.now - 6e4) return 0;
  const D = P.dmap[S.ymd(new Date(t))]; if (!D) return 0;
  const w = D.wins.find(([s, e]) => s <= t && t < e); if (!w) return 0;
  let next = w[1];
  for (const b of D.blocks) {
    if (b.kind === 'fhabit' && b.done) continue; // 已经打过卡的每日计划，那段时间就空出来了
    if (b.s <= t && t < b.e) return 0;
    if (b.s > t) next = Math.min(next, b.s);
  }
  const m = Math.floor((next - t) / 6e4);
  return m >= 5 ? m : 0;
}
/* 右下角圆圈里的件数：画图和展开零碎事时都同步一次（画图中途早退也不会漏）；
   数字变了就弹一下——看得见变化，也逼 iPhone 的 Safari 重画这一小块（用户 12-15 报过做完零碎事数字没变） */
function syncPark() {
  const i = $('i', park), n = String(state.odds.length);
  if (i.textContent === n) return;
  const was = i.textContent; i.textContent = n;
  if (was && !reduced()) { i.classList.remove('bump'); void i.offsetWidth; i.classList.add('bump'); }
}
function placeOdd() { // 零碎事从右下角的圆点向左上方展开
  syncPark();
  if (!state.odds.length) oddOpen = false;
  plane.classList.toggle('oddon', oddOpen);
  const atNow = follow || Math.abs(C - NX()) < .002, t = atNow ? Date.now() : sod(P.now) + C * 864e5, fm = freeAt(t);
  park.classList.toggle('free', fm > 0); plane.classList.toggle('oddfree', fm > 0);
  park.setAttribute('aria-label', `零碎事 ${state.odds.length} 件` + (fm ? `：${atNow ? '现在' : hhmm(t) + ' 那时'}空着，离下一件还有 ${fm} 分钟，可以顺手做掉` : ''));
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

/* 轻点打开这件事；在点上划和捏照样交给图（上下滚队伍、左右挪时间、缩放）。重要程度在打开的面板里改 */
/* 上下拖点：改它在队伍里的位置，拖到哪就排在哪（规矩第 2 条：你拖过的，听你的）。
   手指竖着动超过 6 像素就拿起来（横着动还是挪时间）：这一行跟着手指，别的行滑开让出位置，行距不变；名字后面写「→ 第 N 件」。
   松手记下「排在哪件前面」，排程照放；因此会超期的事，点上一圈圈泛波纹，提示条点名。轻点还是打开这件事 */
let dd = null, ddEnd = 0, rowPos = null, rpRaf = 0;
/* 每帧把各行的显示位置往目标挪一点：拖着时目标是「让出位置后的顺序」，松手后是新的做事顺序；都到位就收工 */
function rowsTick() {
  cancelAnimationFrame(rpRaf);
  const tg = Object.assign({}, rowIdx), on = dd && dd.on;
  if (on) { const o = rows.filter(id => id !== dd.id); o.splice(dd.k, 0, dd.id); o.forEach((id, j) => { tg[id] = j; }); tg[dd.id] = dd.f; }
  rowPos = rowPos || Object.assign({}, rowIdx);
  let moving = false;
  for (const id of rows) {
    const a = rowPos[id] != null ? rowPos[id] : tg[id], b = tg[id], n = (on && id === dd.id) || reduced() || Math.abs(b - a) < .004 ? b : a + (b - a) * .28;
    rowPos[id] = n; if (n !== b) moving = true;
  }
  plane.classList.add('live'); mDraw();
  if (moving || on) rpRaf = requestAnimationFrame(rowsTick); else { rowPos = null; plane.classList.remove('live'); mDraw(); }
}
function bindDot(el) {
  el.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') e.stopPropagation(); if (!pinch && !e.button && el.dataset.k === 'task') dd = { el, id: el.dataset.id, x: e.clientX, y: e.clientY, on: false }; });
  el.addEventListener('pointermove', e => {
    if (!dd || dd.el !== el) return;
    const dx = e.clientX - dd.x, dy = e.clientY - dd.y;
    if (!dd.on) {
      if (Math.abs(dx) > 6 && Math.abs(dx) > Math.abs(dy)) { dd = null; return; } // 横着：交给图去挪时间
      if (Math.abs(dy) < 6) return;
      dd.on = true; g = null; cancelAnimationFrame(mtw); el.classList.add('drag');
      try { el.setPointerCapture(e.pointerId); } catch (x) {}
    }
    const L = lens(), n = rows.length - 1;
    dd.f = Math.max(0, Math.min(n, rowAt(e.clientY - plane.getBoundingClientRect().top, L)));
    dd.k = Math.round(dd.f);
    el.firstChild.textContent = `${trunc(byId[dd.id].title, 6)} → 第 ${dd.k + 1} 件`;
    if (!rowPos) rowsTick();
  });
  el.addEventListener('pointerup', () => dropDot(el));
  el.addEventListener('pointercancel', () => { if (dd && dd.el === el) { dd = null; el.classList.remove('drag'); rowsTick(); } });
  el.addEventListener('click', () => { if (Date.now() - ddEnd > 400 && el.dataset.k === 'task') openTask(el.dataset.id); });
}
function dropDot(el) {
  const d = dd;
  if (!d || d.el !== el || !d.on) { dd = null; return; }
  ddEnd = Date.now(); el.classList.remove('drag'); dd = null;
  const t = byId[d.id];
  if (!t || d.k === rowIdx[d.id]) return rowsTick(); // 放回原处
  if (t.pinDate) { rowsTick(); return toast('它定了日子或时间，位置跟着那个时间走；点开它可以恢复自动安排'); }
  const free = id => { const x = byId[id]; return x && !x.doneAt && !x.pinDate; }; // 定了时间的不能当参照
  const before = rows.filter(id => id !== t.id).slice(d.k).find(free) || '$end';
  rowPos = rowPos || Object.assign({}, rowIdx); // 记住松手时各行在哪，排完再从这里滑到新位置
  act(() => {
    const sq = (P.squeezed || []).filter(id => byId[id]).map(id => `「${trunc(byId[id].title, 6)}」`);
    return `排到第 ${rowIdx[t.id] + 1} 件${sq.length ? `，${sq.slice(0, 2).join('')}${sq.length > 2 ? `等 ${sq.length} 件` : ''}会因此超期` : ''}`;
  }, () => { t.before = before; t.beforeAt = Date.now(); });
  rowsTick();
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

/* 点空白处不做任何事；只在零碎事展开时把它们收起来（加事情用右下角的 +） */
function bgTap() {
  if (oddOpen) { oddOpen = false; park.classList.remove('on'); placeOdd(); }
}

/* 像看照片：双指整体缩放（以两指中间为中心，同时能挪），单指左右划在时间上移动（带惯性）；上下放大后，单指上下划滚队伍 */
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
const onBg = e => !e.target.closest('.mdot,.park,.mreset,.oit,.tpill');
plane.addEventListener('touchstart', e => {
  cancelAnimationFrame(inert); cancelAnimationFrame(mtw);
  if (e.touches.length === 2) {
    e.preventDefault(); g = null; if (dd) { dd.el.classList.remove('drag'); dd = null; } // 第二根手指落下：不拖点了，改成捏合
    const [a, b] = e.touches, r = plane.getBoundingClientRect(), fx = (a.clientX + b.clientX) / 2 - r.left, fy = (a.clientY + b.clientY) / 2 - r.top;
    pinch = { d: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY), k: view.k, ky: view.ky, ax: invX(fx), row: rowAt(fy, lens()) };
    plane.classList.add('live');
  } else if (e.touches.length === 1 && !e.target.closest('.park,.mreset,.oit,.tpill')) { // 在点上按下也能划：轻点才算打开
    const t = e.touches[0];
    g = { x: t.clientX, y: t.clientY, at: Date.now(), x0: view.x0, y0: view.y0, lock: '', vx: 0, vy: 0, lx: t.clientX, ly: t.clientY, lt: performance.now(), dot: !!e.target.closest('.mdot') };
  }
}, { passive: false });
plane.addEventListener('touchmove', e => {
  if (pinch && e.touches.length === 2) {
    e.preventDefault();
    const [a, b] = e.touches, r = plane.getBoundingClientRect(), fx = (a.clientX + b.clientX) / 2 - r.left, fy = (a.clientY + b.clientY) / 2 - r.top;
    const r2 = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / Math.max(10, pinch.d);
    const k = Math.min(KMAX, Math.max(KMIN, pinch.k * r2)), ky = Math.min(KY, Math.max(1, pinch.ky * r2));
    view = mClamp(anchor({ k, ky, x0: pinch.ax - (fx - MM.l) / PW * BASE / k, y0: view.y0 }, pinch.row, fy)); // 两指中间那一行不跑
    mDraw(); return;
  }
  if (!g || e.touches.length !== 1 || dd) return; // 按在点上：先看点要不要被拿起来
  const t = e.touches[0], dx = t.clientX - g.x, dy = t.clientY - g.y;
  if (!g.lock && Math.hypot(dx, dy) > 6) g.lock = Math.abs(dx) > Math.abs(dy) ? 'h' : view.ky > 1.001 ? 'v' : 'page'; // 总览时上下划是滚页面
  if (g.lock !== 'h' && g.lock !== 'v') return;
  if (e.cancelable) e.preventDefault();
  const now = performance.now(), dt = Math.max(1, now - g.lt);
  g.vx = .7 * g.vx + .3 * ((t.clientX - g.lx) / dt); g.vy = .7 * g.vy + .3 * ((t.clientY - g.ly) / dt); g.lx = t.clientX; g.ly = t.clientY; g.lt = now;
  if (g.lock === 'h') view = mClamp({ k: view.k, ky: view.ky, x0: g.x0 - dx / PW * xs(), y0: view.y0 });
  else view = mClamp({ k: view.k, ky: view.ky, x0: view.x0, y0: g.y0 - dy / hcOf(lens()) }); // 上下划：在队伍里移动，手指下的行跟着走
  plane.classList.add('live'); mDraw();
}, { passive: false });
plane.addEventListener('touchend', e => {
  let snap = null;
  if (g && !g.lock && !e.touches.length && Date.now() - g.at < 500) {
    if (!g.dot) { // 点在点上：交给点自己（打开这件事）
      const t = e.changedTouches[0], r = plane.getBoundingClientRect(); e.preventDefault(); bgTap(t.clientX, t.clientY);
      if (lastTap && Date.now() - lastTap.at < 320 && Math.hypot(t.clientX - lastTap.x, t.clientY - lastTap.y) < 30) { lastTap = null; dblZoom(t.clientX - r.left); }
      else lastTap = { at: Date.now(), x: t.clientX, y: t.clientY };
    }
  }
  else if (g && g.lock === 'h' && Math.abs(g.vx) > .25 && performance.now() - g.lt < 80) fling(g.vx);
  else if (g && g.lock === 'v') snap = view.y0 - (performance.now() - g.lt < 80 ? g.vy : 0) * 160 / hcOf(lens()); // 甩一下多滚几行，再吸到最近一行
  if (e.touches.length < 2 && pinch) { pinch = null; snap = view.y0; }
  if (!e.touches.length) { g = null; plane.classList.remove('live'); mDraw(); }
  if (snap != null) snapRow(snap);
}, { passive: false });
plane.addEventListener('gesturestart', e => e.preventDefault());
let wsnap = 0;
plane.addEventListener('wheel', e => {
  const r = plane.getBoundingClientRect(), fx = e.clientX - r.left, fy = e.clientY - r.top;
  if (e.ctrlKey) {
    e.preventDefault();
    const f = Math.exp(-e.deltaY * .01), ax = invX(fx), row = rowAt(fy, lens()), k = Math.min(KMAX, Math.max(KMIN, view.k * f)), ky = Math.min(KY, Math.max(1, view.ky * f));
    view = mClamp(anchor({ k, ky, x0: ax - (fx - MM.l) / PW * BASE / k, y0: view.y0 }, row, fy)); mDraw();
  } else if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) { e.preventDefault(); view = mClamp({ k: view.k, ky: view.ky, x0: view.x0 + e.deltaX / PW * xs(), y0: view.y0 }); mDraw(); }
  else if (view.ky > 1.001) { // 放大后，滚轮上下滚队伍；停下来吸到最近一行
    e.preventDefault(); cancelAnimationFrame(mtw); plane.classList.add('live');
    view = mClamp(Object.assign({}, view, { y0: view.y0 + e.deltaY / hcOf(lens()) })); mDraw();
    clearTimeout(wsnap); wsnap = setTimeout(() => { plane.classList.remove('live'); snapRow(view.y0); }, 160);
  }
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
  view = mClamp({ k: view.k, ky: view.ky, x0: mpan.x0 - dx / PW * xs(), y0: view.ky > 1.001 ? mpan.y0 - dy / hcOf(lens()) : view.y0 }); mDraw();
});
plane.addEventListener('pointerup', e => { if (!mpan) return; const m = mpan; mpan = null; plane.classList.remove('live'); if (!m.moved) bgTap(e.clientX, e.clientY); else { mDraw(); snapRow(view.y0); } });
plane.addEventListener('dblclick', e => { if (e.pointerType === 'touch' || !onBg(e) || (lastTap && Date.now() - lastTap.at < 1000)) return; dblZoom(e.clientX - plane.getBoundingClientRect().left); });
park.addEventListener('click', () => { if (!state.odds.length) return openOdd(); oddOpen = !oddOpen; park.classList.toggle('on', oddOpen); placeOdd(); });
rinfo.addEventListener('click', e => { if (e.target.closest('.rnow')) { follow = true; mAnimate(defView(), NX()); } });
const mro = new ResizeObserver(() => { if (plane.isConnected && P && view) mDraw(); });
mro.observe(plane);
