# 排好

手机上用的任务排程工具：输入任务的时长、重要程度和截止时间，自动排进每天的空闲时间；支持长期项目（按阶段把工时平均分到每一天）、每日计划打卡、固定安排和日历视图。

- 根目录的 `index.html`、`manifest.webmanifest`、`sw.js` 和图标就是发布出去的 App。
- `dev/` 里是源代码：`dev/src/` 改完后运行 `python3 dev/build.py`，再把 `dev/dist/` 里的文件复制到根目录。
- `node dev/test.js` 运行排程算法的测试。

数据只保存在你自己的设备上（浏览器本地存储），不会上传到这个仓库。

## 态势图（原型）

`taishi/` 是任务态势图：顶部直接告诉你下一件该做什么，下面一张「日历 × 重要程度」的平面，每件事钉在截止那天，颜色表示来不来得及。源文件在 `dev/taishi/`：改 `taishi.html` 后运行 `python3 dev/taishi/build_taishi.py`，把生成的 `dist-taishi/` 里的文件复制到 `taishi/`。
