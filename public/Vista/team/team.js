/* /team - Showcase Inovasi KIJB 2025
 *
 * One category at a time. There is deliberately NO back button and no history navigation:
 * inside the tour (?embed=1) the category is chosen by the podium POI and the visitor moves
 * between categories by walking to another podium, not inside this web view.
 *
 *   ?c=<category>   category to show (set by the POI). Default: the first category.
 *   ?i=<id>         optional item to open on load.
 *   ?embed=1        running inside the tour overlay: shows a close button and asks the parent
 *                   page to close via postMessage. Category tabs are hidden.
 *
 * Desktop (>= 880px): list on the left, detail in a glass panel on the right.
 * Narrow screens: the list is an accordion; the detail opens under the tapped item.
 *
 * Data: data/inovasi.json. Empty fields (description, video, instagram, org, pdf) are not
 * rendered. All text goes through textContent, never innerHTML.
 */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var EMBED = params.get('embed') === '1';
  var DATA_URL = 'data/inovasi.json?v=20261129m';
  var wide = window.matchMedia('(min-width: 880px)');

  var els = {
    heading: document.getElementById('heading'),
    close: document.getElementById('close'),
    tabs: document.getElementById('tabs'),
    content: document.getElementById('content')
  };

  var data = null;
  var forceTabs = false; // set when an embedded page gets no valid category
  var state = { cat: null, id: null };
  var refs = { list: null, pane: null, detail: null };

  if (EMBED) document.body.classList.add('embed');

  /* ---------- helpers ---------- */

  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === 'class') el.className = attrs[k];
      else if (k === 'text') el.textContent = attrs[k];
      else el.setAttribute(k, attrs[k]);
    });
    (children || []).forEach(function (c) {
      if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  function safeUrl(u) {
    if (typeof u !== 'string' || !u.trim()) return null; // empty field: no button
    try {
      var url = new URL(u);
      return (url.protocol === 'https:' || url.protocol === 'http:') ? url.href : null;
    } catch (e) { return null; }
  }

  function youtubeId(u) {
    if (!u) return null;
    var m = String(u).match(/(?:youtu\.be\/|youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/))([\w-]{11})/);
    return m ? m[1] : null;
  }

  function categoryById(id) {
    return data.categories.filter(function (c) { return c.id === id; })[0] || null;
  }

  function itemsOf(catId) {
    return data.items.filter(function (i) { return i.category === catId; })
      .sort(function (a, b) { return a.order - b.order; });
  }

  /* ---------- detail panel ---------- */

  function buildDetail(cat, item) {
    var vid = youtubeId(item.video);
    var panel = h('section', { class: 'detail glass', 'aria-label': item.short || item.title }, [
      h('h2', { text: item.title })
    ]);
    if (item.org) panel.appendChild(h('p', { class: 'org', text: item.org }));

    var pdfOk = item.pdf && /^pdf\/[a-z0-9-]+\.pdf$/.test(item.pdf);
    var label = item.short || item.title;

    // 1) Video: poster image first, the player only loads after a click.
    if (vid) {
      var poster = h('button', { type: 'button', class: 'shot video', 'aria-label': 'Putar video ' + label }, [
        h('img', { src: 'https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg', alt: '', loading: 'lazy', width: '480', height: '360' }),
        h('span', { class: 'play', 'aria-hidden': 'true' })
      ]);
      poster.addEventListener('click', function () {
        poster.replaceWith(h('iframe', {
          class: 'player',
          src: 'https://www.youtube-nocookie.com/embed/' + vid + '?rel=0&autoplay=1',
          title: 'Video ' + label,
          allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen',
          allowfullscreen: ''
        }));
      });
      panel.appendChild(poster);
    }

    // 2) Description
    if (item.description) panel.appendChild(h('p', { class: 'desc', text: item.description }));
    else if (!vid && !pdfOk) panel.appendChild(h('p', { class: 'empty', text: 'Deskripsi lengkap akan segera tersedia.' }));

    // 3) Document: first-page cover + button, both open the in-page viewer.
    if (pdfOk) {
      var open = function (e) { if (e) e.preventDefault(); openViewer(item.pdf, item.title); };
      var doc = h('div', { class: 'doc' });
      if (item.thumb && /^thumb\/[a-z0-9-]+\.webp$/.test(item.thumb)) {
        var cover = h('a', { class: 'shot', href: item.pdf, target: '_blank', rel: 'noopener', 'aria-label': 'Buka dokumen ' + label }, [
          h('img', { src: item.thumb, alt: 'Halaman depan dokumen ' + label, loading: 'lazy', width: '640', height: '360' })
        ]);
        cover.addEventListener('click', open);
        doc.appendChild(cover);
      }
      var btn = h('a', { class: 'btn', href: item.pdf, target: '_blank', rel: 'noopener' }, ['Lihat dokumen']);
      btn.addEventListener('click', open);
      doc.appendChild(h('div', { class: 'actions' }, [btn]));
      panel.appendChild(doc);
    }

    var ig = safeUrl(item.instagram);
    if (ig) panel.appendChild(h('div', { class: 'actions' }, [h('a', { class: 'btn', href: ig, target: '_blank', rel: 'noopener noreferrer' }, ['Instagram'])]));
    return panel;
  }

  /* ---------- in-page PDF viewer (pdf.js, loaded on first use) ---------- */

  var PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/';
  var pdfjsReady = null;
  var viewer = null;

  function loadPdfjs() {
    if (pdfjsReady) return pdfjsReady;
    pdfjsReady = new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = PDFJS + 'pdf.min.js';
      s.onload = function () {
        // A cross-origin worker is not allowed: wrap it in a same-origin blob.
        fetch(PDFJS + 'pdf.worker.min.js').then(function (r) { return r.text(); }).then(function (t) {
          window.pdfjsLib.GlobalWorkerOptions.workerSrc = URL.createObjectURL(new Blob([t], { type: 'text/javascript' }));
          resolve(window.pdfjsLib);
        }).catch(reject);
      };
      s.onerror = reject;
      document.head.appendChild(s);
    });
    pdfjsReady.catch(function () { pdfjsReady = null; });
    return pdfjsReady;
  }

  function closeViewer() {
    if (!viewer) return false;
    if (viewer.observer) viewer.observer.disconnect();
    if (viewer.doc && viewer.doc.destroy) viewer.doc.destroy();
    viewer.el.remove();
    viewer = null;
    return true;
  }

  function openViewer(url, title) {
    closeViewer();
    var pages = h('div', { class: 'viewer-pages' }, [h('p', { class: 'status', text: 'Memuat dokumen…' })]);
    var closeBtn = h('button', { type: 'button', class: 'btn', text: 'Tutup' });
    closeBtn.addEventListener('click', closeViewer);
    var el = h('div', { class: 'viewer', role: 'dialog', 'aria-label': 'Dokumen ' + title }, [
      h('div', { class: 'viewer-bar glass' }, [
        h('span', { class: 'viewer-title', text: title }),
        h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener', text: 'Tab baru' }),
        closeBtn
      ]),
      pages
    ]);
    document.body.appendChild(el);
    viewer = { el: el, doc: null, observer: null };
    var mine = viewer;

    function fail() {
      if (viewer !== mine) return;
      pages.replaceChildren(h('div', { class: 'status' }, [
        h('p', { text: 'Dokumen tidak dapat ditampilkan di sini.' }),
        h('a', { class: 'btn', href: url, target: '_blank', rel: 'noopener', text: 'Buka di tab baru' })
      ]));
    }

    loadPdfjs().then(function (lib) {
      return lib.getDocument({ url: url }).promise;
    }).then(function (doc) {
      if (viewer !== mine) { doc.destroy(); return; }
      mine.doc = doc;
      pages.replaceChildren();
      var width = Math.max(240, Math.min(920, pages.clientWidth - 40)); // leaves room for the scrollbar
      var dpr = Math.min(window.devicePixelRatio || 1, 2);
      var holders = [];
      var chain = Promise.resolve();
      for (var n = 1; n <= doc.numPages; n++) (function (num) {
        chain = chain.then(function () { return doc.getPage(num); }).then(function (page) {
          if (viewer !== mine) return;
          var vp = page.getViewport({ scale: 1 });
          var scale = width / vp.width;
          var holder = h('div', { class: 'page' });
          holder.style.width = width + 'px';
          holder.style.height = Math.round(vp.height * scale) + 'px';
          holder._render = function () {
            if (holder._done) return;
            holder._done = true;
            var v = page.getViewport({ scale: scale * dpr });
            var canvas = document.createElement('canvas');
            canvas.width = Math.floor(v.width); canvas.height = Math.floor(v.height);
            holder.appendChild(canvas);
            page.render({ canvasContext: canvas.getContext('2d'), viewport: v });
          };
          pages.appendChild(holder);
          holders.push(holder);
          if (mine.observer) mine.observer.observe(holder);
        });
      })(n);
      mine.observer = new IntersectionObserver(function (entries) {
        entries.forEach(function (en) { if (en.isIntersecting) en.target._render(); });
      }, { root: pages, rootMargin: '800px 0px' });
      holders.forEach(function (x) { mine.observer.observe(x); });
      return chain;
    }).catch(fail);
  }

  function placeholder() {
    return h('div', { class: 'placeholder' }, [
      h('p', { text: 'Pilih salah satu inovasi untuk melihat detailnya.' })
    ]);
  }

  // Put the detail where it belongs for the current width: right pane (wide) or under the
  // selected list item (narrow, accordion). Re-run when the viewport crosses the breakpoint.
  function placeDetail() {
    if (refs.detail && refs.detail.parentNode) refs.detail.parentNode.removeChild(refs.detail);
    var cat = categoryById(state.cat);
    // Wide screens never show an empty pane: default to the first inovasi of the category.
    if (!state.id && wide.matches) { var first = itemsOf(state.cat)[0]; if (first) state.id = first.id; }
    var item = state.id && data.items.filter(function (i) { return i.id === state.id; })[0];
    refs.detail = item ? buildDetail(cat, item) : null;

    if (wide.matches) {
      refs.pane.replaceChildren(refs.detail || placeholder());
    } else if (refs.detail) {
      var li = refs.list.querySelector('li[data-id="' + state.id + '"]');
      if (li) li.appendChild(refs.detail);
    }

    [].forEach.call(refs.list.querySelectorAll('.item'), function (b) {
      var on = b.getAttribute('data-id') === state.id;
      b.setAttribute('aria-current', on ? 'true' : 'false');
      b.setAttribute('aria-expanded', !wide.matches && on ? 'true' : 'false');
    });
  }

  function select(id) {
    // On narrow screens tapping the open item closes it again (accordion).
    state.id = (!wide.matches && state.id === id) ? null : id;
    placeDetail();
    if (!wide.matches && state.id && refs.detail) {
      var li = refs.detail.parentNode;
      if (li && li.scrollIntoView) li.scrollIntoView({ block: 'start', behavior: 'smooth' });
    }
  }

  /* ---------- category view ---------- */

  function renderCategory(cat) {
    state.cat = cat.id;
    els.heading.textContent = cat.name;
    document.title = cat.name + ' - Showcase Inovasi KIJB 2025';

    var items = itemsOf(cat.id);
    refs.list = h('ul', { class: 'list' });
    items.forEach(function (i) {
      var btn = h('button', { type: 'button', class: 'item', 'data-id': i.id, 'aria-current': 'false' }, [
        i.thumb && /^thumb\/[a-z0-9-]+\.webp$/.test(i.thumb)
          ? h('img', { class: 'item-thumb', src: i.thumb, alt: '', loading: 'lazy', width: '96', height: '54' })
          : h('span', { class: 'item-thumb ph', 'aria-hidden': 'true' }),
        h('span', { class: 'item-body' }, [
          h('span', { class: 'item-title', text: i.short || i.title }),
          i.short && i.short !== i.title ? h('span', { class: 'item-sub', text: i.title }) : null
        ])
      ]);
      btn.addEventListener('click', function () { select(i.id); });
      refs.list.appendChild(h('li', { 'data-id': i.id }, [btn]));
    });

    refs.pane = h('div', { class: 'pane' });
    els.content.replaceChildren(
      h('div', { class: 'layout' }, [refs.list, refs.pane])
    );

    if (state.id && !items.some(function (i) { return i.id === state.id; })) state.id = null;
    placeDetail();
    renderTabs();
  }

  // Category switcher, only on the standalone page (in the tour the POI picks the category).
  function renderTabs() {
    if (EMBED && !forceTabs) { els.tabs.hidden = true; return; }
    els.tabs.hidden = false;
    els.tabs.replaceChildren();
    data.categories.slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (c) {
      var t = h('button', { type: 'button', class: 'tab', role: 'tab', 'aria-selected': c.id === state.cat ? 'true' : 'false', text: c.name });
      t.addEventListener('click', function () {
        state.id = null;
        var q = new URLSearchParams(location.search);
        q.set('c', c.id);
        q.delete('i');
        history.replaceState(null, '', location.pathname + '?' + q.toString()); // no history entry
        renderCategory(c);
      });
      els.tabs.appendChild(t);
    });
  }

  /* ---------- close (embed) ---------- */

  function closeEmbed() {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({ type: 'kijb-team-close' }, location.origin);
    }
  }
  els.close.hidden = !EMBED;
  els.close.addEventListener('click', closeEmbed);
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    if (closeViewer()) return;   // Esc closes the document first, then the overlay
    if (EMBED) closeEmbed();
  });

  var onChange = function () { if (data && refs.list) placeDetail(); };
  if (wide.addEventListener) wide.addEventListener('change', onChange);
  else if (wide.addListener) wide.addListener(onChange);

  /* ---------- boot ---------- */

  function showError() {
    var retry = h('button', { type: 'button', class: 'btn', text: 'Coba lagi' });
    retry.addEventListener('click', load);
    els.content.replaceChildren(h('div', { class: 'status' }, [h('p', { text: 'Daftar inovasi gagal dimuat.' }), retry]));
  }

  function load() {
    els.content.replaceChildren(h('p', { class: 'status', text: 'Memuat…' }));
    fetch(DATA_URL).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      return res.json();
    }).then(function (json) {
      data = json;
      var first = data.categories.slice().sort(function (a, b) { return a.order - b.order; })[0];
      var cat = categoryById(params.get('c')) || first;
      state.id = params.get('i');
      // A POI always passes a valid category; if not, show the tabs so the overlay stays usable.
      if (EMBED && !categoryById(params.get('c'))) forceTabs = true;
      renderCategory(cat);
    }).catch(showError);
  }

  load();
})();
