"""把 dev/src/ 拼成两个版本：仓库根目录（GitHub Pages 发布的完整 PWA）和 dev/artifact/（Claude 里的试用网页）
用法：python3 dev/build.py"""
import json, pathlib, shutil, hashlib
from PIL import Image, ImageDraw

R = pathlib.Path(__file__).parent
css = (R / 'src/app.css').read_text()
# 深色规则只写一遍（DARK 占位），这里展开成「跟随系统」和「Claude 深色主题」两份
_dark = (R / 'src/dark.css').read_text()
def _dk(root): return _dark.replace('DARKI', root + '[data-pal=ink]').replace('DARKC', root + '[data-pal=cognac]').replace('DARK', root)
# 手动选深色 / 跟随系统时 Claude 是深色 / 跟随系统时手机是深色
css += '\n' + _dk(':root[data-mode=dark]') + _dk(':root:not([data-mode])[data-theme=dark]') + '@media (prefers-color-scheme:dark){\n' + _dk(':root:not([data-mode]):not([data-theme=light])') + '}\n'
# 打开时先套用保存的外观，避免闪一下默认配色
PRE = "<script>try{var a=(JSON.parse(localStorage.getItem('paihao.v1'))||{}).settings||{},r=document.documentElement;if(a.appearance==='light'||a.appearance==='dark')r.setAttribute('data-mode',a.appearance);var p=a.palette==='teal'||a.palette==='blue'||a.palette==='paper'?'cognac':a.palette;if(p==='ink'||p==='cognac')r.setAttribute('data-pal',p)}catch(e){}</script>"

body = (R / 'src/body.html').read_text()
sched = (R / 'src/sched.js').read_text()
app = (R / 'src/app.js').read_text().replace('/*MAP*/', (R / 'src/map.js').read_text())
# 给人看的版本号（第几版.第几次小更新），只在 RELEASE 里改这一处
VERSION_ = (R / 'RELEASE').read_text().strip()
app = app.replace('__VER__', VERSION_)
# 同一份代码出两个版本：pwa = 能装到桌面的正式版；art = Claude 里的试用版（装不了，只教怎么打开正式版）
app_pwa, app_art = app.replace('__BUILD__', 'pwa'), app.replace('__BUILD__', 'art')
# 试用版只有一个（用户 12-15 定的，不再单做演示页）：用自己的存档名，打开就是新用户第一次看到的样子，之后你怎么点都留着；
# 示例大改时把 trial 后面的数字加一，试用版就会重新从示例开始
TRIAL_KEY = 'paihao.trial2'
assert app_art.count("const KEY = 'paihao.v1';") == 1
app_art = app_art.replace("const KEY = 'paihao.v1';", f"const KEY = '{TRIAL_KEY}';")

# 自动更新：打开或从后台切回来时检查新版；新版接管后自动刷新一次（第一次安装不刷新）
PWA = ("if('serviceWorker' in navigator&&location.protocol==='https:'){const sw=navigator.serviceWorker;let had=!!sw.controller,done=false;"
       "sw.addEventListener('controllerchange',()=>{if(had&&!done){done=true;location.reload()}had=true});"
       "addEventListener('load',()=>{sw.register('sw.js').then(r=>r.update()).catch(()=>{})});"
       "document.addEventListener('visibilitychange',()=>{if(!document.hidden)sw.getRegistration().then(r=>r&&r.update()).catch(()=>{})})}")

dist = R.parent  # 直接写到仓库根目录，也就是发布出去的 App
html = f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>排好</title>
{PRE}
<meta name="description" content="输入任务，按时长、重要程度和截止时间自动排好日程">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#1a1411" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="排好">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" type="image/png" href="icon-192.png">
<style>
{css}</style>
</head>
<body>
{body}
<script>
{sched}</script>
<script>
{app_pwa.replace('/*PWA*/', PWA)}</script>
</body>
</html>
'''
(dist / 'index.html').write_text(html)
# 缓存名 = 版本号 + 页面内容的指纹：内容一变，手机就会换新，不用再手动改构建号
VERSION = VERSION_ + '-' + hashlib.sha1(html.encode()).hexdigest()[:8]

(dist / 'manifest.webmanifest').write_text(json.dumps({
    "name": "排好", "short_name": "排好", "description": "按时长、重要程度和截止时间自动排好日程",
    "lang": "zh-CN", "start_url": "./", "scope": "./", "display": "standalone",
    "background_color": "#ffffff", "theme_color": "#ffffff",
    "id": "./", "categories": ["productivity"],
    "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png", "purpose": "any"},
              {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any"},
              {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "maskable"}]
}, ensure_ascii=False, indent=2))

(dist / 'sw.js').write_text(f'''// 有网时页面直接取最新版（更新马上生效），没网才用缓存；图标等静态文件先用缓存
const C = 'paihao-{VERSION}';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => {{ e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS.map(u => new Request(u, {{ cache: 'reload' }}))))); self.skipWaiting(); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('paihao-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
// 连不上服务器、手机里也没存过这一页时，给一句人话，而不是浏览器的报错
const OFF = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>排好</title><body style="margin:0;padding:56px 24px;font:17px/1.6 -apple-system,PingFang SC,sans-serif;color:#15171b;background:#fff"><h2 style="margin:0 0 8px">连不上排好的服务器</h2><p style="color:#6b7280">排好放在 github.io 上，在国内有时要开梯子才连得上。连上之后刷新这一页就好。</p><p style="color:#6b7280">已经装在主屏幕上的排好，不联网也能用。</p></body>', {{ headers: {{ 'content-type': 'text/html; charset=utf-8' }} }});
self.addEventListener('fetch', e => {{
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {{
    const home = /\\/(index\\.html)?$/.test(url.pathname);
    e.respondWith(fetch(req, {{ cache: 'no-cache' }}).catch(() => fetch(req)).then(r => {{ if (r.ok) {{ const cp = r.clone(); caches.open(C).then(c => c.put(req, cp)); }} return r; }})
      .catch(() => caches.open(C).then(async c => (await c.match(req, {{ ignoreSearch: true }})) || (home && await c.match('./')) || OFF())));
    return;
  }}
  e.respondWith(caches.open(C).then(async c => {{
    const hit = await c.match(req, {{ ignoreSearch: true }});
    const net = fetch(req).then(r => {{ if (r.ok) c.put(req, r.clone()).catch(() => {{}}); return r; }}).catch(() => hit || Response.error());
    return hit || net;
  }}));
}});
''')
(dist / '.nojekyll').write_text('')

# 图标：橙底白色三条横线，由长到短，表示“排好顺序”
def icon(size):
    S = 1024
    im = Image.new('RGB', (S, S), (255, 90, 31))
    d = ImageDraw.Draw(im)
    x0, h, gap = 250, 104, 92
    y = (S - (3 * h + 2 * gap)) // 2
    for w in (524, 404, 284):
        d.rounded_rectangle([x0, y, x0 + w, y + h], radius=h // 2, fill='white')
        y += h + gap
    return im.resize((size, size), Image.LANCZOS)
for s in (180, 192, 512):
    icon(s).save(dist / f'icon-{s}.png')

art = R / 'artifact'
art.mkdir(exist_ok=True)
(art / 'paihao.html').write_text(f'''<title>排好</title>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<meta name="color-scheme" content="light dark">
{PRE.replace("'paihao.v1'", "'" + TRIAL_KEY + "'")}
<meta name="claude:viewport-fit-sides" content="cover">
<style>
{css}</style>
{body}
<script>
{sched}</script>
<script>
{app_art.replace('/*PWA*/', '').replace('<button type="button" class="sec2" id="ex-dl">存成文件</button>', '')}</script>
''')
print('built', VERSION)
