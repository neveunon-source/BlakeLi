# 排好 · 工作说明（给接手的 Claude）

排好是一个装在手机桌面上的任务排程网页 App（PWA），放在 GitHub Pages：https://neveunon-source.github.io/BlakeLi/ 。用户用中文交流，要简单直接的说法。

**接手时先做的事**：读 Claude 文档「排好 更新报告」（https://claude.ai/artifact/Y5TaUPKh1vvRMJtDVLDBh5 ）里的「交接总览」和最上面几节，里面有当前功能、定下来的事、已知问题和等用户回答的问题；再看下面的流程。

## 文件
- 根目录的 `index.html`、`sw.js`、`manifest.webmanifest`、`icon-*.png`：发布出去的 App，由 `dev/build.py` 生成，**不要手改**。
- `dev/src/`：源代码
  - `sched.js`：排程算法（纯函数，不碰界面）。`Sched.plan()` 返回每天的时间块、每件事的完成时间、空闲时段。最后一步把用户拖过的任务（`before`）插到他放的位置再排一遍，「拖之前赶得上、拖之后赶不上」的放进 `squeezed`。
  - `app.js`：数据、迁移（`normalize()`）、各个页面、面板、交互。构建时把 `map.js` 插进 `/*MAP*/` 处。
  - `map.js`：首页的态势图。横轴日历；纵轴是先后次序（按做事顺序一件一行，不合并；上下放大像滚歌词，正中最大）；缩放、把手、会跑的点、按小时看；按住点上下拖改先后（`bindDot`/`dropDot`/`rowsTick`：拖着时别的行滑开让位、行距不变；松手记下「排在哪件前面」，拖到哪排哪，两种排法下都一样；被挤得超期的点泛波纹 `.mdot.sq`，提示条和列表点名。12-15 和用户定的「规矩 + 随意拖 + 波纹提醒」，规矩 `RULES` 只在有示例时出现，放在图下面，第一屏让给图）；颜色绿 → 黄 → 红按色相走（`ucol`），中间不发灰；「还能拖几天」`slackDays` 按真正空着的时间段倒着攒，算出最晚开工时刻；右下角的零碎事在「现在」竖线所在的时刻空着时亮起来（`freeAt()`：竖线没碰到粗段——在排任务的时段里、那一刻没排事也不在固定安排里、离下一件至少 5 分钟；拖回过去不算），不亮时和以前一样是灰色虚线圈。
  - `app.css`、`dark.css`（深色规则写一遍，构建时展开）、`body.html`。
- `dev/build.py`：构建，同时出一份 Claude 里的试用版 `dev/artifact/paihao.html`（不进 git）。试用版只有这一个（用户 12-15 说不用再单做演示页）：它用自己的存档名 `TRIAL_KEY`，打开就是新用户第一次看到的样子，之后的操作都留着；示例大改时把 `TRIAL_KEY` 的数字加一，试用版就重新从示例开始。
- `dev/RELEASE`：给人看的版本号（3.5 这种），**由用户定**：用户说「这版作为 3.x」才改，没说就不动。手机能不能收到更新不靠它：`sw.js` 的缓存名 = 版本号 + 内容指纹，内容一变就自动换新。
- `dev/test.js`：全部检查（86 项，模拟 iPhone / 安卓 / 电脑真的点一遍，拖点那几项用 CDP 模拟手指）；`dev/sched_test.js`：排程算法单测。
- `dev/ship.sh`：一键上线。`dev/CHANGELOG.md`：版本和提交的对照。
- `taishi/`：早期原型，只剩一个跳转页。

## 改一版的流程
1. 改 `dev/src/`（版本号不用动，见上面 `dev/RELEASE`）。
2. `python3 dev/build.py && node dev/test.js`：必须全部通过。加了功能就在 `test.js` 里加对应的检查；只看汇总，`-v` 看细节，`--shots` 存截图。
3. `dev/ship.sh "排好 3.x：一句话"`（提交说明末尾带上会话要求的署名行）：构建 → 检查 → 提交推送 → 等部署完。
4. 更新 Claude 里的试用版：Artifact publish，`file_path` = `dev/artifact/paihao.html`，`url` = https://claude.ai/artifact/EM2iwko6mYmPUt7FiMe7po 。
5. 在 Claude 文档「排好 更新报告」（https://claude.ai/artifact/Y5TaUPKh1vvRMJtDVLDBh5 ）最上面加一节（标题写版本号 + 这次改了什么）：改了什么、我的判断、等用户回答的问题。`dev/CHANGELOG.md` 更新当前版本那一行。

## 数据
- 存在浏览器 localStorage 的 `paihao.v1`；`paihao.v1.tab` 记住停在哪一页。
- 任务：`{ id, title, mins（还剩几分钟）, total, imp（0–1）, dueDate, dueTime, start?（毫秒，可在以前或以后）, split, created, doneAt?, pinDate?, pinTime?, before?（拖过的：排在哪件前面，`$end` = 最后）, beforeAt? }`。还有 `events`（固定安排）、`habits`（每日计划）、`odds`（零碎事）、`dayPins`、`settings`。
- `seed()` 是第一次打开看到的示例（都带 `sample: true`，首页能一键清除）：用户 12-15 定的，作为展示面只求两件事——好看、有参考性。通用的日常生活的事，九件在做 + 两件以后才开始，一屏放得下；按打开那一刻生成，故意不放过期的事，让第 1 张卡片是「先做这件」和理由；「退掉不合适的鞋」被拖到最后（`before: '$end'`），seed 里用 `Sched.plan` 挑一个截止，让它正好一个点泛波纹。
- `normalize()` 做所有旧数据迁移：高/中/低 → 0–1；「松青」→「蓝图」；「项目」→ 任务 + 零碎事（原项目存进 `projectsArchive`）。**改数据结构必须加迁移，并在 test.js 里用旧数据测一遍。**

## 用户的习惯
- 界面只减不增；会影响使用习惯的 UI 改动，先说清楚再做。很看重视觉效果和空间感。
- 大改动先讨论；用户说「直接干」时就直接做，做完用报告交代。
- 设计原则（用户 12-15 说的）：能可视化尽量可视化；先做一版，按他的手感再微调。
- 整页不能缩放（用户 12-15 定的）：这是天天用的界面，只有态势图能缩放。靠 viewport 的 `user-scalable=no`、`html{touch-action:pan-x pan-y}`、挡掉 iPhone 的 `gesturestart` 和图外面的 ctrl + 滚轮，四样一起才管用。
- 视觉空间资源非常宝贵（用户 12-15 说的）：排版多做考虑。加东西先找已有的空白（比如「清除示例」放在大标题「今天」右边，不单独占一行），不要为一个小按钮占一整行。
- 12-14 18:31 那版（态势图只停三档一周 / 一天 / 三小时、排程两件事之间留 10 分钟、一口气最多 90 分钟，提交 b70ba98）用户看过后要求退回到 17:48 那版；只留下了一处修正：图的 SVG 加 `pointer-events:none`（手指按在每帧重画的线上会收不到后面的移动）。这些想法要再做，先讨论清楚。
- 每一版都能找回：`git show <提交>:index.html` 就是那一版完整的 App。

## 已知限制
- 不加「每天最多排几小时」（用户 12-13 定的）：排程只按任务自己的时长、重要程度、开始和截止，加上「什么时候排任务」的时段来排；觉得太满就改短时段。
- github.io 在国内有时要开梯子才能打开；装到桌面以后离线可用。
- 网络：这个环境的命令行只能连 git / gh，不能直接访问 github.io；确认线上版本用 WebFetch 看 `sw.js` 的缓存名。
