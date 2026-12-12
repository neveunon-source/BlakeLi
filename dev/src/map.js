/* ---------- 态势图 ----------
   纵轴是重要程度（你来定，竖着拖点）；横轴是紧急程度 =「还能拖几天」：
   从截止往前倒着数你真正空着的时间，攒够这件事（加上更早截止的事）要的工作量的那一刻，就是最晚开工时间。
   现在离最晚开工还有几天，就是还能拖几天。每过一天不动手，它就少一天，点就往右跑一格。
   下面的日期尺可以左右自由滑：往左是过去（按记录推算），往右是未来（假设一直不动手），点跟着跑。 */
const MM = { l: 30, r: 12, t: 14, b: 30 };
const RC = { ok: 'var(--ok)', warn: 'var(--mid)', bad: 'var(--hi)' };
const HZ = 14, XL = .8; // 还能拖 14 天以上在最左边；拖不了了（0 天）在 80% 处，再往右是已经来不及
const ux = sl => sl >= 0 ? XL * (1 - Math.min(sl, HZ) / HZ) : Math.min(1, XL + (1 - XL) * (-sl / 3));
const riskOf = (over, sl) => over || sl < 0 ? 'bad' : sl < 1 ? 'warn' : 'ok';
const CW = 46, FUT = 30;
const mapEl = document.createElement('div');
mapEl.className = 'pl';
mapEl.innerHTML = '<div class="plane"><svg aria-hidden="true"></svg><span class="ghost" hidden></span><button class="park" type="button"><i>0</i><span>零碎事</span></button><button class="mreset" type="button" hidden>复位</button></div>'
  + '<div class="rwrap"><div class="ruler" role="slider" aria-label="日期，左右滑动看过去和未来" tabindex="0"></div><i class="rmark"></i></div>'
  + '<div class="rinfo"></div>';
const plane = $('.plane', mapEl), msvg = $('svg', mapEl), park = $('.park', mapEl), mreset = $('.mreset', mapEl), ghost = $('.ghost', mapEl);
const ruler = $('.ruler', mapEl), rinfo = $('.rinfo', mapEl);
let mview = null, oddOpen = false, mtw = 0, PW = 0, PH = 0, F = 0, PAST = 14, rKey = '', rq = 0, scrubT = 0;
let fcache = {}, freeCache = {}, slotDay = {}, qBoxes = [];
const dotEls = {}, oddEls = {};
const mX = t => MM.l + (t - mview.x0) / mview.span * PW;
const mY = i => MM.t + (mview.y1 - i) / (mview.y1 - mview.y0) * PH;
const dayOf = ms => dayDiff(ms, P.now);
const dStart = k => addDays(sod(P.now), k);
const trunc = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;
// 第 d 天看到的样子：过去 = 那天结束时；今天 = 此刻；未来 = 那天早上（一直没动手）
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
    const c = t.created || P.now, due = S.dueMs(t.dueDate, t.dueTime), total = t.total || t.lastMins || t.mins || 30;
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
    out['task' + o.t.id] = { k: 'task', id: o.t.id, title: o.t.title, imp: o.t.imp, rem: o.rem, due: o.due, over, sl, x: over ? 1 : ux(sl), risk: riskOf(over, sl) };
  }
  for (const p of state.projects) {
    if ((p.created || 0) > T) continue;
    const st = p.stages.filter(s => s.dueDate && +s.hours > 0).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const remAt = s => { let r = stageRemain(s); if (T < P.now) for (const k in s.log || {}) if (keyMs(k) > T) r += s.log[k]; return Math.min(Math.round(+s.hours * 60), r); };
    const cur = st.find(s => !(s.doneAt && s.doneAt <= T) && remAt(s) > 0);
    if (!cur) continue;
    const due = S.dueMs(cur.dueDate), rem = remAt(cur), over = due < T, sl = over ? -9 : slackDays(T, due, rem * 6e4);
    out['stage' + cur.id] = { k: 'stage', id: cur.id, pid: p.id, title: `${short(p.title)}·${cur.title}`, imp: p.imp == null ? .8 : p.imp, rem, due, over, sl, x: over ? 1 : ux(sl), risk: riskOf(over, sl) };
  }
  for (const key in out) if (out[key].fin) { // 做完的事：停在完成前一刻的位置，留一个 ✓
    const dd = dayOf(out[key].doneAt), prev = dd - 1 >= -PAST ? frameAt(Math.min(dd - 1, d - 1)) : null;
    out[key].x = prev && prev[key] && !prev[key].fin ? prev[key].x : .3;
  }
  return fcache[d] = out;
}

/* 缩放：横轴 0–1，纵轴 0–1；最多放大到 25% 宽、10% 高 */
const mBounds = () => ({ lo: -.03, hi: 1.03, maxSpan: 1.06, minSpan: .25 });
const mOver = () => ({ x0: -.03, span: 1.06, y0: 0, y1: 1 });
function mClamp(v) {
  const B = mBounds();
  v.span = Math.min(B.maxSpan, Math.max(B.minSpan, v.span));
  v.x0 = Math.min(B.hi - v.span, Math.max(B.lo, v.x0));
  const r = Math.min(1, Math.max(.1, v.y1 - v.y0));
  if (v.y1 > 1) v.y1 = 1; v.y0 = v.y1 - r; if (v.y0 < 0) { v.y0 = 0; v.y1 = r; }
  return v;
}
const mSame = (a, b) => Math.abs(a.x0 - b.x0) < .002 && Math.abs(a.span - b.span) < .002 && Math.abs(a.y0 - b.y0) < .002 && Math.abs(a.y1 - b.y1) < .002;
const mZoomed = () => !mSame(mview, mOver());
function mAnimate(v1) {
  cancelAnimationFrame(mtw);
  if (reduced()) { mview = v1; return mDraw(); }
  const v0 = Object.assign({}, mview), t0 = performance.now();
  plane.classList.add('live');
  const step = t => {
    const k = Math.min(1, (t - t0) / 280), e = 1 - (1 - k) ** 3;
    mview = { x0: v0.x0 + (v1.x0 - v0.x0) * e, span: v0.span + (v1.span - v0.span) * e, y0: v0.y0 + (v1.y0 - v0.y0) * e, y1: v0.y1 + (v1.y1 - v0.y1) * e };
    mDraw();
    if (k < 1) mtw = requestAnimationFrame(step); else { mview = v1; mDraw(); plane.classList.remove('live'); }
  };
  mtw = requestAnimationFrame(step);
}

/* 日期尺：原生横向滚动（带惯性），每格一天，中间的橙框是正在看的那天 */
function buildRuler() {
  let first = 0;
  state.tasks.forEach(t => { if (!t.doneAt || t.doneAt > P.now - 60 * 864e5) first = Math.min(first, dayOf(t.created || P.now)); });
  state.projects.forEach(p => { first = Math.min(first, dayOf(p.created || P.now)); });
  PAST = Math.min(60, Math.max(14, -first + 1));
  const dues = {};
  state.tasks.forEach(t => { if (!t.doneAt) dues[dayOf(S.dueMs(t.dueDate, t.dueTime))] = 1; });
  state.projects.forEach(p => p.stages.forEach(s => { if (s.dueDate && !s.doneAt) dues[dayOf(keyMs(s.dueDate))] = 1; }));
  const key = `${P.today}|${PAST}|${Object.keys(dues).sort().join(',')}`;
  if (key === rKey) return;
  rKey = key;
  let h = '<span class="rpad"></span>';
  for (let d = -PAST; d <= FUT; d++) {
    const dt = new Date(dStart(d)), top = d === 0 ? '今天' : dt.getDate() === 1 ? `${dt.getMonth() + 1}月` : '一二三四五六日'[(dt.getDay() + 6) % 7];
    h += `<button type="button" class="rd${d === 0 ? ' now' : d < 0 ? ' past' : ''}" data-rd="${d}" tabindex="-1"><small>${top}</small><b>${dt.getDate()}</b><i${dues[d] ? '' : ' class="no"'}></i></button>`;
  }
  ruler.innerHTML = h + '<span class="rpad"></span>';
  F = Math.max(-PAST, Math.min(FUT, F));
}
function sizeRuler() { const w = Math.max(0, ruler.clientWidth / 2 - CW / 2); ruler.querySelectorAll('.rpad').forEach(p => { p.style.width = w + 'px'; }); }
const scrollToDay = (d, smooth) => { ruler.scrollTo({ left: (d + PAST) * CW, behavior: smooth && !reduced() ? 'smooth' : 'auto' }); };
ruler.addEventListener('scroll', () => {
  if (rq) return;
  rq = requestAnimationFrame(() => {
    rq = 0;
    const d = Math.max(-PAST, Math.min(FUT, Math.round(ruler.scrollLeft / CW) - PAST));
    if (d === F) return;
    F = d; plane.classList.add('scrub'); clearTimeout(scrubT); scrubT = setTimeout(() => plane.classList.remove('scrub'), 220);
    mDraw();
  });
}, { passive: true });
ruler.addEventListener('click', e => { const b = e.target.closest('[data-rd]'); if (b) scrollToDay(+b.dataset.rd, true); });
ruler.addEventListener('keydown', e => { if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); scrollToDay(Math.max(-PAST, Math.min(FUT, F + (e.key === 'ArrowLeft' ? -1 : 1))), true); } });
rinfo.addEventListener('click', e => { if (e.target.closest('.rnow')) scrollToDay(0, true); });

function drawMap() {
  if (!plane.isConnected) return;
  fcache = {}; freeCache = {}; slotDay = {};
  for (const [s0, e0] of P.slots || []) for (let s = s0; s < e0;) { const k = dayOf(s), e = Math.min(e0, dStart(k + 1)); (slotDay[k] = slotDay[k] || []).push([s, e]); s = e; }
  buildRuler(); sizeRuler();
  mview = mview ? mClamp(mview) : mOver();
  if (Math.abs(ruler.scrollLeft - (F + PAST) * CW) > CW / 2) scrollToDay(F, false); // 正在滑的时候不打断
  mDraw();
}
function mDraw() {
  const W = plane.clientWidth, H = plane.clientHeight; PW = W - MM.l - MM.r; PH = H - MM.t - MM.b;
  if (PW < 60 || PH < 60) return;
  const fr = frameAt(F), x0 = MM.l, x1 = MM.l + PW, y0 = MM.t, y1 = MM.t + PH;
  const cx = x => Math.min(x1, Math.max(x0, x)), cy = y => Math.min(y1, Math.max(y0, y));
  const xm = cx(mX(.5)), ym = cy(mY(.5)), xc = mX(XL);
  let s = `<rect x="${xm}" y="${y0}" width="${Math.max(0, x1 - xm)}" height="${Math.max(0, ym - y0)}" fill="var(--hi)" fill-opacity=".06"/>`;
  if (xm > x0 && xm < x1) s += `<line x1="${xm}" y1="${y0}" x2="${xm}" y2="${y1}" stroke="var(--line2)" stroke-dasharray="4 5"/>`;
  if (ym > y0 && ym < y1) s += `<line x1="${x0}" y1="${ym}" x2="${x1}" y2="${ym}" stroke="var(--line2)" stroke-dasharray="4 5"/>`;
  if (xc > x0 && xc < x1) s += `<line x1="${xc}" y1="${y0}" x2="${xc}" y2="${y1}" stroke="var(--hi)" stroke-opacity=".45" stroke-dasharray="2 4"/>`;
  s += `<line x1="${x0}" y1="${y1}" x2="${x1}" y2="${y1}" stroke="var(--line2)"/><line x1="${x0}" y1="${y0}" x2="${x0}" y2="${y1}" stroke="var(--line2)"/>`;
  qBoxes = [];
  if (!mZoomed()) {
    const q = (x, y, t, end, c) => { qBoxes.push([end ? x - 54 : x, y - 15, 54, 20]); return `<text class="q" x="${x}" y="${y}"${end ? ' text-anchor="end"' : ''}${c ? ` style="fill:${c}"` : ''}>${t}</text>`; };
    s += q(x1 - 8, y0 + 20, '现在就做', 1, 'var(--hi)') + q(x0 + 8, y0 + 20, '排进计划') + q(x1 - 8, ym + 20, '顺手处理', 1) + q(x0 + 8, y1 - 26, '可以放放');
  }
  let ax = `<text transform="translate(17 ${(y0 + y1) / 2}) rotate(-90)" text-anchor="middle">越往上越重要 →</text>`, lastX = -99;
  for (const [sl, t] of [[14, '还能拖 14 天'], [7, '7 天'], [3, '3 天'], [0, '拖不了']]) { // 横轴刻度：还能拖几天
    const x = mX(ux(sl)), w = [...t].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 13 : 7.5), 0);
    if (x < x0 - 1 || x > x1 + 1) continue;
    ax += `<line x1="${x}" y1="${y1}" x2="${x}" y2="${y1 + 4}" stroke="${sl ? 'var(--line2)' : 'var(--hi)'}"/>`;
    const anchor = sl === 14 && x < x0 + 40 ? 'start' : 'middle', tx = anchor === 'start' ? Math.max(x, x0 + 2) : x, left = anchor === 'start' ? tx : tx - w / 2;
    if (left > lastX + 6 && left + w < x1 + 8) { ax += `<text x="${tx}" y="${H - 9}" text-anchor="${anchor}"${sl ? '' : ' style="fill:var(--hi)"'}>${t}</text>`; lastX = left + w; }
  }
  if (mZoomed()) s += `<text x="${x1 - 74}" y="${y0 + 16}" text-anchor="end">重要程度 ${Math.round(mview.y0 * 100)}–${Math.round(mview.y1 * 100)}%</text>`;
  /* 轨迹：实线是走过的路（前 7 天），虚线是接下来 3 天不动手会怎么走 */
  for (const key in fr) {
    const it = fr[key];
    if (it.fin) { const x = mX(it.x), y = mY(it.imp); if (x >= x0 && x <= x1 && y >= y0 && y <= y1) s += `<circle cx="${x}" cy="${y}" r="9" fill="${it.late ? 'var(--hi)' : 'var(--ok)'}" fill-opacity=".18"/><text x="${x - 5}" y="${y + 5}" style="fill:${it.late ? 'var(--hi)' : 'var(--ok)'};font-weight:800">✓</text>`; continue; }
    const y = mY(it.imp), past = [], fut = [];
    for (let d = Math.max(-PAST, F - 7); d <= F; d++) { const q = frameAt(d)[key]; if (q && !q.fin) past.push(`${mX(q.x).toFixed(1)},${y.toFixed(1)}`); else past.length = 0; }
    for (let d = F; d <= Math.min(FUT, F + 3); d++) { const q = frameAt(d)[key]; if (!q || q.fin) break; fut.push(`${mX(q.x).toFixed(1)},${y.toFixed(1)}`); }
    const c = RC[it.risk];
    if (past.length > 1) s += `<polyline points="${past.join(' ')}" fill="none" stroke="${c}" stroke-opacity=".45" stroke-width="3" stroke-linecap="round"/>`;
    if (fut.length > 1) s += `<polyline points="${fut.join(' ')}" fill="none" stroke="${c}" stroke-opacity=".6" stroke-width="2" stroke-dasharray="3 5" stroke-linecap="round"/>`;
  }
  msvg.innerHTML = `<defs><clipPath id="mclip"><rect x="${x0}" y="${y0 - 4}" width="${PW}" height="${PH + 8}"/></clipPath></defs><g clip-path="url(#mclip)">${s}</g>${ax}`;
  placeDots(fr);
  renderInfo(fr);
}
/* 标签：按优先级放，先试离中心远的一侧，和已放好的标签或别的点重叠就不放 */
function placeLabels(items, pos, nxKey) {
  const W = plane.clientWidth, H = plane.clientHeight, boxes = qBoxes.slice(), dots = [];
  for (const it of items) { const q = pos[it.k + it.id]; if (q.vis) dots.push([q.x - q.s / 2, q.y - q.s / 2, q.s, q.s, it.k + it.id]); }
  const hit = (r, self) => r[0] < MM.l - 2 || r[0] + r[2] > W - 2 || r[1] < 2 || r[1] + r[3] > H - 26
    || boxes.some(b => r[0] < b[0] + b[2] && r[0] + r[2] > b[0] && r[1] < b[1] + b[3] && r[1] + r[3] > b[1])
    || dots.some(b => b[4] !== self && r[0] < b[0] + b[2] && r[0] + r[2] > b[0] && r[1] < b[1] + b[3] && r[1] + r[3] > b[1]);
  const rank = it => (it.k + it.id === nxKey ? 0 : it.over ? 1 : it.risk === 'bad' ? 2 : it.risk === 'warn' ? 3 : 5) - it.imp / 2;
  const out = {};
  for (const it of items.slice().sort((a, b) => rank(a) - rank(b))) {
    const key = it.k + it.id, q = pos[key];
    if (!q.vis) continue;
    const txt = trunc(it.title, 9), w = [...txt].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 13 : 7.5), 0) + 2, r = q.s / 2;
    const cand = { r: [q.x + r + 6, q.y - 8, w, 16], l: [q.x - r - 6 - w, q.y - 8, w, 16], u: [q.x - r, q.y - r - 18, w, 16] };
    const order = q.x > MM.l + PW * .62 ? ['l', 'u', 'r'] : ['r', 'l', 'u'];
    const inside = c => c[0] >= MM.l - 2 && c[0] + c[2] <= W - 2 && c[1] >= 2;
    // 红的、黄的、下一件一定要有名字：放不开时允许压在别的标签上
    const side = order.find(k => !hit(cand[k], key)) || (rank(it) < 4 ? order.find(k => inside(cand[k])) : null);
    if (!side) continue;
    boxes.push(cand[side]); out[key] = { side, txt };
  }
  return out;
}
function placeDots(fr) {
  const nx = F === 0 && P.next, nxKey = nx && (nx.b.kind === 'task' || nx.b.kind === 'stage') ? nx.b.kind + nx.b.id : '';
  const items = Object.values(fr).filter(it => !it.fin), pos = {}, seen = new Set();
  const maxW = Math.max(60, ...items.map(it => it.rem));
  for (const it of items) pos[it.k + it.id] = { x: mX(it.x), y: mY(it.imp), s: Math.round(14 + 20 * Math.sqrt(Math.max(0, it.rem) / maxW)), vis: it.x >= mview.x0 - .01 && it.x <= mview.x0 + mview.span + .01 && it.imp >= mview.y0 - .01 && it.imp <= mview.y1 + .01 };
  const labs = placeLabels(items, pos, nxKey);
  for (const it of items) {
    const key = it.k + it.id, q = pos[key], lb = labs[key]; seen.add(key);
    let el = dotEls[key];
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'mdot'; el.dataset.k = it.k; el.dataset.id = it.id; el.innerHTML = '<span class="mdl"></span>'; el.style.transform = `translate(${q.x}px,${q.y}px)`; plane.insertBefore(el, park); dotEls[key] = el; bindDot(el); }
    el.style.setProperty('--s', q.s + 'px');
    el.style.setProperty('--c', RC[it.risk]);
    el.style.transform = `translate(${q.x}px,${q.y}px)`;
    el.classList.toggle('gone', !q.vis);
    el.classList.toggle('nx', key === nxKey);
    el.classList.remove('pop');
    el.classList.toggle('l', !!lb && lb.side === 'l');
    el.classList.toggle('u', !!lb && lb.side === 'u');
    el.firstChild.textContent = lb ? lb.txt : '';
    el.setAttribute('aria-label', `${it.title}，${it.over ? '已超期' : it.risk === 'bad' ? '来不及' : it.risk === 'warn' ? '有点紧' : '来得及'}`);
  }
  for (const key in dotEls) if (!seen.has(key)) dotEls[key].classList.add('gone'); // 做完的点弹完就不能再点
  $('i', park).textContent = state.odds.length;
  park.classList.toggle('on', oddOpen);
  mreset.hidden = !mZoomed();
  placeOdd();
}
function renderInfo(fr) {
  const items = Object.values(fr).filter(it => !it.fin), bad = items.filter(it => it.risk === 'bad').length;
  const dt = new Date(dStart(F)), when = `${F === 0 ? '今天' : F === 1 ? '明天' : F === -1 ? '昨天' : F > 0 ? `${F} 天后` : `${-F} 天前`} ${dt.getMonth() + 1}/${dt.getDate()}`;
  if (F === 0) rinfo.innerHTML = `<span><i class="lg" style="background:var(--ok)"></i>来得及 <i class="lg" style="background:var(--mid)"></i>有点紧 <i class="lg" style="background:var(--hi)"></i>来不及</span><span class="tip">点空白处加一件事</span>`;
  else rinfo.innerHTML = `<span><b>${when}</b> · ${F > 0 ? (bad ? `不动手的话 <em>${bad} 件来不及</em>` : '不动手也都来得及') : '按当时的记录推算'}</span><button type="button" class="rnow">回到今天</button>`;
  ruler.setAttribute('aria-valuetext', when);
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
  let sy = 0, moved = false, on = false;
  const key = () => el.dataset.k + el.dataset.id;
  const open = () => (el.dataset.k === 'task' ? openTask : openStage)(el.dataset.id);
  let imp = 0;
  el.addEventListener('pointerdown', e => { if (pinch) return; on = true; moved = false; sy = e.clientY; const it = frameAt(F)[key()]; imp = it ? it.imp : .5; try { el.setPointerCapture(e.pointerId); } catch (x) {} });
  el.addEventListener('pointermove', e => {
    if (!on || pinch) return;
    if (!moved && Math.abs(e.clientY - sy) < 5) return;
    moved = true; el.classList.add('drag');
    const r = plane.getBoundingClientRect();
    imp = Math.min(.99, Math.max(.01, mview.y1 - (e.clientY - r.top - MM.t) / PH * (mview.y1 - mview.y0)));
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
  el.addEventListener('click', e => { if (e.detail === 0) open(); });
}

/* 点空白处：按点的高度定好重要程度，加一件事 */
function bgTap(px, py) {
  if (oddOpen) { oddOpen = false; park.classList.remove('on'); return placeOdd(); }
  const [mx, my] = relXY(px, py);
  if (mx < 0 || mx > 1 || my < 0 || my > 1) return;
  const imp = Math.round(Math.min(.95, Math.max(.05, mview.y1 - my * (mview.y1 - mview.y0))) * 100) / 100;
  const r = plane.getBoundingClientRect();
  ghost.style.transform = `translate(${px - r.left}px,${py - r.top}px)`; ghost.hidden = false;
  openTask(null, { imp, fromMap: true });
}

/* 双指：横向拉紧急程度、竖向拉重要程度；放大后单指平移；电脑上 Ctrl + 滚轮缩放、拖动平移 */
let pinch = null, pan = null, tapS = null, mpan = null;
const relXY = (x, y) => { const r = plane.getBoundingClientRect(); return [(x - r.left - MM.l) / PW, (y - r.top - MM.t) / PH]; };
const onBg = e => !e.target.closest('.mdot,.park,.mreset,.oit');
plane.addEventListener('touchstart', e => {
  tapS = null;
  if (e.touches.length === 2) {
    e.preventDefault(); pan = null;
    const [a, b] = e.touches, [mx, my] = relXY((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
    pinch = { dx: Math.abs(a.clientX - b.clientX), dy: Math.abs(a.clientY - b.clientY), ax: mview.x0 + mx * mview.span, ay: mview.y1 - my * (mview.y1 - mview.y0), v: Object.assign({}, mview) };
    plane.classList.add('live');
  } else if (e.touches.length === 1 && onBg(e)) {
    const t = e.touches[0]; tapS = { x: t.clientX, y: t.clientY, at: Date.now() };
    if (mZoomed()) { e.preventDefault(); pan = { x: t.clientX, y: t.clientY, v: Object.assign({}, mview) }; plane.classList.add('live'); }
  }
}, { passive: false });
plane.addEventListener('touchmove', e => {
  const t0 = e.touches[0];
  if (tapS && t0 && Math.hypot(t0.clientX - tapS.x, t0.clientY - tapS.y) > 8) tapS = null;
  if (pinch && e.touches.length === 2) {
    e.preventDefault();
    const [a, b] = e.touches, dx = Math.abs(a.clientX - b.clientX), dy = Math.abs(a.clientY - b.clientY), [mx, my] = relXY((a.clientX + b.clientX) / 2, (a.clientY + b.clientY) / 2);
    const v = Object.assign({}, pinch.v);
    if (pinch.dx > 30) v.span = pinch.v.span * pinch.dx / Math.max(20, dx);
    if (pinch.dy > 30) { const r = (pinch.v.y1 - pinch.v.y0) * pinch.dy / Math.max(20, dy); v.y1 = pinch.ay + my * r; v.y0 = v.y1 - r; }
    const B = mBounds(); v.span = Math.min(B.maxSpan, Math.max(B.minSpan, v.span)); v.x0 = pinch.ax - mx * v.span;
    mview = mClamp(v); mDraw();
  } else if (pan && e.touches.length === 1) {
    e.preventDefault();
    const v = Object.assign({}, pan.v), r = pan.v.y1 - pan.v.y0;
    v.x0 = pan.v.x0 - (t0.clientX - pan.x) / PW * pan.v.span; v.y1 = pan.v.y1 + (t0.clientY - pan.y) / PH * r; v.y0 = v.y1 - r;
    mview = mClamp(v); mDraw();
  }
}, { passive: false });
plane.addEventListener('touchend', e => {
  if (tapS && !e.touches.length && Date.now() - tapS.at < 500) { const t = e.changedTouches[0]; e.preventDefault(); bgTap(t.clientX, t.clientY); }
  tapS = null;
  if (e.touches.length < 2) pinch = null;
  if (!e.touches.length) pan = null;
  if (!pinch && !pan) plane.classList.remove('live');
}, { passive: false });
plane.addEventListener('gesturestart', e => e.preventDefault());
plane.addEventListener('wheel', e => {
  if (!e.ctrlKey) return;
  e.preventDefault();
  const [mx, my] = relXY(e.clientX, e.clientY), k = Math.exp(e.deltaY * .01), r = mview.y1 - mview.y0;
  const ax = mview.x0 + mx * mview.span, ay = mview.y1 - my * r, v = { span: mview.span * k }, nr = Math.min(1, Math.max(.1, r * k));
  v.x0 = ax - mx * v.span; v.y1 = ay + my * nr; v.y0 = v.y1 - nr;
  mview = mClamp(v); mDraw();
}, { passive: false });
plane.addEventListener('pointerdown', e => {
  if (e.pointerType !== 'mouse' || !onBg(e)) return;
  mpan = { x: e.clientX, y: e.clientY, v: Object.assign({}, mview), moved: false, zoom: mZoomed() };
  try { plane.setPointerCapture(e.pointerId); } catch (x) {}
});
plane.addEventListener('pointermove', e => {
  if (!mpan) return;
  if (Math.hypot(e.clientX - mpan.x, e.clientY - mpan.y) > 4) mpan.moved = true;
  if (!mpan.zoom || !mpan.moved) return;
  plane.classList.add('live');
  const v = Object.assign({}, mpan.v), r = mpan.v.y1 - mpan.v.y0;
  v.x0 = mpan.v.x0 - (e.clientX - mpan.x) / PW * mpan.v.span; v.y1 = mpan.v.y1 + (e.clientY - mpan.y) / PH * r; v.y0 = v.y1 - r;
  mview = mClamp(v); mDraw();
});
plane.addEventListener('pointerup', e => { if (!mpan) return; const m = mpan; mpan = null; plane.classList.remove('live'); if (!m.moved) bgTap(e.clientX, e.clientY); });
park.addEventListener('click', () => { if (!state.odds.length) return openOdd(); oddOpen = !oddOpen; park.classList.toggle('on', oddOpen); placeOdd(); });
mreset.addEventListener('click', () => mAnimate(mOver()));
const mro = new ResizeObserver(() => { if (plane.isConnected && P) { sizeRuler(); scrollToDay(F, false); mDraw(); } });
mro.observe(plane);
