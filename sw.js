// Shuttle Park service worker for PWA / Android TWA installability and offline fallback.
// Keeps network-first freshness so Vercel updates take effect immediately and never caches API/WS traffic.
const OFFLINE_HTML = `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#10171d">
<title>Shuttle Park · 오프라인</title>
<style>
  *{box-sizing:border-box}
  body{margin:0;min-height:100vh;display:grid;place-items:center;padding:24px;background:radial-gradient(circle at 50% 25%,#193d37,#0d1a1b 70%);color:#fff3dc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;text-align:center}
  main{max-width:340px;padding:28px 24px;border-radius:20px;background:rgba(13,26,27,.84);border:1.5px solid rgba(255,207,115,.45);box-shadow:0 18px 40px rgba(0,0,0,.45)}
  h1{margin:0 0 10px;font-size:20px;color:#ffcf73}
  p{margin:0 0 20px;font-size:14px;line-height:1.55;color:#e7dfc9}
  button{appearance:none;border:0;border-radius:999px;padding:11px 24px;font-size:14px;font-weight:700;background:#ffcf73;color:#0d1a1b;cursor:pointer}
</style>
</head>
<body>
<main>
  <h1>Shuttle Park</h1>
  <p>인터넷 연결이 끊어졌습니다.<br>Wi-Fi 또는 모바일 데이터를 확인한 뒤 다시 시도해 주세요.</p>
  <button type="button" onclick="location.reload()">다시 연결하기</button>
</main>
</body>
</html>`;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/ws/')) return;
  if (req.mode !== 'navigate') return;

  event.respondWith(
    fetch(req).catch(() => new Response(OFFLINE_HTML, {
      status: 503,
      headers: {'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}
    }))
  );
});
