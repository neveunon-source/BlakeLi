// 态势图原型已经并进排好：这个后台脚本只做一件事——清掉原型的旧缓存、注销自己，再把页面带去排好
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('taishi-')).map(k => caches.delete(k))))
    .then(() => self.registration.unregister())
    .then(() => self.clients.matchAll({ type: 'window' }))
    .then(cs => cs.forEach(c => c.navigate('../').catch(() => {})))
));
