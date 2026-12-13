{
const S = Sched;
const KEY = 'paihao.v1';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const WD = ['周日', '周一', '周二', '周三', '周四', '周五', '周六'];
const WDS = '日一二三四五六';
const IMPV = { 3: .85, 2: .55, 1: .25 };
const IMPS = [['高', .85], ['中', .55], ['低', .25]];
const impTxt = v => v >= .7 ? '高' : v >= .4 ? '中' : '低';
const impC = v => v >= .7 ? 'i3' : v >= .4 ? 'i2' : 'i1';
const REP = { none: '', daily: '每天', weekdays: '工作日', weekly: '每周' };
const PART = { any: '不限时段', am: '早上', pm: '下午', eve: '晚上' };
const PCOL = ['#3b6cff', '#0f9d8a', '#8b5cf6', '#d6409f', '#0891b2'];
const ALLD = [1, 1, 1, 1, 1, 1, 1];
const THESIS = [['开题报告', 20], ['文献综述与外文翻译', 20], ['建立数学模型', 15], ['算法设计与编程实现', 30], ['实验与结果分析', 25], ['中期检查', 5], ['论文初稿', 40], ['修改与查重', 20], ['定稿提交', 5], ['答辩 PPT 与演练', 15], ['上台答辩', 0]];
const pad = n => String(n).padStart(2, '0');
const hhmm = ms => { const d = new Date(ms); return pad(d.getHours()) + ':' + pad(d.getMinutes()); };
const hmStr = m => pad(Math.floor(m / 60)) + ':' + pad(m % 60);
const dur = ms => { const m = Math.max(0, Math.round(ms / 6e4)), h = Math.floor(m / 60), r = m % 60; return h ? (r ? `${h}小时${r}分` : `${h}小时`) : `${r}分钟`; };
const durM = m => dur(m * 6e4);
const durShort = m => m < 60 ? `${m}分` : `${+(m / 60).toFixed(1)}小时`;
const fmtH = ms => `${+(ms / 36e5).toFixed(1)}h`;
const sod = ms => { const d = new Date(ms); d.setHours(0, 0, 0, 0); return d.getTime(); };
const addDays = (ms, n) => { const d = new Date(ms); d.setDate(d.getDate() + n); return d.getTime(); };
const dayDiff = (a, b) => Math.round((sod(a) - sod(b)) / 864e5);
const md = ms => { const d = new Date(ms); return `${d.getMonth() + 1}月${d.getDate()}日`; };
const relDay = (ms, now) => { const n = dayDiff(ms, now); if (n === 0) return '今天'; if (n === 1) return '明天'; if (n === 2) return '后天'; if (n === -1) return '昨天'; if (n > 2 && n < 7) return WD[new Date(ms).getDay()]; return md(ms); };
const dayFull = (ms, now) => { const r = relDay(ms, now); return r === md(ms) ? `${r} ${WD[new Date(ms).getDay()]}` : `${r} ${md(ms)}`; };
const keyMs = k => S.parseYmd(k).getTime();
const offYmd = n => S.ymd(new Date(addDays(Date.now(), n)));
const nextMonYmd = () => { const now = Date.now(), k = (8 - new Date(now).getDay()) % 7 || 7; return S.ymd(new Date(addDays(now, k))); };
const dueText = (t, now) => relDay(S.dueMs(t.dueDate, t.dueTime), now) + (t.dueTime ? ' ' + t.dueTime : '');
const lateLen = ms => ms >= 864e5 ? `${Math.max(1, Math.round(ms / 864e5))} 天` : dur(ms);
const daysTxt = d => { const a = (d || ALLD).map(x => x ? 1 : 0), s = a.join(''); if (s === '1111111') return '每天'; if (s === '0111110') return '工作日'; if (s === '1000001') return '周末'; return '每周' + [1, 2, 3, 4, 5, 6, 0].filter(i => a[i]).map(i => WDS[i]).join(''); };
const short = s => s.length > 4 ? s.slice(0, 4) : s;
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- 数据 ---------- */
const defaults = () => ({ windows: [{ s: '08:00', e: '23:00' }], days: [1, 1, 1, 1, 1, 1, 1], mode: 'imp', minBlock: 15, overrides: {}, appearance: 'system', palette: 'orange' });
function seed() {
  const now = Date.now(), today = offYmd(0);
  const T = (title, mins, imp, d, time = '', split = true, ago = 0) => ({ id: uid(), title, mins, total: mins, imp, dueDate: offYmd(d), dueTime: time, split, created: addDays(now, -ago), sample: true });
  const done = Object.assign(T('联系车主约看车', 30, .6, -1, '', true, 3), { mins: 0, lastMins: 30, doneAt: addDays(now, -1) });
  return {
    v: 3,
    tasks: [T('寄回车辆合同', 30, .7, -1, '', true, 4), T('回复客户询价', 30, .85, 1, '12:00', true, 1), T('剪辑新视频', 120, .8, 2, '', true, 2), T('更新朋友圈文案', 20, .2, 2), T('整理报价单', 60, .45, 3, '', true, 1), T('拍车源照片', 90, .6, 5, '', false), T('提交报告', 360, .75, 9, '', true, 3), done],
    events: [{ id: uid(), title: '客户看车', date: offYmd(1), start: '10:00', end: '11:00', repeat: 'none', sample: true }],
    projects: [],
    habits: [
      { id: uid(), title: '背单词', kind: 'fixed', time: '08:00', mins: 30, part: 'any', days: ALLD.slice(), start: today, log: {}, sample: true },
      { id: uid(), title: '读书', kind: 'flex', time: '', mins: 30, part: 'eve', days: ALLD.slice(), start: today, log: {}, sample: true }
    ],
    odds: ['把资料发给王总', '最近去理个发', '想喝杯咖啡'].map(title => ({ id: uid(), title, created: now, sample: true })),
    dayPins: {},
    settings: defaults()
  };
}
function normalize(s) {
  const today = S.ymd(new Date());
  s.tasks = Array.isArray(s.tasks) ? s.tasks.filter(t => t && t.id && t.dueDate) : [];
  s.events = Array.isArray(s.events) ? s.events.filter(e => e && e.id && e.date) : [];
  s.projects = Array.isArray(s.projects) ? s.projects.filter(p => p && p.id) : [];
  s.projects.forEach(p => { p.stages = Array.isArray(p.stages) ? p.stages.filter(x => x && x.id) : []; });
  s.habits = Array.isArray(s.habits) ? s.habits.filter(h => h && h.id) : [];
  s.dayPins = s.dayPins && typeof s.dayPins === 'object' ? s.dayPins : {};
  s.settings = Object.assign(defaults(), s.settings || {});
  if (!s.settings.overrides || typeof s.settings.overrides !== 'object') s.settings.overrides = {};
  if (!s.v || s.v < 2) { // 第一版默认 9–12 点，按你给的时间改成 8–23 点
    const w = s.settings.windows;
    if (w.length === 1 && w[0].s === '09:00' && w[0].e === '12:00') s.settings.windows = [{ s: '08:00', e: '23:00' }];
    s.v = 2;
  }
  s.odds = Array.isArray(s.odds) ? s.odds.filter(o => o && o.id && o.title) : [];
  if (s.v < 3) { s.tasks.forEach(t => { if (IMPV[t.imp]) t.imp = IMPV[t.imp]; }); s.v = 3; } // 第三版：重要程度从 高/中/低 变成 0–1，可以在图上拖
  s.tasks.forEach(t => { t.imp = Math.min(.99, Math.max(.01, +t.imp || .55)); });
  s.projects.forEach(p => { p.imp = p.imp == null ? .8 : Math.min(.99, Math.max(.01, +p.imp || .8)); });
  if (s.settings.palette === 'teal') s.settings.palette = 'blue'; // 松青换成了蓝图
  for (const k of Object.keys(s.settings.overrides)) if (k < today) delete s.settings.overrides[k];
  for (const k of Object.keys(s.dayPins)) if (k < today) delete s.dayPins[k];
  s.tasks.forEach(t => { if (t.pinDate && t.pinDate < today) { t.pinDate = ''; t.pinTime = ''; } });
  return s;
}
function load() { try { const raw = localStorage.getItem(KEY); if (raw) return normalize(JSON.parse(raw)); } catch (e) {} return seed(); }
function save() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} }
const pget = (k, d) => { try { return localStorage.getItem(KEY + '.' + k) || d; } catch (e) { return d; } };
const pset = (k, v) => { try { localStorage.setItem(KEY + '.' + k, v); } catch (e) {} };
let state = load(); save();
try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {}
let tab = pget('tab', 'today'); if (tab === 'plan') tab = 'cal'; if (!['today', 'cal', 'list', 'set'].includes(tab)) tab = 'today';
let seg = 'tasks';
const thisMonth = () => { const d = new Date(); return S.ymd(new Date(d.getFullYear(), d.getMonth(), 1)); };
let calMonth = thisMonth(), calSel = '';
const hasSample = () => state.tasks.some(t => t.sample) || state.events.some(e => e.sample) || state.habits.some(h => h.sample) || state.odds.some(o => o.sample);

/* ---------- 撤销提示 ---------- */
let toastTimer;
function toast(msg, undo) {
  const el = $('#toast');
  el.innerHTML = `<span>${esc(msg)}</span>${undo ? '<button type="button">撤销</button>' : ''}`;
  el.hidden = false;
  if (undo) el.querySelector('button').onclick = () => { el.hidden = true; undo(); };
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { el.hidden = true; }, undo ? 5000 : 2400);
}
function act(msg, fn, undoable = true) {
  const snap = JSON.stringify(state);
  fn(); save(); render();
  const m = typeof msg === 'function' ? msg() : msg;
  if (m) toast(m, undoable ? () => { state = normalize(JSON.parse(snap)); save(); render(); toast('已撤销'); } : null);
}

/* ---------- 排程 ---------- */
let P, byId = {}, hById = {}, sById = {}, pById = {}, pcol = {}, dueOn = {};
function compute() {
  const now = Math.ceil(Date.now() / 6e4) * 6e4;
  P = S.plan({ tasks: state.tasks, events: state.events, projects: state.projects, habits: state.habits, dayPins: state.dayPins, settings: state.settings, now });
  P.now = now; P.today = P.todayKey;
  byId = {}; hById = {}; sById = {}; pById = {}; pcol = {}; dueOn = {};
  state.tasks.forEach(t => { byId[t.id] = t; });
  state.habits.forEach(h => { hById[h.id] = h; });
  state.projects.forEach((p, i) => { pById[p.id] = p; pcol[p.id] = PCOL[i % PCOL.length]; p.stages.forEach(s => { sById[s.id] = { s, p }; }); });
  const add = (k, m) => { (dueOn[k] = dueOn[k] || []).push(m); };
  state.tasks.forEach(t => { if (!t.doneAt) add(t.dueDate, { c: `var(--${{ i3: 'hi', i2: 'mid', i1: 'lo' }[impC(t.imp)]})`, label: t.title, sq: false }); });
  state.projects.forEach(p => p.stages.forEach(s => { if (s.dueDate && !s.doneAt) add(s.dueDate, { c: pcol[p.id], label: `${p.title} · ${s.title}`, sq: true }); }));
  P.next = findNext();
  prepMap();
}
/* 下一件：从现在起第一段要做的事（任务、项目份额、每日计划），一周内找不到就算没有 */
function findNext() {
  for (const D of P.days) {
    if (D.d0 > P.now + 7 * 864e5) break;
    for (const b of D.blocks) if (b.e > P.now && b.kind !== 'event' && !(b.kind === 'fhabit' && b.done)) return { D, b };
  }
  return null;
}
function streak(h) {
  if (!h) return 0;
  let n = 0; const d = new Date(sod(P ? P.now : Date.now())), log = h.log || {}, days = h.days || ALLD;
  if (!log[S.ymd(d)]) d.setDate(d.getDate() - 1);
  for (let i = 0; i < 2000; i++) {
    const k = S.ymd(d);
    if (h.start && k < h.start) break;
    if (days[d.getDay()]) { if (log[k]) n++; else break; }
    d.setDate(d.getDate() - 1);
  }
  return n;
}
const stageRemain = s => Math.max(0, Math.round((+s.hours || 0) * 60) - Math.round(s.doneMins || 0));
function lateText(t) {
  const inf = P.info[t.id];
  if (inf.finish === Infinity) return '排不下';
  if (inf.due < P.now) return '已过截止';
  return '晚 ' + lateLen(inf.lateBy);
}
function stageLateText(i) { return i.overdue ? '已过截止' : i.noDays ? '截止前没有可用时间' : '差 ' + durM(i.leftM); }

/* ---------- 行 ---------- */
const CHECK = '<svg viewBox="0 0 24 24" fill="none" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const CAL = '<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><rect x="4" y="5" width="16" height="15" rx="3"/><path d="M4 10h16M9 3v4M15 3v4"/></svg>';
function evRow(b) {
  const ev = state.events.find(x => x.id === b.id); if (!ev) return '';
  const r = REP[ev.repeat] || '';
  return `<div class="row ev" data-ev="${ev.id}"><div class="tm"><b>${hhmm(b.s)}</b><span>${hhmm(b.e)}</span></div><div><div class="ttl">${esc(ev.title)}</div><div class="meta"><span><span class="chip fx">固定</span></span>${r ? `<span>${r}</span>` : ''}<span>${dur(b.e - b.s)}</span></div></div><span class="pinic" aria-hidden="true">${CAL}</span></div>`;
}
function row(b, D, live) {
  if (b.kind === 'event') return evRow(b);
  const len = b.e - b.s;
  const start = live && b.s <= P.now + 6e4 && b.e > P.now ? '现在' : hhmm(b.s);
  let title, meta, cls, style = '';
  if (b.kind === 'task') {
    const t = byId[b.id]; if (!t) return '';
    const inf = P.info[b.id];
    title = t.title; cls = impC(t.imp);
    meta = [`<span class="chip ${cls}">${impTxt(t.imp)}</span>`, `截止 ${esc(dueText(t, P.now))}`, dur(len) + (b.parts > 1 ? ` · 第${b.part}/${b.parts}段` : '')];
    if (inf && inf.late) meta.push('<b class="late-t">会超期</b>');
  } else if (b.kind === 'stage') {
    const x = sById[b.id]; if (!x) return '';
    title = x.s.title; cls = 'pj'; style = ` style="--c:${pcol[x.p.id]}"`;
    meta = [`<span class="chip" style="background:${pcol[x.p.id]}">${esc(short(x.p.title))}</span>`, `阶段截止 ${relDay(keyMs(x.s.dueDate), P.now)}`, dur(len)];
    if (P.stageInfo[b.id] && P.stageInfo[b.id].late) meta.push('<b class="late-t">进度紧</b>');
  } else {
    const h = hById[b.id]; if (!h) return '';
    const n = streak(h);
    title = h.title; cls = 'hb';
    meta = ['<span class="chip hb">每日</span>', n ? `连续 ${n} 天` : '还没开始连续', dur(len)];
  }
  if (b.pinned === 'time') meta.push('<span class="pin">已定时</span>');
  else if (b.pinned === 'day') meta.push('<span class="pin">已定日</span>');
  const isHabit = b.kind === 'habit' || b.kind === 'fhabit';
  const canTick = !isHabit || D.key <= P.today;
  const done = b.kind === 'fhabit' && b.done;
  const tick = `${D.key}|${b.kind}|${b.id}|${len}|${done ? 1 : 0}`;
  return `<div class="row${done ? ' isdone' : ''}" data-blk="${D.key}|${b.kind}|${b.id}|${b.s}|${b.e}"><div class="tm"><b>${start}</b><span>${hhmm(b.e)}</span></div><div><div class="ttl">${esc(title)}</div><div class="meta">${meta.map(m => `<span>${m}</span>`).join('')}</div></div>${canTick ? `<button type="button" class="chk ${cls}"${style} data-tick="${tick}" aria-label="${done ? '撤回' : '完成'}「${esc(title)}」">${CHECK}</button>` : '<span></span>'}</div>`;
}
function rowsFor(D, live) {
  if (!D) return '';
  if (!live) return D.blocks.map(b => row(b, D, false)).join('');
  const past = D.blocks.filter(b => b.kind === 'fhabit' && b.e <= P.now).map(b => row(b, D, true)).join('');
  const cur = D.blocks.filter(b => b.e > P.now).map(b => row(b, D, true)).join('');
  return past || cur ? `${past}<div class="now"><span>现在 ${hhmm(P.now)}</span></div>${cur}` : '';
}
function lateCard() {
  const items = [];
  state.tasks.filter(t => !t.doneAt && P.info[t.id] && P.info[t.id].late).sort((a, b) => P.info[a.id].finish - P.info[b.id].finish)
    .forEach(t => items.push(`<button type="button" class="wrow" data-edit="${t.id}"><span>${esc(t.title)}</span><em>${lateText(t)}</em></button>`));
  state.projects.forEach(p => p.stages.forEach(s => {
    const i = P.stageInfo[s.id];
    if (i && i.late && !s.doneAt) items.push(`<button type="button" class="wrow" data-stage="${s.id}"><span>${esc(p.title)} · ${esc(s.title)}</span><em>${stageLateText(i)}</em></button>`);
  }));
  if (!items.length) return '';
  return `<div class="warn"><h3>${items.length} 项赶不上截止</h3>${items.join('')}<p>可以延后截止、增加可用时间，或者减少工时。点一项可以修改。</p></div>`;
}
const sampleNote = () => hasSample() ? '<div class="note"><span>现在显示的是示例</span><button type="button" class="link" data-clearsample>清除示例</button></div>' : '';

/* ---------- 今天：态势图 + 做事顺序 ----------
   看完图（哪些急、哪些重要），往下一滑就是先后顺序：1 先做这个，2 再做这个……
   第 1 件展开，写清楚为什么先做它；每日计划收成一行打卡；固定安排不放首页（日历里看） */
let orderAll = false;
function whyOf(D, b) {
  const now = P.now, len = b.e - b.s;
  let why = '', btn = '';
  if (b.kind === 'task') {
    const t = byId[b.id], inf = P.info[b.id] || {}, due = S.dueMs(t.dueDate, t.dueTime);
    const top = state.tasks.filter(x => !x.doneAt).sort((x, y) => y.imp - x.imp)[0];
    if (due < now) why = `已经超期 ${lateLen(now - due)}，先把它做掉。`;
    else if (inf.late) why = `按现在的时间排不下，会晚 ${lateLen(inf.lateBy)}。先做它，再看要不要延后截止。`;
    else if (b.pinned) why = '这是你自己定的时间。';
    else if (top && top.id === t.id) why = '它是现在最重要的事，先做它也不会让别的事赶不上截止。';
    else if (top && due < S.dueMs(top.dueDate, top.dueTime)) why = `它${relDay(due, now)}截止，得先做掉；更重要的「${esc(top.title)}」晚一点做也来得及。`;
    else why = '按这个顺序做，所有事都赶得上截止。';
    btn = t.mins - Math.round(len / 6e4) <= 0 ? '做完了' : '做完这一段';
  } else {
    const i = P.stageInfo[b.id] || {};
    why = i.quotaToday ? `长期项目按天平均分：今天要做 ${durM(i.quotaToday)}${i.doneToday ? `，已经做了 ${durM(i.doneToday)}` : ''}。` : '长期项目按天平均分到的份额。';
    if (i.late) why += '按现在的进度会赶不上，能多做就多做一点。';
    btn = '做完这一段';
  }
  const ev = D.blocks.find(x => x.kind === 'event' && x.s >= Math.max(now, b.s) && x.s < b.e + 18e5);
  const evT = ev && (state.events.find(e => e.id === ev.id) || {}).title;
  return { why, btn, ev: evT ? `<p class="nxw">${hhmm(ev.s)} 有「${esc(evT)}」，到点停下。</p>` : '' };
}
/* 一件事只占一个序号：拆成几段做的任务排在第一段的位置，标「分几段」；项目每天的份额各算一件 */
function orderItems() {
  const out = [], seen = {};
  for (const D of P.days) {
    if (D.d0 > P.now + 14 * 864e5) break;
    for (const b of D.blocks) {
      if ((b.kind !== 'task' && b.kind !== 'stage') || b.e <= P.now) continue;
      const k = b.kind === 'task' ? 'task' + b.id : 'stage' + b.id + D.key;
      if (seen[k]) { seen[k].n++; continue; }
      out.push(seen[k] = { D, b, n: 1 });
    }
  }
  return out;
}
function orderRow({ D, b, n }, i) {
  const len = b.e - b.s, now = P.now, cur = b.s <= now + 6e4;
  let title, meta, u;
  if (b.kind === 'task') {
    const t = byId[b.id]; if (!t) return '';
    title = t.title; u = uNow('task', b.id);
    meta = `截止 ${esc(dueText(t, now))} · ${n > 1 ? `还要 ${durM(t.mins)}，分 ${n} 段做` : dur(len)}${P.info[b.id] && P.info[b.id].late ? ' · <b class="late-t">会超期</b>' : ''}`;
  } else {
    const x = sById[b.id]; if (!x) return '';
    title = x.s.title; u = uNow('stage', b.id);
    meta = `${esc(short(x.p.title))} · 阶段截止 ${relDay(keyMs(x.s.dueDate), now)} · ${dur(len)}`;
  }
  const c = ucol(u), tick = `${D.key}|${b.kind}|${b.id}|${len}|0`, blk = `${D.key}|${b.kind}|${b.id}|${b.s}|${b.e}`;
  if (i === 0) {
    const w = whyOf(D, b);
    const when = cur ? `现在 → ${hhmm(b.e)}` : `${D.key === P.today ? '' : relDay(b.s, now) + ' '}${hhmm(b.s)} 开始`;
    return `<div class="orow first" style="--c:${c}"><div class="onum">1</div><div class="obody" data-blk="${blk}"><span class="ow">先做这件 · ${when}</span><b class="ot">${esc(title)}</b><small>${meta}</small><p>${w.why}</p>${w.ev}</div><div class="acts2"><button type="button" class="go" data-tick="${tick}">${w.btn}</button><button type="button" class="adj" data-blk="${blk}">调整</button></div></div>`;
  }
  return `<div class="orow" style="--c:${c}" data-blk="${blk}"><div class="onum">${i + 1}</div><div class="obody"><b class="ot">${esc(title)}</b><small>${meta}</small></div><div class="owhen">${cur ? '现在' : hhmm(b.s)}</div><button type="button" class="chk" data-tick="${tick}" aria-label="完成「${esc(title)}」">${CHECK}</button></div>`;
}
function orderList() {
  const items = orderItems();
  if (!items.length) {
    const any = state.tasks.some(t => !t.doneAt) || state.projects.length;
    return `<div class="empty"><b>${any ? '暂时没有要做的事' : '还没有要做的事'}</b>${any ? '排好的都做完了。' : '点右下角的 + 加一件事。'}${state.odds.length ? `有空可以清一清零碎事（${state.odds.length} 件）。` : ''}</div>`;
  }
  const tmr = S.addDay(P.today, 1);
  let shown = orderAll ? items : items.filter(x => x.D.key <= tmr);
  if (!shown.length) shown = items.slice(0, 5); // 今明两天都没事时，先给前几件
  const rest = items.length - shown.length;
  let h = '', last = '';
  shown.forEach((it, i) => {
    const D = it.D;
    if (D.key !== last) { last = D.key; h += `<div class="oday">${D.key === P.today ? '今天' : `${relDay(D.d0, P.now)} · ${md(D.d0)} ${WD[new Date(D.d0).getDay()]}`}</div>`; }
    h += orderRow(it, i);
  });
  if (rest > 0) h += `<button type="button" class="omore" data-omore>后面还有 ${rest} 件</button>`;
  else if (orderAll && items.some(x => x.D.key > tmr)) h += '<button type="button" class="omore" data-omore>收起</button>';
  return h;
}
function habitRow() {
  const day = new Date(P.now), hs = state.habits.filter(h => S.habitActive(h, day));
  if (!hs.length) return '';
  return `<div class="hrow"><span class="hk">每日</span>${hs.map(h => { const done = !!(h.log && h.log[P.today]); return `<button type="button" class="hchip${done ? ' on' : ''}" ${done ? `data-unlog="${h.id}"` : `data-tick="${P.today}|habit|${h.id}|${h.mins * 6e4}|0"`} aria-label="${done ? '撤回打卡' : '打卡'}「${esc(h.title)}」"><i>${CHECK}</i>${esc(h.title)}</button>`; }).join('')}</div>`;
}
function viewToday() {
  const D = P.dmap[P.today], wins = S.windowsFor(new Date(P.now), state.settings), ov = !!state.settings.overrides[P.today];
  const used = D ? D.used : 0, avail = D ? D.avail : 0;
  let h = sampleNote() + '<div id="mapslot"></div>';
  h += `<div class="sech"><h3>做事顺序</h3><span>${avail ? `今天已排 ${fmtH(used)} · 剩 ${fmtH(avail)}` : wins.length ? '今天没有空余时间' : '今天不安排'}${ov ? '（单独设置）' : ''}<button type="button" class="link" data-today>改今天</button></span></div>`;
  return h + habitRow() + orderList() + doneToday();
}
function doneToday() {
  const d0 = sod(P.now), items = [];
  state.tasks.filter(t => t.doneAt && t.doneAt >= d0).sort((a, b) => b.doneAt - a.doneAt).forEach(t => items.push(`<div class="item"><span class="dot ok"></span><span class="it"><b class="strike">${esc(t.title)}</b><small>${hhmm(t.doneAt)} 完成</small></span><button type="button" class="sbtn" data-restore="${t.id}">恢复</button></div>`));
  state.projects.forEach(p => p.stages.forEach(s => { const m = s.log && s.log[P.today]; if (m) items.push(`<div class="item"><span class="dot" style="background:${pcol[p.id]}"></span><span class="it"><b>${esc(s.title)}</b><small>${esc(p.title)} · 今天做了 ${durM(m)}</small></span><span></span></div>`); }));
  return items.length ? `<h3 class="sec">今天完成</h3>${items.join('')}` : '';
}

/* ---------- 日历 ---------- */
function viewCal() {
  const now = P.now, m0 = S.parseYmd(calMonth), y = m0.getFullYear(), mo = m0.getMonth();
  const sel = calSel || P.today;
  const lastMonth = (() => { const e = new Date(P.end); return S.ymd(new Date(e.getFullYear(), e.getMonth(), 1)); })();
  const off = (new Date(y, mo, 1).getDay() + 6) % 7, n = new Date(y, mo + 1, 0).getDate();
  let cells = '<div class="cc empty"></div>'.repeat(off);
  for (let d = 1; d <= n; d++) {
    const key = S.ymd(new Date(y, mo, d)), D = P.dmap[key], used = D ? D.used : 0;
    const ratio = D && D.avail ? Math.min(1, used / D.avail) : 0;
    const mk = (dueOn[key] || []).slice(0, 3).map(m => `<i${m.sq ? ' class="sq"' : ''} style="background:${m.c}"></i>`).join('');
    const bg = used ? ` style="background:rgba(var(--acc-rgb),${(0.07 + ratio * 0.28).toFixed(2)})"` : '';
    cells += `<button type="button" class="cc${key === P.today ? ' today' : ''}${key === sel ? ' sel' : ''}${key < P.today ? ' past' : ''}" data-cal="${key}"${bg} aria-label="${md(keyMs(key))}${used ? '，已排 ' + dur(used) : ''}"><b>${d}</b><span class="hrs">${used ? fmtH(used) : ''}</span><span class="mk">${mk}</span></button>`;
  }
  let h = `<div class="calhead"><button type="button" data-mon="-1" aria-label="上个月"${calMonth <= thisMonth() ? ' disabled' : ''}>‹</button><h2>${y}年${mo + 1}月</h2><button type="button" data-mon="1" aria-label="下个月"${calMonth >= lastMonth ? ' disabled' : ''}>›</button></div>
  <div class="wk">${'一二三四五六日'.split('').map(c => `<span>${c}</span>`).join('')}</div><div class="grid">${cells}</div>
  <div class="legend"><span><i style="background:rgba(var(--acc-rgb),.3)"></i>颜色越深排得越满</span><span><i></i>任务截止</span><span><i class="sq"></i>项目阶段截止</span></div>`;
  const SD = P.dmap[sel], sms = keyMs(sel);
  h += `<div class="dsel"><h3>${dayFull(sms, now)}</h3><span>${SD ? `已排 ${dur(SD.used)} / 可用 ${dur(SD.avail)}` : ''}</span></div>`;
  const dues = dueOn[sel] || [];
  if (dues.length) h += `<p class="dues">截止：${dues.map(m => esc(m.label)).join('、')}</p>`;
  if (sel < P.today) h += '<div class="empty"><b>这天已经过去了</b></div>';
  else if (!SD) h += '<div class="empty"><b>超出了排程范围</b>目前最远排到最后一个截止日，或者 3 个月后。</div>';
  else {
    const rows = rowsFor(SD, sel === P.today);
    h += rows ? `<p class="hint" style="margin-top:2px">点某一项，可以定时间或挪到别的日子</p>${rows}` : '<div class="empty"><b>这天没有安排</b></div>';
  }
  return h;
}

/* ---------- 清单 ---------- */
function taskItem(t) {
  const inf = P.info[t.id]; let st = '', bad = false;
  if (inf) { if (inf.late) { st = lateText(t); bad = true; } else st = relDay(inf.finish, P.now) + '做完'; }
  const pin = t.pinDate ? ` · 已定在${relDay(keyMs(t.pinDate), P.now)}${t.pinTime ? ' ' + t.pinTime : ''}` : '';
  return `<button type="button" class="item" data-edit="${t.id}"><span class="dot ${impC(t.imp)}"></span><span class="it"><b>${esc(t.title)}</b><small>还需 ${durM(t.mins)} · 截止 ${esc(dueText(t, P.now))}${t.split === false ? ' · 一次做完' : ''}${pin}</small></span><em class="${bad ? 'bad' : ''}">${st}</em></button>`;
}
function projCard(p) {
  const col = pcol[p.id];
  const stages = p.stages.slice().sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  let total = 0, done = 0;
  stages.forEach(s => { const t = Math.round((+s.hours || 0) * 60); total += t; done += s.doneAt ? t : Math.min(t, Math.round(s.doneMins || 0)); });
  const cur = stages.find(s => !s.doneAt && s.dueDate && stageRemain(s) > 0);
  const ci = cur && P.stageInfo[cur.id];
  let sum = '全部阶段都完成了';
  if (cur && ci && ci.quotaToday && ci.quotaToday <= ci.doneToday) sum = `今天的份额完成了：${esc(cur.title)} ${durM(ci.doneToday)}`;
  else if (cur && ci) sum = ci.quotaToday ? `今天：${esc(cur.title)} 还要 ${durM(ci.quotaToday - ci.doneToday)}${ci.doneToday ? `（已做 ${durM(ci.doneToday)}）` : ''}` : `下一步：${esc(cur.title)}，${relDay(keyMs(ci.startKey || P.today), P.now)}开始，每天约 ${durM(ci.perDay)}`;
  else if (stages.some(s => !s.dueDate && !s.doneAt)) sum = '还有阶段没填截止日期';
  const rows = stages.map(s => {
    const i = P.stageInfo[s.id] || {}, t = Math.round((+s.hours || 0) * 60), ms = !t;
    let st = s.dueDate ? md(keyMs(s.dueDate)) : '未定日期', bad = false, cls = '';
    if (s.doneAt) { cls = 'done'; st = '完成'; }
    else if (i.late) { bad = true; st = stageLateText(i); }
    else if (s === cur) { cls = 'cur'; st = `${durM(Math.min(t, s.doneMins || 0))} / ${durM(t)} · ${st}`; }
    return `<button type="button" class="stg ${cls}" data-stage="${s.id}" style="--c:${col}"><span class="sd${s.doneAt ? ' on' : ''}${ms ? ' ms' : ''}"></span><span>${esc(s.title)}</span><em class="${bad ? 'bad' : ''}">${st}</em></button>`;
  }).join('');
  return `<div class="pcard"><button type="button" class="phd" data-proj="${p.id}"><b>${esc(p.title)}</b><span>${total ? Math.round(done / total * 100) : 0}% · 编辑</span></button><div class="pbar"><i style="width:${total ? done / total * 100 : 0}%;background:${col}"></i></div><p class="psum">${sum}</p>${rows}</div>`;
}
function habitItem(h) {
  const n = streak(h), doneT = h.log && h.log[P.today];
  const rule = `${daysTxt(h.days)} · ${h.kind === 'fixed' ? h.time + ' 开始' : PART[h.part || 'any']} · ${durM(h.mins)}`;
  return `<button type="button" class="item" data-habit="${h.id}"><span class="dot hb"></span><span class="it"><b>${esc(h.title)}</b><small>${rule}</small></span><em>${doneT ? '今天已打卡' : n ? `连续 ${n} 天` : ''}</em></button>`;
}
function viewList() {
  const segs = [['tasks', '任务'], ['projects', '项目'], ['habits', '每日'], ['events', '固定'], ['done', '已完成']];
  let h = `<div class="seg" role="group" aria-label="分类">${segs.map(([k, l]) => `<button type="button" data-seg="${k}" aria-pressed="${seg === k}">${l}</button>`).join('')}</div>`;
  if (seg === 'tasks') {
    const list = state.tasks.filter(t => !t.doneAt).sort((a, b) => (P.info[a.id] ? P.info[a.id].finish : 9e15) - (P.info[b.id] ? P.info[b.id].finish : 9e15));
    h += lateCard() + (list.length ? list.map(taskItem).join('') : '<div class="empty"><b>没有待办任务</b>点右下角的 + 添加。</div>');
    if (state.odds.length) h += `<h3 class="sec">零碎事</h3>${state.odds.map(o => `<button type="button" class="item" data-odd="${o.id}"><span class="dot od"></span><span class="it"><b>${esc(o.title)}</b><small>不排进日程，想起来就做</small></span><em></em></button>`).join('')}`;
  } else if (seg === 'projects') {
    h += state.projects.length ? state.projects.map(projCard).join('') : '<div class="empty"><b>还没有项目</b>论文这类要做很久、分好几个阶段的事，可以建成项目。点右下角的 +，选「项目」，里面有论文模板。</div>';
  } else if (seg === 'habits') {
    h += state.habits.length ? state.habits.map(habitItem).join('') : '<div class="empty"><b>还没有每日计划</b>背单词、读书这类每天都做的事加在这里，可以打卡、记连续天数。</div>';
  } else if (seg === 'events') {
    const evs = state.events.slice().sort((a, b) => (a.date + a.start).localeCompare(b.date + b.start));
    h += evs.length ? evs.map(ev => {
      const past = ev.repeat === 'none' && ev.date < P.today, ds = keyMs(ev.date);
      const when = ev.repeat === 'daily' ? '每天' : ev.repeat === 'weekdays' ? '工作日' : ev.repeat === 'weekly' ? '每' + WD[new Date(ds).getDay()] : dayFull(ds, P.now);
      return `<button type="button" class="item${past ? ' past' : ''}" data-ev="${ev.id}"><span class="dot fx"></span><span class="it"><b>${esc(ev.title)}</b><small>${when} ${ev.start}–${ev.end}</small></span><em>${past ? '已过' : ''}</em></button>`;
    }).join('') : '<div class="empty"><b>没有固定安排</b>上班、约客户、开会这类时间定死的事加在这里，排任务时会自动避开。</div>';
  } else {
    const done = state.tasks.filter(t => t.doneAt).sort((a, b) => b.doneAt - a.doneAt);
    h += done.length ? done.slice(0, 100).map(t => `<div class="item"><span class="dot ok"></span><span class="it"><b class="strike">${esc(t.title)}</b><small>${dayFull(t.doneAt, P.now)} ${hhmm(t.doneAt)} 完成</small></span><span class="donebtns"><button type="button" class="sbtn" data-restore="${t.id}">恢复</button><button type="button" class="sbtn del" data-del="${t.id}">删除</button></span></div>`).join('') + '<button type="button" class="sec2 del wide" data-cleardone>清空已完成</button>' : '<div class="empty"><b>还没有完成的任务</b>在「今天」页点圆圈就能打勾。</div>';
  }
  return h;
}

/* ---------- 设置 ---------- */
const winRows = ws => ws.length ? ws.map((w, i) => `<div class="win" data-i="${i}"><input class="in" type="time" data-k="s" value="${w.s}" aria-label="开始时间"><span>至</span><input class="in" type="time" data-k="e" value="${w.e}" aria-label="结束时间"><button type="button" class="x" data-rmwin="${i}" aria-label="删除这个时间段">×</button></div>`).join('') : '<p class="hint">没有时间段，不会安排任务。</p>';
const APPEAR = [['system', '跟随系统'], ['light', '浅色'], ['dark', '深色']];
// 第二套配色「蓝图」：国标安全色里蓝色是「指令、必须遵守」，正好对应「先做这件」；红黄绿已经留给了来不来得及
const PALS = [['orange', '暖橙', '醒目、活力', '#ff5a1f', '#ffffff', '#131110'], ['blue', '蓝图', '冷静、严谨', '#1d5fd1', '#ffffff', '#0b1424']];
function applyTheme() {
  const r = document.documentElement, st = state.settings;
  if (st.appearance === 'light' || st.appearance === 'dark') r.setAttribute('data-mode', st.appearance); else r.removeAttribute('data-mode');
  if (st.palette === 'blue') r.setAttribute('data-pal', 'blue'); else r.removeAttribute('data-pal');
  const dark = st.palette === 'blue' ? '#0b1424' : '#1a1411';
  $$('meta[name=theme-color]').forEach(m => { const isDark = /dark/.test(m.getAttribute('media') || ''); m.setAttribute('content', st.appearance === 'light' ? '#ffffff' : st.appearance === 'dark' ? dark : isDark ? dark : '#ffffff'); });
}
function viewSet() {
  const st = state.settings;
  return `<div class="grp"><h3>什么时候排任务</h3><p>任务只排进这些时间段。上班这类时间用「固定安排」挡掉；某一天不一样，到「今天」页点「改今天」。</p><div data-wins="def">${winRows(st.windows)}</div><button type="button" class="link" data-addwin="def">+ 添加时间段</button><p class="err" id="win-err"></p>
    <span class="f">哪几天排</span><div class="days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" data-day="${d}" aria-pressed="${!!st.days[d]}">${WDS[d]}</button>`).join('')}</div></div>
  <div class="grp"><h3>怎么排普通任务</h3><div class="opt">
    <button type="button" data-mode="imp" aria-pressed="${st.mode !== 'due'}"><b>重要优先</b><span>先做重要的事；不太重要的任务，排在刚好赶得上截止的位置</span></button>
    <button type="button" data-mode="due" aria-pressed="${st.mode === 'due'}"><b>截止优先</b><span>谁先到期先做谁，截止相同时先做重要的</span></button></div>
    <p class="hint">两种方式都不会让别的任务因此错过截止。项目阶段和每日计划按天分配，不受这里影响。</p>
    <span class="f">拆开做时，每段至少</span><div class="chips">${[15, 30, 45, 60].map(m => `<button type="button" data-minb="${m}" aria-pressed="${st.minBlock === m}">${m} 分钟</button>`).join('')}</div></div>
  <div class="grp sm"><h3>外观</h3>
    <div class="setrow"><span>明暗</span><div class="seg segsm" role="group" aria-label="浅色或深色">${APPEAR.map(([k, l]) => `<button type="button" data-appear="${k}" aria-pressed="${(st.appearance || 'system') === k}">${l}</button>`).join('')}</div></div>
    <div class="setrow"><span>配色</span><div class="palrow">${PALS.map(([k, l, , c]) => `<button type="button" data-palette="${k}" aria-pressed="${(st.palette || 'orange') === k}"><i style="background:${c}"></i>${l}</button>`).join('')}</div></div></div>
  <div class="grp sm"><h3>备份</h3><p>数据只保存在这台设备上。换手机或清理浏览器数据之前，先导出一份。</p><div class="acts"><button type="button" class="sec2" data-export>导出备份</button><button type="button" class="sec2" data-import>导入备份</button></div></div>
  <div class="grp sm"><h3>数据</h3><div class="acts">${hasSample() ? '<button type="button" class="sec2" data-clearsample>清除示例</button>' : ''}<button type="button" class="sec2 del" data-clearall>清空全部</button></div></div>
  <p class="ver">排好 第 __VER__ 版</p>`;
}
const VIEWS = { today: viewToday, cal: viewCal, list: viewList, set: viewSet };
function render() {
  applyTheme();
  compute();
  const now = P.now, todo = state.tasks.filter(t => !t.doneAt);
  const doneN = state.tasks.filter(t => t.doneAt && t.doneAt >= sod(now)).length + state.habits.filter(h => h.log && h.log[P.today]).length;
  const heads = {
    today: ['今天', `${md(now)} ${WD[new Date(now).getDay()]} · 还有 ${todo.length} 件事${doneN ? `，今天做完 ${doneN} 件` : ''}`],
    cal: ['日历', '点某一天看当天的安排'],
    list: ['清单', `${todo.length} 个任务 · ${state.odds.length} 件零碎事 · ${state.projects.length} 个项目 · ${state.habits.length} 个每日计划`],
    set: ['设置', '排程规则、备份和外观']
  };
  $('#h1').textContent = heads[tab][0];
  $('#sub').textContent = heads[tab][1];
  $('#view').innerHTML = VIEWS[tab]();
  const slot = $('#mapslot'); if (slot) { slot.replaceWith(mapEl); drawMap(); }
  $$('.tabs button').forEach(b => b.setAttribute('aria-current', b.dataset.tab === tab ? 'page' : 'false'));
  $('#fab').hidden = tab === 'set';
}

/* ---------- 时间段编辑 ---------- */
function readWins(box) {
  const ws = $$('.win', box).map(r => ({ s: $('[data-k=s]', r).value, e: $('[data-k=e]', r).value }));
  for (const w of ws) {
    if (!w.s || !w.e) return { err: '请把开始和结束时间填完整' };
    if (S.hm(w.e) <= S.hm(w.s)) return { err: `${w.s} 至 ${w.e}：结束要晚于开始` };
  }
  return { ws: S.merge(ws.map(w => [S.hm(w.s), S.hm(w.e)])).map(([a, b]) => ({ s: hmStr(a), e: hmStr(b) })) };
}
const rawWins = box => $$('.win', box).map(r => ({ s: $('[data-k=s]', r).value || '09:00', e: $('[data-k=e]', r).value || '10:00' }));
function addWin(ws) {
  const last = ws[ws.length - 1];
  const s = last ? Math.min(S.hm(last.e) + 60, 22 * 60) : 9 * 60;
  ws.push({ s: hmStr(s), e: hmStr(Math.min(s + 120, 23 * 60 + 59)) });
  return ws;
}

/* ---------- 弹出面板 ---------- */
const sheet = $('#sheet'), panel = $('#panel'), scrimEl = $('#scrim');
let sheetT = 0;
const resetSheet = () => { panel.style.transform = ''; panel.style.transition = ''; scrimEl.style.opacity = ''; scrimEl.style.transition = ''; sheet.style.pointerEvents = ''; };
function openSheet(html, mount) {
  clearTimeout(sheetT); resetSheet();
  panel.innerHTML = html; sheet.hidden = false; panel.scrollTop = 0;
  document.body.style.overflow = 'hidden';
  panel.onclick = null; panel.onchange = null; panel.oninput = null;
  if (mount) mount(panel);
}
function finishClose() { sheet.hidden = true; panel.innerHTML = ''; resetSheet(); }
/* 关闭时面板往下滑走、背景淡出，而不是一下子消失 */
function closeSheet() {
  if (sheet.hidden) return;
  document.body.style.overflow = ''; hideGhost();
  if (reduced()) return finishClose();
  sheet.style.pointerEvents = 'none';
  panel.style.transition = 'transform .24s cubic-bezier(.4,0,.9,.6)'; panel.style.transform = 'translateY(105%)';
  scrimEl.style.transition = 'opacity .24s'; scrimEl.style.opacity = '0';
  clearTimeout(sheetT); sheetT = setTimeout(finishClose, 250);
}
/* 跟手拖：按住顶部把手，或内容已经在最上面时往下拉，面板跟着手指走；拉过一段或快速一甩就关，否则弹回去 */
let sd = null;
panel.addEventListener('touchstart', e => {
  if (e.touches.length !== 1 || e.target.closest('input[type=range]')) { sd = null; return; }
  const t = e.touches[0], now = performance.now();
  sd = { x: t.clientX, y: t.clientY, grab: t.clientY - panel.getBoundingClientRect().top < 48, top: panel.scrollTop <= 0, on: false, v: 0, ly: t.clientY, lt: now };
}, { passive: true });
panel.addEventListener('touchmove', e => {
  if (!sd) return;
  const t = e.touches[0], dx = t.clientX - sd.x, dy = t.clientY - sd.y;
  if (!sd.on) {
    if (Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > 8) { sd = null; return; }
    if (Math.abs(dy) < 6) return;
    if (dy > 0 && (sd.grab || (sd.top && panel.scrollTop <= 0))) { sd.on = true; panel.style.transition = 'none'; scrimEl.style.transition = 'none'; }
    else { sd = null; return; }
  }
  if (e.cancelable) e.preventDefault();
  const now = performance.now(), d = Math.max(0, dy);
  sd.v = .7 * sd.v + .3 * ((t.clientY - sd.ly) / Math.max(1, now - sd.lt)); sd.ly = t.clientY; sd.lt = now;
  panel.style.transform = `translateY(${d}px)`;
  scrimEl.style.opacity = String(Math.max(0, 1 - d / Math.max(1, panel.offsetHeight)));
}, { passive: false });
const sheetEnd = () => {
  if (!sd) return;
  const s = sd; sd = null;
  if (!s.on) return;
  const d = Math.max(0, s.ly - s.y);
  if (d > Math.min(150, panel.offsetHeight * .3) || (s.v > .45 && d > 20)) return closeSheet();
  panel.style.transition = 'transform .32s cubic-bezier(.2,.9,.25,1.05)'; panel.style.transform = 'translateY(0)';
  scrimEl.style.transition = 'opacity .32s'; scrimEl.style.opacity = '';
};
panel.addEventListener('touchend', sheetEnd); panel.addEventListener('touchcancel', sheetEnd);
scrimEl.addEventListener('click', closeSheet);
document.addEventListener('keydown', e => { if (e.key === 'Escape' && !sheet.hidden) closeSheet(); });
const KINDS = [['task', '任务'], ['odd', '零碎'], ['project', '项目'], ['habit', '每日'], ['event', '固定']];
const addSeg = kind => `<h2>添加</h2><div class="seg" role="group" aria-label="类型">${KINDS.map(([k, l]) => `<button type="button" data-kind="${k}" aria-pressed="${kind === k}">${l}</button>`).join('')}</div>`;
const openKind = k => ({ task: openTask, odd: openOdd, project: openProject, habit: openHabit, event: openEvent })[k]();
function armDelete(btn, label, fn) {
  if (btn.dataset.armed) return fn();
  btn.dataset.armed = '1'; const old = btn.textContent; btn.textContent = label;
  setTimeout(() => { if (btn.isConnected) { delete btn.dataset.armed; btn.textContent = old; } }, 3000);
}

/* 任务 */
function planLine(t) {
  const inf = P.info[t.id]; if (!inf) return '';
  const first = P.blocks.find(x => x.kind === 'task' && x.id === t.id);
  if (!first) return inf.finish === Infinity ? '<b class="late-t">按现在的可用时间排不下。</b>' : '';
  return `按现在的安排：${relDay(first.s, P.now)} ${hhmm(first.s)} 开始，${relDay(inf.finish - 1, P.now)}做完${inf.late ? `，<b class="late-t">会晚 ${lateLen(inf.lateBy)}</b>` : ''}。`;
}
function openTask(id, pre) {
  const t = id ? byId[id] : null;
  const f = t ? Object.assign({}, t) : Object.assign({ title: '', mins: 60, imp: .55, dueDate: offYmd(1), dueTime: '', split: true }, pre || {});
  const std = IMPS.some(([, v]) => Math.abs(v - f.imp) < .005);
  // 时长尺的刻度：短的地方细，长的地方粗（5 分钟到 20 小时）
  const DUR = [5, 10, 15, 20, 25, 30, 40, 45, 50, 60, 75, 90, 105, 120, 150, 180, 210, 240, 300, 360, 420, 480, 600, 720, 900, 1200];
  const near = m => DUR.reduce((bi, v, i) => Math.abs(v - m) < Math.abs(DUR[bi] - m) ? i : bi, 0);
  const feel = m => m <= 15 ? '顺手的事' : m <= 45 ? '一小会儿' : m <= 90 ? '一节课' : m <= 180 ? '半个下午' : m <= 300 ? '大半天' : m <= 480 ? '一整天' : '要分好几次';
  const QUICK = [['今天', offYmd(0)], ['明天', offYmd(1)], ['后天', offYmd(2)], ['下周一', nextMonYmd()], ['一周后', offYmd(7)]].filter((q, i, a) => a.findIndex(z => z[1] === q[1]) === i); // 周日时「下周一」就是明天，只留一个
  openSheet(`<div class="grab"></div>${t ? `<h2>编辑任务</h2><p class="hint">${planLine(t)}</p>` : addSeg('task')}
  <label class="f" for="f-title">做什么</label><input class="in" id="f-title" maxlength="60" placeholder="比如：剪辑新视频" value="${esc(f.title)}" autocomplete="off">
  <label class="f" for="f-dur">${t ? '还需要多久' : '需要多久'}</label>
  <div class="dur"><div class="durv"><b id="f-durv"></b><span id="f-durf"></span></div>
    <input id="f-dur" class="durr" type="range" min="0" max="${DUR.length - 1}" step="1" value="${near(f.mins)}" aria-label="需要多久">
    <div class="durt"><span>5分</span><span>1小时</span><span>4小时</span><span>20小时</span></div></div>
  <span class="f">重要程度</span>
  <div class="seg imp" id="f-imp" role="group" aria-label="重要程度">${IMPS.map(([l, v]) => `<button type="button" class="${impC(v)}" data-impv="${v}" aria-pressed="${Math.abs(v - f.imp) < .005}">${l}</button>`).join('')}${std ? '' : `<button type="button" class="${impC(f.imp)}" data-impv="${f.imp}" aria-pressed="true">${Math.round(f.imp * 100)}%</button>`}</div>
  <p class="hint">在首页的图上，竖着拖动圆点可以细调。</p>
  <span class="f">截止</span>
  <div class="chips" id="f-quick">${QUICK.map(([l, d]) => `<button type="button" data-d="${d}">${l}</button>`).join('')}</div>
  <div class="two" style="margin-top:10px"><input class="in" id="f-date" type="date" value="${f.dueDate}" aria-label="截止日期"><input class="in" id="f-time" type="time" value="${f.dueTime || ''}" aria-label="截止时间"></div>
  <p class="hint" id="f-th"></p>
  <label class="swr" for="f-split"><span>可以分几次做</span><input class="tog" id="f-split" type="checkbox"${f.split !== false ? ' checked' : ''}></label>
  <p class="hint">关掉后，只会排进一整段连续的空闲时间。</p>
  ${t && t.pinDate ? `<p class="hint">已手动定在${relDay(keyMs(t.pinDate), Date.now())}${t.pinTime ? ' ' + t.pinTime : ''}。<button type="button" class="link" id="f-unpin" style="min-height:32px">取消，恢复自动安排</button></p>` : ''}
  <p class="err" id="f-err"></p>
  <button type="button" class="pri" id="f-save">${t ? '保存' : '添加'}</button>
  ${t ? '<div class="acts"><button type="button" class="sec2" id="f-finish">整个完成</button><button type="button" class="sec2 del" id="f-del">删除</button></div>' : ''}`, p => {
    const R = $('#f-dur', p), D = $('#f-date', p), TM = $('#f-time', p), err = $('#f-err', p);
    let mins0 = Math.max(5, Math.round(f.mins) || 60), moved = false; // 没拖过就保留原来的精确时长（比如 37 分钟）
    const total = () => moved ? DUR[+R.value] : mins0;
    const sync = () => {
      const m = total();
      $('#f-durv', p).textContent = durM(m); $('#f-durf', p).textContent = feel(m);
      R.style.setProperty('--p', (+R.value / (DUR.length - 1) * 100) + '%');
      R.setAttribute('aria-valuetext', durM(m));
      $$('#f-quick button', p).forEach(b => b.setAttribute('aria-pressed', b.dataset.d === D.value));
      $('#f-th', p).innerHTML = TM.value ? '<button type="button" class="link" id="f-clr" style="min-height:32px">去掉具体时间</button>' : '不选时间，就是当天结束前。';
    };
    sync();
    R.addEventListener('input', () => { moved = true; });
    p.oninput = sync; p.onchange = sync;
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.kind && d.kind !== 'task') return openKind(d.kind);
      if (d.impv) return $$('#f-imp button', p).forEach(x => x.setAttribute('aria-pressed', x === b));
      if (d.d) { D.value = d.d; return sync(); }
      if (b.id === 'f-clr') { TM.value = ''; return sync(); }
      if (b.id === 'f-unpin') { closeSheet(); return act('已恢复自动安排', () => { const x = state.tasks.find(z => z.id === t.id); x.pinDate = ''; x.pinTime = ''; }); }
      if (b.id === 'f-save') {
        const title = $('#f-title', p).value.trim(), mins = total(), dueDate = D.value, dueTime = TM.value || '';
        const imp = +$('#f-imp [aria-pressed=true]', p).dataset.impv, split = $('#f-split', p).checked;
        if (!title) { err.textContent = '写一下要做什么'; return; }
        if (mins <= 0) { err.textContent = '需要的时间要大于 0'; return; }
        if (mins > 6000) { err.textContent = '单个任务最长 100 小时，太大的事建议建成项目'; return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(dueDate)) { err.textContent = '选一个截止日期'; return; }
        closeSheet();
        if (t) act('已保存', () => { Object.assign(state.tasks.find(z => z.id === t.id), { title, mins, total: mins, imp, dueDate, dueTime, split, sample: false }); });
        else {
          const nid = uid();
          act(() => {
            const inf = P.info[nid], first = P.blocks.find(x => x.kind === 'task' && x.id === nid);
            if (!inf || !first) return `已添加「${title}」`;
            return inf.late ? `已添加「${title}」，但赶不上截止` : `已添加，${relDay(first.s, P.now)} ${hhmm(first.s)} 开始`;
          }, () => { state.tasks.push({ id: nid, title, mins, total: mins, imp, dueDate, dueTime, split, created: Date.now() }); if (pre && pre.fromOdd) state.odds = state.odds.filter(o => o.id !== pre.fromOdd); });
        }
        return;
      }
      if (b.id === 'f-finish') { closeSheet(); return act(`已完成「${t.title}」`, () => { const x = state.tasks.find(z => z.id === t.id); x.lastMins = x.mins; x.doneAt = Date.now(); x.mins = 0; }); }
      if (b.id === 'f-del') { closeSheet(); return act(`已删除「${t.title}」`, () => { state.tasks = state.tasks.filter(z => z.id !== t.id); }); }
    };
  });
}

/* 零碎事：不排进日程，收在图上右下角 */
function openOdd(id) {
  const o = id ? state.odds.find(x => x.id === id) : null;
  if (id && !o) return;
  openSheet(`<div class="grab"></div>${o ? '<h2>零碎事</h2>' : addSeg('odd')}
  <label class="f" for="o-title">做什么</label><input class="in" id="o-title" maxlength="40" placeholder="比如：去理个发" value="${esc(o ? o.title : '')}" autocomplete="off">
  <p class="hint">两分钟能做完的、想抽空做的事。不排进日程，收在首页图上右下角的圆点里，想起来就做。</p>
  <p class="err" id="o-err"></p>
  ${o ? '<button type="button" class="pri" id="o-done">做了</button><div class="acts"><button type="button" class="sec2" id="o-save">保存修改</button><button type="button" class="sec2" id="o-task">改成要按时做的</button><button type="button" class="sec2 del" id="o-drop">不做了</button></div>' : '<button type="button" class="pri" id="o-save">添加</button>'}`, pn => {
    const err = $('#o-err', pn);
    pn.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.kind && b.dataset.kind !== 'odd') return openKind(b.dataset.kind);
      const title = $('#o-title', pn).value.trim();
      if (b.id === 'o-save') {
        if (!title) { err.textContent = '写一下要做什么'; return; }
        closeSheet();
        if (o) return act('已保存', () => { Object.assign(state.odds.find(x => x.id === o.id), { title, sample: false }); });
        return act(`已放进零碎事`, () => state.odds.push({ id: uid(), title, created: Date.now() }));
      }
      if (b.id === 'o-done') { closeSheet(); return act(`做掉了「${o.title}」`, () => { state.odds = state.odds.filter(x => x.id !== o.id); }); }
      if (b.id === 'o-drop') { closeSheet(); return act(`不做「${o.title}」了`, () => { state.odds = state.odds.filter(x => x.id !== o.id); }); }
      if (b.id === 'o-task') return openTask(null, { title: title || o.title, fromOdd: o.id });
    };
  });
}

/* 项目 */
function openProject(id) {
  const p = id ? pById[id] : null;
  let rows = p ? p.stages.slice().sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999')).map(s => ({ id: s.id, title: s.title, hours: s.hours, dueDate: s.dueDate || '', done: Math.round(s.doneMins || 0), doneAt: s.doneAt })) : [{ id: uid(), title: '', hours: 10, dueDate: '' }];
  const stRows = () => rows.length ? rows.map((r, i) => `<div class="srow"><div class="srh"><span class="sn">${i + 1}</span><input class="in st-t" placeholder="阶段名称" maxlength="40" value="${esc(r.title)}" aria-label="第 ${i + 1} 个阶段名称"><button type="button" class="x" data-rmst="${i}" aria-label="删除这个阶段">×</button></div><div class="srb"><label class="hrsin"><input class="in st-h" type="number" inputmode="decimal" min="0" step="0.5" value="${r.hours}" aria-label="预计小时"><span>小时</span></label><input class="in st-d" type="date" value="${r.dueDate}" aria-label="截止日期"></div>${r.done || r.doneAt ? `<p class="hint">已做 ${durM(r.done)}${r.doneAt ? '，已完成' : ''}</p>` : ''}</div>`).join('') : '<p class="hint">还没有阶段。</p>';
  openSheet(`<div class="grab"></div>${p ? '<h2>编辑项目</h2>' : addSeg('project')}
  <label class="f" for="p-title">项目名称</label><input class="in" id="p-title" maxlength="30" placeholder="比如：毕业论文" value="${esc(p ? p.title : '')}" autocomplete="off">
  <div class="sth"><span class="f">阶段</span><button type="button" class="link" id="p-tpl">填入论文模板</button></div>
  <div id="p-st">${stRows()}</div>
  <button type="button" class="link" id="p-add">+ 添加阶段</button>
  <p class="hint">每个阶段填预计要做几小时、哪天截止。App 会把工时平均分到截止前的每一天，前一个阶段截止后，下一个阶段才开始。工时填 0 表示一个时间节点，比如答辩当天。日期可以以后再补，没填日期的阶段暂时不排。模板里的工时只是参考，按自己的情况改。</p>
  <p class="err" id="p-err"></p>
  <button type="button" class="pri" id="p-save">保存</button>
  ${p ? '<div class="acts"><button type="button" class="sec2 del" id="p-del">删除项目</button></div>' : ''}`, pn => {
    const box = $('#p-st', pn), err = $('#p-err', pn);
    const read = () => { $$('.srow', box).forEach((el, i) => { rows[i].title = $('.st-t', el).value; rows[i].hours = $('.st-h', el).value; rows[i].dueDate = $('.st-d', el).value; }); };
    pn.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.kind && b.dataset.kind !== 'project') return openKind(b.dataset.kind);
      if (b.id === 'p-tpl') {
        read();
        rows = rows.filter(r => String(r.title).trim() || r.dueDate || r.done).concat(THESIS.map(([t, h]) => ({ id: uid(), title: t, hours: h, dueDate: '' })));
        box.innerHTML = stRows();
        if (!$('#p-title', pn).value.trim()) $('#p-title', pn).value = '毕业论文';
        err.textContent = ''; return;
      }
      if (b.id === 'p-add') { read(); rows.push({ id: uid(), title: '', hours: 10, dueDate: '' }); box.innerHTML = stRows(); return; }
      if ('rmst' in b.dataset) { read(); rows.splice(+b.dataset.rmst, 1); box.innerHTML = stRows(); return; }
      if (b.id === 'p-save') {
        read();
        const title = $('#p-title', pn).value.trim();
        if (!title) { err.textContent = '写一下项目名称'; return; }
        const kept = rows.filter(r => String(r.title).trim() || r.dueDate);
        if (!kept.length) { err.textContent = '至少加一个阶段'; return; }
        for (let i = 0; i < kept.length; i++) {
          const r = kept[i], h = r.hours === '' ? NaN : +r.hours;
          if (!String(r.title).trim()) { err.textContent = `第 ${rows.indexOf(r) + 1} 个阶段没写名称`; return; }
          if (!(h >= 0) || h > 2000) { err.textContent = `「${r.title}」的工时不对，填 0 到 2000 之间的数`; return; }
        }
        const old = {}; if (p) p.stages.forEach(s => { old[s.id] = s; });
        const stages = kept.map(r => Object.assign({}, old[r.id] || { id: r.id, doneMins: 0, log: {} }, { title: String(r.title).trim(), hours: +r.hours, dueDate: r.dueDate || '' }))
          .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
        closeSheet();
        const pid = p ? p.id : uid();
        seg = 'projects';
        act(() => {
          const pr = pById[pid]; if (!pr) return '已保存';
          const today = pr.stages.reduce((a, s) => { const i = P.stageInfo[s.id]; return a + (i ? Math.max(0, i.quotaToday - i.doneToday) : 0); }, 0);
          const late = pr.stages.filter(s => P.stageInfo[s.id] && P.stageInfo[s.id].late).length;
          return late ? `已保存，有 ${late} 个阶段赶不上截止` : today ? `已保存，今天排了 ${durM(today)}` : '已保存';
        }, () => {
          if (p) Object.assign(state.projects.find(x => x.id === pid), { title, stages });
          else state.projects.push({ id: pid, title, stages, created: Date.now() });
        });
        return;
      }
      if (b.id === 'p-del') return armDelete(b, '再点一次，删除整个项目', () => { closeSheet(); act(`已删除「${p.title}」`, () => { state.projects = state.projects.filter(x => x.id !== p.id); }); });
    };
  });
}
function openStage(id) {
  const x = sById[id]; if (!x) return;
  const { s, p } = x, i = P.stageInfo[id] || {}, col = pcol[p.id];
  const t = Math.round((+s.hours || 0) * 60), done = Math.min(t, Math.round(s.doneMins || 0));
  let planTxt = '';
  if (s.doneAt) planTxt = '这个阶段已经完成。';
  else if (!s.dueDate) planTxt = '还没定截止日期，暂时不排。到「编辑项目」里补上日期。';
  else if (!t) planTxt = '这是一个时间节点，不安排工作量，会在日历上标出来。';
  else if (i.overdue) planTxt = '已经过了截止日期，剩下的工时都排在今天。可以到「编辑项目」里延后截止。';
  else if (i.noDays) planTxt = '截止前没有可用的日子，到「编辑项目」里调整日期。';
  else if (i.quotaToday) planTxt = `今天要做 ${durM(i.quotaToday)}${i.doneToday ? `，已做 ${durM(i.doneToday)}` : ''}。${i.N > 1 ? `之后每天约 ${durM(i.perDay)}，共 ${i.N} 天。` : ''}`;
  else if (i.startKey) planTxt = `${dayFull(keyMs(i.startKey), P.now)}开始，每天约 ${durM(i.perDay)}，共 ${i.N} 天。`;
  if (i.late && i.leftM) planTxt += ` 按现在的可用时间，还差 ${durM(i.leftM)} 排不进去。`;
  openSheet(`<div class="grab"></div><h2>${esc(s.title)}</h2><p class="hint">${esc(p.title)} · ${s.dueDate ? '截止 ' + dayFull(keyMs(s.dueDate), P.now) : '未定截止日期'}</p>
  ${t ? `<div class="big2"><b>${durM(done)}</b> / ${durM(t)}</div><div class="bar"><i style="width:${t ? done / t * 100 : 0}%;background:${col}"></i></div>` : ''}
  <p class="psum" style="margin-top:10px">${planTxt}</p>
  ${t && !s.doneAt ? `<span class="f">记录做了多少（没在 App 里打勾的，可以在这补记）</span><div class="chips">${[30, 60, 120].map(m => `<button type="button" data-add="${m}">+${durShort(m)}</button>`).join('')}<button type="button" data-add="-30">−30分</button></div>` : ''}
  <div class="acts" style="margin-top:18px"><button type="button" class="sec2" id="s-done">${s.doneAt ? '取消完成' : '标记这个阶段完成'}</button><button type="button" class="sec2" id="s-edit">编辑项目</button></div>`, pn => {
    pn.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.add) {
        const m = +b.dataset.add; closeSheet();
        return act(() => { const y = sById[id]; return y.s.doneAt ? `「${y.s.title}」完成了` : `已记录，还剩 ${durM(stageRemain(y.s))}`; }, () => {
          const y = state.projects.find(q => q.id === p.id).stages.find(q => q.id === id);
          y.doneMins = Math.max(0, (y.doneMins || 0) + m); y.log = y.log || {};
          y.log[P.today] = Math.max(0, (y.log[P.today] || 0) + m);
          if (y.doneMins >= Math.round(y.hours * 60)) y.doneAt = Date.now();
        });
      }
      if (b.id === 's-done') { closeSheet(); return act(s.doneAt ? '已取消完成' : `「${s.title}」完成了`, () => { const y = state.projects.find(q => q.id === p.id).stages.find(q => q.id === id); y.doneAt = y.doneAt ? null : Date.now(); }); }
      if (b.id === 's-edit') return openProject(p.id);
    };
  });
}

/* 每日计划 */
function openHabit(id) {
  const h = id ? hById[id] : null;
  const f = h ? Object.assign({}, h) : { title: '', mins: 30, kind: 'flex', part: 'any', time: '08:00', days: ALLD.slice() };
  const DUR = [10, 15, 20, 30, 45, 60];
  openSheet(`<div class="grab"></div>${h ? '<h2>编辑每日计划</h2>' : addSeg('habit')}
  <label class="f" for="h-title">做什么</label><input class="in" id="h-title" maxlength="40" placeholder="比如：背单词" value="${esc(f.title)}" autocomplete="off">
  <span class="f">每次多久</span><div class="chips" id="h-durs">${DUR.map(m => `<button type="button" data-m="${m}">${durShort(m)}</button>`).join('')}</div>
  <div class="hm"><input class="in" id="h-min" type="number" inputmode="numeric" min="5" max="600" value="${f.mins}" aria-label="分钟"><span>分钟</span></div>
  <span class="f">怎么安排</span><div class="seg" id="h-kind" role="group" aria-label="安排方式" style="margin-top:0"><button type="button" data-k="flex" aria-pressed="${f.kind !== 'fixed'}">灵活时间</button><button type="button" data-k="fixed" aria-pressed="${f.kind === 'fixed'}">固定时间</button></div>
  <div id="h-flex"><span class="f">放在哪个时段</span><div class="seg" id="h-part" role="group" aria-label="时段" style="margin-top:0">${Object.keys(PART).map(k => `<button type="button" data-part="${k}" aria-pressed="${(f.part || 'any') === k}">${k === 'any' ? '不限' : PART[k]}</button>`).join('')}</div><p class="hint">App 会在这个时段里找空。早上 5–12 点，下午 12–18 点，晚上 18 点以后。</p></div>
  <div id="h-fixed"><label class="f" for="h-time">每天几点开始</label><input class="in" id="h-time" type="time" value="${f.time || '08:00'}"><p class="hint">固定时间可以不在「可用时间」里，比如早上 7:30。</p></div>
  <span class="f">哪几天</span><div class="days" id="h-days">${[1, 2, 3, 4, 5, 6, 0].map(d => `<button type="button" data-hd="${d}" aria-pressed="${!!(f.days || ALLD)[d]}">${WDS[d]}</button>`).join('')}</div>
  ${h ? `<p class="hint">连续打卡 ${streak(h)} 天，累计 ${Object.keys(h.log || {}).length} 天。</p>` : ''}
  <p class="err" id="h-err"></p>
  <button type="button" class="pri" id="h-save">${h ? '保存' : '添加'}</button>
  ${h ? '<div class="acts"><button type="button" class="sec2 del" id="h-del">删除</button></div>' : ''}`, pn => {
    const M = $('#h-min', pn), err = $('#h-err', pn);
    const sync = () => {
      const fixed = $('#h-kind [aria-pressed=true]', pn).dataset.k === 'fixed';
      $('#h-flex', pn).hidden = fixed; $('#h-fixed', pn).hidden = !fixed;
      $$('#h-durs button', pn).forEach(b => b.setAttribute('aria-pressed', +b.dataset.m === +M.value));
    };
    sync(); pn.oninput = sync;
    pn.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.kind && d.kind !== 'habit') return openKind(d.kind);
      if (d.m) { M.value = d.m; return sync(); }
      if (d.k) { $$('#h-kind button', pn).forEach(x => x.setAttribute('aria-pressed', x === b)); return sync(); }
      if (d.part) return $$('#h-part button', pn).forEach(x => x.setAttribute('aria-pressed', x === b));
      if (d.hd) return b.setAttribute('aria-pressed', b.getAttribute('aria-pressed') !== 'true');
      if (b.id === 'h-save') {
        const title = $('#h-title', pn).value.trim(), mins = parseInt(M.value, 10);
        const kind = $('#h-kind [aria-pressed=true]', pn).dataset.k, part = $('#h-part [aria-pressed=true]', pn).dataset.part, time = $('#h-time', pn).value;
        const days = [0, 1, 2, 3, 4, 5, 6].map(i => $(`#h-days [data-hd="${i}"]`, pn).getAttribute('aria-pressed') === 'true' ? 1 : 0);
        if (!title) { err.textContent = '写一下要做什么'; return; }
        if (!(mins >= 5 && mins <= 600)) { err.textContent = '每次时长填 5 到 600 分钟'; return; }
        if (kind === 'fixed' && !time) { err.textContent = '选一个开始时间'; return; }
        if (kind === 'fixed' && S.hm(time) + mins > 24 * 60) { err.textContent = '结束时间超过了午夜，往前调一点'; return; }
        if (!days.some(Boolean)) { err.textContent = '至少选一天'; return; }
        closeSheet();
        seg = 'habits';
        const data = { title, mins, kind, part, time: kind === 'fixed' ? time : '', days, sample: false };
        if (h) act('已保存', () => { Object.assign(state.habits.find(z => z.id === h.id), data); });
        else act(`已添加「${title}」`, () => state.habits.push(Object.assign({ id: uid(), start: P.today, log: {} }, data)));
        return;
      }
      if (b.id === 'h-del') return armDelete(b, '再点一次，删除并清掉打卡记录', () => { closeSheet(); act(`已删除「${h.title}」`, () => { state.habits = state.habits.filter(z => z.id !== h.id); }); });
    };
  });
}

/* 固定安排 */
function openEvent(id) {
  const ev = id ? state.events.find(e => e.id === id) : null;
  let f = ev ? Object.assign({}, ev) : null;
  if (!f) {
    const n = new Date(); let m = Math.ceil((n.getHours() * 60 + n.getMinutes() + 1) / 30) * 30, date = offYmd(0);
    if (m > 22 * 60) { m = 15 * 60; date = offYmd(1); }
    f = { title: '', date, start: hmStr(m), end: hmStr(m + 60), repeat: 'none' };
  }
  openSheet(`<div class="grab"></div>${ev ? '<h2>编辑固定安排</h2>' : addSeg('event')}
  <label class="f" for="e-title">什么事</label><input class="in" id="e-title" maxlength="60" placeholder="比如：上班、客户看车" value="${esc(f.title)}" autocomplete="off">
  <label class="f" for="e-date">日期</label><input class="in" id="e-date" type="date" value="${f.date}">
  <div class="two"><div><label class="f" for="e-s">开始</label><input class="in" id="e-s" type="time" value="${f.start}"></div><div><label class="f" for="e-e">结束</label><input class="in" id="e-e" type="time" value="${f.end}"></div></div>
  <span class="f">重复</span>
  <div class="seg" id="e-rep" role="group" aria-label="重复" style="margin-top:0">${[['none', '不重复'], ['daily', '每天'], ['weekdays', '工作日'], ['weekly', '每周']].map(([k, l]) => `<button type="button" data-rep="${k}" aria-pressed="${f.repeat === k}">${l}</button>`).join('')}</div>
  <p class="hint">这段时间不会安排任务。重复的安排从上面的日期开始算。</p>
  <p class="err" id="e-err"></p>
  <button type="button" class="pri" id="e-save">${ev ? '保存' : '添加'}</button>
  ${ev ? '<div class="acts"><button type="button" class="sec2 del" id="e-del">删除</button></div>' : ''}`, p => {
    const err = $('#e-err', p);
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      const d = b.dataset;
      if (d.kind && d.kind !== 'event') return openKind(d.kind);
      if (d.rep) return $$('#e-rep button', p).forEach(x => x.setAttribute('aria-pressed', x === b));
      if (b.id === 'e-save') {
        const title = $('#e-title', p).value.trim(), date = $('#e-date', p).value, start = $('#e-s', p).value, end = $('#e-e', p).value;
        const repeat = $('#e-rep [aria-pressed=true]', p).dataset.rep;
        if (!title) { err.textContent = '写一下是什么事'; return; }
        if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) { err.textContent = '选一个日期'; return; }
        if (!start || !end || S.hm(end) <= S.hm(start)) { err.textContent = '结束时间要晚于开始时间'; return; }
        closeSheet();
        if (ev) act('已保存', () => { Object.assign(state.events.find(z => z.id === ev.id), { title, date, start, end, repeat, sample: false }); });
        else act(`已添加「${title}」，这段时间不会排任务`, () => state.events.push({ id: uid(), title, date, start, end, repeat }));
        return;
      }
      if (b.id === 'e-del') { closeSheet(); act(`已删除「${ev.title}」`, () => { state.events = state.events.filter(z => z.id !== ev.id); }); }
    };
  });
}

/* 某一段的调整：定时间、挪日子、取消固定 */
function setPin(k, id, key, tm) {
  if (k === 'task') { const t = state.tasks.find(x => x.id === id); t.pinDate = key; t.pinTime = tm; }
  else { const m = state.dayPins[key] = state.dayPins[key] || {}; m[k + ':' + id] = tm; }
}
function clearPin(k, id, key) {
  if (k === 'task') { const t = state.tasks.find(x => x.id === id); t.pinDate = ''; t.pinTime = ''; }
  else if (state.dayPins[key]) { delete state.dayPins[key][k + ':' + id]; if (!Object.keys(state.dayPins[key]).length) delete state.dayPins[key]; }
}
function pinMsg(k, id, key, tm) {
  const D = P.dmap[key], b = D && D.blocks.find(x => x.kind === k && x.id === id && x.pinned === 'time');
  if (!b) return `已定在 ${tm}`;
  const clash = D.blocks.find(x => x !== b && x.s < b.e && x.e > b.s && (x.kind === 'event' || x.kind === 'fhabit' || x.pinned === 'time'));
  if (!clash) return `已定在 ${tm}`;
  const name = clash.kind === 'event' ? (state.events.find(e => e.id === clash.id) || {}).title : clash.kind === 'task' ? (byId[clash.id] || {}).title : clash.kind === 'stage' ? (sById[clash.id] || { s: {} }).s.title : (hById[clash.id] || {}).title;
  return `已定在 ${tm}，但和「${name || '另一件事'}」时间重叠`;
}
function openBlock(D, k, id, s, e) {
  const isT = k === 'task', isS = k === 'stage', isH = k === 'habit' || k === 'fhabit';
  const b = D.blocks.find(x => x.kind === k && x.id === id && x.s === s) || { kind: k, id, s, e };
  const name = isT ? (byId[id] || {}).title : isS ? (sById[id] || { s: {} }).s.title : (hById[id] || {}).title;
  if (!name) return;
  const len = b.e - b.s, futureHabit = isH && D.key > P.today, done = k === 'fhabit' && b.done;
  const pinTxt = b.pinned === 'time' ? ' · 已定时' : b.pinned === 'day' ? ' · 已定在这天' : '';
  openSheet(`<div class="grab"></div><h2>${esc(name)}</h2><p class="hint">${dayFull(D.d0, P.now)} ${hhmm(b.s)}–${hhmm(b.e)} · ${dur(len)}${pinTxt}</p>
  ${futureHabit ? '' : `<button type="button" class="pri" id="b-done" style="margin-top:16px">${isH ? (done ? '撤回打卡' : '打卡') : '完成这一段'}</button>`}
  ${k !== 'fhabit' ? `<span class="f">定在某个时间${isT ? '' : '（只改这一天）'}</span><div class="pinrow"><input class="in" id="b-time" type="time" value="${hhmm(b.s)}" aria-label="开始时间"><button type="button" class="sec2" id="b-pin">定下</button></div>` : '<p class="hint" style="margin-top:14px">这是固定时间的每日计划，改时间请点「编辑」。</p>'}
  ${isT ? `<span class="f">挪到另一天</span><div class="pinrow"><input class="in" id="b-date" type="date" min="${P.today}" value="${D.key}" aria-label="日期"><button type="button" class="sec2" id="b-move">挪过去</button></div><p class="hint">挪过去之后，会在那天的空闲时间里自动排。</p>` : ''}
  <p class="err" id="b-err"></p>
  <div class="acts">${b.pinned ? '<button type="button" class="sec2" id="b-unpin">取消固定</button>' : ''}<button type="button" class="sec2" id="b-edit">${isT ? '编辑任务' : isS ? '查看阶段' : '编辑每日计划'}</button></div>`, pn => {
    const err = $('#b-err', pn);
    pn.onclick = ev => {
      const btn = ev.target.closest('button'); if (!btn) return;
      if (btn.id === 'b-done') { closeSheet(); return tickData(D.key, k, id, len, done); }
      if (btn.id === 'b-pin') {
        const tm = $('#b-time', pn).value;
        if (!tm) { err.textContent = '选一个时间'; return; }
        const st = S.at(new Date(D.d0), S.hm(tm));
        if (st + len <= P.now) { err.textContent = '这个时间已经过去了'; return; }
        if (S.hm(tm) * 6e4 + len > 864e5) { err.textContent = '这样会排到第二天凌晨，往前调一点'; return; }
        closeSheet();
        return act(() => pinMsg(k, id, D.key, tm), () => setPin(k, id, D.key, tm));
      }
      if (btn.id === 'b-move') {
        const d = $('#b-date', pn).value;
        if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < P.today) { err.textContent = '选今天或以后的日子'; return; }
        closeSheet();
        return act(() => { const inf = P.info[id]; return `已挪到${dayFull(keyMs(d), P.now)}${inf && inf.late ? '，但会晚于截止' : ''}`; }, () => { const t = state.tasks.find(x => x.id === id); t.pinDate = d; t.pinTime = ''; });
      }
      if (btn.id === 'b-unpin') { closeSheet(); return act('已取消固定，恢复自动安排', () => clearPin(k, id, D.key)); }
      if (btn.id === 'b-edit') return isT ? openTask(id) : isS ? openStage(id) : openHabit(id);
    };
  });
}

/* 今天的可用时间 */
function openToday() {
  const today = new Date(P.now), key = P.today;
  let ws = (state.settings.overrides[key] || S.windowsFor(today, Object.assign({}, state.settings, { overrides: {} }))).map(w => Object.assign({}, w));
  openSheet(`<div class="grab"></div><h2>今天的可用时间</h2><p class="hint">只改今天，明天恢复默认设置。</p><div data-wins="today" style="margin-top:14px">${winRows(ws)}</div><button type="button" class="link" data-addwin="today">+ 添加时间段</button><p class="err" id="tw-err"></p><button type="button" class="pri" id="tw-save">保存</button><div class="acts"><button type="button" class="sec2" id="tw-off">今天不安排</button><button type="button" class="sec2" id="tw-reset">恢复默认</button></div>`, p => {
    const box = $('[data-wins=today]', p), err = $('#tw-err', p);
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.dataset.addwin) { ws = addWin(rawWins(box)); box.innerHTML = winRows(ws); return; }
      if ('rmwin' in b.dataset) { ws = rawWins(box); ws.splice(+b.dataset.rmwin, 1); box.innerHTML = winRows(ws); return; }
      if (b.id === 'tw-save') { const r = readWins(box); if (r.err) { err.textContent = r.err; return; } closeSheet(); return act('已更新今天的可用时间', () => { state.settings.overrides[key] = r.ws; }); }
      if (b.id === 'tw-off') { closeSheet(); return act('今天不再安排任务', () => { state.settings.overrides[key] = []; }); }
      if (b.id === 'tw-reset') { closeSheet(); return act('今天恢复默认时间', () => { delete state.settings.overrides[key]; }); }
    };
  });
}

/* 备份 */
function openExport() {
  const txt = JSON.stringify(state);
  openSheet(`<div class="grab"></div><h2>导出备份</h2><p class="hint">把这段文字存好，比如发到自己的微信。以后在「导入备份」里粘贴，就能全部恢复。</p><textarea class="in" id="ex-t" readonly style="margin-top:12px">${esc(txt)}</textarea><div class="acts"><button type="button" class="sec2" id="ex-copy">复制</button><button type="button" class="sec2" id="ex-dl">存成文件</button></div><p class="err okm" id="ex-msg"></p>`, p => {
    const msg = $('#ex-msg', p), ta = $('#ex-t', p);
    p.onclick = async e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'ex-copy') {
        try { await navigator.clipboard.writeText(txt); msg.textContent = '已复制'; }
        catch (x) { ta.focus(); ta.select(); try { msg.textContent = document.execCommand('copy') ? '已复制' : '请长按文字，手动全选复制'; } catch (y) { msg.textContent = '请长按文字，手动全选复制'; } }
      }
      if (b.id === 'ex-dl') {
        try { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([txt], { type: 'application/json' })); a.download = `排好备份-${S.ymd(new Date())}.json`; document.body.appendChild(a); a.click(); a.remove(); msg.textContent = '如果没有弹出保存，请改用「复制」'; }
        catch (x) { msg.textContent = '这里不能存文件，请改用「复制」'; }
      }
    };
  });
}
function openImport() {
  openSheet(`<div class="grab"></div><h2>导入备份</h2><p class="hint">粘贴之前导出的文字，或者选择备份文件。导入会替换现在的全部数据。</p><textarea class="in" id="im-t" placeholder="在这里粘贴备份" style="margin-top:12px"></textarea><label class="f" for="im-f">或者选择文件</label><input id="im-f" type="file" accept=".json,application/json,text/plain"><p class="err" id="im-err"></p><button type="button" class="pri" id="im-go">导入</button>`, p => {
    const ta = $('#im-t', p), err = $('#im-err', p);
    $('#im-f', p).onchange = e => { const file = e.target.files[0]; if (!file) return; const r = new FileReader(); r.onload = () => { ta.value = r.result; }; r.readAsText(file); };
    p.onclick = e => {
      const b = e.target.closest('button'); if (!b || b.id !== 'im-go') return;
      let data; try { data = JSON.parse(ta.value); } catch (x) { err.textContent = '内容不对，请粘贴完整的备份文字'; return; }
      if (!data || !Array.isArray(data.tasks)) { err.textContent = '这不是「排好」的备份'; return; }
      closeSheet(); act('已导入备份', () => { state = normalize(data); });
    };
  });
}

/* ---------- 打勾 ---------- */
function tickData(day, kind, id, len, undo) {
  const m = Math.round(len / 6e4);
  if (kind === 'task') {
    const t = byId[id]; if (!t) return;
    const whole = t.mins - m <= 0;
    return act(whole ? `已完成「${t.title}」` : `已完成一段，「${t.title}」还需 ${durM(t.mins - m)}`, () => {
      const x = state.tasks.find(z => z.id === id);
      if (x.mins - m <= 0) { x.lastMins = x.mins; x.doneAt = Date.now(); x.mins = 0; x.pinDate = ''; x.pinTime = ''; } else x.mins -= m;
    });
  }
  if (kind === 'stage') {
    return act(() => { const y = sById[id]; return !y ? '已记录' : y.s.doneAt ? `「${y.s.title}」这个阶段完成了` : `已记录 ${durM(m)}，这个阶段还剩 ${durM(stageRemain(y.s))}`; }, () => {
      const y = sById[id].s; y.doneMins = (y.doneMins || 0) + m; y.log = y.log || {};
      y.log[P.today] = (y.log[P.today] || 0) + m;
      if (y.doneMins >= Math.round(y.hours * 60)) y.doneAt = Date.now();
    });
  }
  if (undo) return act('已撤回打卡', () => { const h = state.habits.find(x => x.id === id); if (h.log) delete h.log[day]; });
  return act(() => `打卡成功，连续 ${streak(hById[id])} 天`, () => { const h = state.habits.find(x => x.id === id); h.log = h.log || {}; h.log[day] = 1; });
}
function tick(btn) {
  const [day, kind, id, len, done] = btn.dataset.tick.split('|');
  const row = btn.closest('.row,.nxc,.orow');
  if (btn.classList.contains('hchip')) btn.classList.add('on');
  if (row && done !== '1') row.classList.add('ticking');
  if (done !== '1' && kind === 'task' && byId[id] && byId[id].mins - Math.round(+len / 6e4) <= 0) popDot('task', id);
  setTimeout(() => tickData(day, kind, id, +len, done === '1'), reduced() || done === '1' ? 0 : 280);
}

/*MAP*/

/* ---------- 交互 ---------- */
let armT;
$('#view').addEventListener('click', e => {
  const el = e.target.closest('button,[data-blk],[data-ev],[data-edit]'); if (!el) return;
  const d = el.dataset;
  if (d.tick) return tick(el);
  if (d.blk) { const [key, k, id, s, en] = d.blk.split('|'); const D = P.dmap[key]; if (D) openBlock(D, k, id, +s, +en); return; }
  if (d.cal) { calSel = d.cal; return render(); }
  if (d.mon) { const m = S.parseYmd(calMonth); m.setMonth(m.getMonth() + +d.mon); calMonth = S.ymd(m); calSel = ''; const first = S.ymd(m); if (first > P.today) calSel = first; return render(); }
  if ('today' in d) return openToday();
  if ('clearsample' in d) return act('已清除示例', () => { state.tasks = state.tasks.filter(t => !t.sample); state.events = state.events.filter(x => !x.sample); state.habits = state.habits.filter(x => !x.sample); state.odds = state.odds.filter(x => !x.sample); });
  if (d.seg) { seg = d.seg; return render(); }
  if (d.restore) return act('已恢复', () => { const x = state.tasks.find(z => z.id === d.restore); x.doneAt = null; x.mins = x.lastMins || x.total || 30; });
  if ('omore' in d) { orderAll = !orderAll; return render(); }
  if (d.unlog) return act('已撤回打卡', () => { const h = state.habits.find(z => z.id === d.unlog); if (h && h.log) delete h.log[P.today]; });
  if (d.del) return act('已删除', () => { state.tasks = state.tasks.filter(z => z.id !== d.del); });
  if ('cleardone' in d) return act('已清空已完成', () => { state.tasks = state.tasks.filter(z => !z.doneAt); });
  if (d.day) return act(null, () => { const k = +d.day; state.settings.days[k] = state.settings.days[k] ? 0 : 1; });
  if (d.mode) return act(null, () => { state.settings.mode = d.mode; });
  if (d.appear) return act(null, () => { state.settings.appearance = d.appear; });
  if (d.palette) return act(null, () => { state.settings.palette = d.palette; });
  if (d.minb) return act(null, () => { state.settings.minBlock = +d.minb; });
  if (d.addwin) { const ws = addWin(rawWins($('[data-wins=def]'))); return applyDefWins(ws); }
  if ('rmwin' in d) { const ws = rawWins($('[data-wins=def]')); ws.splice(+d.rmwin, 1); return applyDefWins(ws); }
  if ('export' in d) return openExport();
  if ('import' in d) return openImport();
  if ('clearall' in d) {
    if (el.dataset.armed) { clearTimeout(armT); return act('已清空全部数据', () => { state.tasks = []; state.events = []; state.projects = []; state.habits = []; state.odds = []; state.dayPins = {}; state.settings.overrides = {}; }); }
    el.dataset.armed = '1'; el.textContent = '再点一次确认清空';
    armT = setTimeout(() => { delete el.dataset.armed; el.textContent = '清空全部'; }, 3000);
    return;
  }
  if (d.proj) return openProject(d.proj);
  if (d.stage) return openStage(d.stage);
  if (d.habit) return openHabit(d.habit);
  if (d.odd) return openOdd(d.odd);
  if (d.edit) return openTask(d.edit);
  if (d.ev) return openEvent(d.ev);
});
function applyDefWins(ws) {
  const box = $('[data-wins=def]'); box.innerHTML = winRows(ws);
  const r = readWins(box), err = $('#win-err');
  if (r.err) { err.textContent = r.err; return; }
  err.textContent = '';
  state.settings.windows = r.ws; save(); compute();
}
$('#view').addEventListener('change', e => {
  const box = e.target.closest('[data-wins=def]'); if (!box) return;
  const r = readWins(box), err = $('#win-err');
  if (r.err) { err.textContent = r.err; return; }
  err.textContent = '';
  state.settings.windows = r.ws; save(); compute();
});
$$('.tabs button').forEach(b => b.addEventListener('click', () => { tab = b.dataset.tab; pset('tab', tab); window.scrollTo(0, 0); render(); }));
$('#fab').addEventListener('click', () => { if (tab === 'list' && seg === 'projects') return openProject(); if (tab === 'list' && seg === 'habits') return openHabit(); if (tab === 'list' && seg === 'events') return openEvent(); openTask(); });
setInterval(() => { if (!document.hidden && tab !== 'set' && sheet.hidden) render(); }, 30000);
document.addEventListener('visibilitychange', () => { if (!document.hidden && tab !== 'set' && sheet.hidden) render(); });
render();
/*PWA*/
}
