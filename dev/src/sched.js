/* 排程核心：纯函数，不碰界面 */
const Sched = (() => {
  const MIN = 6e4, DAY = 864e5;
  const pad = n => String(n).padStart(2, '0');
  const ymd = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const parseYmd = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const hm = s => { const [h, m] = s.split(':').map(Number); return h * 60 + m; };
  const at = (day, mins) => new Date(day.getFullYear(), day.getMonth(), day.getDate(), 0, mins).getTime();
  // 'YYYY-MM-DD' + 'HH:MM'（可空，空 = 当天 23:59）
  const dueMs = (date, time) => at(parseYmd(date), time ? hm(time) : 23 * 60 + 59);
  const addDay = (key, n) => { const d = parseYmd(key); d.setDate(d.getDate() + n); return ymd(d); };
  const ceilQ = (m, q = 15) => Math.ceil(m / q - 1e-9) * q;
  const ALL = [1, 1, 1, 1, 1, 1, 1];
  const PARTS = { any: [0, 1440], am: [300, 720], pm: [720, 1080], eve: [1080, 1440] };

  function merge(list) {
    const a = list.filter(([s, e]) => e > s).sort((x, y) => x[0] - y[0]);
    const out = [];
    for (const iv of a) {
      const last = out[out.length - 1];
      if (last && iv[0] <= last[1]) last[1] = Math.max(last[1], iv[1]);
      else out.push([iv[0], iv[1]]);
    }
    return out;
  }
  function subtract(free, busy) {
    let res = free.map(x => x.slice());
    for (const [bs, be] of busy) {
      const next = [];
      for (const [s, e] of res) {
        if (be <= s || bs >= e) { next.push([s, e]); continue; }
        if (bs > s) next.push([s, bs]);
        if (be < e) next.push([be, e]);
      }
      res = next;
    }
    return res;
  }
  // 从第 i 段空闲里挖掉 [a,b]，返回剩下几段
  function cut(free, i, a, b) {
    const [s, e] = free[i], parts = [];
    if (a > s) parts.push([s, a]);
    if (b < e) parts.push([b, e]);
    free.splice(i, 1, ...parts);
    return parts.length;
  }
  // 在 [lo,hi] 内从最早的空闲里拿 need 毫秒
  function take(free, need, lo, hi, split, minBlock) {
    const pieces = [];
    if (!split) {
      for (let i = 0; i < free.length; i++) {
        const s = Math.max(free[i][0], lo), e = Math.min(free[i][1], hi);
        if (e - s >= need) { pieces.push([s, s + need]); cut(free, i, s, s + need); return { pieces, left: 0 }; }
      }
      return { pieces, left: need };
    }
    for (let i = 0; i < free.length && need > 0; i++) {
      const s = Math.max(free[i][0], lo), e = Math.min(free[i][1], hi), L = e - s;
      if (L <= 0 || (L < minBlock && L < need)) continue;
      const t = Math.min(L, need);
      pieces.push([s, s + t]); need -= t;
      if (cut(free, i, s, s + t) === 0) i--;
    }
    return { pieces, left: need };
  }

  function eventsOn(day, events) {
    const key = ymd(day), wd = day.getDay(), out = [];
    for (const ev of events) {
      if (!ev.date || key < ev.date) continue;
      const r = ev.repeat;
      const hit = r === 'daily' || (r === 'weekdays' && wd >= 1 && wd <= 5) || (r === 'weekly' && parseYmd(ev.date).getDay() === wd) || ev.date === key;
      if (hit) out.push({ ev, s: at(day, hm(ev.start)), e: at(day, hm(ev.end)) });
    }
    return out.sort((a, b) => a.s - b.s);
  }
  function windowsFor(day, st) {
    const key = ymd(day);
    if (st.overrides && st.overrides[key]) return st.overrides[key];
    return st.days[day.getDay()] ? st.windows : [];
  }
  const habitActive = (h, day) => ymd(day) >= (h.start || '0000') && !!(h.days || ALL)[day.getDay()];

  // 按给定顺序把普通任务填进空闲：可拆的占最早的空闲；不可拆的找第一段放得下的连续时间
  function simulate(order, slots, minBlock) {
    const free = slots.map(x => x.slice()), res = new Map();
    for (const t of order) {
      const lo = t.rel || -Infinity;
      let r = take(free, t.rem, lo, Infinity, t.split, minBlock), forced = false;
      if (!t.split && r.left > 0) { r = take(free, t.rem, lo, Infinity, true, minBlock); forced = true; }
      r.pieces.sort((a, b) => a[0] - b[0]);
      res.set(t.id, { pieces: r.pieces, finish: r.left > 0 || !r.pieces.length ? Infinity : r.pieces[r.pieces.length - 1][1], forced });
    }
    return res;
  }
  /* 普通任务的顺序
     1. 基础顺序：重要优先 = 重要程度高 → 截止早 → 用时短；截止优先 = 截止早 → 重要程度高
     2. 按这个顺序逐个插入。每个任务尽量排在靠后的位置（不挤占更重要的任务），
        但必须赶得上自己的截止，也不能让已经赶得上的任务变得赶不上
     3. 实在赶不上，就放在不影响别人的前提下最早能完成的位置，并标为超期 */
  function planTasks(list, slots, minBlock, mode) {
    const byImp = (a, b) => b.imp - a.imp || a.due - b.due || a.rem - b.rem || a.created - b.created;
    const byDue = (a, b) => a.due - b.due || b.imp - a.imp || a.rem - b.rem || a.created - b.created;
    const base = list.slice().sort(mode === 'due' ? byDue : byImp);
    const onTime = (r, t) => r.get(t.id).finish <= t.due;
    let seq = [], sim = new Map();
    for (const t of base) {
      const ok = new Set(seq.filter(x => onTime(sim, x)).map(x => x.id));
      let pick = null, pickSim = null, fb = null, fbSim = null;
      for (let p = seq.length; p >= 0; p--) {
        const cand = seq.slice(0, p).concat([t], seq.slice(p));
        const r = simulate(cand, slots, minBlock);
        if (!seq.every(x => !ok.has(x.id) || onTime(r, x))) continue;
        if (onTime(r, t)) { pick = cand; pickSim = r; break; }
        if (!fb || r.get(t.id).finish < fbSim.get(t.id).finish) { fb = cand; fbSim = r; }
      }
      seq = pick || fb; sim = pickSim || fbSim;
    }
    return { seq, sim };
  }

  /* 完整排程
     每天先放：固定安排、固定时间的每日计划、手动定了时间的事
     再放「只能在这一天做」的：灵活的每日计划、手动挪到这天的任务、项目阶段当天的份额
     最后把普通任务按上面的规则排进剩下的空闲

     项目阶段的份额：每天做多少 = 剩余工时 ÷ 到截止还剩几个可用天（取整到 15 分钟）。
     每次打开都重算，所以没做完的会自动摊到后面；今天已经做的部分单独记账，做完今天的份额不会再多排 */
  function plan(inp) {
    const st = inp.settings, now = inp.now;
    const tasks = inp.tasks || [], events = inp.events || [], projects = inp.projects || [], habits = inp.habits || [], dayPins = inp.dayPins || {};
    const minBlock = (st.minBlock || 15) * MIN;
    const d0 = new Date(now); d0.setHours(0, 0, 0, 0);
    const todayKey = ymd(d0);
    const T = tasks.filter(t => !t.doneAt && t.mins > 0).map(t => ({
      id: t.id, rem: Math.round(t.mins) * MIN, imp: t.imp != null ? +t.imp : .55, split: t.split !== false, due: dueMs(t.dueDate, t.dueTime),
      created: t.created || 0, rel: t.start > now ? t.start : 0, pinDate: t.pinDate || '', pinTime: t.pinTime || '', pieces: [], left: 0, pinned: ''
    })); // rel：最早能开始的时刻（开始日期在以后的任务，那天之前不排）
    const maxDue = T.reduce((m, t) => Math.max(m, t.due), now);
    const taskEnd = Math.min(Math.max(maxDue, now + 7 * DAY) + 45 * DAY, now + 240 * DAY);
    let lastStage = now;
    projects.forEach(p => (p.stages || []).forEach(s => { if (s.dueDate && !s.doneAt) lastStage = Math.max(lastStage, dueMs(s.dueDate)); }));
    const end = Math.min(Math.max(now + 92 * DAY, lastStage, taskEnd), now + 400 * DAY);

    // 1. 每天的可用时间，扣掉固定的事
    const days = [], dmap = {};
    for (const d = new Date(d0); d.getTime() <= end; d.setDate(d.getDate() + 1)) {
      const day = new Date(d), key = ymd(day);
      const wins = merge(windowsFor(day, st).map(w => [at(day, hm(w.s)), at(day, hm(w.e))]));
      const blocks = eventsOn(day, events).map(x => ({ kind: 'event', id: x.ev.id, s: x.s, e: x.e }));
      for (const h of habits) {
        if (h.kind !== 'fixed' || !h.time || !habitActive(h, day)) continue;
        const s = at(day, hm(h.time));
        blocks.push({ kind: 'fhabit', id: h.id, s, e: s + h.mins * MIN, done: !!(h.log && h.log[key]) });
      }
      const free = subtract(wins, blocks.map(b => [b.s, b.e])).map(([s, e]) => [Math.max(s, now), e]).filter(([s, e]) => e - s >= MIN);
      const D = { key, d0: day.getTime(), wins, free, blocks, avail: free.reduce((a, [s, e]) => a + e - s, 0), jobs: [], used: 0 };
      days.push(D); dmap[key] = D;
    }

    // 2. 手动定了时间 / 定了日期的任务
    for (const t of T) {
      if (!t.pinDate) continue;
      const D = dmap[t.pinDate];
      if (!D) { t.stale = true; continue; }
      if (t.pinTime) {
        const s = at(new Date(D.d0), hm(t.pinTime)), e = s + t.rem;
        if (e <= now) { t.stale = true; continue; }
        D.blocks.push({ kind: 'task', id: t.id, s, e, pinned: 'time' });
        D.free = subtract(D.free, [[s, e]]);
        t.pieces = [[s, e]]; t.pinned = 'time';
      } else {
        D.jobs.push({ kind: 'task', id: t.id, need: t.rem, split: t.split, order: 2, imp: t.imp, t });
        t.pinned = 'day';
      }
    }

    // 3. 项目阶段：按天平均分配
    const stageInfo = {};
    projects.forEach((p, pi) => {
      const stages = (p.stages || []).filter(s => s.dueDate).slice().sort((a, b) => a.dueDate.localeCompare(b.dueDate));
      let prevOpen = null;
      for (const s of stages) {
        const total = Math.round((+s.hours || 0) * 60), doneM = Math.round(s.doneMins || 0), remM = Math.max(0, total - doneM);
        const info = stageInfo[s.id] = { pid: p.id, total, doneM: Math.min(doneM, total), remM, quotaToday: 0, doneToday: (s.log && s.log[todayKey]) || 0, perDay: 0, N: 0, startKey: '', late: false, leftM: 0 };
        if (s.doneAt || total === 0 || remM === 0) { info.done = !!s.doneAt || total > 0; continue; } // 时间节点（0 小时）不挡后面的阶段
        let startKey = todayKey;
        if (prevOpen && prevOpen.dueDate >= todayKey) startKey = addDay(prevOpen.dueDate, 1);
        if (startKey > s.dueDate) startKey = s.dueDate < todayKey ? todayKey : s.dueDate;
        info.startKey = startKey;
        prevOpen = s;
        let wd;
        if (s.dueDate < todayKey) { wd = dmap[todayKey] ? [dmap[todayKey]] : []; info.late = info.overdue = true; }
        else wd = days.filter(D => D.key >= startKey && D.key <= s.dueDate && D.wins.length);
        if (!wd.length) { info.late = info.noDays = true; continue; }
        const N = wd.length, alloc = [];
        if (wd[0].key === todayKey) {
          const remSod = remM + info.doneToday;
          const qT = N === 1 ? remSod : Math.min(remSod, ceilQ(remSod / N));
          alloc.push(Math.max(0, qT - info.doneToday));
          let rest = remM - alloc[0];
          if (N > 1) { const q = ceilQ(rest / (N - 1)); for (let i = 1; i < N; i++) { const a = Math.min(q, rest); alloc.push(a); rest -= a; } }
          info.quotaToday = qT;
          info.perDay = N > 1 ? alloc[1] : 0;
        } else {
          let rest = remM; const q = ceilQ(rest / N);
          for (let i = 0; i < N; i++) { const a = Math.min(q, rest); alloc.push(a); rest -= a; }
          info.perDay = alloc[0];
        }
        info.N = N;
        wd.forEach((D, i) => D.jobs.push({ kind: 'stage', id: s.id, pid: p.id, need: alloc[i] * MIN, split: true, order: 3 + pi / 100, last: i === N - 1 }));
      }
    });

    // 4. 灵活的每日计划
    for (const D of days) {
      const day = new Date(D.d0);
      for (const h of habits) {
        if (h.kind === 'fixed' || !habitActive(h, day) || (h.log && h.log[D.key])) continue;
        const [a, b] = PARTS[h.part] || PARTS.any;
        D.jobs.push({ kind: 'habit', id: h.id, need: h.mins * MIN, split: false, order: h.part && h.part !== 'any' ? 1 : 4, lo: at(day, a), hi: at(day, b) });
      }
    }

    // 5. 逐天放「只能在这天做」的事；阶段份额放不下就顺延到它的下一个工作日
    const carry = {}, stageLeft = {};
    for (const D of days) {
      const day = new Date(D.d0), pins = dayPins[D.key] || {};
      D.jobs.sort((x, y) => x.order - y.order || (y.imp || 0) - (x.imp || 0));
      const rest = [];
      for (const j of D.jobs) {
        if (j.kind === 'stage') { j.need += carry[j.id] || 0; carry[j.id] = 0; }
        if (j.need <= 0) continue;
        const pt = j.kind !== 'task' && pins[j.kind + ':' + j.id];
        if (pt) {
          const s = at(day, hm(pt)), e = s + j.need;
          if (e > now) { D.blocks.push({ kind: j.kind, id: j.id, s, e, pinned: 'time' }); D.free = subtract(D.free, [[s, e]]); continue; }
        }
        rest.push(j);
      }
      for (const j of rest) {
        let r = take(D.free, j.need, j.lo == null ? -Infinity : j.lo, j.hi == null ? Infinity : j.hi, j.split, minBlock);
        if (j.kind === 'task' && !j.split && r.left > 0) r = take(D.free, j.need, -Infinity, Infinity, true, minBlock);
        r.pieces.sort((a, b) => a[0] - b[0]);
        r.pieces.forEach(([s, e], k) => D.blocks.push({ kind: j.kind, id: j.id, s, e, pinned: j.kind === 'task' ? 'day' : '', part: k + 1, parts: r.pieces.length }));
        if (j.kind === 'task') { j.t.pieces = r.pieces; j.t.left = r.left; }
        if (j.kind === 'stage' && r.left > 0) { if (j.last) stageLeft[j.id] = (stageLeft[j.id] || 0) + r.left; else carry[j.id] = (carry[j.id] || 0) + r.left; }
        if (j.kind === 'habit' && r.left > 0) (D.missed = D.missed || []).push(j.id);
      }
    }
    for (const id in stageLeft) { stageInfo[id].late = true; stageInfo[id].leftM = Math.round(stageLeft[id] / MIN); }

    // 6. 普通任务
    const auto = T.filter(t => !t.pinned);
    const slots = [];
    for (const D of days) { if (D.d0 > taskEnd) break; for (const iv of D.free) if (iv[1] - iv[0] >= MIN) slots.push(iv.slice()); }
    const { seq, sim } = planTasks(auto, slots, minBlock, st.mode);
    seq.forEach(t => { const r = sim.get(t.id); t.pieces = r.pieces; t.forced = r.forced; if (!isFinite(r.finish)) t.left = 1; });
    const info = {};
    for (const t of T) {
      const finish = t.left > 0 || !t.pieces.length ? Infinity : Math.max(...t.pieces.map(x => x[1]));
      info[t.id] = { finish, late: finish > t.due, lateBy: finish - t.due, due: t.due, pinned: t.pinned, stale: !!t.stale, forced: !!t.forced, pieces: t.pieces.length };
      if (!t.pinned) t.pieces.forEach(([s, e], k) => { const D = dmap[ymd(new Date(s))]; if (D) D.blocks.push({ kind: 'task', id: t.id, s, e, part: k + 1, parts: t.pieces.length }); });
    }

    const blocks = [];
    for (const D of days) {
      D.blocks.sort((a, b) => a.s - b.s);
      D.used = D.blocks.reduce((a, b) => a + (b.kind === 'task' || b.kind === 'stage' || b.kind === 'habit' ? b.e - b.s : 0), 0);
      D.blocks.forEach(b => { if (b.kind !== 'event' && b.kind !== 'fhabit') blocks.push(b); });
      delete D.jobs;
    }
    blocks.sort((a, b) => a.s - b.s);
    return { days, dmap, info, stageInfo, blocks, end, todayKey, now, slots };
  }

  return { plan, eventsOn, windowsFor, habitActive, simulate, merge, subtract, take, dueMs, ymd, parseYmd, hm, at, addDay, ceilQ, PARTS, MIN, DAY };
})();
if (typeof module !== 'undefined') module.exports = Sched;
