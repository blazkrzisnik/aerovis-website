(function () {
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return [].slice.call((r || document).querySelectorAll(s)); };
  var body = document.body, root = document.documentElement;
  var calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var clamp = function (v, a, b) { return Math.min(b, Math.max(a, v)); };
  function save(store, k, v) { try { store.setItem(k, v); } catch (e) {} }

  /* ---------- uvod ---------- */
  var intro = root.classList.contains('no-intro') ? 0 : 2900;
  save(sessionStorage, 'uvod', '1');
  setTimeout(function () { root.classList.add('loaded'); }, intro);
  setTimeout(function () { var p = $('#preloader'); if (p) p.remove(); }, intro + 1100);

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
  var busy = false, wipe = $('#theme-wipe');
  function mark() {
    var d = body.classList.contains('dark');
    $('#dotBlack').setAttribute('aria-pressed', d);
    $('#dotWhite').setAttribute('aria-pressed', !d);
    $('meta[name=theme-color]').content = d ? '#000000' : '#fbfbfa';
  }
  function apply(dark) {
    body.classList.toggle('dark', dark);
    save(localStorage, 'tema', dark ? 'dark' : 'light');
    mark();
  }
  function setTheme(dark) {
    if (busy || body.classList.contains('dark') === dark) return;
    if (calm) return apply(dark);
    busy = true;
    wipe.className = dark ? 'to-dark' : 'to-light';
    void wipe.offsetWidth;
    wipe.classList.add('in');
    setTimeout(function () {
      apply(dark);
      root.classList.remove('loaded'); void body.offsetWidth; root.classList.add('loaded');
      wipe.classList.add('out');
    }, 820);
    setTimeout(function () { wipe.className = ''; busy = false; }, 1650);
  }
  mark();
  $('#dotBlack').addEventListener('click', function () { setTheme(true); });
  $('#dotWhite').addEventListener('click', function () { setTheme(false); });

  /* ---------- razkrivanje vsebine ---------- */
  var reveal = $$('.content-row, .part-grid, .promo-head, .promo-frame, .evo-head, .compare, .evo-cols');
  if ('IntersectionObserver' in window && !calm) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.add('active'); io.unobserve(e.target); } });
    }, { threshold: 0.18, rootMargin: '0px 0px -8% 0px' });
    reveal.forEach(function (el) { io.observe(el); });
  } else reveal.forEach(function (el) { el.classList.add('active'); });

  // brez miške se druga slika pokaže, ko vrstica potuje čez sredino zaslona
  if (!matchMedia('(hover: hover)').matches && 'IntersectionObserver' in window) {
    var swap = new IntersectionObserver(function (es) {
      es.forEach(function (e) { e.target.classList.toggle('swap', e.boundingClientRect.top < innerHeight * 0.3); });
    }, { rootMargin: '0px 0px -70% 0px', threshold: [0, 0.05] });
    $$('.hover-image').forEach(function (el) { swap.observe(el); });
  }

  /* ---------- primerjava 1.0 / 2.0 ---------- */
  var cmp = $('#compare'), range = $('input', cmp);
  function setCut() { cmp.style.setProperty('--cut', range.value + '%'); }
  range.addEventListener('input', setCut); setCut();

  /* ---------- video ---------- */
  var video = $('#video'), btn = $('#filmBtn'), stopped = calm;
  function sync() { btn.classList.toggle('playing', !video.paused); }
  video.addEventListener('play', sync); video.addEventListener('pause', sync);
  btn.addEventListener('click', function () { stopped = !video.paused; if (stopped) video.pause(); else video.play(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {
    if (es[0].isIntersecting) { if (!stopped) { var r = video.play(); if (r) r.catch(function () {}); } } else video.pause();
  }, { threshold: 0.25 }).observe(video);

  /* ---------- video 2.0: z zvokom, samo na klik ---------- */
  var promo = $('#promoFrame'), clip = $('#promoVideo');
  $('#promoBtn').addEventListener('click', function () {
    promo.classList.add('playing'); clip.controls = true; clip.focus();
    var r = clip.play(); if (r) r.catch(function () {});
  });
  clip.addEventListener('ended', function () { clip.controls = false; promo.classList.remove('playing'); clip.load(); });
  if ('IntersectionObserver' in window) new IntersectionObserver(function (es) {
    if (!es[0].isIntersecting && !document.fullscreenElement) clip.pause();
  }).observe(clip);

  /* ---------- drsenje ---------- */
  var stage = $('#stage'), hero = $('#hero'), film = $('#film'), frame = $('#filmFrame');
  var pics = $$('.hover-image').map(function (el) { return { el: el, y: 0 }; });
  var steps = $$('.step').map(function (el) { return { el: el, a: +el.dataset.from, b: +el.dataset.to }; });
  var ticking = false, lastY = scrollY;
  function onScroll() {
    ticking = false;
    // jezik in tema se umakneta med drsenjem navzdol in vrneta navzgor
    if (Math.abs(scrollY - lastY) > 6) { root.classList.toggle('nav-hide', scrollY > lastY && scrollY > innerHeight * 0.4); lastY = scrollY; }
    var vh = innerHeight, r = stage.getBoundingClientRect(), p = clamp(-r.top / (r.height - vh), 0, 1);
    var h = clamp(p / 0.13, 0, 1);
    hero.style.setProperty('--h', h);
    hero.style.visibility = h >= 1 ? 'hidden' : '';
    steps.forEach(function (s) { s.el.classList.toggle('on', p >= s.a && p < s.b); s.el.classList.toggle('past', p >= s.b); });
    if (calm) return;
    pics.forEach(function (o) {
      var b = o.el.getBoundingClientRect();
      if (b.bottom < 0 || b.top > vh) return;
      o.el.style.setProperty('--y', (((b.top + b.height / 2) / vh - 0.5) * -46).toFixed(1) + 'px');
    });
    var f = film.getBoundingClientRect();
    frame.style.setProperty('--f', clamp((vh - f.top) / Math.min(vh, f.height), 0, 1).toFixed(4));
  }
  function ask() { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }
  document.addEventListener('focusin', function (e) { if (e.target.closest('.lang-switch, .corner-dots')) root.classList.remove('nav-hide'); });
  addEventListener('scroll', ask, { passive: true }); addEventListener('resize', ask); onScroll();

  // kartica dela odpre pravi kader v 3D-prikazu
  $$('[data-shot]').forEach(function (a) {
    a.addEventListener('click', function (e) {
      if (!root.classList.contains('live')) return;
      e.preventDefault();
      scrollTo({ top: stage.offsetTop + a.dataset.shot * (stage.offsetHeight - innerHeight), behavior: calm ? 'auto' : 'smooth' });
    });
  });

  /* ---------- 3D ---------- */
  var labels = {};
  $$('.part-labels > div').forEach(function (el) { labels[el.dataset.part] = el; });
  import('./scene.js').then(function (m) {
    return m.start({ canvas: $('#scene'), stage: stage, labels: labels, calm: calm });
  }).then(function () { root.classList.add('live'); }).catch(function (e) {
    root.classList.add('no-3d'); if (window.console) console.warn('3D ni na voljo:', e);
  });
})();
