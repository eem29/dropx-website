// Skydive DropX: shared behaviour.
// Nav, scroll reveal, mobile scroll hint, JSON loading, and Book button wiring.
// Every Book / voucher / AFF link carries data-book="tandem|vouchers|aff" and a
// working fallback href. The real link comes from content/site.json → booking.
(function () {
  'use strict';

  var DX = window.DX = {};

  // ---- JSON loading (cached per URL) ----
  var cache = {};
  DX.load = function (url) {
    if (!cache[url]) {
      cache[url] = fetch(url, { cache: 'no-cache' }).then(function (res) {
        if (!res.ok) throw new Error(url + ' ' + res.status);
        return res.json();
      });
    }
    return cache[url];
  };

  DX.esc = function (str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  };

  // "placeholder" flags stay in the JSON as a to-confirm list for the CMS; nothing shows on the site
  DX.phTag = function () { return ''; };

  // Google map for the drop zone address in tandem.json (nothing if the address is blank)
  DX.mapEmbed = function (l) {
    if (!l || !l.address) return '';
    return '<iframe class="where-map" title="Map to Skydive DropX" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://www.google.com/maps?q=' +
      encodeURIComponent(l.address + ', New Zealand') + '&output=embed"></iframe>';
  };

  // Render into a container, or leave its hard-coded fallback content in place.
  DX.render = function (url, el, fn) {
    if (!el) return Promise.resolve();
    return DX.load(url).then(function (data) {
      var html = fn(data);
      if (html != null) el.innerHTML = html;
      DX.observeReveals(el);
      DX.wireBooking(el);
    }).catch(function (err) {
      console.warn('DropX content fallback:', err);
    });
  };

  // ---- Nav: top bar + full-screen menu panel ----
  var nav = document.getElementById('main-nav');
  if (nav) {
    var onScroll = function () { nav.classList.toggle('scrolled', window.scrollY > 50); };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    var burger = nav.querySelector('.nav-hamburger');
    var panel = document.getElementById('nav-panel');
    var label = burger && burger.querySelector('.nav-menu-label');
    var setOpen = function (open, restoreFocus) {
      nav.classList.toggle('open', open);
      document.documentElement.classList.toggle('menu-open', open);
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
      if (label) label.textContent = open ? 'Close' : 'Menu';
      if (open && panel) {
        var first = panel.querySelector('a');
        if (first) setTimeout(function () { first.focus({ preventScroll: true }); }, 50);
      } else if (restoreFocus) {
        burger.focus();
      }
    };
    if (burger) {
      burger.addEventListener('click', function () { setOpen(!nav.classList.contains('open')); });
      document.addEventListener('keydown', function (e) {
        if (e.key === 'Escape' && nav.classList.contains('open')) setOpen(false, true);
      });
    }
    if (panel) {
      panel.querySelectorAll('a').forEach(function (a) {
        a.addEventListener('click', function () { setOpen(false); });
      });
      // click on the backdrop (not a link) closes the panel
      panel.addEventListener('click', function (e) { if (e.target === panel || e.target.classList.contains('nav-panel-inner')) setOpen(false, true); });
    }
  }

  // ---- Scroll reveal ----
  var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) { e.target.classList.add('is-visible'); io.unobserve(e.target); }
    });
  }, { threshold: 0.12 }) : null;
  DX.observeReveals = function (root) {
    (root || document).querySelectorAll('.reveal:not(.is-visible)').forEach(function (el) {
      if (io) io.observe(el); else el.classList.add('is-visible');
    });
  };
  DX.observeReveals(document);

  // ---- Mobile scroll hint ----
  var hint = document.querySelector('.hero-scroll-hint');
  if (hint) {
    var hide = function () {
      if (window.scrollY > 30) { hint.classList.add('is-hidden'); window.removeEventListener('scroll', hide); }
    };
    window.addEventListener('scroll', hide, { passive: true });
  }

  // ---- Book links from site.json ----
  var KEYS = {
    tandem: 'tandem_url', vouchers: 'vouchers_url', aff: 'aff_url',
    flow: 'flow_url', tandem_12k: 'tandem_12k_url', tandem_9k: 'tandem_9k_url',
    vouchers_12k: 'vouchers_12k_url', vouchers_9k: 'vouchers_9k_url'
  };
  var page = location.pathname.replace(/^\/|\.html$/g, '') || 'index';
  DX.wireBooking = function (root) {
    return DX.load('/content/site.json').then(function (site) {
      var b = site.booking || {};
      (root || document).querySelectorAll('[data-book]').forEach(function (a) {
        var url = b[KEYS[a.getAttribute('data-book')]];
        if (!url) return;
        // FareHarbor "online ref": shows in the Dashboard which page each booking came from
        if (url.indexOf('fareharbor.com/embeds/book/') !== -1) {
          url += (url.indexOf('?') === -1 ? '?' : '&') + 'ref=website-' + page;
          // Demo mode only: FareHarbor hides the company unless the link carries its preview code. Blank fh_preview at go-live.
          if (b.fh_preview) url += '&preview=' + encodeURIComponent(b.fh_preview);
        }
        // A link to a section of the page we're already on just scrolls there, arrow pointing the way
        var m = /^([a-z0-9-]+)\.html(#[a-z0-9-]+)$/i.exec(url);
        if (m && m[1] === page) {
          var target = document.querySelector(m[2]);
          if (target) {
            url = m[2];
            var arrow = a.querySelector('[aria-hidden="true"]');
            if (arrow) arrow.textContent = a.compareDocumentPosition(target) & Node.DOCUMENT_POSITION_FOLLOWING ? '↓' : '↑';
          }
        }
        a.setAttribute('href', url);
        // FareHarbor links stay in this tab: the Lightframe API opens them as a booking pop-up
        if (/^https?:\/\//.test(url) && url.indexOf(location.host) === -1 && url.indexOf('fareharbor.com/embeds/book/') === -1) {
          a.setAttribute('target', '_blank');
          a.setAttribute('rel', 'noopener');
        }
      });
    }).catch(function () { /* keep fallback hrefs */ });
  };
  DX.wireBooking(document);
})();

// ---- Shared renderers for tandem content (homepage + tandem page) ----
(function () {
  'use strict';
  var DX = window.DX, esc = DX.esc, URL_T = '/content/tandem.json';

  // Story copy: short lines become display-font "beats", longer ones body paragraphs
  DX.story = function (paras) {
    return (paras || []).map(function (p) {
      return '<p class="' + (p.length <= 75 ? 'story-beat' : 'story-p') + '">' + esc(p) + '</p>';
    }).join('');
  };

  // Altitude product cards. opts.full shows Ben's whole story (tandem page);
  // otherwise the opening lines plus a link to the full story (homepage).
  DX.renderAltitudes = function (el, opts) {
    opts = opts || {};
    return DX.render(URL_T, el, function (t) {
      return (t.altitudes || []).map(function (a, i) {
        var story = a.story || [];
        var shown = opts.full ? story : story.slice(0, 2);
        var slug = 'alt-' + String(a.feet || i).replace(/[^0-9]/g, '');
        return '<article class="glass drop-card reveal reveal-d' + Math.min(i + 1, 3) + (a.popular ? ' glass--hi' : '') + '" id="' + slug + '">' +
          (a.image ? '<div class="drop-card-media"><img src="' + esc(a.image) + '" alt="' + esc(a.alt || '') + '" width="1200" height="800" loading="lazy" style="object-position:' + esc(a.image_pos || 'center') + '">' +
            '<h3 class="drop-card-name">' + esc(a.name || a.feet) + '</h3></div>' : '<h3 class="drop-card-name">' + esc(a.name || a.feet) + '</h3>') +
          (a.popular && a.note ? '<span class="alt-badge">' + esc(a.note) + '</span>' : '') +
          '<div class="drop-card-body">' +
            DX.phTag(a.placeholder) +
            '<span class="drop-label">The Drop</span>' +
            '<p class="drop-line">' + esc(a.tagline || '') + '</p>' +
            (a.headline ? '<p class="drop-headline">' + esc(a.headline) + '</p>' : '') +
            '<div class="story drop-story">' + DX.story(shown) + '</div>' +
            (!opts.full && story.length > shown.length ? '<a class="arrow-link drop-more" href="tandem.html#' + slug + '">Read the full story <span aria-hidden="true">→</span></a>' : '') +
            '<dl class="drop-facts">' +
              '<div><dt>Altitude</dt><dd>' + esc(a.feet) + '</dd></div>' +
              '<div><dt>Freefall</dt><dd>' + esc(String(a.freefall || '').replace(/ of freefall$/i, '')) + '</dd></div>' +
              '<div><dt>From</dt><dd>' + esc(a.price) + '</dd></div>' +
            '</dl>' +
            '<div class="btn-row drop-ctas">' +
              '<a href="contact.html?topic=tandem#enquire" class="amber-btn" data-book="' + esc(a.book_key || 'tandem') + '">Book ' + esc(a.name || a.feet) + ' <span aria-hidden="true">→</span></a>' +
              '<a href="contact.html?topic=voucher#enquire" class="arrow-link" data-book="' + esc(a.voucher_key || 'vouchers') + '">Give it as a gift <span aria-hidden="true">→</span></a>' +
            '</div>' +
          '</div>' +
        '</article>';
      }).join('');
    });
  };

  DX.renderMediaRows = function (el, introEl) {
    return DX.render(URL_T, el, function (t) {
      var m = t.media || {};
      if (introEl && m.intro) introEl.textContent = m.intro;
      return (m.packages || []).map(function (p, i) {
        return '<li class="glass media-row reveal reveal-d' + Math.min(i + 1, 3) + (p.popular ? ' glass--hi' : '') + '">' +
          '<span><span class="media-row-name">' + esc(p.name) + '</span><span class="media-row-tag">' + esc(p.tag) + '</span></span>' +
          '<span class="card-price">' + esc(p.price) + '</span>' +
        '</li>';
      }).join('');
    });
  };

  DX.renderDay = function (el, durationEl) {
    return DX.render(URL_T, el, function (t) {
      var d = t.day || {};
      if (durationEl && d.duration) durationEl.innerHTML = esc(d.duration) + '.' + (d.placeholder ? ' ' + DX.phTag(true) : '');
      return (d.steps || []).map(function (s, i) {
        return '<li class="day-tile">' +
          '<img src="' + esc(s.image) + '" alt="' + esc(s.alt) + '" width="800" height="533" loading="lazy">' +
          '<div class="day-tile-text"><span class="day-num">0' + (i + 1) + '</span>' +
          '<h3 class="day-title">' + esc(s.title) + '</h3>' +
          '<p class="day-body">' + esc(s.body) + '</p></div>' +
        '</li>';
      }).join('');
    });
  };
})();
