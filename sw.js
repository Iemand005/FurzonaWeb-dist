const CACHE_NAME = 'app-cache-28925b89b0';
const MEDIA_CACHE_NAME = 'media-cache-v1';
const MEDIA_SETTINGS_CACHE_NAME = 'media-settings-v1';
const MEDIA_ORIGIN = 'https://content.furzona.app';
const MEDIA_CACHE_SETTING_KEY = '__service-worker-settings__/cache-cdn-images';
let mediaCacheEnabled;
const ASSETS = [
	'./',
	'./index.html',
	'./posts.html',
	'./post.html',
	'./profile.html',
	'./search.html',
	'./login.html',
	'./create-post.html',
	'./settings.html',
	'./style.css',
	'./manifest.json',
	'./hta-localstorage.js',
	'./scripts/furzona-core.js?v=5173a5a87e',
	'./scripts/preload.js?v=400e153731',
	'./ScrollTabs/ScrollTabs.js',
	'./ScrollTabs/scroll-tabs.css',
	'./assets/arrow-left.svg',
	'./assets/arrow-right.svg',
	'./assets/heart-liked.svg',
	'./assets/heart.svg',
	'./assets/home.svg',
	'./assets/icons/add.svg',
	'./assets/icons/arrow_back.svg',
	'./assets/icons/comment.svg',
	'./assets/icons/delete.svg',
	'./assets/icons/emoji_emotions.svg',
	'./assets/icons/home.svg',
	'./assets/icons/notifications.svg',
	'./assets/icons/notifications_active.svg',
	'./assets/icons/person.svg',
	'./assets/icons/search.svg',
	'./assets/icons/settings.svg',
	'./assets/icons/text_snippet.svg',
	'./assets/icons/thumb_up.svg',
	'./assets/Logo-192.png',
	'./assets/Logo.png',
	'./assets/menu.svg',
	'./assets/profile_default.png',
	'./assets/search.svg'
];

const LONG_TTL = 'public, max-age=31536000, immutable';

const isCacheable = (response) => response.ok || response.type === 'opaque';

self.addEventListener('install', event => {
	const staticRoutes = ASSETS.map(asset => ({
		condition: {
			urlPattern: new URL(asset, self.registration.scope).href,
			requestMethod: 'get'
		},
		source: { cacheName: CACHE_NAME }
	}));
	const routesReady = typeof event.addRoutes === 'function'
		? event.addRoutes(staticRoutes)
		: Promise.resolve();

	event.waitUntil((async () => {
		await routesReady;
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
		await Promise.all(keys.filter(key => key !== CACHE_NAME && key !== MEDIA_CACHE_NAME && key !== MEDIA_SETTINGS_CACHE_NAME).map(key => caches.delete(key)));
		await self.clients.claim();
	}));
});

const mediaCacheSettingRequest = () => new Request(new URL(MEDIA_CACHE_SETTING_KEY, self.registration.scope));

self.addEventListener('message', event => {
	const message = event.data;
	if (message?.type !== 'SET_CDN_IMAGE_CACHE' || typeof message.enabled !== 'boolean') return;

	event.waitUntil((async () => {
		try {
			const settingsCache = await caches.open(MEDIA_SETTINGS_CACHE_NAME);
			await settingsCache.put(mediaCacheSettingRequest(), new Response(String(message.enabled)));
			mediaCacheEnabled = message.enabled;

			if (!message.enabled) {
				try {
					await caches.delete(MEDIA_CACHE_NAME);
				} catch (error) {
					console.warn('Unable to clear cached CDN images:', error);
				}
			}

			event.ports[0]?.postMessage({ ok: true });
		} catch (error) {
			console.error('Unable to update CDN image cache setting:', error);
			event.ports[0]?.postMessage({ ok: false });
		}
	})());
});

const isMediaCacheEnabled = async () => {
	if (typeof mediaCacheEnabled === 'boolean') return mediaCacheEnabled;

	const settingsCache = await caches.open(MEDIA_SETTINGS_CACHE_NAME);
	const storedSetting = await settingsCache.match(mediaCacheSettingRequest());
	mediaCacheEnabled = storedSetting ? (await storedSetting.text()) === 'true' : true;
	return mediaCacheEnabled;
};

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

	if (request.destination === 'image' && url.origin === MEDIA_ORIGIN) {
		event.respondWith((async () => {
			if (!await isMediaCacheEnabled()) return fetch(request);

			const cache = await caches.open(MEDIA_CACHE_NAME);
			const cached = await cache.match(request);
			if (cached) return cached;

			const response = await fetch(request);
			if (isCacheable(response)) {
				try {
					await cache.put(request, response.clone());
				} catch (error) {
					console.warn('Unable to cache CDN image:', error);
				}
			}
			return response;
		})());
		return;
	}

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