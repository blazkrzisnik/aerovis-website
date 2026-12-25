(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var body = document.body, root = document.documentElement;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  function save(store, k, v) { try { store.setItem(k, v); } catch (e) {} }

  /* ---------- uvod: klik ali tipka ga preskoči, čas teče v CSS ---------- */
  var intro = $('.uvodna');
  save(sessionStorage, 'uvod', '1');
  if (root.classList.contains('uvod')) {
    var skip = function () { root.classList.remove('uvod'); };
    intro.addEventListener('click', skip);
    addEventListener('keydown', skip, { once: true });
    intro.addEventListener('animationend', function (e) { if (e.target === intro) intro.remove(); });
  }

  /* ---------- meni na telefonu ---------- */
  var head = $('#glava'), burger = $('.odpri');
  function menu(open) {
    head.classList.toggle('odprt', open);
    burger.setAttribute('aria-expanded', open);
    body.style.overflow = open ? 'hidden' : '';
  }
  burger.addEventListener('click', function () { menu(!head.classList.contains('odprt')); });
  $$('.meni a, .znak').forEach(function (a) { a.addEventListener('click', function () { menu(false); }); });
  addEventListener('keydown', function (e) { if (e.key === 'Escape' && head.classList.contains('odprt')) { menu(false); burger.focus(); } });
  matchMedia('(min-width: 821px)').addEventListener('change', function () { menu(false); });

  /* ---------- jezik ---------- */
  function setLang(l) {
    body.classList.remove('lang-sl', 'lang-en');
    body.classList.add('lang-' + l);
    root.lang = l;
    $('#langSL').setAttribute('aria-pressed', l === 'sl');
    $('#langEN').setAttribute('aria-pressed', l === 'en');
    save(localStorage, 'jezik', l);
  }
  setLang(body.classList.contains('lang-en') ? 'en' : 'sl');
  $('#langSL').addEventListener('click', function () { setLang('sl'); });
  $('#langEN').addEventListener('click', function () { setLang('en'); });

  /* ---------- tema ---------- */
  var themeBtn = $('#tema');
  themeBtn.setAttribute('aria-pressed', body.classList.contains('dark'));
  themeBtn.addEventListener('click', function () {
    var dark = !body.classList.contains('dark');
    var swap = function () {
      body.classList.toggle('dark', dark);
      themeBtn.setAttribute('aria-pressed', dark);
      save(localStorage, 'tema', dark ? 'dark' : 'light');
    };
    if (calm || !document.startViewTransition) return swap();
    var o = themeBtn.getBoundingClientRect(), x = o.left + o.width / 2, y = o.top + o.height / 2;
    root.style.setProperty('--x', x + 'px');
    root.style.setProperty('--y', y + 'px');
    root.style.setProperty('--r', Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y)) + 'px');
    root.classList.add('menja-temo');
    document.startViewTransition(swap).finished.finally(function () { root.classList.remove('menja-temo'); });
  });

  /* ---------- razkrivanje vsebine ---------- */
  var io = new IntersectionObserver(function (es) {
    es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('vidno'); io.unobserve(e.target); } });
  }, { rootMargin: '0px 0px -8% 0px' });
  $$('[data-pokazi], [data-odpri]').forEach(function (el) { io.observe(el); });

  /* ---------- primerjava 1.0 / 2.0 ---------- */
  var cmp = $('#compare'), range = $('input', cmp);
  function setCut() { cmp.style.setProperty('--cut', range.value + '%'); }
  range.addEventListener('input', setCut); setCut();

  /* ---------- video 1.0: teče sam, ko je viden ---------- */
  var video = $('#video'), btn = $('#filmBtn'), stopped = calm;
  function sync() { btn.classList.toggle('playing', !video.paused); }
  video.addEventListener('play', sync); video.addEventListener('pause', sync);
  btn.addEventListener('click', function () { stopped = !video.paused; if (stopped) video.pause(); else video.play(); });
  new IntersectionObserver(function (es) {
    if (es[0].isIntersecting) { if (!stopped) { var r = video.play(); if (r) r.catch(function () {}); } } else video.pause();
  }, { threshold: 0.25 }).observe(video);

  /* ---------- video 2.0: z zvokom, samo na klik ---------- */
  var promo = $('#promo'), clip = $('#promoVideo');
  $('#promoBtn').addEventListener('click', function () {
    promo.classList.add('teka'); clip.controls = true; clip.focus();
    var r = clip.play(); if (r) r.catch(function () {});
  });
  clip.addEventListener('ended', function () { clip.controls = false; promo.classList.remove('teka'); clip.load(); });
  new IntersectionObserver(function (es) { if (!es[0].isIntersecting && !document.fullscreenElement) clip.pause(); }).observe(clip);

  /* ---------- drsenje ---------- */
  var stage = $('#stage'), film = $('#film'), frame = $('#filmFrame'), thought = $('.misel');
  var steps = $$('.step').map(function (el) { return { el: el, a: +el.dataset.from, b: +el.dataset.to }; });
  var lines = $$('.misel p').map(function (p) { return { words: $$('.b', p), swap: $('.menjava', p) }; });
  var ticking = false, clock = 0;
  function flip() { lines.forEach(function (l) { l.swap.classList.toggle('celo'); }); }
  function onScroll() {
    ticking = false;
    head.classList.toggle('nizka', scrollY > 60);
    var vh = innerHeight, r = stage.getBoundingClientRect(), p = clamp(-r.top / (r.height - vh), 0, 1);
    steps.forEach(function (s) { s.el.classList.toggle('on', p >= s.a && p < s.b); s.el.classList.toggle('past', p >= s.b); });
    if (calm) return;
    // besede se obarvajo z drsenjem, nato »neviden« postane »viden«
    var o = thought.getBoundingClientRect(), q = (vh * 0.92 - (o.top + o.height / 2)) / (vh * 0.34);
    lines.forEach(function (l) { l.words.forEach(function (w, i) { w.style.setProperty('--o', clamp(q * l.words.length - i, 0.14, 1)); }); });
    var seen = q >= 1 && o.bottom > 0;
    if (seen && !clock) clock = setInterval(flip, 2200);
    if (!seen && clock) { clearInterval(clock); clock = 0; lines.forEach(function (l) { l.swap.classList.remove('celo'); }); }
    var f = film.getBoundingClientRect();
    frame.style.setProperty('--f', clamp((vh - f.top) / Math.min(vh, f.height), 0, 1).toFixed(4));
  }
  function ask() { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); onScroll();

  // kartica dela odpre pravi kader v 3D-prikazu
  $$('[data-kader]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!root.classList.contains('live')) return;
      e.preventDefault();
      scrollTo({ top: stage.offsetTop + a.dataset.kader * (stage.offsetHeight - innerHeight) });
    });
  });

  /* ---------- 3D: naloži se šele, ko se mu obiskovalec približa ---------- */
  var labels = {};
  $$('.part-labels > div').forEach(function (el) { labels[el.dataset.part] = el; });
  function load() {
    import('./scene.js').then(function (m) {
      return m.start({ canvas: $('#scene'), stage: stage, labels: labels, calm: calm });
    }).then(function () { root.classList.add('live'); }).catch(function (e) {
      root.classList.add('no-3d'); if (window.console) console.warn('3D ni na voljo:', e);
    });
  }
  var near = new IntersectionObserver(function (es) {
    if (es.some(function (e) { return e.isIntersecting; })) { near.disconnect(); load(); }
  }, { rootMargin: '200% 0px' });
  near.observe(stage);
})();
