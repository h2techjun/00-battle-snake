const CACHE_NAME = 'battle-snake-v1';
const ASSETS = [
  '/',
  '/index.html',
  '/css/style.css',
  '/src/main.js',
  '/src/config.js',
  '/src/scenes/LoginScene.js',
  '/src/scenes/MenuScene.js',
  '/src/scenes/LobbyScene.js',
  '/src/scenes/RoomScene.js',
  '/src/scenes/GameScene.js',
  '/src/scenes/GameOverScene.js',
  '/src/entities/Snake.js',
  '/src/entities/Food.js',
  '/src/systems/CollisionSystem.js',
  '/src/systems/AISystem.js',
  '/src/network/NetworkManager.js',
  '/src/network/GameSync.js',
  '/src/network/SocialManager.js',
  '/src/fx/ParticleEffects.js',
  '/src/fx/ScreenEffects.js',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => {
      return cache.addAll(ASSETS);
    })
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((names) => {
      return Promise.all(
        names
          .filter((name) => name !== CACHE_NAME)
          .map((name) => caches.delete(name))
      );
    })
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  // Network-first for API calls, cache-first for assets
  if (event.request.url.includes('/api/') ||
      event.request.url.includes('colyseus') ||
      event.request.url.includes('firebase')) {
    event.respondWith(
      fetch(event.request).catch(() => caches.match(event.request))
    );
  } else {
    event.respondWith(
      caches.match(event.request).then((cached) => {
        return cached || fetch(event.request);
      })
    );
  }
});
