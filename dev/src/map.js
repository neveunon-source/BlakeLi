/* ---------- 态势图 ----------
   横轴是日历（第 k 天占 [k, k+1)，0 = 今天），纵轴是重要程度。
   每件事钉在截止那天：身后实线是已过去的日子，虚线是还剩的日子，虚线上的小方块是排程安排它的那几天。
   颜色看临界比：截止前真正空着的时间 ÷ 到那天为止必须做完的工作量。 */
const MM = { l: 10, r: 12, t: 34, b: 30 };
const RC = { ok: 'var(--ok)', warn: 'var(--mid)', bad: 'var(--hi)' };
const mapEl = document.createElement('div');
mapEl.className = 'pl';
mapEl.innerHTML = '<div class="plane"><svg aria-hidden="true"></svg><span class="ghost" hidden></span><button class="park" type="button"><i>0</i><span>零碎事</span></button><button class="mreset" type="button" hidden></button></div>'
  + '<div class="mleg"><span><i style="background:var(--ok)"></i>来得及</span><span><i style="background:var(--mid)"></i>有点紧</span><span><i style="background:var(--hi)"></i>来不及</span><span>越高越重要</span><span class="tip">点空白处加一件事</span></div>';
const plane = $('.plane', mapEl), msvg = $('svg', mapEl), park = $('.park', mapEl), mreset = $('.mreset', mapEl), ghost = $('.ghost', mapEl);
let mview = null, oddOpen = false, mtw = 0, MI = [], PW = 0, PH = 0;
const dotEls = {}, oddEls = {};
const mX = t => MM.l + (t - mview.x0) / mview.span * PW;
const mY = i => MM.t + (mview.y1 - i) / (mview.y1 - mview.y0) * PH;
const dayOf = ms => dayDiff(ms, P.now);
const trunc = (s, n) => s.length > n ? s.slice(0, n) + '…' : s;

function mapItems() {
  const now = P.now, out = [], work = {};
  P.blocks.forEach(b => { if (b.kind === 'task' || b.kind === 'stage') (work[b.kind + b.id] = work[b.kind + b.id] || new Set()).add(dayOf(b.s)); });
  const todo = state.tasks.filter(t => !t.doneAt).map(t => ({ t, due: S.dueMs(t.dueDate, t.dueTime) }));
  const availTo = due => (P.slots || []).reduce((a, [s, e]) => a + Math.max(0, Math.min(e, due) - Math.max(s, now)), 0);
  for (const { t, due } of todo) {
    const inf = P.info[t.id] || {}, over = due < now, late = !over && !!inf.late;
    const need = todo.filter(o => o.due <= due).reduce((a, o) => a + o.t.mins, 0) * 6e4;
    const cr = over ? 0 : need ? availTo(due) / need : 9;
    out.push({ k: 'task', id: t.id, title: t.title, imp: t.imp, due: dayOf(due), start: Math.min(dayOf(t.created || now), dayOf(due)), rem: t.mins,
      risk: over || late || cr < 1 ? 'bad' : cr < 1.5 ? 'warn' : 'ok', over, late, fin: isFinite(inf.finish) ? dayOf(inf.finish - 1) : null, work: work['task' + t.id] });
  }
  state.projects.forEach(p => {
    const st = p.stages.filter(s => s.dueDate).sort((a, b) => a.dueDate.localeCompare(b.dueDate));
    const cur = st.find(s => !s.doneAt && +s.hours > 0 && stageRemain(s) > 0);
    let prev = Math.min(dayOf(p.created || now), 0);
    st.forEach(s => {
      const d = dayOf(keyMs(s.dueDate)), i = P.stageInfo[s.id] || {}, rem = stageRemain(s), done = !!s.doneAt || (+s.hours > 0 && rem === 0);
      out.push({ k: 'stage', id: s.id, pid: p.id, title: `${short(p.title)}·${s.title}`, imp: p.imp == null ? .8 : p.imp, due: d, start: Math.min(prev, d), rem, done, cur: s === cur,
        risk: i.late ? 'bad' : 'ok', over: d < 0 && !done, late: false, fin: null, work: work['stage' + s.id] });
      prev = d;
    });
  });
  const back = now - 21 * 864e5; // 最近三周做完的事留一道痕
  state.tasks.filter(t => t.doneAt && t.doneAt >= back).forEach(t => {
    const dd = dayOf(t.doneAt);
    out.push({ k: 'done', id: t.id, title: t.title, imp: t.imp, due: dd, start: Math.min(dayOf(t.created || t.doneAt), dd), late: t.doneAt > S.dueMs(t.dueDate, t.dueTime) });
  });
  return out;
}
const live = it => it.k !== 'done' && !(it.k === 'stage' && it.done);
function mapLayout() { // 同一天截止的几件事在当天格子里错开
  const by = {}, L = {};
  MI.filter(live).forEach(it => { (by[it.due] = by[it.due] || []).push(it); });
  for (const d in by) { by[d].sort((a, b) => b.imp - a.imp); by[d].forEach((it, i) => { L[it.k + it.id] = +d + (i + 1) / (by[d].length + 1); }); }
  return L;
}

/* 伸缩范围由内容决定：最多缩到装下全部内容，最多放大到 3 天、重要程度 10% */
function mRange() {
  let a = 0, b = 1;
  for (const it of MI) { a = Math.min(a, it.start); b = Math.max(b, it.due + 1, it.fin != null ? it.fin + 1 : 0); }
  return [a, b];
}
function mBounds() { const [a, b] = mRange(), ext = Math.max(7, b - a), pad = Math.max(.6, ext * .05); return { lo: a - pad, hi: a + ext + pad, maxSpan: Math.min(400, ext + 2 * pad), minSpan: 3 }; }
const mOver = () => { const B = mBounds(); return { x0: B.lo, span: B.maxSpan, y0: 0, y1: 1 }; };
function mDefault() { const B = mBounds(); return B.maxSpan <= 31 ? mOver() : mClamp({ x0: Math.max(mRange()[0] - .6, -7), span: 31, y0: 0, y1: 1 }); }
function mClamp(v) {
  const B = mBounds();
  v.span = Math.min(B.maxSpan, Math.max(B.minSpan, v.span));
  v.x0 = Math.min(B.hi - v.span, Math.max(B.lo, v.x0));
  const r = Math.min(1, Math.max(.1, v.y1 - v.y0));
  if (v.y1 > 1) v.y1 = 1; v.y0 = v.y1 - r; if (v.y0 < 0) { v.y0 = 0; v.y1 = r; }
  return v;
}
const mSame = (a, b) => Math.abs(a.x0 - b.x0) < .01 && Math.abs(a.span - b.span) < .01 && Math.abs(a.y0 - b.y0) < .005 && Math.abs(a.y1 - b.y1) < .005;
const mZoomed = () => !mSame(mview, mDefault());
const mChip = () => mZoomed() ? '复位' : mSame(mDefault(), mOver()) ? '' : '总览';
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

function drawMap() { if (!plane.isConnected) return; MI = mapItems(); mview = mview ? mClamp(mview) : mDefault(); mDraw(); }
function mDraw() {
  const W = plane.clientWidth, H = plane.clientHeight; PW = W - MM.l - MM.r; PH = H - MM.t - MM.b;
  if (PW < 60 || PH < 60) return;
  const L = mapLayout(), ppd = PW / mview.span, step = [1, 2, 3, 7, 14].find(n => n * ppd >= 42) || 0, xe = MM.l + PW, d0 = sod(P.now);
  const cx = x => Math.min(xe, Math.max(MM.l, x));
  let s = '';
  const ta = cx(mX(0)), tb = cx(mX(1));
  if (tb > ta) s += `<rect x="${ta}" y="${MM.t}" width="${tb - ta}" height="${PH}" fill="var(--acc)" fill-opacity=".07"/>`;
  /* 刻度随缩放切换：每天 → 隔几天 → 每周 → 每两周 → 按月；离「今天」太近的让位 */
  const xt = mX(.5), lab = (x, t, a) => Math.abs(x - xt) < 40 ? '' : `<text x="${x}" y="${H - 10}" text-anchor="${a}">${t}</text>`;
  for (let k = Math.floor(mview.x0); k <= mview.x0 + mview.span + 1; k++) {
    const x = mX(k), d = new Date(addDays(d0, k)), mStart = d.getDate() === 1;
    if ((ppd >= 14 || (step ? k % step === 0 : mStart)) && x > MM.l && x < xe) s += `<line x1="${x}" y1="${MM.t}" x2="${x}" y2="${MM.t + PH}" stroke="var(--line2)" stroke-opacity=".6"/>`;
    if (k === 0) continue;
    if (step && k % step === 0) { const xc = step === 1 ? mX(k + .5) : x, wl = step === 1 ? 20 : 0, wr = step === 1 ? 20 : 42; if (xc - wl >= MM.l && xc + wr <= W - MM.r) s += lab(xc, `${d.getMonth() + 1}/${d.getDate()}`, step === 1 ? 'middle' : 'start'); }
    else if (!step && mStart && x >= MM.l && x + 30 <= W - MM.r) s += lab(x + 3, `${d.getMonth() + 1}月`, 'start');
  }
  if (xt - 16 >= MM.l && xt + 16 <= W - MM.r) s += `<text x="${xt}" y="${H - 10}" text-anchor="middle" style="fill:var(--acc);font-weight:700">今天</text>`;
  const seg = (a, b, y, c, o, w, dash) => { const x1 = cx(mX(a)), x2 = cx(mX(b)); return x2 - x1 > .5 ? `<line x1="${x1}" y1="${y}" x2="${x2}" y2="${y}" stroke="${c}" stroke-opacity="${o}" stroke-width="${w}" stroke-linecap="round"${dash ? ' stroke-dasharray="3 5"' : ''}/>` : ''; };
  const tickMark = (x, y, c) => x >= MM.l && x <= xe ? `<text x="${x - 5}" y="${y + 5}" style="fill:${c};font-weight:800">✓</text>` : '';
  for (const it of MI) {
    const y = mY(it.imp);
    if (y < MM.t - 2 || y > MM.t + PH + 2) continue;
    if (!live(it)) { const c = it.late ? 'var(--hi)' : 'var(--ok)'; s += seg(it.start, it.due + .5, y, c, .28, 3) + tickMark(mX(it.due + .5), y, c); continue; }
    const tx = L[it.k + it.id], c = it.k === 'stage' && !it.cur ? 'var(--mut)' : RC[it.risk];
    if (it.over) s += seg(it.start, tx, y, c, .5, 3) + seg(tx, 0, y, 'var(--hi)', .9, 4);
    else s += seg(it.start, 0, y, c, .45, 3) + seg(Math.max(0, it.start), tx, y, c, .75, 2, true);
    if (it.late && it.fin != null && it.fin + .85 > tx) s += seg(tx, it.fin + .85, y, 'var(--hi)', .8, 2, true);
    if (it.work && ppd >= 5 && !(it.k === 'stage' && !it.cur)) for (const k of it.work) { const a = cx(mX(k + .2)), b = cx(mX(k + .8)); if (b - a > 1) s += `<line x1="${a}" y1="${y}" x2="${b}" y2="${y}" stroke="${it.late && k > it.due ? 'var(--hi)' : c}" stroke-width="6" stroke-linecap="round"/>`; }
  }
  const xn = mX(0);
  if (xn >= MM.l - 1 && xn <= xe + 1) s += `<line x1="${xn}" y1="${MM.t - 8}" x2="${xn}" y2="${MM.t + PH}" stroke="var(--acc)" stroke-width="2.5"/><text x="${xn + 4}" y="${MM.t - 10}" style="fill:var(--acc);font-weight:700">现在</text>`;
  else s += xn < MM.l ? `<text x="${MM.l + 2}" y="${MM.t - 10}" style="fill:var(--acc);font-weight:700">← 现在</text>` : `<text x="${W - MM.r}" y="${MM.t - 10}" text-anchor="end" style="fill:var(--acc);font-weight:700">现在 →</text>`;
  const rx = W - MM.r - (mChip() ? 78 : 0);
  if (mview.y0 > 0 || mview.y1 < 1) s += `<text x="${rx}" y="${MM.t - 10}" text-anchor="end">重要程度 ${Math.round(mview.y0 * 100)}–${Math.round(mview.y1 * 100)}%</text>`;
  const later = MI.filter(it => live(it) && (it.k === 'task' || it.cur) && L[it.k + it.id] > mview.x0 + mview.span).length;
  if (later) s += `<text x="${rx - 2}" y="${MM.t + 14}" text-anchor="end">后面还有 ${later} 件 →</text>`;
  msvg.innerHTML = s;
  placeDots(L);
}
/* 标签：按优先级逐个放，先试右边、再左边、再上面，和已经放好的标签或别的点重叠就不放 */
function placeLabels(items, pos, nxKey) {
  const W = plane.clientWidth, H = plane.clientHeight, boxes = [], dots = [];
  for (const it of items) { const q = pos[it.k + it.id]; if (q.vis) dots.push([q.x - q.s / 2, q.y - q.s / 2, q.s, q.s, it.k + it.id]); }
  const hit = (r, self) => r[0] < MM.l - 6 || r[0] + r[2] > W - 2 || r[1] < 2 || r[1] + r[3] > H - 22
    || boxes.some(b => r[0] < b[0] + b[2] && r[0] + r[2] > b[0] && r[1] < b[1] + b[3] && r[1] + r[3] > b[1])
    || dots.some(b => b[4] !== self && r[0] < b[0] + b[2] && r[0] + r[2] > b[0] && r[1] < b[1] + b[3] && r[1] + r[3] > b[1]);
  const rank = it => (it.k + it.id === nxKey ? 0 : it.over ? 1 : it.late || it.risk === 'bad' ? 2 : it.risk === 'warn' ? 3 : it.cur ? 4 : it.k === 'stage' ? 9 : 5) - it.imp / 2;
  const out = {};
  for (const it of items.slice().sort((a, b) => rank(a) - rank(b))) {
    const key = it.k + it.id, q = pos[key];
    if (!q.vis || (it.k === 'stage' && !it.cur && mview.span > 45)) continue;
    const txt = trunc(it.title, 9), w = [...txt].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 13 : 7.5), 0) + 2, r = q.s / 2;
    const cand = { r: [q.x + r + 6, q.y - 9, w, 18], l: [q.x - r - 6 - w, q.y - 9, w, 18], u: [q.x - r, q.y - r - 19, w, 18] };
    const side = (it.over ? ['l', 'u', 'r'] : ['r', 'l', 'u']).find(k => !hit(cand[k], key));
    if (!side) continue;
    boxes.push(cand[side]); out[key] = { side, txt };
  }
  return out;
}
function placeDots(L) {
  const nx = P.next, nxKey = nx && (nx.b.kind === 'task' || nx.b.kind === 'stage') ? nx.b.kind + nx.b.id : '';
  const items = MI.filter(live), seen = new Set(), pos = {};
  const maxW = Math.max(60, ...items.filter(it => it.k === 'task' || it.cur).map(it => it.rem));
  for (const it of items) {
    const tx = L[it.k + it.id], hol = it.k === 'stage' && !it.cur;
    pos[it.k + it.id] = { x: mX(Math.max(tx, mview.x0 + .05)), y: mY(it.imp), s: hol ? 12 : Math.round(14 + 22 * Math.sqrt(Math.max(0, it.rem) / maxW)), hol,
      vis: tx <= mview.x0 + mview.span && it.imp >= mview.y0 - .01 && it.imp <= mview.y1 + .01 };
  }
  const labs = placeLabels(items, pos, nxKey);
  for (const it of items) {
    const key = it.k + it.id, q = pos[key], lb = labs[key]; seen.add(key);
    let el = dotEls[key];
    if (!el) { el = document.createElement('button'); el.type = 'button'; el.className = 'mdot'; el.dataset.k = it.k; el.dataset.id = it.id; el.innerHTML = '<span class="mdl"></span>'; plane.insertBefore(el, park); dotEls[key] = el; bindDot(el); }
    el.style.setProperty('--s', q.s + 'px');
    el.style.setProperty('--c', q.hol ? 'var(--mut)' : RC[it.risk]);
    el.style.transform = `translate(${q.x}px,${q.y}px)`;
    el.classList.toggle('gone', !q.vis);
    el.classList.toggle('hol', q.hol);
    el.classList.toggle('nx', key === nxKey);
    el.classList.remove('pop');
    el.classList.toggle('l', !!lb && lb.side === 'l');
    el.classList.toggle('u', !!lb && lb.side === 'u');
    el.firstChild.textContent = lb ? lb.txt : '';
    el.setAttribute('aria-label', `${it.title}，${relDay(addDays(sod(P.now), it.due), P.now)}截止`);
  }
  for (const key in dotEls) if (!seen.has(key)) { dotEls[key].remove(); delete dotEls[key]; }
  $('i', park).textContent = state.odds.length;
  park.classList.toggle('on', oddOpen);
  const cs = mChip(); mreset.hidden = !cs; mreset.textContent = cs;
  placeOdd();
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
  let sy = 0, moved = false, on = false, it = null;
  const open = () => { if (it) (it.k === 'task' ? openTask : openStage)(it.id); };
  el.addEventListener('pointerdown', e => { if (pinch) return; on = true; moved = false; sy = e.clientY; it = MI.find(x => x.k + x.id === el.dataset.k + el.dataset.id); try { el.setPointerCapture(e.pointerId); } catch (x) {} });
  el.addEventListener('pointermove', e => {
    if (!on || pinch || !it) return;
    if (!moved && Math.abs(e.clientY - sy) < 5) return;
    moved = true; el.classList.add('drag');
    const r = plane.getBoundingClientRect();
    it.imp = Math.min(.99, Math.max(.01, mview.y1 - (e.clientY - r.top - MM.t) / PH * (mview.y1 - mview.y0)));
    const m = /translate\(([-\d.]+)px/.exec(el.style.transform);
    el.style.transform = `translate(${m ? m[1] : 0}px,${mY(it.imp)}px)`;
  });
  const end = e => {
    if (!on) return; on = false; el.classList.remove('drag');
    if (!it) return;
    if (!moved) { if (e.type === 'pointerup') open(); return; }
    const v = Math.round(it.imp * 100) / 100, x = it;
    act(`重要程度改成 ${Math.round(v * 100)}%`, () => {
      if (x.k === 'task') { const t = state.tasks.find(z => z.id === x.id); if (t) t.imp = v; }
      else { const p = state.projects.find(z => z.id === x.pid); if (p) p.imp = v; }
    });
  };
  el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
  el.addEventListener('click', e => { if (e.detail === 0) { it = MI.find(x => x.k + x.id === el.dataset.k + el.dataset.id); open(); } });
  el.addEventListener('keydown', e => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    e.preventDefault();
    const x = MI.find(z => z.k + z.id === el.dataset.k + el.dataset.id); if (!x) return;
    const v = Math.min(.99, Math.max(.01, Math.round((x.imp + (e.key === 'ArrowUp' ? .05 : -.05)) * 100) / 100));
    act(null, () => { if (x.k === 'task') state.tasks.find(z => z.id === x.id).imp = v; else state.projects.find(z => z.id === x.pid).imp = v; });
  });
}

/* 点空白处：在那一天、那个高度加一件事 */
function bgTap(px, py) {
  if (oddOpen) { oddOpen = false; park.classList.remove('on'); return placeOdd(); }
  const [mx, my] = relXY(px, py);
  if (mx < 0 || mx > 1 || my < 0 || my > 1) return;
  const k = Math.max(0, Math.floor(mview.x0 + mx * mview.span)), imp = Math.round(Math.min(.95, Math.max(.05, mview.y1 - my * (mview.y1 - mview.y0))) * 100) / 100;
  ghost.style.transform = `translate(${mX(k + .5)}px,${mY(imp)}px)`; ghost.hidden = false;
  openTask(null, { dueDate: offYmd(k), imp, fromMap: true });
}

/* 双指：横向拉时间轴、竖向拉重要程度；放大后单指平移；电脑上 Ctrl + 滚轮缩放、拖动平移 */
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
mreset.addEventListener('click', () => mAnimate(mChip() === '总览' ? mOver() : mDefault()));
const mro = new ResizeObserver(() => { if (plane.isConnected && P) mDraw(); });
mro.observe(plane);
