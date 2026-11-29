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
  var DATA_URL = 'data/inovasi.json?v=20261129j';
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

    var media = h('div', { class: 'media' });
    var pdfOk = item.pdf && /^pdf\/[a-z0-9-]+\.pdf$/.test(item.pdf);

    // PDF cover (first page, pre-rendered to thumb/*.webp). The image itself opens the PDF.
    if (pdfOk && item.thumb && /^thumb\/[a-z0-9-]+\.webp$/.test(item.thumb)) {
      media.appendChild(h('a', { class: 'shot', href: item.pdf, target: '_blank', rel: 'noopener', 'aria-label': 'Buka dokumen ' + (item.short || item.title) }, [
        h('img', { src: item.thumb, alt: 'Halaman depan dokumen ' + (item.short || item.title), loading: 'lazy', width: '640', height: '360' })
      ]));
    }

    // YouTube: poster image first, the player is only loaded after a click.
    if (vid) {
      var poster = h('button', { type: 'button', class: 'shot', 'aria-label': 'Putar video ' + (item.short || item.title) }, [
        h('img', { src: 'https://i.ytimg.com/vi/' + vid + '/hqdefault.jpg', alt: '', loading: 'lazy', width: '480', height: '360' })
      ]);
      poster.addEventListener('click', function () {
        poster.replaceWith(h('iframe', {
          src: 'https://www.youtube-nocookie.com/embed/' + vid + '?rel=0&autoplay=1',
          title: 'Video ' + (item.short || item.title),
          allow: 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen',
          allowfullscreen: ''
        }));
      });
      media.appendChild(poster);
    }
    if (media.children.length) {
      media.className = 'media n' + media.children.length;
      panel.appendChild(media);
    }

    if (item.description) panel.appendChild(h('p', { class: 'desc', text: item.description }));
    else if (!media.children.length) panel.appendChild(h('p', { class: 'empty', text: 'Deskripsi lengkap akan segera tersedia.' }));

    var actions = h('div', { class: 'actions' });
    if (pdfOk && !item.thumb) {
      actions.appendChild(h('a', { class: 'btn', href: item.pdf, target: '_blank', rel: 'noopener' }, ['Lihat dokumen']));
    }
    var yt = safeUrl(item.video);
    if (yt) actions.appendChild(h('a', { class: 'btn', href: yt, target: '_blank', rel: 'noopener noreferrer' }, ['YouTube']));
    var ig = safeUrl(item.instagram);
    if (ig) actions.appendChild(h('a', { class: 'btn', href: ig, target: '_blank', rel: 'noopener noreferrer' }, ['Instagram']));
    if (actions.children.length) panel.appendChild(actions);
    return panel;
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
    if (e.key === 'Escape' && EMBED) closeEmbed();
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
