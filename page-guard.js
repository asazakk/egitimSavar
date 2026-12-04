/**
 * egitimSavar — sayfa dünyası koruması (world: MAIN, document_start).
 *
 * Eğitim sayfasının kendi betikleri sekme arka plana geçince videoyu duraklatabiliyor ya da
 * zamanlayıcıları yavaşlıyor. İzole içerik betiği bu sayfa nesnelerine erişemez; koruma burada,
 * sayfanın kendi dünyasında yapılır:
 *   1) document.hidden / visibilityState / hasFocus() sayfaya her zaman "görünür, odakta" döner.
 *   2) visibilitychange ve pencere blur/focusout olayları sayfa dinleyicilerine ulaşmadan kesilir.
 *   3) Sekme GERÇEKTEN arka plandayken gelen pause() çağrıları yok sayılır.
 *      Video her zaman sessiz başlar; aksi halde tarayıcı jest olmadan play() çağrısını reddeder.
 *      Büyük oynat düğmesi ve video.play() sekme önde olmasa da tekrarlanır.
 *   4) Arka planda tarayıcı requestAnimationFrame'i tamamen durdurur (Storyline zaman çizelgesi
 *      buna bağlı). Sekme gizliyken bekleyen kareler bir zamanlayıcıyla çalıştırılır.
 *   5) Chrome'un yoğun zamanlayıcı kısıtlamasına (5 dk sonra dakikada 1) karşı bir Web Lock tutulur.
 *
 * Gerçek görünürlük durumu içerik betiğine window.postMessage ile iletilir (raporlama için).
 */
(() => {
  'use strict';

  const MARK = '__egitimSavar';
  if (window[MARK]) return;
  window[MARK] = true;

  const docProto = Document.prototype;
  const realHiddenGet = Object.getOwnPropertyDescriptor(docProto, 'hidden').get;
  const realHasFocus = typeof docProto.hasFocus === 'function'
    ? docProto.hasFocus
    : function hasFocusFallback() { return true; };

  /**
   * Popup’taki anahtar; içerik betiği postMessage ile günceller.
   * Varsayılan kapalı: içerik betiği “açık” demeden arka plan zorlaması yapılmaz
   * (pasifte izleme sürmesin, sayfa yüklenirken erken play olmasın).
   */
  let userEnabled = false;

  const isUdemyHost = /(?:^|\.)udemy\.com$/i.test(location.hostname || '');
  const isUdemyLearnPage = () => /^\/course\/(?!draft(?:\/|$))[^/]+\/learn(\/|$)/i.test(location.pathname || '');
  const isUdemyQuizPage = () => /\/learn\/(quiz|practice|coding-exercise)(\/|$)/i.test(location.pathname || '');
  /** UEK'te her zaman etkin; Udemy'de yalnız aktif ders oynatıcısında (katalog/quiz hariç). */
  function mediaGuardActive() {
    if (!userEnabled) return false;
    if (!isUdemyHost) return true;
    return window === window.top && isUdemyLearnPage() && !isUdemyQuizPage();
  }

  function realHidden() {
    try {
      return !!realHiddenGet.call(document);
    } catch (_) {
      return false;
    }
  }

  function notify(payload) {
    try {
      window.postMessage(Object.assign({ [MARK]: true }, payload), '*');
    } catch (_) { /* ignore */ }
  }

  // 1) sayfaya sahte "görünür, odakta" durum (önekli eski adlar dahil)
  function define(proto, name, getter) {
    try {
      if (name in proto) Object.defineProperty(proto, name, { configurable: true, get: getter });
    } catch (_) { /* ignore */ }
  }
  define(docProto, 'hidden', () => (userEnabled ? false : realHidden()));
  define(docProto, 'visibilityState', () => (userEnabled ? 'visible' : (realHidden() ? 'hidden' : 'visible')));
  define(docProto, 'webkitHidden', () => (userEnabled ? false : realHidden()));
  define(docProto, 'webkitVisibilityState', () => (userEnabled ? 'visible' : (realHidden() ? 'hidden' : 'visible')));
  define(docProto, 'mozHidden', () => (userEnabled ? false : realHidden()));
  try {
    // Sayfa "odak yoksa duraklat" yoklaması yapıyorsa hep odakta görünsün (pasifte gerçek değer)
    docProto.hasFocus = function hasFocus() {
      return userEnabled ? true : realHasFocus.call(this);
    };
  } catch (_) { /* ignore */ }

  // 2) olayları sayfaya ulaşmadan kes; gerçek durumu önce oku ve içerik betiğine bildir
  let lastReported = null;
  function report(hidden) {
    if (hidden === lastReported) return;
    lastReported = hidden;
    notify({ kind: 'visibility', hidden });
    if (hidden) keepBackgroundMedia();
  }
  window.addEventListener('visibilitychange', () => {
    report(realHidden());
    applyAllMedia();
  }, true);
  // Bu dinleyici sayfanınkilerden önce kaydedildiği için (document_start) önce çalışır;
  // aşağıdaki kesme, sayfanın document/window dinleyicilerine olayı ulaştırmaz.
  window.addEventListener('visibilitychange', (ev) => {
    if (userEnabled) ev.stopImmediatePropagation();
  }, true);
  // Yalnız pencerenin/belgenin kendi blur'ü kesilir. Input/elemanların blur'ü (form doğrulama) korunur.
  window.addEventListener('blur', (ev) => {
    if (!userEnabled) return;
    if (ev.target === window || ev.target === document) ev.stopImmediatePropagation();
  }, true);
  ['focusout', 'freeze', 'webkitvisibilitychange'].forEach((type) => {
    window.addEventListener(type, (ev) => {
      if (!userEnabled) return;
      if (ev.target === window || ev.target === document) ev.stopImmediatePropagation();
    }, true);
  });

  // 3) arka plandayken sayfanın duraklatmasını yok say.
  //    Sesli play() kullanıcı jesti olmadan reddedilir; bu yüzden her video sessiz başlar.
  //    Büyük oynat düğmesi ve Video.js de sayfa dünyasından tetiklenir, sekme önde olsun olmasın.
  let blockedCount = 0;
  const origPause = HTMLMediaElement.prototype.pause;
  const origPlay = HTMLMediaElement.prototype.play;

  function isMediaEl(el) {
    return !!el && (el.tagName === 'VIDEO' || el.tagName === 'AUDIO');
  }

  function applyMediaPolicy(el) {
    if (!mediaGuardActive()) return;
    if (!isMediaEl(el) || el.ended) return;
    try {
      if (!el.muted) el.muted = true;
      el.setAttribute('muted', '');
      el.setAttribute('playsinline', '');
      if (el.volume !== 0) el.volume = 0;
    } catch (_) { /* ignore */ }
  }

  function forceAudible(el) {
    applyMediaPolicy(el);
  }

  function holdPlaying(el) {
    if (!mediaGuardActive()) return;
    if (!isMediaEl(el) || el.ended) return;
    applyMediaPolicy(el);
    if (!el.paused) return;
    try {
      const p = origPlay.call(el);
      if (p && typeof p.catch === 'function') p.catch(() => {});
    } catch (_) { /* ignore */ }
  }

  function press(el) {
    if (!el || el === document.body || el === document.documentElement) return;
    let rect = null;
    try {
      rect = el.getBoundingClientRect();
    } catch (_) { /* ignore */ }
    if (!rect) {
      // Gerçek merkez bilinmiyorsa (0,0) koordinatlı sahte olaylar yollama; yalnız doğrudan tıkla.
      try {
        if (typeof el.click === 'function') el.click();
      } catch (_) { /* ignore */ }
      return;
    }
    const opts = {
      bubbles: true,
      cancelable: true,
      view: window,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
    };
    try {
      if (window.PointerEvent) {
        el.dispatchEvent(new PointerEvent('pointerdown', opts));
        el.dispatchEvent(new PointerEvent('pointerup', opts));
      }
      el.dispatchEvent(new MouseEvent('mousedown', opts));
      el.dispatchEvent(new MouseEvent('mouseup', opts));
      el.dispatchEvent(new MouseEvent('click', opts));
      if (typeof el.click === 'function') el.click();
    } catch (_) { /* ignore */ }
  }

  let lastUdemyStartClickAt = 0;

  /** Ortadaki svg.play-icon / data-dv_ref="playIcon" ve Video.js / Udemy oynat düğmesi. */
  function clickStartControls() {
    if (!mediaGuardActive()) return;
    if (isUdemyHost) {
      const now = Date.now();
      if (now - lastUdemyStartClickAt < 1500) return;
      const vid = document.querySelector('video');
      if (vid && (!vid.paused || vid.ended)) return;
      const btn = document.querySelector(
        '[data-purpose="video-play-button-initial"], .vjs-big-play-button'
      );
      if (!btn) return;
      let rect;
      try {
        rect = btn.getBoundingClientRect();
      } catch (_) {
        return;
      }
      if (rect.width < 24 || rect.height < 24) return;
      lastUdemyStartClickAt = now;
      try {
        if (typeof btn.click === 'function') btn.click();
      } catch (_) { /* ignore */ }
      return;
    }
    const sel = [
      '[data-dv_ref="playIcon"]',
      'svg.play-icon',
      '.play-icon',
      '.vjs-big-play-button',
      '.vjs-play-control.vjs-paused',
    ].join(', ');
    let nodes = [];
    try {
      nodes = document.querySelectorAll(sel);
    } catch (_) {
      return;
    }
    nodes.forEach((el) => {
      let rect;
      try {
        rect = el.getBoundingClientRect();
      } catch (_) {
        return;
      }
      // Kapak ekranındaki daire büyüktür. Kontrol çubuğundaki küçük ikonlar atlanır.
      if (rect.width < 36 || rect.height < 36) return;
      const host = (el.closest && el.closest('button, a, [role="button"], [onclick]')) || el.parentElement || el;
      press(host);
      press(el);
      let node = el.parentElement;
      for (let i = 0; node && node !== document.body && i < 4; i += 1) {
        press(node);
        node = node.parentElement;
      }
      try {
        const top = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
        if (top) press(top);
      } catch (_) { /* ignore */ }
    });
  }

  function eachLightMedia(fn) {
    try {
      document.querySelectorAll('video, audio').forEach(fn);
    } catch (_) { /* ignore */ }
  }

  /** Storyline / Video.js sesi HTML volume'dan ayrı durabiliyor; sayfa dünyasında kısılır. */
  function applyPlayerVolumes() {
    try {
      if (typeof GetPlayer === 'function') {
        const sp = GetPlayer();
        if (sp && typeof sp.SetVolume === 'function') sp.SetVolume(0);
      }
    } catch (_) { /* ignore */ }
    try {
      if (typeof videojs !== 'undefined' && typeof videojs.getPlayers === 'function') {
        const all = videojs.getPlayers() || {};
        Object.keys(all).forEach((key) => {
          const player = all[key];
          if (!player) return;
          try {
            if (typeof player.muted === 'function') player.muted(true);
            if (typeof player.volume === 'function') player.volume(0);
            if (typeof player.paused === 'function' && player.paused() && typeof player.play === 'function') {
              const pending = player.play();
              if (pending && typeof pending.catch === 'function') pending.catch(() => {});
            }
          } catch (_) { /* ignore */ }
        });
      }
    } catch (_) { /* ignore */ }
  }

  function applyAllMedia() {
    if (!mediaGuardActive()) return;
    eachLightMedia(holdPlaying);
    clickStartControls();
    applyPlayerVolumes();
  }

  /** Pasife geçince zorlanan oynatmayı bırak; sayfa gerçek görünürlüğü görsün. */
  function releaseHold() {
    eachLightMedia((el) => {
      if (!isMediaEl(el) || el.ended) return;
      try {
        origPause.call(el);
      } catch (_) { /* ignore */ }
    });
    try {
      if (typeof videojs !== 'undefined' && typeof videojs.getPlayers === 'function') {
        const all = videojs.getPlayers() || {};
        Object.keys(all).forEach((key) => {
          const player = all[key];
          if (!player || typeof player.pause !== 'function') return;
          try {
            player.pause();
          } catch (_) { /* ignore */ }
        });
      }
    } catch (_) { /* ignore */ }
    lastReported = null;
    report(realHidden());
    try {
      document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    } catch (_) { /* ignore */ }
  }

  function keepBackgroundMedia() {
    if (!realHidden() || !mediaGuardActive()) return;
    applyAllMedia();
  }

  try {
    const mutedDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'muted');
    const volumeDesc = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, 'volume');
    if (mutedDesc && mutedDesc.set && mutedDesc.get) {
      Object.defineProperty(HTMLMediaElement.prototype, 'muted', {
        configurable: true,
        enumerable: mutedDesc.enumerable,
        get() { return mutedDesc.get.call(this); },
        set(v) {
          if (this.ended || !mediaGuardActive()) {
            mutedDesc.set.call(this, v);
            return;
          }
          mutedDesc.set.call(this, true);
        },
      });
    }
    if (volumeDesc && volumeDesc.set && volumeDesc.get) {
      Object.defineProperty(HTMLMediaElement.prototype, 'volume', {
        configurable: true,
        enumerable: volumeDesc.enumerable,
        get() { return volumeDesc.get.call(this); },
        set(v) {
          if (this.ended || !mediaGuardActive()) {
            volumeDesc.set.call(this, v);
            return;
          }
          volumeDesc.set.call(this, this.ended ? v : 0);
        },
      });
    }
  } catch (_) { /* ignore */ }

  document.addEventListener('play', (ev) => {
    if (!isMediaEl(ev.target)) return;
    applyMediaPolicy(ev.target);
  }, true);

  HTMLMediaElement.prototype.pause = function egitimSavarPause(...args) {
    if (realHidden() && !this.ended && mediaGuardActive()) {
      blockedCount += 1;
      notify({ kind: 'pause-blocked', count: blockedCount });
      holdPlaying(this);
      return undefined;
    }
    return origPause.apply(this, args);
  };

  document.addEventListener('pause', (ev) => {
    const el = ev.target;
    if (!realHidden() || !el || el.ended || !mediaGuardActive()) return;
    if (el.tagName !== 'VIDEO' && el.tagName !== 'AUDIO') return;
    holdPlaying(el);
  }, true);

  // 4) requestAnimationFrame arka planda çalışmaz; gizliyken bekleyen kareleri worker saati yürütür
  let flushHiddenRaf = () => {};
  try {
    const origRaf = window.requestAnimationFrame.bind(window);
    const origCaf = window.cancelAnimationFrame.bind(window);
    const pending = new Map();
    let seq = 0;

    flushHiddenRaf = () => {
      if (!userEnabled || !pending.size || !realHidden()) return;
      const batch = Array.from(pending.entries());
      const ts = performance.now();
      batch.forEach(([id, entry]) => {
        if (!pending.delete(id)) return;
        origCaf(entry.raf);
        try {
          entry.callback(ts);
        } catch (e) {
          setTimeout(() => { throw e; }, 0);
        }
      });
    };

    window.requestAnimationFrame = function egitimSavarRaf(callback) {
      if (typeof callback !== 'function') return origRaf(callback);
      seq += 1;
      const id = seq;
      const entry = { callback, raf: 0 };
      entry.raf = origRaf((ts) => {
        if (!pending.delete(id)) return;
        callback(ts);
      });
      pending.set(id, entry);
      return id;
    };
    window.cancelAnimationFrame = function egitimSavarCaf(id) {
      const entry = pending.get(id);
      if (!entry) return origCaf(id);
      pending.delete(id);
      origCaf(entry.raf);
      return undefined;
    };

  } catch (_) { /* ignore */ }

  // 5) Chrome yoğun zamanlayıcı kısıtlaması: Web Lock tutan sayfa muaf
  try {
    if (navigator.locks && typeof navigator.locks.request === 'function') {
      navigator.locks.request('egitimSavar-keepalive-' + Math.random().toString(36).slice(2),
        () => new Promise(() => {})).catch(() => {});
    }
  } catch (_) { /* ignore */ }

  // 6) Zamanlayıcı kısıtlaması: gizli sekmede setTimeout/setInterval en az 1 sn'ye (Firefox'ta
  //    bütçe aşılınca çok daha uzuna, Chrome'da 5 dk sonra dakikada 1'e) çekilir. Worker
  //    zamanlayıcıları kısılmaz; sekme gizliyken sayfanın zamanlayıcıları worker saatine verilir.
  //    Görünürken yerel zamanlayıcılar aynen kullanılır. Worker kurulamazsa (CSP vb.) hiçbir
  //    şey değiştirilmez.
  const nativeSetTimeout = window.setTimeout.bind(window);
  const nativeClearTimeout = window.clearTimeout.bind(window);
  const nativeSetInterval = window.setInterval.bind(window);
  const nativeClearInterval = window.clearInterval.bind(window);

  let clockWorker = null;
  let clockBroken = false;
  try {
    const src = 'const t=new Map();'
      + 'onmessage=(e)=>{const d=e.data;'
      + 'if(d.op==="set"){t.set(d.id,setTimeout(()=>{t.delete(d.id);postMessage(d.id);},d.delay));}'
      + 'else if(d.op==="clear"){clearTimeout(t.get(d.id));t.delete(d.id);}};';
    const url = URL.createObjectURL(new Blob([src], { type: 'text/javascript' }));
    clockWorker = new Worker(url);
    URL.revokeObjectURL(url);
  } catch (_) {
    clockWorker = null;
  }

  if (clockWorker) {
    const timers = new Map(); // id -> { cb, args, delay, repeat, due, native, viaWorker }
    let nextId = 1 << 30;

    const workerUsable = () => userEnabled && !clockBroken && realHidden();

    function schedule(id, entry, delay) {
      entry.due = Date.now() + delay;
      if (workerUsable()) {
        entry.viaWorker = true;
        entry.native = 0;
        clockWorker.postMessage({ op: 'set', id, delay });
      } else {
        entry.viaWorker = false;
        entry.native = nativeSetTimeout(() => fire(id), delay);
      }
    }

    function fire(id) {
      const entry = timers.get(id);
      if (!entry) return;
      if (entry.repeat) schedule(id, entry, entry.delay);
      else timers.delete(id);
      try {
        entry.cb.apply(window, entry.args);
      } catch (e) {
        // sayfanın kendi hatası; zamanlayıcı döngüsünü bozmasın
        nativeSetTimeout(() => { throw e; }, 0);
      }
    }

    function add(cb, delay, args, repeat) {
      const id = ++nextId;
      const entry = { cb, args, delay: Math.max(0, Number(delay) || 0), repeat, due: 0, native: 0, viaWorker: false };
      timers.set(id, entry);
      schedule(id, entry, entry.delay);
      return id;
    }

    function remove(id) {
      const entry = timers.get(id);
      if (!entry) return false;
      timers.delete(id);
      if (entry.viaWorker) clockWorker.postMessage({ op: 'clear', id });
      else nativeClearTimeout(entry.native);
      return true;
    }

    clockWorker.onmessage = (ev) => fire(ev.data);
    clockWorker.onerror = () => {
      // worker çalışmıyor (CSP vb.): bekleyenleri yerel zamanlayıcıya geri ver
      clockBroken = true;
      timers.forEach((entry, id) => {
        if (!entry.viaWorker) return;
        entry.viaWorker = false;
        entry.native = nativeSetTimeout(() => fire(id), Math.max(0, entry.due - Date.now()));
      });
    };

    window.setTimeout = function egitimSavarSetTimeout(cb, delay, ...args) {
      if (typeof cb !== 'function') return nativeSetTimeout(cb, delay, ...args);
      return add(cb, delay, args, false);
    };
    window.setInterval = function egitimSavarSetInterval(cb, delay, ...args) {
      if (typeof cb !== 'function') return nativeSetInterval(cb, delay, ...args);
      return add(cb, delay, args, true);
    };
    window.clearTimeout = function egitimSavarClearTimeout(id) {
      if (!remove(id)) nativeClearTimeout(id);
    };
    window.clearInterval = function egitimSavarClearInterval(id) {
      if (!remove(id)) nativeClearInterval(id);
    };

    // Sekme gizlenince yerel (kısılacak) bekleyenleri worker saatine taşı
    window.addEventListener('visibilitychange', () => {
      if (!workerUsable()) return;
      timers.forEach((entry, id) => {
        if (entry.viaWorker) return;
        nativeClearTimeout(entry.native);
        schedule(id, entry, Math.max(0, entry.due - Date.now()));
      });
    }, true);

    // Gizliyken kısılmayan saat: medya ve kare pompası ~100 ms, içerik betiğine tick ~500 ms
    let pumps = 0;
    const driver = () => {
      if (realHidden()) {
        flushHiddenRaf();
        keepBackgroundMedia();
        pumps += 1;
        if (pumps % 5 === 0) notify({ kind: 'tick' });
      }
      add(driver, 100, [], false);
    };
    add(driver, 100, [], false);
  } else {
    nativeSetInterval(() => {
      if (!realHidden()) return;
      flushHiddenRaf();
      keepBackgroundMedia();
    }, 250);
  }

  // 7) Sessiz bir AudioContext: Firefox/Chrome çalışan ses bağlamı olan sayfayı kısmaya daha
  //    isteksiz. Kullanıcı etkileşimi olmadan "suspended" kalır; zararsızdır.
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (AC) {
      const ctx = new AC();
      const gain = ctx.createGain();
      gain.gain.value = 0;
      const osc = ctx.createOscillator();
      osc.connect(gain).connect(ctx.destination);
      osc.start();
      const wake = () => {
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      };
      ['pointerdown', 'keydown', 'click'].forEach((type) => window.addEventListener(type, wake, true));
      wake();
    }
  } catch (_) { /* ignore */ }

  // Görünür sekmede de yeni açılan videoyu yakala. Varsayılan ses 1'dir ve sayfa
  // volume atamadan oynatırsa setter devreye girmez; tarama ve play olayı kapatır.
  nativeSetInterval(applyAllMedia, 400);
  try {
    const watchRoot = document.documentElement || document;
    const mo = new MutationObserver((records) => {
      records.forEach((rec) => {
        rec.addedNodes.forEach((node) => {
          if (!node || node.nodeType !== 1) return;
          if (isMediaEl(node)) {
            holdPlaying(node);
            return;
          }
          if (typeof node.querySelectorAll === 'function') {
            node.querySelectorAll('video, audio').forEach(holdPlaying);
          }
        });
      });
    });
    mo.observe(watchRoot, { childList: true, subtree: true });
  } catch (_) { /* ignore */ }

  // İlk durumu bildir (sayfa arka planda açılmış olabilir) ve hazır olduğunu söyle
  // İLERİ kısayolu Ctrl+Alt+. — yalnız içerik betiği isterse, slayt değişmediyse basılır.
  let nextKeyToken = 0;
  let nextKeyPending = false;

  function storylineIndex() {
    try {
      if (typeof window.GetPlayer === 'function') {
        const player = window.GetPlayer();
        if (player && typeof player.GetCurrentSlideIndex === 'function') {
          const idx = player.GetCurrentSlideIndex();
          if (idx != null && idx !== '') return 'p:' + idx;
        }
      }
    } catch (_) { /* Storyline API yok */ }
    const root = document.querySelector('#slide');
    if (root) {
      const id = root.getAttribute('data-index') || root.getAttribute('data-slide-id');
      if (id) return 'd:' + id;
    }
    return null;
  }

  function dispatchNextShortcut() {
    const target = document.body || document.documentElement;
    if (!target) return;
    const make = (type) => {
      let ev;
      try {
        ev = new KeyboardEvent(type, {
          key: '.',
          code: 'Period',
          ctrlKey: true,
          altKey: true,
          bubbles: true,
          cancelable: true,
          composed: true,
          view: window,
        });
      } catch (_) {
        return null;
      }
      try {
        Object.defineProperty(ev, 'keyCode', { get: () => 190 });
        Object.defineProperty(ev, 'which', { get: () => 190 });
      } catch (_) { /* keyCode salt okunur */ }
      return ev;
    };
    ['keydown', 'keyup'].forEach((type) => {
      const ev = make(type);
      if (!ev) return;
      try {
        target.dispatchEvent(ev);
      } catch (_) { /* ignore */ }
    });
    notify({ kind: 'next-key-sent' });
  }

  window.addEventListener('message', (ev) => {
    if (ev.source !== window || !ev.data || ev.data.__egitimSavar !== true) return;
    const data = ev.data;
    if (data.kind === 'set-enabled') {
      const next = data.enabled !== false;
      if (next === userEnabled) return;
      userEnabled = next;
      if (userEnabled) applyAllMedia();
      else releaseHold();
      return;
    }
    if (!userEnabled) return;
    if (data.kind === 'next-key-cancel') {
      nextKeyToken += 1;
      nextKeyPending = false;
      return;
    }
    if (data.kind !== 'next-key-if-stuck') return;
    // Yeni tıklama bekleyen denemeyi iptal etmesin; aksi halde kısayol hiç basılmaz.
    if (nextKeyPending) return;
    const before = storylineIndex();
    const allowUnknown = !!data.allowUnknown;
    const delay = Math.max(200, Math.min(3000, Number(data.delay) || 1000));
    nextKeyPending = true;
    const token = nextKeyToken;
    nativeSetTimeout(() => {
      nextKeyPending = false;
      if (token !== nextKeyToken) return;
      const after = storylineIndex();
      if (before != null && after != null && String(before) !== String(after)) return;
      if (before == null && after == null && !allowUnknown) return;
      dispatchNextShortcut();
    }, delay);
  });

  notify({ kind: 'ready' });
  report(realHidden());
  applyAllMedia();
})();
