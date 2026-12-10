// 알림 기능 삭제 후 남아 있는 예전 서비스워커를 정리하는 파일.
// 휴대폰에 예전 서비스워커가 설치돼 있으면 이 파일로 교체된 뒤 스스로 삭제된다.
// 서버 데이터(Firestore)나 앱 설정(localStorage)은 건드리지 않는다.
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    try {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    } catch (e) { /* ignore */ }
    await self.registration.unregister();
  })());
});
