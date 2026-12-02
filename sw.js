const CACHE_NAME = 'app-cache-b8d12625e4';
const MEDIA_CACHE_NAME = 'media-cache-v1';
const ASSETS = [
	'./',
	'./index.html',
	'./posts.html',
	'./post.html',
	'./profile.html',
	'./search.html',
	'./login.html',
	'./create-post.html',
	'./style.css',
	'./manifest.json',
	'./hta-localstorage.js',
	'./scripts/furzona-core.js?v=1d1fc14e75',
	'./scripts/index.js?v=7b3b7756db',
	'./scripts/posts.js?v=f6f24e9c5f',
	'./scripts/post.js?v=c9c3cc7c4a',
	'./scripts/profile.js?v=d5c89ebb0b',
	'./scripts/search.js?v=30df7945f2',
	'./scripts/login.js?v=8c207b1fc5',
	'./scripts/create-post.js?v=077701f476',
	'./scripts/preload.js?v=400e153731',
	'./ScrollTabs/ScrollTabs.js',
	'./ScrollTabs/scroll-tabs.css',
	'./assets/arrow-left.svg',
	'./assets/arrow-right.svg',
	'./assets/heart-liked.svg',
	'./assets/heart.svg',
	'./assets/home.svg',
	'./assets/Logo-192.png',
	'./assets/Logo.png',
	'./assets/menu.svg',
	'./assets/profile_default.png',
	'./assets/search.svg'
];

const LONG_TTL = 'public, max-age=31536000, immutable';

const isCacheable = (response) => response.ok || response.type === 'opaque';

self.addEventListener('install', event => {
	event.waitUntil((async () => {
		const cache = await caches.open(CACHE_NAME);
		for (const asset of ASSETS) {
			try {
				await cache.add(asset);
			} catch (error) {
				console.warn('Skipping cached asset:', asset, error);
			}
		}
		await self.skipWaiting();
	}));
});

self.addEventListener('activate', event => {
	event.waitUntil((async () => {
		const keys = await caches.keys();
		await Promise.all(keys.filter(key => key !== CACHE_NAME && key !== MEDIA_CACHE_NAME).map(key => caches.delete(key)));
		await self.clients.claim();
	}));
});

const withLongTTL = (response) => {
	const headers = new Headers(response.headers);
	if (!headers.has('Cache-Control')) headers.set('Cache-Control', LONG_TTL);
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
};

self.addEventListener('fetch', event => {
	const request = event.request;
	if (request.method !== 'GET') return;

	const url = new URL(request.url);

	if (request.mode === 'navigate' || url.origin === self.location.origin && request.mode === 'same-origin') {
		event.respondWith((async () => {
			try {
				const response = await fetch(request);
				if (isCacheable(response)) {
					const copy = response.clone();
					caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
				}
				return response;
			} catch {
				const cached = await caches.match(request);
				if (cached) return cached;
				return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
			}
		})());
		return;
	}

	event.respondWith((async () => {
		const cached = await caches.match(request);
		if (cached) {
			try {
				const fresh = await fetch(request);
				if (isCacheable(fresh)) {
					const copy = fresh.clone();
					caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
				}
			} catch {}
			if (cached.type === 'basic' || cached.type === 'cors') return withLongTTL(cached);
			return cached;
		}
		try {
			const response = await fetch(request);
			if (isCacheable(response)) {
				const copy = response.clone();
				caches.open(CACHE_NAME).then(cache => cache.put(request, copy));
			}
			return response;
		} catch {
			return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
		}
	})());
});