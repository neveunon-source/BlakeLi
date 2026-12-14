// 有网时页面直接取最新版（更新马上生效），没网才用缓存；图标等静态文件先用缓存
const C = 'paihao-3.5-6082f7c0';
const ASSETS = ['./', './index.html', './manifest.webmanifest', './icon-180.png', './icon-192.png', './icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(C).then(c => c.addAll(ASSETS.map(u => new Request(u, { cache: 'reload' }))))); self.skipWaiting(); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('paihao-') && k !== C).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
// 连不上服务器、手机里也没存过这一页时，给一句人话，而不是浏览器的报错
const OFF = () => new Response('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>排好</title><body style="margin:0;padding:56px 24px;font:17px/1.6 -apple-system,PingFang SC,sans-serif;color:#15171b;background:#fff"><h2 style="margin:0 0 8px">连不上排好的服务器</h2><p style="color:#6b7280">排好放在 github.io 上，在国内有时要开梯子才连得上。连上之后刷新这一页就好。</p><p style="color:#6b7280">已经装在主屏幕上的排好，不联网也能用。</p></body>', { headers: { 'content-type': 'text/html; charset=utf-8' } });
self.addEventListener('fetch', e => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (req.mode === 'navigate') {
    const home = /\/(index\.html)?$/.test(url.pathname);
    e.respondWith(fetch(req, { cache: 'no-cache' }).catch(() => fetch(req)).then(r => { if (r.ok) { const cp = r.clone(); caches.open(C).then(c => c.put(req, cp)); } return r; })
      .catch(() => caches.open(C).then(async c => (await c.match(req, { ignoreSearch: true })) || (home && await c.match('./')) || OFF())));
    return;
  }
  e.respondWith(caches.open(C).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()).catch(() => {}); return r; }).catch(() => hit || Response.error());
    return hit || net;
  }));
});
