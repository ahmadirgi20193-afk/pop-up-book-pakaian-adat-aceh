/* Yuk, Mengenal Pakaian Adat Aceh – Buku Pop-Up Digital */
(function () {
  'use strict';

  var TOTAL = 8;
  var JUDUL = ['Sampul', 'Baju Adat Laki-Laki', 'Baju Adat Perempuan', 'Meukeutob dan Penutup Kepala',
               'Songket dan Motif Aceh', 'Perhiasan Emas Aceh', 'Pakaian Pengantin Aceh', 'Kuis Mini'];
  /* Cadangan narasi (suara peramban) bila file audioN.mp3 tidak ditemukan */
  var NARASI = [
    'Yuk, Mengenal Pakaian Adat Aceh. Buku pop-up digital. Ayo klik tombol Buka Buku!',
    'Baju adat laki-laki Aceh disebut Linto Baro. Dipakai bersama celana, kain sarung songket, dan rencong di pinggang.',
    'Baju adat perempuan Aceh disebut Daro Baro. Dipakai bersama kain songket dan perhiasan emas yang cantik.',
    'Meukeutob adalah penutup kepala yang dipakai laki-laki Aceh. Perempuan juga memakai penutup kepala dan hiasan kepala.',
    'Songket Aceh ditenun dengan benang emas. Motifnya indah dan setiap motif punya makna.',
    'Perhiasan emas Aceh dipakai untuk mempercantik pakaian adat, terutama pada acara istimewa.',
    'Pengantin Aceh memakai pakaian adat yang megah, lengkap dengan songket dan perhiasan emas.',
    'Kuis mini! Ayo jawab pertanyaan di buku. Kalau mau membaca lagi, klik tombol Baca Lagi.'
  ];

  var $ = function (id) { return document.getElementById(id); };
  var stage, pageImg, loading, skipBtn, openBtn, againBtn, holder;
  var page = 1, busy = false, muted = false, token = 0, currentFin = null;
  var imgUrls = {};           // nomor halaman -> url gambar
  var narrToken = 0, narrAudio = null;
  var videoCache = {};        // kunci -> Promise<video|null>

  /* ---------- PENCARI PATH ASET: folder atau root rata ---------- */
  var FOLDER = { image: 'images/', video: 'video/', audio: 'audio/' };
  var lastMode = {};          // jenis -> 'folder' | 'flat'
  var findCache = {};

  function altName(file) {    // video1.mp4 -> video1_.mp4 (nama asli unggahan)
    return file.replace(/(\.[a-z0-9]+)$/i, '_$1');
  }
  function probe(type, url) {
    return new Promise(function (resolve) {
      var el, timer, done = false;
      function fin(ok) {
        if (done) return; done = true; clearTimeout(timer);
        if (type !== 'image' && el) { el.onloadedmetadata = el.onerror = null; el.removeAttribute('src'); try { el.load(); } catch (e) {} }
        resolve(ok);
      }
      if (type === 'image') {
        el = new Image(); el.onload = function () { fin(true); }; el.onerror = function () { fin(false); }; el.src = url;
      } else {
        el = document.createElement(type); el.preload = 'metadata';
        el.onloadedmetadata = function () { fin(true); }; el.onerror = function () { fin(false); }; el.src = url;
      }
      timer = setTimeout(function () { fin(false); }, 15000);
    });
  }
  function findAsset(type, file) {
    var key = type + '|' + file;
    if (findCache[key]) return findCache[key];
    var inFolder = [FOLDER[type] + file, FOLDER[type] + altName(file)];
    var flat = [file, altName(file)];
    var list = lastMode[type] === 'flat' ? flat.concat(inFolder) : inFolder.concat(flat);
    findCache[key] = (function next(i) {
      if (i >= list.length) return Promise.resolve(null);
      return probe(type, list[i]).then(function (ok) {
        if (ok) { lastMode[type] = list[i].indexOf('/') > -1 ? 'folder' : 'flat'; return list[i]; }
        return next(i + 1);
      });
    })(0);
    return findCache[key];
  }

  /* ---------- UKURAN PANGGUNG (16:9, tanpa scroll) ---------- */
  function fit() {
    var w = holder.clientWidth - 14, h = holder.clientHeight - 14;
    if (w < 50 || h < 50) return;
    var sw = Math.min(w, h * 16 / 9);
    stage.style.width = Math.floor(sw) + 'px';
    stage.style.height = Math.floor(sw * 9 / 16) + 'px';
  }

  /* ---------- UI ---------- */
  function updateUI() {
    $('medalText').textContent = page + '/' + TOTAL;
    var m = $('medal'); m.classList.remove('pop'); void m.offsetWidth; m.classList.add('pop');
    var prevs = document.querySelectorAll('.js-prev'), nexts = document.querySelectorAll('.js-next'), i;
    for (i = 0; i < prevs.length; i++) prevs[i].disabled = page <= 1;
    for (i = 0; i < nexts.length; i++) nexts[i].disabled = page >= TOTAL;
    openBtn.classList.toggle('show', page === 1 && !busy);
    againBtn.classList.toggle('show', page === TOTAL && !busy);
    pageImg.alt = 'Halaman ' + page + ': ' + JUDUL[page - 1];
  }
  function showSkip(on) { skipBtn.classList.toggle('show', on); if (on) { openBtn.classList.remove('show'); againBtn.classList.remove('show'); } }

  /* ---------- NARASI ---------- */
  function stopNarration() {
    narrToken++;
    if (narrAudio) { try { narrAudio.pause(); } catch (e) {} }
    if (window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  }
  function startNarration() {
    stopNarration();
    var my = narrToken, n = page;
    findAsset('audio', 'audio' + n + '.mp3').then(function (url) {
      if (my !== narrToken) return;
      if (url) {
        if (!narrAudio) narrAudio = new Audio();
        narrAudio.src = url; narrAudio.muted = muted; narrAudio.currentTime = 0;
        var p = narrAudio.play(); if (p && p.catch) p.catch(function () {});
      } else if (window.speechSynthesis && !muted) {
        try {
          var u = new SpeechSynthesisUtterance(NARASI[n - 1]);
          u.lang = 'id-ID'; u.rate = 0.9; u.pitch = 1.1;
          window.speechSynthesis.speak(u);
        } catch (e) {}
      }
    });
  }

  /* ---------- VIDEO TRANSISI ---------- */
  function getVideo(file) {
    if (videoCache[file]) return videoCache[file];
    videoCache[file] = findAsset('video', file).then(function (url) {
      if (!url) return null;
      return new Promise(function (resolve) {
        var v = document.createElement('video');
        v.className = 'tv'; v.preload = 'auto'; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('webkit-playsinline', '');
        v.setAttribute('disablepictureinpicture', ''); v.disableRemotePlayback = true;
        var t = setTimeout(function () { resolve(null); }, 12000);
        v.addEventListener('loadeddata', function () { clearTimeout(t); resolve(v); }, { once: true });
        v.addEventListener('error', function () { clearTimeout(t); resolve(null); }, { once: true });
        v.src = url; v.load();
      });
    });
    return videoCache[file];
  }
  function releaseVideo(file, v) {
    delete videoCache[file];
    if (v) { try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) {} if (v.parentNode) v.parentNode.removeChild(v); }
  }
  function playVideo(v) {
    return new Promise(function (resolve) {
      var done = false, last = -1, stall = null, stuck = 0;
      function fin(r) {
        if (done) return; done = true; clearInterval(stall); currentFin = null;
        v.onended = v.onerror = null; resolve(r);
      }
      currentFin = function () { fin('skip'); };
      v.muted = muted; v.currentTime = 0; v.classList.remove('fade'); v.style.opacity = 1;
      stage.appendChild(v);
      v.onended = function () { fin('ended'); };
      v.onerror = function () { fin('error'); };
      var p = v.play();
      if (p && p.catch) p.catch(function () { v.muted = true; var q = v.play(); if (q && q.catch) q.catch(function () { fin('error'); }); });
      // pengaman bila video macet
      stall = setInterval(function () {
        if (v.paused && !v.ended) { var q = v.play(); if (q && q.catch) q.catch(function () {}); }
        if (Math.abs(v.currentTime - last) < 0.01 && !v.ended) { stuck++; if (stuck > 12) fin('error'); } else stuck = 0;
        last = v.currentTime;
      }, 500);
    });
  }

  function setImage(n) {
    var url = imgUrls[n];
    if (!url) return Promise.resolve();
    pageImg.src = url;
    return (pageImg.decode ? pageImg.decode() : Promise.resolve()).catch(function () {});
  }

  function prefetchNeighbors() {
    if (page < TOTAL) getVideo('video' + page + '.mp4');
    if (page > 1) getVideo('video' + (page - 1) + '_rev.mp4');
    if (page === TOTAL) getVideo('video8.mp4');
    if (imgUrls[page + 1] === undefined && page < TOTAL) loadImage(page + 1);
  }

  /* Jalankan transisi: berkas video, halaman tujuan */
  function transition(file, to) {
    if (busy) return;
    busy = true; stopNarration(); showSkip(true);
    var slow = setTimeout(function () { loading.classList.add('on'); }, 500);
    return Promise.all([getVideo(file), loadImage(to)]).then(function (r) {
      var v = r[0];
      clearTimeout(slow); loading.classList.remove('on');
      if (!v) return { v: null, how: 'novideo' };
      return playVideo(v).then(function (how) { return { v: v, how: how }; });
    }).then(function (res) {
      var v = res.v, how = res.how;
      if (v) { try { v.pause(); } catch (e) {} }
      return setImage(to).then(function () {
        if (v) {
          if (how === 'ended') { releaseVideo(file, v); }
          else {              // lewati / gagal: pudar halus ke halaman tujuan
            v.classList.add('fade'); v.style.opacity = 0;
            setTimeout(function () { releaseVideo(file, v); }, 380);
          }
        } else { releaseVideo(file, null); }
        page = to; busy = false; showSkip(false); updateUI(); startNarration(); prefetchNeighbors();
      });
    });
  }

  function next() {
    if (busy || page >= TOTAL) return;
    transition('video' + page + '.mp4', page + 1);
  }
  function prev() {
    if (busy || page <= 1) return;
    transition('video' + (page - 1) + '_rev.mp4', page - 1);
  }

  /* Penutup: video8 (buku menutup) lalu kembali ke sampul */
  function closeBook() {
    if (busy || page !== TOTAL) return;
    findAsset('video', 'video8.mp4').then(function (url) {
      if (url) { transition('video8.mp4', 1); return; }
      // cadangan bila video8 tidak ada: pudar halus ke sampul
      busy = true; stopNarration(); showSkip(false); openBtn.classList.remove('show'); againBtn.classList.remove('show');
      loadImage(1).then(function () {
        var o = document.createElement('img');
        o.className = 'tv fade'; o.style.opacity = 0; o.src = imgUrls[1]; o.alt = '';
        stage.appendChild(o);
        (o.decode ? o.decode() : Promise.resolve()).catch(function () {}).then(function () {
          void o.offsetWidth; o.style.transition = 'opacity 1.1s ease'; o.style.opacity = 1;
          setTimeout(function () {
            setImage(1).then(function () {
              if (o.parentNode) o.parentNode.removeChild(o);
              page = 1; busy = false; updateUI(); prefetchNeighbors();
            });
          }, 1150);
        });
      });
    });
  }

  function skip() { if (currentFin) currentFin(); }

  /* ---------- GAMBAR ---------- */
  var imgPromises = {};
  function loadImage(n) {
    if (imgPromises[n]) return imgPromises[n];
    imgPromises[n] = findAsset('image', 'gambar' + n + '.jpg').then(function (url) {
      imgUrls[n] = url || '';
      return url;
    });
    return imgPromises[n];
  }

  /* ---------- LAYAR PENUH & SUARA ---------- */
  function fsEl() { return document.fullscreenElement || document.webkitFullscreenElement; }
  function toggleFs() {
    var d = document.documentElement;
    if (fsEl()) { (document.exitFullscreen || document.webkitExitFullscreen).call(document); }
    else { var f = d.requestFullscreen || d.webkitRequestFullscreen; if (f) { var p = f.call(d); if (p && p.catch) p.catch(function () {}); } }
  }
  function applyMute() {
    $('icSoundOn').hidden = muted; $('icSoundOff').hidden = !muted;
    $('soundBtn').setAttribute('aria-label', muted ? 'Nyalakan suara' : 'Matikan suara');
    if (narrAudio) narrAudio.muted = muted;
    var vs = stage.querySelectorAll('video'); for (var i = 0; i < vs.length; i++) vs[i].muted = muted;
    if (muted && window.speechSynthesis) { try { window.speechSynthesis.cancel(); } catch (e) {} }
  }

  /* ---------- INISIALISASI ---------- */
  function init() {
    stage = $('stage'); pageImg = $('pageImg'); loading = $('loading'); skipBtn = $('skipBtn');
    openBtn = $('openBtn'); againBtn = $('againBtn'); holder = $('holder');

    fit();
    window.addEventListener('resize', fit);
    window.addEventListener('orientationchange', function () { setTimeout(fit, 250); });
    if (window.ResizeObserver) new ResizeObserver(fit).observe(holder);
    document.addEventListener('fullscreenchange', function () { setTimeout(fit, 150); });
    document.addEventListener('webkitfullscreenchange', function () { setTimeout(fit, 150); });

    var i, nav;
    nav = document.querySelectorAll('.js-next'); for (i = 0; i < nav.length; i++) nav[i].addEventListener('click', next);
    nav = document.querySelectorAll('.js-prev'); for (i = 0; i < nav.length; i++) nav[i].addEventListener('click', prev);
    openBtn.addEventListener('click', next);
    againBtn.addEventListener('click', closeBook);
    skipBtn.addEventListener('click', skip);
    $('listenBtn').addEventListener('click', function () {
      if (busy) return;
      if (muted) { muted = false; applyMute(); }
      startNarration();
    });
    $('soundBtn').addEventListener('click', function () {
      muted = !muted; applyMute();
      if (!muted && !busy && narrAudio && narrAudio.paused && !narrAudio.ended && narrAudio.src) { var p = narrAudio.play(); if (p && p.catch) p.catch(function () {}); }
    });
    if (!(document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen)) $('fsBtn').style.display = 'none';
    $('fsBtn').addEventListener('click', toggleFs);

    document.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowRight') { e.preventDefault(); next(); }
      else if (e.key === 'ArrowLeft') { e.preventDefault(); prev(); }
      else if (e.key === 'Escape' || e.key === ' ') { if (busy && e.key === 'Escape') skip(); }
    });

    // usapan layar
    var sx = 0, sy = 0, st = 0;
    stage.addEventListener('touchstart', function (e) { var t = e.changedTouches[0]; sx = t.clientX; sy = t.clientY; st = Date.now(); }, { passive: true });
    stage.addEventListener('touchend', function (e) {
      var t = e.changedTouches[0], dx = t.clientX - sx, dy = t.clientY - sy;
      if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(dy) * 1.3 && Date.now() - st < 900) { if (dx < 0) next(); else prev(); }
    }, { passive: true });
    pageImg.addEventListener('dragstart', function (e) { e.preventDefault(); });

    updateUI();
    openBtn.classList.remove('show');
    loadImage(1).then(function () {
      return setImage(1);
    }).then(function () { updateUI(); prefetchNeighbors(); });
    for (var n = 2; n <= TOTAL; n++) loadImage(n);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
