/**
 * Custom enhancements for 3DVista Tour.
 *
 * Merapikan baris tombol ikon di popup (PDF / Instagram / YouTube, panah prev-next):
 * ukuran ikon dan posisi vertikalnya berbeda-beda per popup karena 3DVista menaruhnya
 * secara absolut. Skrip ini hanya mengisi CSS variable --kijb-s (skala) dan --kijb-y
 * (geser vertikal) yang dipakai custom.css lewat `transform`. Layout, ukuran, dan event
 * bawaan 3DVista tidak diubah, jadi aman terhadap re-layout engine.
 */
(function () {
  'use strict';

  var ICON = 'img[src*="/skin/"]';
  var MIN_SIZE = 30;      // abaikan gambar dekoratif yang lebih kecil
  var MAX_SIZE = 80;      // abaikan gambar besar (banner, thumbnail)
  var ROW_BAND = 26;      // toleransi sumbu-y (px) agar ikon dianggap satu baris
  var ROW_SPREAD = 420;   // lebar maksimum satu baris ikon (px)
  var TARGET_MIN = 48;    // area sentuh minimum yang nyaman
  var SCALE_MIN = 0.7;
  var SCALE_MAX = 1.3;
  var SHIFT_MAX = 24;

  var scheduled = false;

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function isVisible(el) {
    var r = el.getBoundingClientRect();
    if (r.width <= 0 || r.height <= 0) return false;
    var cs = window.getComputedStyle(el);
    return cs.display !== 'none' && cs.visibility !== 'hidden' && cs.opacity !== '0';
  }

  // Ukur posisi asli: matikan transisi + transform sesaat, kalau tidak getBoundingClientRect
  // membaca posisi tengah-animasi dan hasilnya salah.
  function prepare(el) {
    el.style.transition = 'none';
    el.style.transform = 'none';
    el.style.removeProperty('--kijb-s');
    el.style.removeProperty('--kijb-y');
  }

  function release(el) {
    el.style.removeProperty('transform');
  }

  function tidy() {
    scheduled = false;
    var imgs = [].slice.call(document.querySelectorAll(ICON));
    imgs.forEach(prepare);

    var items = imgs
      .filter(function (el) {
        if (!isVisible(el)) return false;
        var r = el.getBoundingClientRect();
        var size = Math.max(r.width, r.height);
        return size >= MIN_SIZE && size <= MAX_SIZE;
      })
      .map(function (el) {
        var r = el.getBoundingClientRect();
        return {
          el: el,
          size: Math.max(r.width, r.height),
          cx: r.left + r.width / 2,
          cy: r.top + r.height / 2
        };
      })
      .sort(function (a, b) { return a.cy - b.cy; });

    // Kelompokkan ikon yang sebaris (cy berdekatan).
    var rows = [];
    items.forEach(function (it) {
      var row = rows[rows.length - 1];
      if (row && Math.abs(it.cy - row.avg) <= ROW_BAND) {
        row.items.push(it);
        row.avg = row.items.reduce(function (s, x) { return s + x.cy; }, 0) / row.items.length;
      } else {
        rows.push({ items: [it], avg: it.cy });
      }
    });

    rows.forEach(function (row) {
      if (row.items.length < 2) return; // ikon tunggal (close, sound) dibiarkan
      var xs = row.items.map(function (x) { return x.cx; });
      if (Math.max.apply(null, xs) - Math.min.apply(null, xs) > ROW_SPREAD) return;

      var sizes = row.items.map(function (x) { return x.size; }).sort(function (a, b) { return a - b; });
      var median = sizes[Math.floor(sizes.length / 2)];
      var target = Math.max(TARGET_MIN, Math.round(median));

      row.items.forEach(function (x) {
        var s = clamp(target / x.size, SCALE_MIN, SCALE_MAX);
        var dy = clamp(row.avg - x.cy, -SHIFT_MAX, SHIFT_MAX);
        x.el.style.setProperty('--kijb-s', s.toFixed(3));
        x.el.style.setProperty('--kijb-y', dy.toFixed(1) + 'px');
      });
    });

    // Terapkan hasil tanpa animasi, lalu kembalikan transisi hover seperti semula.
    imgs.forEach(release);
    void document.body.offsetWidth;
    imgs.forEach(function (el) { el.style.removeProperty('transition'); });
  }

  // Throttle: maksimal satu pengukuran per 100 ms, dijalankan setelah layout engine tenang.
  function schedule() {
    if (scheduled) return;
    scheduled = true;
    window.setTimeout(tidy, 100);
  }

  function isOwnChange(m) {
    return m.type === 'attributes' && m.target.matches && m.target.matches(ICON);
  }

  function start() {
    if (!document.body) return;
    // Engine membuat node popup lalu mengatur posisinya lewat style inline, jadi pantau keduanya.
    // Perubahan style pada ikon (hasil skrip ini sendiri) diabaikan agar tidak berulang.
    new MutationObserver(function (list) {
      if (list.some(function (m) { return !isOwnChange(m); })) schedule();
    }).observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['style']
    });
    window.addEventListener('resize', schedule);
    window.addEventListener('orientationchange', schedule);
    document.addEventListener('click', schedule, true); // prev/next mengganti isi popup
    document.addEventListener('touchend', schedule, true);
    schedule();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();

/**
 * Showcase Inovasi: opens /team inside the tour as a full-screen overlay.
 *
 * Called by the podium POIs. Their click action (patched into script_general.js by
 * scripts/patch-team-poi.py) is:  window.kijbOpenTeam('<category-id>')
 * The page itself runs in an iframe (?embed=1) and asks us to close via postMessage,
 * so the tour underneath keeps its exact camera position and state.
 * Details: docs/team-showcase.md
 */
(function () {
  'use strict';

  var OVERLAY_ID = 'kijb-team-overlay';
  var lastFocus = null;

  function close() {
    var el = document.getElementById(OVERLAY_ID);
    if (!el) return;
    el.parentNode.removeChild(el);
    document.removeEventListener('keydown', onKey, true);
    window.removeEventListener('message', onMessage);
    if (lastFocus && lastFocus.focus) {
      try { lastFocus.focus({ preventScroll: true }); } catch (e) { /* ignore */ }
    }
    lastFocus = null;
  }

  function onKey(e) {
    if (e.key === 'Escape') { e.stopPropagation(); close(); }
  }

  function onMessage(e) {
    if (e.origin !== window.location.origin) return;
    if (e.data && e.data.type === 'kijb-team-close') close();
  }

  window.kijbOpenTeam = function (category) {
    if (document.getElementById(OVERLAY_ID)) return;
    lastFocus = document.activeElement;

    var overlay = document.createElement('div');
    overlay.id = OVERLAY_ID;
    overlay.className = 'kijb-team-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-modal', 'true');
    overlay.setAttribute('aria-label', 'Showcase Inovasi KIJB 2025');

    var frame = document.createElement('iframe');
    frame.className = 'kijb-team-frame';
    frame.setAttribute('aria-label', 'Showcase Inovasi KIJB 2025'); // not .title: that shows a hover tooltip over the page
    frame.src = 'team/?embed=1' + (category ? '&c=' + encodeURIComponent(category) : '');

    // Click on the dim area (outside the panel) closes it, like a normal modal.
    overlay.addEventListener('click', function (e) { if (e.target === overlay) close(); });

    overlay.appendChild(frame);
    document.body.appendChild(overlay);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('message', onMessage);
    frame.addEventListener('load', function () { try { frame.contentWindow.focus(); } catch (e) { /* ignore */ } });
  };

  window.kijbCloseTeam = close;
})();

/**
 * Podium POIs -> Showcase Inovasi overlay (runtime wiring).
 *
 * The six "Info Red 01" POIs in scene 360_Exhibition_01 have no click action in the export.
 * script_general.js / script_mobile.js must NEVER be edited after an export (their SHA-256 hash is
 * validated; a change forces the Academic watermark, see AGENTS.md). So instead of patching those
 * files we attach the click handlers at runtime through the player API, from this file.
 *
 * POIs are matched by position (yaw), not by internal ids, because ids change when POIs are
 * recreated in Studio. The podium for each yaw was read from the kiosk label in the tour.
 * If the actions are later set in Studio (Execute JS: window.kijbOpenTeam('<id>')), both fire;
 * kijbOpenTeam ignores a second call while the overlay is already open.
 *
 * Also enlarges the POI icon (default 6.56 x 7.04 degrees is easy to miss on the podium screen).
 * Details: docs/team-showcase.md
 */
(function () {
  'use strict';

  var SCENE = '360_Exhibition_01';
  var YAW_TOLERANCE = 1.5;      // degrees
  var ICON_HFOV = 9.5;          // degrees; vfov follows the original aspect ratio
  var POLL_MS = 500;
  var GIVE_UP_MS = 180000;

  var PODIUMS = [
    { yaw: -144.47, category: 'smp-sma-sederajat' },
    { yaw: -41.76, category: 'bumn-bumd' },
    { yaw: 13.14, category: 'kementrian-lembaga-pt' },
    { yaw: 66.87, category: 'pemda-kabupaten' },
    { yaw: 112.96, category: 'pemda-kota' },
    { yaw: 170.3, category: 'pemprov-jabar' }
  ];

  function sceneOverlays() {
    var tour = window.tour;
    if (!tour || !tour.player || typeof tour.player.getByClassName !== 'function') return null;
    var panoramas = tour.player.getByClassName('Panorama') || [];
    for (var i = 0; i < panoramas.length; i++) {
      try {
        if ((panoramas[i].get('data') || {}).label === SCENE) return panoramas[i].get('overlays') || [];
      } catch (e) { /* skip */ }
    }
    return null;
  }

  function wireOnce() {
    var overlays = sceneOverlays();
    if (!overlays || !overlays.length) return 0;
    var wired = 0;
    PODIUMS.forEach(function (podium) {
      for (var i = 0; i < overlays.length; i++) {
        var item, area;
        try {
          item = (overlays[i].get('items') || [])[0];
          area = (overlays[i].get('areas') || [])[0];
          if (!item || !area || Math.abs(item.get('yaw') - podium.yaw) > YAW_TOLERANCE) continue;
        } catch (e) { continue; }
        if (!area.__kijbTeam) {
          area.__kijbTeam = true;
          area.bind('click', function () {
            if (typeof window.kijbOpenTeam === 'function') window.kijbOpenTeam(podium.category);
          });
          try {
            var h = item.get('hfov'), v = item.get('vfov');
            if (h && v && h < ICON_HFOV) {
              item.set('vfov', v * ICON_HFOV / h);
              item.set('hfov', ICON_HFOV);
            }
          } catch (e) { /* keep the original size */ }
        }
        wired++;
        break;
      }
    });
    return wired;
  }

  function start() {
    var waited = 0;
    var timer = window.setInterval(function () {
      waited += POLL_MS;
      var wired = 0;
      try { wired = wireOnce(); } catch (e) { /* tour not ready yet */ }
      if (wired === PODIUMS.length) {
        window.clearInterval(timer);
      } else if (waited >= GIVE_UP_MS) {
        window.clearInterval(timer);
        if (window.console) console.warn('[kijb] podium POIs wired: ' + wired + '/' + PODIUMS.length + ' (scene ' + SCENE + ')');
      }
    }, POLL_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();

/**
 * Stopgap: navigation arrows that have no click action in the 29 Nov 2026 export.
 *
 * The Studio re-export (commit 0fa98edd4) left 6 "Arrow 06" hotspots without any action, so the
 * visitor cannot leave the first scene (360_Booth_01) and can only reach three of the five galleries.
 * script_general.js / script_mobile.js are hash-protected and must not be edited (AGENTS.md), so the
 * missing links are attached at runtime, matched by scene + yaw like the podium POIs above.
 *
 * Targets were derived from the reverse arrows in the export: the target scene has an arrow back to
 * the source whose yaw differs by about 180 degrees (Booth_02 -> Booth_01 at -86, Gallery_01 -> Lobby
 * at -11, Gallery_02 -> Lobby at -167, Gallery_04 -> Lobby at 10).
 *
 * Still dead (no unambiguous target, fix them in Studio: Arrow > "Go to panorama"):
 *   360_Lobby_01 yaw -33 and yaw -144 (they should lead to 360_Gallery_03 and 360_Gallery_05).
 *   Galleries 03 and 05 stay reachable through 360_Gallery_04.
 *
 * Once the arrows get their action in Studio this is harmless: the handler only navigates when the
 * original action did not already leave the scene. Remove this block after the next clean export.
 */
(function () {
  'use strict';

  var YAW_TOLERANCE = 4;   // degrees
  var POLL_MS = 500;
  var GIVE_UP_MS = 180000;

  var FIXES = [
    { scene: '360_Booth_01', yaw: 89, target: '360_Booth_02' },
    { scene: '360_Lobby_01', yaw: 166, target: '360_Gallery_01' },
    { scene: '360_Lobby_01', yaw: 13, target: '360_Gallery_02' },
    { scene: '360_Lobby_01', yaw: -167, target: '360_Gallery_04' }
  ];

  function currentScene() {
    try {
      var p = window.tour.player.getByClassName('PanoramaPlayer')[0];
      return (p.get('panorama').get('data') || {}).label;
    } catch (e) { return null; }
  }

  function panoramaByLabel(label) {
    var list = window.tour.player.getByClassName('Panorama') || [];
    for (var i = 0; i < list.length; i++) {
      try { if ((list[i].get('data') || {}).label === label) return list[i]; } catch (e) { /* skip */ }
    }
    return null;
  }

  function angleDiff(a, b) {
    var d = Math.abs(a - b) % 360;
    return d > 180 ? 360 - d : d;
  }

  function wireOnce() {
    var wired = 0;
    FIXES.forEach(function (fix) {
      var pano = panoramaByLabel(fix.scene);
      if (!pano) return;
      var overlays = pano.get('overlays') || [];
      for (var i = 0; i < overlays.length; i++) {
        var item, area;
        try {
          item = (overlays[i].get('items') || [])[0];
          area = (overlays[i].get('areas') || [])[0];
          if (!item || !area) continue;
          if (((item.get('data') || {}).label || '').toLowerCase().indexOf('arrow') < 0) continue;  // 'Arrow 06' and 'Auditorium-arrow'
          if (angleDiff(item.get('yaw'), fix.yaw) > YAW_TOLERANCE) continue;
        } catch (e) { continue; }
        if (!area.__kijbNav) {
          area.__kijbNav = true;
          area.bind('click', function () {
            // Let the original action (if the export has one) run first; only step in if we are still here.
            window.setTimeout(function () {
              if (currentScene() === fix.scene && window.tour && typeof window.tour.setMediaByName === 'function') {
                window.tour.setMediaByName(fix.target);
              }
            }, 150);
          });
        }
        wired++;
        break;
      }
    });
    return wired;
  }

  function start() {
    var waited = 0;
    var timer = window.setInterval(function () {
      waited += POLL_MS;
      var wired = 0;
      try { wired = wireOnce(); } catch (e) { /* tour not ready yet */ }
      if (wired === FIXES.length) {
        window.clearInterval(timer);
      } else if (waited >= GIVE_UP_MS) {
        window.clearInterval(timer);
        if (window.console) console.warn('[kijb] navigation arrows wired: ' + wired + '/' + FIXES.length);
      }
    }, POLL_MS);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
