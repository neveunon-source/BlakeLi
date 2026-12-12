#!/usr/bin/env python3
"""把原型 taishi.html 打包成可装到手机主屏幕的网页 App（输出到 dist-taishi/）"""
import json, pathlib, re
from PIL import Image, ImageDraw

R = pathlib.Path(__file__).resolve().parent
VERSION = 7
src = (R / 'taishi.html').read_text()
src = re.sub(r'^<title>.*?</title>\n|^<meta name="claude:[^"]+" content="[^"]*">\n', '', src, flags=re.M)
css = re.search(r'<style>\n(.*?)</style>\n', src, re.S)
body = src.replace(css.group(0), '').strip()
PWA = "if('serviceWorker' in navigator&&location.protocol==='https:'){addEventListener('load',()=>{navigator.serviceWorker.register('sw.js').catch(()=>{})})}"
assert '/*PWA*/' in body
body = body.replace('/*PWA*/', PWA)

dist = R / 'dist-taishi'
dist.mkdir(exist_ok=True)
(dist / 'index.html').write_text(f'''<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="color-scheme" content="light dark">
<title>态势图</title>
<meta name="description" content="下一件该做什么，以及所有任务离截止还有多远">
<meta name="theme-color" content="#ffffff" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#131110" media="(prefers-color-scheme: dark)">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="default">
<meta name="apple-mobile-web-app-title" content="态势图">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<link rel="icon" type="image/png" href="icon-192.png">
<style>
[hidden]{{display:none!important}}
{css.group(1)}</style>
</head>
<body>
{body}
</body>
</html>
''')

(dist / 'manifest.webmanifest').write_text(json.dumps({
    "name": "态势图", "short_name": "态势图", "description": "下一件该做什么，以及所有任务离截止还有多远",
    "lang": "zh-CN", "start_url": "./", "scope": "./", "display": "standalone",
    "background_color": "#ffffff", "theme_color": "#ffffff",
    "icons": [{"src": "icon-192.png", "sizes": "192x192", "type": "image/png"},
              {"src": "icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"}]
}, ensure_ascii=False, indent=2))

(dist / 'sw.js').write_text(f'''// 离线缓存：先用缓存秒开，同时在后台取新版本，下次打开就是新版
const C = 'taishi-v{VERSION}';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => {{ e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS))); self.skipWaiting(); }});
self.addEventListener('activate', e => {{ e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('taishi-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); }});
self.addEventListener('fetch', e => {{
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(C).then(async c => {{
    const hit = await c.match(e.request, {{ ignoreSearch: true }});
    const net = fetch(e.request).then(r => {{ if (r.ok) c.put(e.request, r.clone()); return r; }}).catch(() => hit);
    return hit || net;
  }}));
}});
''')

# 图标：白底，一条橙色竖线是「现在」，右边三个大小不一的点是任务
def icon(size):
    S = 1024
    im = Image.new('RGB', (S, S), (255, 255, 255))
    d = ImageDraw.Draw(im)
    d.rounded_rectangle([300, 190, 356, 834], radius=28, fill=(255, 90, 31))
    for (x, y, r, c) in ((650, 360, 118, (229, 55, 44)), (770, 640, 82, (226, 154, 0)), (520, 700, 56, (22, 163, 74))):
        d.ellipse([x - r, y - r, x + r, y + r], fill=c)
    return im.resize((size, size), Image.LANCZOS)
for s in (180, 192, 512):
    icon(s).save(dist / f'icon-{s}.png')
print('built', dist)
