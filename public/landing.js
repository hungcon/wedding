(function () {
  'use strict';

  var app = document.getElementById('landing-app');
  var countdownTimer = null;
  var navigationObserver = null;
  var currentConfig = null;
  var currentWishes = [];
  var configKey = '';
  var wishesKey = '';
  var refreshing = false;
  var submitting = false;
  var wishRevision = 0;
  var galleryIndex = 0;
  var galleryTrigger = null;
  var templates = {
    classic: ['story', 'ceremony', 'locations', 'gallery', 'wishes'],
    editorial: ['story', 'ceremony', 'locations', 'gallery', 'wishes'],
    minimal: ['ceremony', 'locations', 'story', 'gallery', 'wishes']
  };
  var arrow = '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M5 12h14m-6-6 6 6-6 6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  var ornament = '<svg class="floral-mark" viewBox="0 0 100 64" fill="none" aria-hidden="true"><path d="M10 54C36 54 48 36 52 8M52 8c-16 3-21 12-17 21C46 27 52 19 52 8Zm-8 32c-17-6-26-3-29 7 13 5 23 3 29-7Zm3-8c15 2 26-4 28-16-15-2-25 4-28 16Zm-12 18c15 8 29 5 34-5-14-7-26-5-34 5Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';

  document.addEventListener('DOMContentLoaded', function () {
    refresh();
    window.addEventListener('focus', refresh);
    window.setInterval(function () { if (!document.hidden) refresh(); }, 7000);
  });

  function refresh() {
    if (refreshing || submitting) return;
    refreshing = true;
    var requestedRevision = wishRevision;
    Promise.all([WeddingApp.fetchConfig(), WeddingApp.fetchWishes()])
      .then(function (result) {
        if (submitting || requestedRevision !== wishRevision) return;
        var nextConfigKey = JSON.stringify(result[0]);
        var nextWishesKey = JSON.stringify(result[1]);
        var initial = !currentConfig;
        currentWishes = Array.isArray(result[1]) ? result[1] : [];
        var dialog = document.getElementById('gallery-dialog');
        if (configKey !== nextConfigKey && (!dialog || !dialog.open)) {
          currentConfig = result[0];
          configKey = nextConfigKey;
          render(initial);
        } else if (wishesKey !== nextWishesKey) {
          updateWishList();
        }
        wishesKey = nextWishesKey;
      })
      .catch(function (error) {
        if (!currentConfig) {
          app.className = 'error-state';
          app.innerHTML = '<main><p class="eyebrow">Thiệp cưới</p><h1>Chưa thể mở thiệp</h1><p>' + esc(error.message) + '</p><button class="button button-primary" id="retry-load" type="button">Thử lại</button></main>';
          document.getElementById('retry-load').addEventListener('click', refresh);
        }
      })
      .then(function () { refreshing = false; });
  }

  function render(initial) {
    var config = currentConfig;
    var content = config.content || {};
    var draft = captureDraft();
    document.title = coupleNames(content) + ' — Thiệp cưới';
    document.body.setAttribute('data-theme', config.theme);
    document.body.setAttribute('data-page', config.page);
    var sections = (templates[config.page] || templates.classic).map(function (section) {
      if (section === 'story') return renderStory(config);
      if (section === 'ceremony') return renderCeremony(config);
      if (section === 'gallery') return renderGallery(config);
      if (section === 'locations') return renderLocations(config);
      if (section === 'wishes') return renderWishes(config);
      return '';
    }).join('');
    var keptGate = app.querySelector('.gate');
    app.className = 'landing-shell page-' + config.page + (keptGate ? ' sealed' : '');
    app.innerHTML = renderNavigation(content) + '<main id="main-content" tabindex="-1">' + renderHero(config) + renderSaveDate(config) + sections + '</main>' + renderFooter(content) + renderGalleryDialog();
    if (keptGate) {
      app.prepend(keptGate);
      setInert(true);
    }
    startCountdown(config);
    bindWishForm();
    bindGallery();
    bindMaps();
    observeNavigation();
    var menu = app.querySelector('.menu-toggle');
    menu.onclick = function () {
      menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
    };
    menu.parentElement.onclick = function (event) {
      if (event.target.closest('a')) menu.setAttribute('aria-expanded', 'false');
    };
    menu.parentElement.onkeydown = function (event) {
      if (event.key === 'Escape') {
        menu.setAttribute('aria-expanded', 'false');
        menu.focus();
      }
    };
    updateNav();
    animateInvitation();
    restoreDraft(draft);
    if (initial) {
      scrollToHash();
      if (!location.hash && !window.scrollY && !reducedMotion.matches) gate(content);
    }
  }

  function guestName() {
    try {
      var name = new URLSearchParams(location.search).get('to') || '';
      return name.trim().slice(0, 60);
    } catch (error) { return ''; }
  }

  function renderNavigation(content) {
    var links = '<a href="#story">Chuyện chúng mình</a><a href="#ceremony">Lễ cưới</a>';
    if (content.brideFamilyAddress || content.groomFamilyAddress) links += '<a href="#locations">Địa điểm</a>';
    links += '<a href="#gallery">Album ảnh</a><a href="#wishes">Sổ lưu bút</a>';
    return '<a class="skip-link" href="#main-content">Đến nội dung thiệp</a><nav class="landing-nav" aria-label="Điều hướng thiệp cưới"><a class="wedding-brand" href="#home" aria-label="Về đầu thiệp">' + monogram(content) + '</a><button class="menu-toggle" aria-controls="chapters" aria-expanded="false" aria-label="Mục lục thiệp">☰</button><div id="chapters" class="nav-links">' + links + '</div><a class="nav-invitation" href="#wishes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 21 3 12C-2 5 7 0 12 7 17 0 26 5 21 12Z"/></svg> Gửi lời chúc</a></nav>';
  }

  function renderHero(config) {
    var content = config.content || {};
    var image = WeddingApp.lastImage(config, 'hero');
    var names = [content.brideName, content.groomName].filter(function (name) { return name && name.trim(); });
    var heading = names.length ? names.map(function (name) { return '<span class="couple-name">' + esc(name) + '</span>'; }).join('<span class="hero-ampersand">&amp;</span>') : '<span class="couple-name">Ngày chung đôi</span>';
    return '<header class="hero hero-' + config.heroLayout + (!image ? ' hero-no-image' : '') + '" id="home"><div class="hero-media">' + (image ? imageTag(image, 'Ảnh cưới', true) : '') + '</div><div class="hero-overlay" aria-hidden="true"></div><div class="hero-frame" aria-hidden="true"></div>' +
      '<div class="hero-content"><svg class="rings" viewBox="0 0 80 56" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><circle cx="30" cy="34" r="18"/><circle cx="50" cy="34" r="18"/><path d="M23 8l4-5h7l4 5-8 8zM23 8h15M49 9h10m-5-5v10"/></svg>' + (guestName() ? '<p class="hero-guest">Thân gửi ' + esc(guestName()) + '</p>' : '') + '<p class="eyebrow">Lễ thành hôn</p><h1>' + heading + '</h1><div class="hero-date">' + dottedDate(content.date) + '</div><p class="hero-invitation">' + esc(afterWedding(content) ? 'Cảm ơn bạn đã cùng chúng mình viết nên một ngày thật đẹp.' : content.invitation) + '</p><a class="hero-button" href="#save-date">Xem thiệp mời ' + arrow + '</a></div>' +
      '<div class="hero-meta"><span>' + esc(content.time) + ' <i aria-hidden="true">·</i> ' + esc(content.venueName) + '</span><a href="#story">Chuyện chúng mình <span aria-hidden="true">↓</span></a></div></header>';
  }

  function afterWedding(content) {
    return Date.now() >= Date.parse(content.date + 'T00:00:00+07:00') + 86400000;
  }

  var reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  function setInert(on) {
    Array.prototype.forEach.call(app.children, function (node) {
      if (!node.classList.contains('gate')) node.inert = on;
    });
    document.documentElement.classList.toggle('gate-lock', on);
  }

  function gate(content) {
    var to = guestName();
    var scene = document.createElement('div');
    scene.className = 'gate';
    scene.setAttribute('role', 'dialog');
    scene.setAttribute('aria-modal', 'true');
    scene.setAttribute('aria-label', 'Thiệp mời cưới');
    var dust = '';
    for (var i = 0; i < 10; i++) {
      dust += '<i style="--x:' + (Math.random() * 100).toFixed(1) + '%;--d:' + (Math.random() * -9).toFixed(2) + 's;--s:' + (0.6 + Math.random() * 0.8).toFixed(2) + '"></i>';
    }
    scene.innerHTML = '<div class="gate-dust" aria-hidden="true">' + dust + '</div>' +
      '<p class="gate-to">' + (to ? 'Thân gửi <strong>' + esc(to) + '</strong>' : 'Bạn có một thiệp mời') + '</p>' +
      '<div class="gate-envelope">' +
        '<div class="gate-letter" aria-hidden="true">' + ornament + '<span>Trân trọng kính mời</span><em>' + monogram(content) + '</em><small>' + dottedDate(content.date) + '</small></div>' +
        '<div class="gate-pocket" aria-hidden="true"><span>' + esc(coupleNames(content)) + '</span></div>' +
        '<div class="gate-flap" aria-hidden="true"></div>' +
        '<button class="gate-seal" type="button" aria-label="Mở thiệp cưới"><span>' + monogram(content) + '</span></button>' +
      '</div>' +
      '<p class="gate-hint">Chạm vào dấu sáp để mở thiệp</p>' +
      '<button class="gate-skip" type="button">Bỏ qua ' + arrow + '</button>';
    app.prepend(scene);
    app.classList.add('sealed');
    setInert(true);
    var timer = null;
    function open() {
      if (scene.classList.contains('opening')) return;
      scene.classList.add('opening');
      timer = setTimeout(finish, 2300);
    }
    function finish() {
      clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      scene.remove();
      app.classList.remove('sealed');
      setInert(false);
      var main = document.getElementById('main-content');
      if (main) main.focus({ preventScroll: true });
    }
    function onKey(event) {
      if (event.key === 'Escape') finish();
    }
    scene.querySelector('.gate-skip').onclick = function (event) { event.stopPropagation(); finish(); };
    scene.onclick = function () {
      if (scene.classList.contains('opening')) finish(); else open();
    };
    window.addEventListener('keydown', onKey);
  }

  var plane = '<svg viewBox="0 0 64 64" aria-hidden="true"><path d="M4 30 60 6 44 58 30 38Z" fill="#fffaf0" stroke="#9a7445" stroke-width="1.6" stroke-linejoin="round"/><path d="M60 6 30 38 26 54 34 42" fill="#efe0c8" stroke="#9a7445" stroke-width="1.6" stroke-linejoin="round"/></svg>';

  function flyWish(form, done) {
    if (reducedMotion.matches || !document.body.animate) { done(); return; }
    var rect = form.getBoundingClientRect();
    var paper = document.createElement('div');
    paper.className = 'paper-fold';
    paper.setAttribute('aria-hidden', 'true');
    paper.style.cssText = 'left:' + rect.left + 'px;top:' + rect.top + 'px;width:' + rect.width + 'px;height:' + rect.height + 'px';
    document.body.appendChild(paper);
    form.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 200, fill: 'forwards' });
    var fold = paper.animate([
      { transform: 'none', opacity: 1 },
      { transform: 'scale(.6,.35) rotate(-4deg)', opacity: 1, offset: .55 },
      { transform: 'scale(.12,.1) rotate(-25deg)', opacity: .9 }
    ], { duration: 520, easing: 'cubic-bezier(.5,0,.3,1)', fill: 'forwards' });
    fold.onfinish = function () {
      paper.remove();
      var flyer = document.createElement('div');
      flyer.className = 'paper-plane';
      flyer.innerHTML = plane;
      flyer.style.left = (rect.left + rect.width / 2 - 32) + 'px';
      flyer.style.top = (rect.top + rect.height / 2 - 32) + 'px';
      document.body.appendChild(flyer);
      var dx = innerWidth - rect.left - rect.width / 2 + 80;
      var dy = -(rect.top + rect.height / 2 + 120);
      var flight = flyer.animate([
        { transform: 'translate(0,0) rotate(-12deg) scale(.6)', opacity: 0 },
        { transform: 'translate(-30px,26px) rotate(-4deg) scale(1)', opacity: 1, offset: .18 },
        { transform: 'translate(' + dx * .35 + 'px,' + dy * .1 + 'px) rotate(-18deg) scale(1)', offset: .5 },
        { transform: 'translate(' + dx + 'px,' + dy + 'px) rotate(-30deg) scale(.5)', opacity: .2 }
      ], { duration: 1150, easing: 'cubic-bezier(.45,0,.25,1)', fill: 'forwards' });
      flight.onfinish = function () {
        flyer.remove();
        form.animate([{ opacity: 0, transform: 'translateY(10px)' }, { opacity: 1, transform: 'none' }], { duration: 400, easing: 'ease-out' });
        done();
      };
    };
  }

  function celebrate(dialog) {
    if (reducedMotion.matches) return;
    var canvas = document.createElement('canvas');
    canvas.className = 'shower';
    canvas.setAttribute('aria-hidden', 'true');
    dialog.appendChild(canvas);
    var ratio = Math.min(window.devicePixelRatio || 1, 2);
    var w = innerWidth, h = innerHeight;
    canvas.width = w * ratio;
    canvas.height = h * ratio;
    var ctx = canvas.getContext('2d');
    ctx.scale(ratio, ratio);
    var colors = ['#f2c86b', '#f6a99c', '#fff3d6', '#d98a73', '#c9a2d6'];
    var bits = [];
    for (var i = 0; i < 56; i++) {
      var angle = -Math.PI / 2 + (Math.random() - .5) * 2.2;
      var speed = 6 + Math.random() * 9;
      bits.push({ x: w / 2, y: h * .55, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, r: Math.random() * 6.3, vr: (Math.random() - .5) * .3, s: 5 + Math.random() * 6, c: colors[i % colors.length], heart: i % 4 === 0, wob: Math.random() * 6.3 });
    }
    var start = performance.now();
    function heart(s) {
      ctx.beginPath();
      ctx.moveTo(0, s * .35);
      ctx.bezierCurveTo(-s, -s * .3, -s * .4, -s, 0, -s * .4);
      ctx.bezierCurveTo(s * .4, -s, s, -s * .3, 0, s * .35);
      ctx.fill();
    }
    function frame(now) {
      var t = (now - start) / 2600;
      ctx.clearRect(0, 0, w, h);
      if (t >= 1 || !canvas.isConnected) { canvas.remove(); return; }
      ctx.globalAlpha = t > .7 ? (1 - t) / .3 : 1;
      bits.forEach(function (b) {
        b.vy += .22; b.vx *= .985; b.vy *= .985;
        b.wob += .08; b.x += b.vx + Math.sin(b.wob) * .6; b.y += b.vy; b.r += b.vr;
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(b.r);
        ctx.fillStyle = b.c;
        if (b.heart) heart(b.s * 1.3);
        else { ctx.scale(1, Math.abs(Math.cos(b.wob))); ctx.fillRect(-b.s / 2, -b.s, b.s, b.s * 2); }
        ctx.restore();
      });
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }
  var revealObserver;
  function animateInvitation() {
    if (revealObserver) revealObserver.disconnect();
    if (!window.IntersectionObserver || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    revealObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('arrive');
        revealObserver.unobserve(entry.target);
      });
    }, { rootMargin: '0px 0px -12% 0px' });
    app.querySelectorAll('.ceremony-card, .ceremony-media, .section-heading, .section-copy, .gallery:not(.slideshow) figure, .story-images, .rsvp-inner, .wish-form-panel, .wish-card').forEach(function (node) {
      revealObserver.observe(node);
    });
    var hero = app.querySelector('.hero');
    for (var i = 0; i < 10; i++) {
      var petal = document.createElement('i');
      petal.className = 'petal';
      petal.style.left = Math.random() * 99 + '%';
      petal.style.animationDelay = -Math.random() * 14 + 's';
      hero.appendChild(petal);
    }
  }

  function updateNav() {
    var nav = app.querySelector('.landing-nav');
    if (nav) nav.classList.toggle('over-photo', window.scrollY < 48);
  }
  window.addEventListener('scroll', updateNav, { passive: true });

  function renderSaveDate(config) {
    return '<section class="save-date-section" id="save-date" aria-labelledby="save-date-title"><div class="save-date-copy"><p class="eyebrow">Save the date</p><h2 id="save-date-title">Đếm ngược đến ngày chung đôi</h2><p>' + esc(WeddingApp.formatDate(config.content.date)) + '</p></div><div class="countdown" data-countdown role="timer" aria-label="Thời gian còn lại đến lễ cưới" aria-live="off">' + countdownItem('Ngày', 'days') + countdownItem('Giờ', 'hours') + countdownItem('Phút', 'minutes') + countdownItem('Giây', 'seconds') + '</div></section>';
  }

  function countdownItem(label, key) {
    return '<div class="countdown-item"><strong data-countdown-value="' + key + '">00</strong><span>' + label + '</span></div>';
  }

  function renderStory(config) {
    var content = config.content || {};
    var images = WeddingApp.imageList(config, 'story').slice(-3);
    return '<section class="section story-section story-' + config.storyLayout + (!images.length ? ' is-text-only' : '') + '" id="story" aria-labelledby="story-title"><div class="section-copy">' + ornament + '<p class="eyebrow">Chuyện chúng mình</p><h2 id="story-title">' + esc(content.storyTitle || 'Chuyện chúng mình') + '</h2><div class="small-rule" aria-hidden="true"></div><p class="story-text">' + inkWords(content.storyText) + '</p><p class="story-signature">' + esc(coupleNames(content)) + '</p></div>' +
      (images.length ? '<div class="story-images">' + images.map(function (image) { return imageTag(image, WeddingApp.blockAlt('story')); }).join('') + '<span class="photo-note">Một hành trình, hai trái tim.</span></div>' : '') + '</section>';
  }

  function inkWords(text) {
    var index = 0;
    return String(text || '').split('\n').map(function (line) {
      return line.split(/\s+/).filter(Boolean).map(function (word) {
        return '<span class="ink" style="--i:' + Math.min(index++, 70) + '">' + esc(word) + '</span>';
      }).join(' ');
    }).join('<br>');
  }

  function renderCeremony(config) {
    var content = config.content || {};
    var image = WeddingApp.lastImage(config, 'ceremony');
    return '<section class="section ceremony-section ceremony-layout-' + config.ceremonyLayout + (!image ? ' is-text-only' : '') + '" id="ceremony" aria-labelledby="ceremony-title">' + (image ? '<div class="ceremony-media">' + imageTag(image, WeddingApp.blockAlt('ceremony')) + '<span class="photo-note">Nơi ngày vui bắt đầu</span></div>' : '') +
      '<div class="ceremony-card"><p class="eyebrow">' + esc(content.ceremonyTitle || 'Lễ cưới') + '</p>' + ornament + '<h2 id="ceremony-title">' + esc(content.venueName || content.ceremonyTitle || 'Ngày chung đôi') + '</h2><div class="ceremony-date">' + dottedDate(content.date) + '</div><dl><div><dt>Thời gian đón khách</dt><dd>' + esc(content.time) + ' <span>— ' + esc(WeddingApp.formatDate(content.date)) + '</span></dd></div><div><dt>Địa điểm tổ chức</dt><dd>' + esc(content.venueAddress) + '</dd></div></dl><p class="ceremony-note">' + esc(content.ceremonyNote) + '</p>' + (content.venueAddress ? '<a class="button button-primary" href="' + esc(googleMapOpen(content.venueAddress)) + '" target="_blank" rel="noopener noreferrer">Chỉ đường đến lễ cưới ' + arrow + '</a>' : '') + '</div></section>';
  }

  function renderGallery(config) {
    var images = WeddingApp.imageList(config, 'gallery');
    var items = images.map(function (image, index) {
      return '<figure class="' + (index % 5 === 0 ? 'is-large' : '') + '"><button type="button" class="gallery-photo" data-gallery-index="' + index + '" aria-label="Xem ảnh ' + (index + 1) + ': ' + esc(image.alt || WeddingApp.blockAlt('gallery')) + '">' + imageTag(image, WeddingApp.blockAlt('gallery')) + '<span class="gallery-photo-hint" aria-hidden="true">Xem khoảnh khắc ' + arrow + '</span></button></figure>';
    }).join('');
    return '<section class="section gallery-section" id="gallery" aria-labelledby="gallery-title"><div class="section-heading"><div><p class="eyebrow">Album ảnh</p><h2 id="gallery-title">Những khoảnh khắc<br>thành kỷ niệm</h2></div><p>Một chút yêu thương, một chút bình yên.<br>Và thật nhiều những ngày có nhau.</p></div>' + (images.length ? '<div class="gallery gallery-' + config.galleryLayout + '">' + items + '</div><p class="gallery-note">Chạm vào ảnh để xem trọn khoảnh khắc <span aria-hidden="true">↗</span></p>' : '<div class="gallery-empty">' + ornament + '<p>Những khoảnh khắc của chúng mình sẽ sớm được chia sẻ tại đây.</p></div>') + '</section>';
  }

  function renderLocations(config) {
    var content = config.content || {};
    var locations = [{ label: 'Nhà gái', title: content.brideFamilyName, address: content.brideFamilyAddress }, { label: 'Nhà trai', title: content.groomFamilyName, address: content.groomFamilyAddress }].filter(function (location) { return location.address; });
    if (!locations.length) return '';
    var tabs = locations.map(function (location, index) {
      return '<article class="map-card' + (index ? '' : ' is-active') + '"><button type="button" class="map-pick" data-map="' + esc(location.address) + '" data-title="' + esc(location.title || location.label) + '" aria-pressed="' + (index ? 'false' : 'true') + '"><span class="eyebrow">' + esc(location.label) + '</span><strong>' + esc(location.title || location.label) + '</strong><span class="map-address">' + esc(location.address) + '</span></button><a class="map-link" href="' + esc(googleMapOpen(location.address)) + '" target="_blank" rel="noopener noreferrer">Chỉ đường ' + arrow + '</a></article>';
    }).join('');
    var first = locations[0];
    return '<section class="section locations-section" id="locations" aria-labelledby="locations-title"><div class="section-heading"><div><p class="eyebrow">Địa điểm</p><h2 id="locations-title">Cùng tìm đường<br>đến ngày vui</h2></div><p>Hai gia đình, một niềm hạnh phúc.<br>Rất mong được đón tiếp bạn.</p></div><div class="map-wrap"><div class="map-tabs">' + tabs + '</div><iframe id="map-frame" title="Bản đồ ' + esc(first.title || first.label) + '" src="' + mapEmbed(first.address) + '" loading="lazy" referrerpolicy="no-referrer-when-downgrade"></iframe></div></section>';
  }

  function mapEmbed(address) {
    return 'https://maps.google.com/maps?q=' + encodeURIComponent(address) + '&amp;output=embed';
  }

  function bindMaps() {
    var frame = document.getElementById('map-frame');
    if (!frame) return;
    Array.prototype.forEach.call(document.querySelectorAll('.map-pick'), function (button) {
      button.addEventListener('click', function () {
        Array.prototype.forEach.call(document.querySelectorAll('.map-pick'), function (other) {
          other.setAttribute('aria-pressed', String(other === button));
          other.parentElement.classList.toggle('is-active', other === button);
        });
        frame.src = mapEmbed(button.getAttribute('data-map')).replace('&amp;', '&');
        frame.title = 'Bản đồ ' + button.getAttribute('data-title');
      });
    });
  }

  function wishItems() {
    var list = currentWishes.slice(0, 12).map(function (wish) {
      return '<article class="wish-card"><span class="wish-quote" aria-hidden="true">“</span><p>' + esc(wish.message) + '</p><footer><strong>' + esc(wish.name) + '</strong><time datetime="' + esc(wish.createdAt) + '">' + esc(WeddingApp.formatWishDate(wish.createdAt)) + '</time></footer></article>';
    }).join('');
    return list || '<div class="empty-wishes">' + ornament + '<h3>Một lời chúc, ngàn yêu thương</h3><p>Hãy là người đầu tiên gửi lời chúc đến chúng mình nhé.</p></div>';
  }

  function renderWishes(config) {
    var content = config.content || {};
    var after = afterWedding(content);
    return '<section class="section wishes-section" id="wishes" aria-labelledby="wishes-title"><div class="wish-form-panel"><p class="eyebrow">' + (after ? 'Thay lời cảm ơn' : 'Trân trọng kính mời') + '</p><h2 id="wishes-title">' + (after ? 'Thật vui<br>vì có bạn' : 'Ngày vui sẽ trọn vẹn<br>hơn khi có bạn') + '</h2><p>' + (after ? 'Chúng mình mong được đọc những kỷ niệm và lời chúc của bạn.' : esc(content.invitation)) + '</p><p class="wish-sign"><span>' + esc(coupleNames(content)) + '</span><span>' + dottedDate(content.date) + '</span></p><form class="wish-form" id="wish-form"><label class="wish-trap" aria-hidden="true">Website<input type="text" name="website" tabindex="-1" autocomplete="off"></label><label><span>Tên của bạn</span><input type="text" name="name" placeholder="Để chúng mình biết bạn là ai" autocomplete="name" maxlength="80" required></label><label><span>Lời chúc của bạn</span><textarea name="message" placeholder="Viết đôi lời yêu thương…" rows="4" maxlength="600" required></textarea></label><div class="wish-form-actions"><button class="button button-primary" type="submit">Gửi lời chúc ' + arrow + '</button><span id="wish-status" class="wish-status" role="status" aria-live="polite"></span></div></form></div><div class="wish-list" id="wish-list">' + wishItems() + '</div></section>';
  }

  function renderFooter(content) {
    return '<footer class="wedding-footer"><a class="wedding-brand" href="#home" aria-label="Về đầu thiệp">' + monogram(content) + '</a><p>With love, ' + esc(coupleNames(content)) + '</p><a href="#home">Về đầu trang <span aria-hidden="true">↑</span></a></footer>';
  }

  function renderGalleryDialog() {
    return '<dialog class="gallery-dialog" id="gallery-dialog" aria-labelledby="gallery-caption"><button class="gallery-close" id="gallery-close" type="button" aria-label="Đóng ảnh">×</button><button class="gallery-prev" id="gallery-prev" type="button" aria-label="Ảnh trước">‹</button><figure><img id="gallery-full-image" alt=""><figcaption id="gallery-caption" aria-live="polite"></figcaption></figure><button class="gallery-next" id="gallery-next" type="button" aria-label="Ảnh tiếp theo">›</button></dialog>';
  }

  var disposeAlbum;
  var albumFits = [];
  window.addEventListener('resize', function () { albumFits.forEach(function (fit) { fit(); }); }, { passive: true });
  function bindAlbum(dialog) {
    if (disposeAlbum) disposeAlbum();
    var grid = app.querySelector('#gallery .gallery');
    if (!grid || grid.children.length < 2) return;
    var slides = Array.from(grid.children);
    albumFits = [];
    slides.forEach(function (slide) {
      var photo = slide.querySelector('img');
      var fit = function () {
        if (!photo.naturalWidth || !grid.clientHeight) return;
        var ratio = (photo.naturalWidth / photo.naturalHeight) / (grid.clientWidth / grid.clientHeight);
        slide.classList.toggle('fill', ratio > .7 && ratio < 1.45);
      };
      photo.addEventListener('load', fit);
      requestAnimationFrame(fit);
      albumFits.push(fit);
      var backdrop = photo.cloneNode();
      backdrop.alt = "";
      backdrop.className = "album-backdrop";
      slide.prepend(backdrop);
    });
    var index = 0;
    var visible = false;
    var paused = reducedMotion.matches;
    var timer;
    var controls = document.createElement('div');
    controls.className = 'album-controls';
    controls.innerHTML = '<button class="album-mode">Tất cả ảnh</button><div class="album-player">' +
      '<button aria-label="Ảnh trước">←</button><output aria-live="off"></output>' +
      '<button aria-label="Ảnh tiếp theo">→</button><button class="album-play"></button></div>';
    grid.before(controls);
    var buttons = controls.querySelectorAll('button');
    var player = controls.querySelector('.album-player');
    function schedule() {
      clearTimeout(timer);
      if (visible && !paused && !document.hidden && !dialog.open && !player.hidden) {
        timer = setTimeout(function () { if (!dialog.open) show(index + 1); }, 4000);
      }
    }
    function show(next) {
      index = (next + slides.length) % slides.length;
      slides.forEach(function (slide, i) {
        slide.classList.toggle('current', i === index);
        slide.inert = !player.hidden && i !== index;
      });
      controls.querySelector('output').textContent = (index + 1) + ' / ' + slides.length;
      buttons[3].textContent = paused ? '▶' : 'Ⅱ';
      buttons[3].setAttribute('aria-label', paused ? 'Phát album' : 'Tạm dừng album');
      schedule();
    }
    grid.classList.add('slideshow');
    buttons[0].onclick = function () {
      player.hidden = !player.hidden;
      grid.classList.toggle('slideshow', !player.hidden);
      grid.classList.toggle('dealt', player.hidden);
      buttons[0].textContent = player.hidden ? 'Trình chiếu' : 'Tất cả ảnh';
      show(index);
    };
    buttons[1].onclick = function () { show(index - 1); };
    buttons[2].onclick = function () { show(index + 1); };
    buttons[3].onclick = function () { paused = !paused; show(index); };
    var start;
    grid.addEventListener('touchstart', function (e) {
      start = e.touches.length === 1 ? e.touches[0] : null;
    }, {passive: true});
    grid.addEventListener('touchend', function (e) {
      if (!start || player.hidden) return;
      var dx = e.changedTouches[0].clientX - start.clientX;
      var dy = e.changedTouches[0].clientY - start.clientY;
      if (Math.abs(dx) > Math.max(45, Math.abs(dy))) {
        if (e.cancelable) e.preventDefault();
        show(index + (dx < 0 ? 1 : -1));
      }
    }, {passive: false});
    grid.addEventListener('focusin', function (e) {
      if (!player.hidden && e.target.matches(':focus-visible')) { paused = true; show(index); }
    });
    dialog.addEventListener('close', schedule);
    document.addEventListener('visibilitychange', schedule);
    var observer = new IntersectionObserver(function (entries) {
      visible = entries[0].intersectionRatio >= .35;
      schedule();
    }, {threshold: .35});
    observer.observe(grid);
    disposeAlbum = function () {
      clearTimeout(timer);
      observer.disconnect();
      document.removeEventListener('visibilitychange', schedule);
    };
    show(0);
  }

  function bindGallery() {
    if (window.IntersectionObserver) bindAlbum(document.getElementById('gallery-dialog'));
    var dialog = document.getElementById('gallery-dialog');
    Array.prototype.forEach.call(document.querySelectorAll('[data-gallery-index]'), function (button) {
      button.addEventListener('click', function () {
        galleryIndex = Number(button.getAttribute('data-gallery-index'));
        galleryTrigger = button;
        updateGalleryImage();
        dialog.showModal();
        document.body.classList.add('gallery-is-open');
        document.getElementById('gallery-close').focus();
      });
    });
    document.getElementById('gallery-close').addEventListener('click', function () { dialog.close(); });
    document.getElementById('gallery-prev').addEventListener('click', function () { moveGallery(-1); });
    document.getElementById('gallery-next').addEventListener('click', function () { moveGallery(1); });
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
        event.preventDefault();
        moveGallery(event.key === 'ArrowLeft' ? -1 : 1);
      }
    });
    dialog.addEventListener('click', function (event) { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', function () {
      document.body.classList.remove('gallery-is-open');
      if (galleryTrigger && document.contains(galleryTrigger)) galleryTrigger.focus({ preventScroll: true });
    });
  }

  function moveGallery(direction) {
    var count = WeddingApp.imageList(currentConfig, 'gallery').length;
    if (!count) return;
    galleryIndex = (galleryIndex + direction + count) % count;
    updateGalleryImage();
  }

  function updateGalleryImage() {
    var images = WeddingApp.imageList(currentConfig, 'gallery');
    var image = images[galleryIndex];
    if (!image) return;
    var node = document.getElementById('gallery-full-image');
    if (!reducedMotion.matches && node.animate) {
      node.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'scale(1)' }], 420);
    }
    node.src = image.url;
    node.alt = image.alt || WeddingApp.blockAlt('gallery');
    document.getElementById('gallery-caption').textContent = (galleryIndex + 1) + ' / ' + images.length + ' — ' + node.alt;
    document.getElementById('gallery-prev').hidden = images.length < 2;
    document.getElementById('gallery-next').hidden = images.length < 2;
  }

  function observeNavigation() {
    if (navigationObserver) navigationObserver.disconnect();
    if (!window.IntersectionObserver) return;
    navigationObserver = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        Array.prototype.forEach.call(document.querySelectorAll('.nav-links a'), function (link) {
          if (link.getAttribute('href') === '#' + entry.target.id) link.setAttribute('aria-current', 'location');
          else link.removeAttribute('aria-current');
        });
      });
    }, { rootMargin: '-15% 0px -60% 0px', threshold: 0 });
    Array.prototype.forEach.call(document.querySelectorAll('main section[id]'), function (section) { navigationObserver.observe(section); });
  }

  function startCountdown(config) {
    var target = WeddingApp.formatDateTime(config.content.date, config.content.time);
    if (countdownTimer) window.clearInterval(countdownTimer);
    updateCountdown(target);
    if (target && target.getTime() > Date.now()) countdownTimer = window.setInterval(function () { updateCountdown(target); }, 1000);
  }

  function updateCountdown(target) {
    var countdown = document.querySelector('[data-countdown]');
    if (!countdown) return;
    var diff = target ? target.getTime() - Date.now() : 0;
    if (!target || diff <= 0) {
      document.getElementById('save-date-title').textContent = 'Ngày chúng mình chung đôi';
      countdown.className = 'countdown countdown-done';
      countdown.innerHTML = '<div class="countdown-message">' + (target ? 'Một ngày để nhớ, một đời bên nhau' : 'Hẹn bạn trong ngày vui') + '</div>';
      if (countdownTimer) window.clearInterval(countdownTimer);
      return;
    }
    var total = Math.floor(diff / 1000);
    setCountdownValue('days', Math.floor(total / 86400));
    setCountdownValue('hours', Math.floor((total % 86400) / 3600));
    setCountdownValue('minutes', Math.floor((total % 3600) / 60));
    setCountdownValue('seconds', total % 60);
  }

  function setCountdownValue(key, value) {
    var node = document.querySelector('[data-countdown-value="' + key + '"]');
    if (!node) return;
    var text = value < 10 ? '0' + value : String(value);
    if (node.textContent === text) return;
    node.textContent = text;
    if (node.animate && !reducedMotion.matches && !document.hidden) {
      node.animate([{ transform: 'translateY(-40%)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 420, easing: 'cubic-bezier(.2,.7,.3,1)' });
    }
  }

  function bindWishForm() {
    var form = document.getElementById('wish-form');
    form.addEventListener('submit', function (event) {
      event.preventDefault();
      if (submitting) return;
      var empty = !form.elements.name.value.trim() ? form.elements.name :
        !form.elements.message.value.trim() ? form.elements.message : null;
      if (empty) {
        empty.setCustomValidity(empty.name === "name" ? "Vui lòng nhập tên của bạn." : "Vui lòng nhập lời chúc.");
        empty.reportValidity();
        empty.setCustomValidity("");
        return;
      }
      submitting = true;
      wishRevision += 1;
      var status = document.getElementById('wish-status');
      var button = form.querySelector('button[type="submit"]');
      status.textContent = 'Đang gửi lời chúc…';
      status.setAttribute('data-state', 'muted');
      form.setAttribute('aria-busy', 'true');
      button.disabled = true;
      form.elements.name.disabled = true;
      form.elements.message.disabled = true;
      WeddingApp.submitWish(form.elements.name.value, form.elements.message.value, form.elements.website.value)
        .then(function (result) {
          currentWishes = result.wishes;
          wishesKey = JSON.stringify(currentWishes);
          updateWishList();
          status.textContent = 'Cảm ơn bạn! Lời chúc đã được gửi.';
          status.setAttribute('data-state', 'ok');
          var thanks = document.createElement('dialog');
          thanks.className = 'thanks';
          thanks.setAttribute('aria-labelledby', 'thanks-title');
          thanks.innerHTML = '<div class="thanks-body">' + ornament + '<h2 id="thanks-title">Cảm ơn ' + esc(form.elements.name.value.trim()) + '!</h2><p>Chúng mình đã nhận được lời chúc của bạn.</p><em>' + esc(coupleNames(currentConfig.content)) + '</em><form method="dialog"><button class="button button-primary">Xem sổ lưu bút</button></form></div>';
          var firstCard = document.querySelector('#wish-list .wish-card');
          if (firstCard) firstCard.classList.add('is-new');
          flyWish(form, function () {
            if (!thanks.showModal) return;
            app.appendChild(thanks);
            thanks.onclose = function () {
              thanks.remove();
              document.getElementById('wish-list').scrollIntoView({block: 'start'});
            };
            thanks.showModal();
            celebrate(thanks);
          });
          form.reset();
        })
        .catch(function (error) {
          status.textContent = error instanceof TypeError
            ? 'Mất kết nối với máy chủ. Lời chúc vẫn còn trong ô nhập. Hãy kiểm tra sổ lưu bút trước khi gửi lại.'
            : error.message;
          status.setAttribute('data-state', 'error');
        })
        .then(function () {
          submitting = false;
          form.removeAttribute('aria-busy');
          button.disabled = false;
          form.elements.name.disabled = false;
          form.elements.message.disabled = false;
        });
    });
  }

  function updateWishList() {
    var list = document.getElementById('wish-list');
    if (list) list.innerHTML = wishItems();
  }

  function captureDraft() {
    var form = document.getElementById('wish-form');
    if (!form) return null;
    var active = document.activeElement;
    var status = document.getElementById('wish-status');
    return { name: form.elements.name.value, message: form.elements.message.value, field: form.contains(active) ? active.name : '', submitFocused: form.contains(active) && active.type === 'submit', focusId: active.id, focusHref: active.getAttribute('href'), focusImage: active.getAttribute('data-gallery-index'), start: active.selectionStart, end: active.selectionEnd, scroll: window.scrollY, status: status.textContent, state: status.getAttribute('data-state') };
  }

  function restoreDraft(draft) {
    if (!draft) return;
    var form = document.getElementById('wish-form');
    form.elements.name.value = draft.name;
    form.elements.message.value = draft.message;
    var status = document.getElementById('wish-status');
    status.textContent = draft.status;
    if (draft.state) status.setAttribute('data-state', draft.state);
    if (draft.field && form.elements[draft.field]) {
      form.elements[draft.field].focus({ preventScroll: true });
      form.elements[draft.field].setSelectionRange(draft.start, draft.end);
    } else {
      var focusTarget = draft.submitFocused ? form.querySelector('button[type="submit"]') : document.getElementById(draft.focusId);
      if (!focusTarget && draft.focusHref) {
        focusTarget = Array.prototype.filter.call(document.querySelectorAll('a[href]'), function (link) { return link.getAttribute('href') === draft.focusHref; })[0];
      }
      if (!focusTarget && draft.focusImage !== null) {
        focusTarget = document.querySelector('[data-gallery-index="' + Number(draft.focusImage) + '"]');
      }
      if (focusTarget) focusTarget.focus({ preventScroll: true });
    }
    window.scrollTo({ top: draft.scroll, behavior: 'instant' });
  }

  function imageTag(image, fallback, eager) {
    return '<img src="' + esc(image.url) + '" alt="' + esc(image.alt || fallback) + '" decoding="async"' + (eager ? ' fetchpriority="high"' : ' loading="lazy"') + '>';
  }

  function monogram(content) {
    return esc((content.brideName || '').trim().charAt(0)) + '<span>&amp;</span>' + esc((content.groomName || '').trim().charAt(0));
  }

  function coupleNames(content) {
    return [content.brideName, content.groomName].filter(function (name) { return name && name.trim(); }).join(' & ') || 'Ngày chung đôi';
  }

  function dottedDate(value) { return esc(WeddingApp.formatShortDate(value).replace(/\//g, ' . ')); }
  function googleMapOpen(address) { return 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(address); }
  function scrollToHash() {
    if (!window.location.hash) return;
    window.setTimeout(function () {
      var target = document.getElementById(window.location.hash.slice(1));
      if (target) target.scrollIntoView({ block: 'start', behavior: 'instant' });
    }, 50);
  }
  function esc(value) { return WeddingApp.escapeHtml(value); }
})();
