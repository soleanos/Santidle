/* ==========================================================================
   Santidle v4 — Offline-Capable Service Worker (PWA Installability)
   ========================================================================== */

const CACHE_NAME = 'santidle-v6.0';

const APP_SHELL = [
  './',
  './index.html',
  './styles.css?v=6.0',
  './manifest.webmanifest',
  './js/main.js?v=6.0',
  './js/engine.js',
  './js/renderer.js',
  './js/data.js',
  './js/audio.js',
  './js/share.js',
  './assets/favicon.png',
  './assets/icon-180.png',
  './assets/icon-192.png',
  './assets/icon-512.png',
  './assets/icon-maskable-512.png',
  './assets/hero_portrait.webp',
  './assets/santa.webp',
  './assets/santa_paladin.webp',
  './assets/santa_archmage.webp',
  './assets/santa_tamer.webp',
  './assets/reindeer.webp',
  './assets/helper_elf.webp',
  './assets/helper_polar_bear.webp',
  './assets/loot_chest.webp',
  './assets/magic_tree.webp',
  './assets/gear_weapon.webp',
  './assets/gear_coat.webp',
  './assets/gear_hat.webp',
  './assets/gear_gloves.webp',
  './assets/gear_boots.webp',
  './assets/gear_bells.webp',
  './assets/gift.webp',
  './assets/candy.webp',
  './assets/golden_sleigh.webp',
  './assets/chimney_house.webp',
  './assets/bg_village.webp',
  './assets/bg_candy_forest.webp',
  './assets/bg_workshop.webp',
  './assets/bg_aurora.webp',
  './assets/bg_krampus_lair.webp',
  './assets/bg_frozen_train.webp',
  './assets/bg_crystal_cavern.webp',
  './assets/bg_star_observatory.webp',
  './assets/bg_choco_volcano.webp',
  './assets/bg_frozen_lake.webp',
  './assets/bg_haunted_toys.webp',
  './assets/bg_sky_highway.webp',
  './assets/bg_night_market.webp',
  './assets/bg_celestial.webp',
  './assets/bg_ginger_citadel.webp',
  './assets/bg_crystal_abyss.webp',
  './assets/bg_clockwork_tower.webp',
  './assets/bg_aurora_throne.webp',
  './assets/enemy_snowman.webp',
  './assets/enemy_penguin.webp',
  './assets/enemy_frost_wolf.webp',
  './assets/enemy_goblin.webp',
  './assets/enemy_gingerbread.webp',
  './assets/enemy_nutcracker.webp',
  './assets/enemy_toy_robot.webp',
  './assets/enemy_ice_golem.webp',
  './assets/enemy_yeti.webp',
  './assets/enemy_coal_golem.webp',
  './assets/enemy_snow_owl.webp',
  './assets/enemy_gummy_lava.webp',
  './assets/enemy_ice_jellyfish.webp',
  './assets/enemy_haunted_doll.webp',
  './assets/enemy_storm_imp.webp',
  './assets/enemy_evil_ornament.webp',
  './assets/enemy_star_knight.webp',
  './assets/enemy_caramel_slime.webp',
  './assets/enemy_abyss_wisp.webp',
  './assets/enemy_clockwork_knight.webp',
  './assets/enemy_aurora_phoenix.webp',
  './assets/enemy_ice_queen.webp',
  './assets/enemy_krampus.webp',
  './assets/enemy_boss_conductor.webp',
  './assets/enemy_boss_king_frost.webp',
  './assets/enemy_boss_star_dragon.webp',
  './assets/enemy_boss_lava_golem.webp',
  './assets/enemy_boss_ice_kraken.webp',
  './assets/enemy_boss_jack_box.webp',
  './assets/enemy_boss_sky_pirate.webp',
  './assets/enemy_boss_evil_tree.webp',
  './assets/enemy_boss_krampus_eternal.webp',
  './assets/enemy_boss_caramel_king.webp',
  './assets/enemy_boss_abyss_leviathan.webp',
  './assets/enemy_boss_chronos_owl.webp',
  './assets/enemy_boss_aurora_emperor.webp',
  './assets/enemy_pinata.webp',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(APP_SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  const isAsset = url.pathname.includes('/assets/');
  if (isAsset) {
    // Cache-first for sprites, icons & biome backgrounds (instant offline load)
    event.respondWith(
      caches.match(req, { ignoreSearch: true }).then((cached) => {
        if (cached) return cached;
        return fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
          }
          return res;
        });
      })
    );
    return;
  }

  // Network-first for HTML / CSS / JS (fresh updates online, full offline fallback)
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req, { ignoreSearch: true }))
  );
});
