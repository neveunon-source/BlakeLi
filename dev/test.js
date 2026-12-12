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

// 9. 阶段平均分配：10 小时，截止 5 天后（含今天共 6 天）→ 每天 100 分钟取整到 105
let proj = [{ id: 'p', title: '论文', stages: [{ id: 's1', title: '综述', hours: 10, dueDate: '2026-12-16', doneMins: 0, log: {} }] }];
r = S.plan({ tasks: [], events: [], projects: proj, habits: [], settings: st2, now: now2 });
let i9 = r.stageInfo.s1;
console.log('    每天', i9.quotaToday, '分钟, N =', i9.N, ', 之后每天', i9.perDay);
assert(i9.N === 6 && i9.quotaToday === 105, '10 小时分到 6 天，今天 105 分钟');
assert(mins(ofKind(r, 'stage')) === 600, '所有天加起来正好 10 小时');
assert(mins(ofKind(r, 'stage', '2026-12-11')) === 105, '今天排了 105 分钟');

// 10. 今天做完份额后不再加量
proj[0].stages[0].doneMins = 105; proj[0].stages[0].log = { '2026-12-11': 105 };
r = S.plan({ tasks: [], events: [], projects: proj, habits: [], settings: st2, now: now2 + 2 * 36e5 });
assert(mins(ofKind(r, 'stage', '2026-12-11')) === 0, '今天份额做完后，今天不再排');
assert(mins(ofKind(r, 'stage')) === 495, '剩下 495 分钟摊到后面');

// 11. 一天没做：第二天重新平均
proj[0].stages[0].doneMins = 0; proj[0].stages[0].log = {};
r = S.plan({ tasks: [], events: [], projects: proj, habits: [], settings: st2, now: new Date(2026, 11, 12, 8, 0).getTime() });
assert(r.stageInfo.s1.N === 5 && r.stageInfo.s1.quotaToday === 120, '漏了一天，剩下 5 天每天 120 分钟');

// 12. 阶段按顺序：后一个阶段等前一个截止后才开始
proj = [{ id: 'p', title: '论文', stages: [{ id: 'a', title: 'A', hours: 5, dueDate: '2026-12-15' }, { id: 'b', title: 'B', hours: 5, dueDate: '2026-12-20' }] }];
r = S.plan({ tasks: [], events: [], projects: proj, habits: [], settings: st2, now: now2 });
assert(r.stageInfo.b.startKey === '2026-12-16', '阶段 B 从 A 截止后第二天开始');
assert(ofKind(r, 'stage').filter(b => b.id === 'b').every(b => b.s >= new Date(2026, 11, 16).getTime()), 'B 的时间块都在 16 号以后');

// 13. 0 小时的时间节点不挡后面
proj = [{ id: 'p', title: '论文', stages: [{ id: 'm', title: '开题答辩', hours: 0, dueDate: '2026-12-15' }, { id: 'c', title: 'C', hours: 4, dueDate: '2026-12-20' }] }];
r = S.plan({ tasks: [], events: [], projects: proj, habits: [], settings: st2, now: now2 });
assert(r.stageInfo.c.startKey === '2026-12-11', '时间节点不挡后面的阶段');

// 14. 每日计划：晚上的灵活计划排在 18 点后；固定的占住 7:30；打过卡的当天不再排
const habits = [
  { id: 'h1', title: '读书', kind: 'flex', part: 'eve', mins: 30, days: [1, 1, 1, 1, 1, 1, 1], start: '2026-12-01', log: {} },
  { id: 'h2', title: '背单词', kind: 'fixed', time: '08:00', mins: 30, days: [1, 1, 1, 1, 1, 1, 1], start: '2026-12-01', log: { '2026-12-12': 1 } }
];
r = S.plan({ tasks: [T('X', 60, 3, '2026-12-11')], events: [], projects: [], habits, settings: st2, now: now2 });
const hb = ofKind(r, 'habit', '2026-12-11')[0];
assert(hb && new Date(hb.s).getHours() >= 18, '灵活计划在晚上');
assert(ofKind(r, 'fhabit', '2026-12-11')[0].s === new Date(2026, 11, 11, 8).getTime(), '固定计划在 8:00');
assert(new Date(ofKind(r, 'task', '2026-12-11')[0].s).getHours() === 8 && new Date(ofKind(r, 'task', '2026-12-11')[0].s).getMinutes() === 30, '任务避开 8:00-8:30 的固定计划');
assert(ofKind(r, 'fhabit', '2026-12-12')[0].done === true, '打过卡的显示已完成');
habits[0].log['2026-12-11'] = 1;
r = S.plan({ tasks: [], events: [], projects: [], habits, settings: st2, now: now2 });
assert(ofKind(r, 'habit', '2026-12-11').length === 0 && ofKind(r, 'habit', '2026-12-12').length === 1, '今天打过卡不再排，明天照常');

// 15. 手动定时间 / 挪到某天
const pt = [Object.assign(T('定时', 60, 1, '2026-12-20'), { pinDate: '2026-12-13', pinTime: '15:00' }), Object.assign(T('挪天', 30, 1, '2026-12-20'), { pinDate: '2026-12-14' })];
r = S.plan({ tasks: pt, events: [], projects: [], habits: [], settings: st2, now: now2 });
assert(ofKind(r, 'task', '2026-12-13')[0].s === new Date(2026, 11, 13, 15).getTime(), '定在 13 号 15:00');
assert(ofKind(r, 'task', '2026-12-14').length === 1 && ofKind(r, 'task', '2026-12-14')[0].pinned === 'day', '挪到 14 号');

// 16. 每天的块手动定时间
proj = [{ id: 'p', title: '论文', stages: [{ id: 's1', title: '综述', hours: 2, dueDate: '2026-12-11' }] }];
r = S.plan({ tasks: [], events: [], projects: proj, habits: [], dayPins: { '2026-12-11': { 'stage:s1': '20:00' } }, settings: st2, now: now2 });
assert(ofKind(r, 'stage', '2026-12-11')[0].s === new Date(2026, 11, 11, 20).getTime(), '阶段块定在 20:00');

// 17. 某天被固定安排占满 → 份额顺延
const busy = [{ id: 'w', title: '上班', date: '2026-12-11', start: '08:00', end: '23:00', repeat: 'none' }];
proj = [{ id: 'p', title: '论文', stages: [{ id: 's1', title: '综述', hours: 4, dueDate: '2026-12-12' }] }];
r = S.plan({ tasks: [], events: busy, projects: proj, habits: [], settings: st2, now: now2 });
assert(mins(ofKind(r, 'stage', '2026-12-12')) === 240 && !r.stageInfo.s1.late, '今天被占满，份额顺延到明天，仍赶得上');

// 18. 超期阶段
proj = [{ id: 'p', title: '论文', stages: [{ id: 's1', title: '综述', hours: 2, dueDate: '2026-12-01' }] }];
r = S.plan({ tasks: [], events: [], projects: proj, habits: [], settings: st2, now: now2 });
assert(r.stageInfo.s1.overdue && mins(ofKind(r, 'stage', '2026-12-11')) === 120, '过了截止的阶段剩余都排在今天并标红');

// 19. 工作日重复
const wdEv = [{ id: 'job', title: '上班', date: '2026-12-07', start: '09:00', end: '18:00', repeat: 'weekdays' }];
assert(S.eventsOn(new Date(2026, 11, 11), wdEv).length === 1 && S.eventsOn(new Date(2026, 11, 12), wdEv).length === 0, '工作日重复：周五有，周六没有');

// 20. 长周期性能：论文 11 个阶段到 5 月 + 每日计划 + 30 个任务
const thesis = [{ id: 'th', title: '论文', stages: Array.from({ length: 11 }, (_, i) => ({ id: 'th' + i, title: 's' + i, hours: [20, 20, 15, 30, 25, 5, 40, 20, 5, 15, 0][i], dueDate: S.ymd(new Date(2026, 11, 20 + i * 15)) })) }];
const many2 = Array.from({ length: 30 }, (_, i) => T('t' + i, 30 + (i % 5) * 30, 1 + (i % 3), S.ymd(new Date(2026, 11, 12 + (i % 20)))));
const t1 = Date.now(); r = S.plan({ tasks: many2, events: wdEv, projects: thesis, habits, settings: st2, now: now2 }); const dt2 = Date.now() - t1;
assert(dt2 < 800, `完整排程用时 ${dt2}ms，排到 ${S.ymd(new Date(r.end))}`);
assert(Math.abs(mins(ofKind(r, 'stage')) - 195 * 60) < 1 && Object.values(r.stageInfo).every(i => !i.late), '论文 195 小时全部排进去，没有超期');
