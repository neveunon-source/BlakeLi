const S = require('./src/sched.js');
const assert = (c, m) => { if (!c) { console.error('FAIL', m); process.exitCode = 1; } else console.log('ok  ', m); };
const st = { windows: [{ s: '09:00', e: '12:00' }], days: [1, 1, 1, 1, 1, 1, 1], mode: 'imp', minBlock: 15, overrides: {} };
const now = new Date(2026, 11, 7, 9, 0).getTime(); // 周一 9:00
const fmt = ms => { const d = new Date(ms); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
const T = (id, mins, imp, dueDate, dueTime, split = true) => ({ id, title: id, mins, imp, dueDate, dueTime, split, created: 0 });
const show = (r, tasks) => r.blocks.forEach(b => console.log('   ', fmt(b.s), '-', fmt(b.e), b.id, `${b.part}/${b.parts}`, r.info[b.id].late ? 'LATE' : ''));

// 1. 重要的先做；不重要但快到期的刚好赶上
let tasks = [T('A高周五', 120, 3, '2026-12-11'), T('B低明天', 60, 1, '2026-12-08'), T('C中下周', 180, 2, '2026-12-14'), T('D高今天', 60, 3, '2026-12-07', '18:00')];
let r = S.plan({ tasks, events: [], settings: st, now });
show(r);
assert(r.blocks[0].id === 'D高今天', '最紧急且重要的排第一');
assert(Object.values(r.info).every(i => !i.late), '全部赶得上');
assert(r.info['B低明天'].finish <= S.dueMs('2026-12-08'), '低重要度任务赶上截止');

// 2. 固定安排被避开
const events = [{ id: 'e1', title: '看车', date: '2026-12-07', start: '10:00', end: '11:00', repeat: 'none' }];
r = S.plan({ tasks: [T('X', 120, 2, '2026-12-09')], events, settings: st, now });
show(r);
assert(r.blocks.every(b => b.e <= new Date(2026, 11, 7, 10).getTime() || b.s >= new Date(2026, 11, 7, 11).getTime()), '避开 10-11 点的固定安排');

// 3. 不可拆任务找连续时间
r = S.plan({ tasks: [T('整块2h', 120, 2, '2026-12-09', '', false)], events, settings: st, now });
show(r);
assert(r.blocks.length === 1 && r.blocks[0].e - r.blocks[0].s === 120 * 6e4, '不可拆任务排成一整段');
assert(new Date(r.blocks[0].s).getDate() === 8, '今天没有连续 2 小时，排到明天');

// 4. 超期提示
r = S.plan({ tasks: [T('太大', 600, 3, '2026-12-08')], events: [], settings: st, now });
show(r);
assert(r.info['太大'].late, '10 小时的任务两天做不完，标为超期');

// 5. 截止优先模式
r = S.plan({ tasks: [T('高远', 60, 3, '2026-12-20'), T('低近', 60, 1, '2026-12-08')], events: [], settings: { ...st, mode: 'due' }, now });
assert(r.blocks[0].id === '低近', '截止优先：先做截止早的');
r = S.plan({ tasks: [T('高远', 60, 3, '2026-12-20'), T('低近', 60, 1, '2026-12-08')], events: [], settings: st, now });
assert(r.blocks[0].id === '高远', '重要优先：先做重要的');

// 6. 每周重复 + 单日改时间
const wk = [{ id: 'w', title: '例会', date: '2026-12-07', start: '09:00', end: '09:30', repeat: 'weekly' }];
const d14 = new Date(2026, 11, 14);
assert(S.eventsOn(d14, wk).length === 1 && S.eventsOn(new Date(2026, 11, 15), wk).length === 0, '每周重复只在周一');
r = S.plan({ tasks: [T('Y', 60, 2, '2026-12-09')], events: [], settings: { ...st, overrides: { '2026-12-07': [{ s: '14:00', e: '16:00' }] } }, now });
assert(new Date(r.blocks[0].s).getHours() === 14, '今天改成 14-16 点后按新时间排');

// 7. 已过期任务尽快做
r = S.plan({ tasks: [T('过期', 30, 2, '2026-12-05'), T('正常', 60, 2, '2026-12-10')], events: [], settings: st, now });
assert(r.blocks[0].id === '过期' && r.info['过期'].late, '过期任务排在最前并标红');

// 8. 性能：60 个任务
const many = Array.from({ length: 60 }, (_, i) => T('t' + i, 30 + (i % 5) * 30, 1 + (i % 3), `2026-12-${String(8 + (i % 20)).padStart(2, '0')}`));
const t0 = Date.now(); r = S.plan({ tasks: many, events: wk, settings: st, now }); const dt = Date.now() - t0;
assert(dt < 1500, `60 个任务排程用时 ${dt}ms`);

// ===== v2 =====
const st2 = { windows: [{ s: '08:00', e: '23:00' }], days: [1, 1, 1, 1, 1, 1, 1], mode: 'imp', minBlock: 15, overrides: {} };
const now2 = new Date(2026, 11, 11, 8, 0).getTime(); // 周五 8:00
const ofKind = (r, k, key) => (key ? r.dmap[key].blocks : r.days.flatMap(D => D.blocks)).filter(b => b.kind === k);
const mins = bs => bs.reduce((a, b) => a + (b.e - b.s) / 6e4, 0);

// 14. 每日计划：晚上的灵活计划排在 18 点后；固定的占住 7:30；打过卡的当天不再排
const habits = [
  { id: 'h1', title: '读书', kind: 'flex', part: 'eve', mins: 30, days: [1, 1, 1, 1, 1, 1, 1], start: '2026-12-01', log: {} },
  { id: 'h2', title: '背单词', kind: 'fixed', time: '08:00', mins: 30, days: [1, 1, 1, 1, 1, 1, 1], start: '2026-12-01', log: { '2026-12-12': 1 } }
];
r = S.plan({ tasks: [T('X', 60, 3, '2026-12-11')], events: [], habits, settings: st2, now: now2 });
const hb = ofKind(r, 'habit', '2026-12-11')[0];
assert(hb && new Date(hb.s).getHours() >= 18, '灵活计划在晚上');
assert(ofKind(r, 'fhabit', '2026-12-11')[0].s === new Date(2026, 11, 11, 8).getTime(), '固定计划在 8:00');
assert(new Date(ofKind(r, 'task', '2026-12-11')[0].s).getHours() === 8 && new Date(ofKind(r, 'task', '2026-12-11')[0].s).getMinutes() === 30, '任务避开 8:00-8:30 的固定计划');
assert(ofKind(r, 'fhabit', '2026-12-12')[0].done === true, '打过卡的显示已完成');
habits[0].log['2026-12-11'] = 1;
r = S.plan({ tasks: [], events: [], habits, settings: st2, now: now2 });
assert(ofKind(r, 'habit', '2026-12-11').length === 0 && ofKind(r, 'habit', '2026-12-12').length === 1, '今天打过卡不再排，明天照常');

// 15. 手动定时间 / 挪到某天
const pt = [Object.assign(T('定时', 60, 1, '2026-12-20'), { pinDate: '2026-12-13', pinTime: '15:00' }), Object.assign(T('挪天', 30, 1, '2026-12-20'), { pinDate: '2026-12-14' })];
r = S.plan({ tasks: pt, events: [], habits: [], settings: st2, now: now2 });
assert(ofKind(r, 'task', '2026-12-13')[0].s === new Date(2026, 11, 13, 15).getTime(), '定在 13 号 15:00');
assert(ofKind(r, 'task', '2026-12-14').length === 1 && ofKind(r, 'task', '2026-12-14')[0].pinned === 'day', '挪到 14 号');

// 19. 工作日重复
const wdEv = [{ id: 'job', title: '上班', date: '2026-12-07', start: '09:00', end: '18:00', repeat: 'weekdays' }];
assert(S.eventsOn(new Date(2026, 11, 11), wdEv).length === 1 && S.eventsOn(new Date(2026, 11, 12), wdEv).length === 0, '工作日重复：周五有，周六没有');

// 20. 长周期性能：11 件跨到 5 月的大任务（原来论文的各阶段）+ 每日计划 + 30 个任务
const big = Array.from({ length: 11 }, (_, i) => Object.assign(T('th' + i, [20, 20, 15, 30, 25, 5, 40, 20, 5, 15, 1][i] * 60, 3, S.ymd(new Date(2026, 11, 20 + i * 15))), { start: i ? new Date(2026, 11, 21 + (i - 1) * 15).getTime() : 0 }));
const many2 = Array.from({ length: 30 }, (_, i) => T('t' + i, 30 + (i % 5) * 30, 1 + (i % 3), S.ymd(new Date(2026, 11, 12 + (i % 20)))));
const t1 = Date.now(); r = S.plan({ tasks: many2.concat(big), events: wdEv, habits, settings: st2, now: now2 }); const dt2 = Date.now() - t1;
assert(dt2 < 1500, `完整排程用时 ${dt2}ms，排到 ${S.ymd(new Date(r.end))}`);
assert(big.every(t => !r.info[t.id].late), '跨到 5 月的大任务全部赶得上');
assert(big.slice(1).every(t => r.info[t.id].pieces > 0 && r.blocks.filter(b => b.id === t.id).every(b => b.s >= t.start)), '开始日期在以后的任务，不会排在开始之前');

// 21. 你拖过的事：听你的，插到你放的位置；因此赶不上截止的记进 squeezed
const stM = { ...st, windows: [{ s: '09:00', e: '12:00' }] }, nowM = new Date(2026, 11, 7, 9, 0).getTime();
const A = T('急', 60, 1, '2026-12-07', '10:30'), B = T('重要', 60, 3, '2026-12-09'), Cc = T('随便', 60, 2, '2026-12-09');
r = S.plan({ tasks: [A, B, Cc], events: [], settings: stM, now: nowM });
const ord = r => r.blocks.filter(b => b.kind === 'task').map(b => b.id).filter((v, i, a) => a.indexOf(v) === i);
assert(ord(r)[0] === '急' && !r.squeezed.length, '没拖：赶截止的「急」先做，没人被挤');
r = S.plan({ tasks: [A, Object.assign({}, Cc, { before: '急', beforeAt: 1 }), B], events: [], settings: stM, now: nowM });
assert(ord(r)[0] === '随便' && ord(r)[1] === '急', '把「随便」拖到「急」前面：照放（' + ord(r).join('、') + '）');
assert(r.squeezed.length === 1 && r.squeezed[0] === '急' && r.info['急'].squeezed && r.info['随便'].manual, '「急」因此赶不上 10:30，记进 squeezed');
r = S.plan({ tasks: [Object.assign({}, A, { before: '$end', beforeAt: 1 }), B, Cc], events: [], settings: { ...stM, mode: 'due' }, now: nowM });
assert(ord(r)[ord(r).length - 1] === '急' && r.squeezed.includes('急'), '截止优先也一样能拖：拖到最后就在最后，自己被挤超期也标出来');
r = S.plan({ tasks: [A, Object.assign({}, Cc, { before: '已做完的', beforeAt: 1 }), B], events: [], settings: stM, now: nowM });
assert(ord(r)[0] === '急' && !r.squeezed.length, '排在它前面的那件已经没了：回到自动排的位置');

