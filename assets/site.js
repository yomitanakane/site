/* フォルダとテキストファイルの動き。クリックは親でまとめて受けるので、描き直しても付け直しは不要 */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var editing = document.documentElement.classList.contains('editing');
  var hist = [], pos = -1, opened = 0;

  /* スマホ用の指定（sp.css）が効いているか。PCのウィンドウをせまくしただけの時は false */
  function narrow(w) { var l = $('#sp'); return innerWidth <= w && !!l && matchMedia(l.media || 'all').matches; }

  /* 画面の画素の細かさ。スマホは全体を拡大・縮小しているので、その倍率もかける */
  function dense() { return (window.devicePixelRatio || 1) * (window.SPS || 1); }

  function label(id) { var b = $('.qa [data-cat="' + id + '"] span'); return b ? b.textContent : ''; }

  /* ---------- 履歴 ----------
     フォルダ・記事を切り替えるたびに、ブラウザの履歴に1つ足す。マウスやスマホの「戻る」で、ひとつ前に見ていたものに戻る。
     編集画面では、ブラウザの履歴は使わない */
  function mark(how, s, hash) { if (!editing) try { history[how](s, '', hash); } catch (e) { /* 短い間に切り替えすぎた時。表示はそのまま変わる */ } }
  /* 履歴を戻った時にページの上下の位置を動かすか。フォルダどうしの行き来では動かさない */
  function hold(on) { if (!editing) try { history.scrollRestoration = on ? 'manual' : 'auto'; } catch (e) { } }
  /* 並んだものの1つだけを出す。それぞれのスクロールの位置は覚えておく */
  function only(list, on) {
    list.forEach(function (e) { if (!editing && !e.hidden && !on(e) && e.clientHeight) e._top = e.scrollTop; });
    list.forEach(function (e) { var was = e.hidden; e.hidden = !on(e); if (!editing && was && !e.hidden) e.scrollTop = e._top || 0; });
  }

  /* ---------- フォルダの切り替え（← → でも行き来できる） ---------- */
  function show(id) {
    if (!$('.pane[data-pane="' + id + '"]')) return;
    only($$('.pane'), function (p) { return p.dataset.pane === id; });
    $$('.qa [data-cat]').forEach(function (b) {
      if (b.dataset.cat === id) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    $$('.exp .cur').forEach(function (e) { e.textContent = label(id); });
    select(null);
    $('.nav-b').disabled = pos <= 0;
    $('.nav-f').disabled = pos >= hist.length - 1;
  }
  function go(id) {
    if (hist[pos] === id) return;
    hist = hist.slice(0, pos + 1); hist.push(id); pos++;
    hold(true); mark('pushState', { hist: hist, pos: pos }); hold(false);
    show(id);
  }
  function turn(d) {
    if (!hist[pos + d]) return;
    if (editing) show(hist[pos += d]); else { hold(true); history.go(d); }
  }
  function backFolder(s) {
    if (s && s.hist) { if (s.hist.length > hist.length || s.hist[s.pos] !== hist[s.pos]) hist = s.hist; pos = s.pos; }
    else { hist = hist.slice(0, pos + 1); hist.push(hist[pos]); pos++; }
    mark('replaceState', { hist: hist, pos: pos }); hold(false); show(hist[pos]);
    /* フォルダが画面の外にある時は、見える所まで動かす（ブラウザが位置を戻したあとで調べる） */
    requestAnimationFrame(function () { var x = $('.exp'), r = x.getBoundingClientRect(); if (r.bottom < 120 || r.top > innerHeight - 120) x.scrollIntoView({ block: 'center' }); });
  }

  /* ---------- ファイルの選択 ---------- */
  function select(a) {
    $$('.file.sel').forEach(function (f) { f.classList.remove('sel'); });
    if (a) a.classList.add('sel');
    var pane = $('.pane:not([hidden])');
    $('.cnt').textContent = pane ? pane.dataset.n : 0;
    var info = a ? [a.dataset.d, a.dataset.c].filter(Boolean).join('　') : '';
    $('.st-n').hidden = !!info;
    $('.st-s').hidden = !info;
    $('.st-s').textContent = info;
    var open = $('.open');
    open.hidden = !a || !a.getAttribute('href');
    if (!open.hidden) open.href = a.href;
  }

  function fromHome() {
    try { var u = new URL(document.referrer); return history.length > 1 && u.origin === location.origin && u.pathname.replace(/index\.html$/, '') === location.pathname.replace(/[^\/]*$/, ''); } catch (e) { return false; }
  }

  /* ---------- テキストファイル・記事の切り替え ----------
     doc：いま出しているもの / at：このページに来てから何番目の履歴か / top：最初の画面から来たか
     read：記事を選んで開いているか（スマホでは、選ぶまで一覧だけを出す） / up：一覧がいくつ前の履歴にあるか（0 は無い） */
  var name = document.title, doc = '', at = 0, top = false, url = '', read = false, up = 0;
  function page(id) {
    var a = $$('.txt').filter(function (t) { return t.dataset.page === id || t.dataset.id === id; })[0]; if (!a) return false;
    id = a.dataset.page;
    doc = id; only($$('.txt'), function (t) { return t.dataset.page === id; });
    $$('[data-doc]').forEach(function (b) {
      var on = b.dataset.doc === id;
      b.classList.toggle('on', on);
      if (on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current');
    });
    return true;
  }

  /* 一覧（false）と記事（true）の切り替え。見た目が変わるのはスマホだけ。それぞれのスクロールの位置は覚えておく */
  function view(on) {
    var a = $('.txt:not([hidden])'), l = $('.cl'), h = document.documentElement.classList;
    if (!editing) document.title = (on && a && a.dataset.title ? a.dataset.title + ' - ' : '') + name;
    if (!l || h.contains('read') === on) return;
    [l, a].forEach(function (e) { if (e && e.clientHeight) e._top = e.scrollTop; });
    h.toggle('read', on);
    [l, a].forEach(function (e) { if (e && e.clientHeight) e.scrollTop = e._top || 0; });
  }
  function next() { return read ? (up ? up + 1 : 0) : 1; }

  function note(how, hash) { mark(how, { doc: doc, at: at, top: top, read: read, up: up }, hash); url = location.href; }
  function hashId() { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; } }
  function backDoc(s) {
    if (s && s.doc) { at = s.at; top = s.top; read = !!s.read; up = s.up || 0; page(s.doc); view(read); url = location.href; return; }
    /* 本文の中のリンクなどで # が変わった時 */
    var moved = location.href !== url; if (moved) at++;
    if (page(hashId())) { if (moved) up = next(); read = true; } else if (!location.hash) { read = false; up = 0; }
    note('replaceState'); view(read);
  }

  document.addEventListener('click', function (e) {
    var t = e.target, el;
    if ((el = t.closest('.file'))) {
      /* キーボードの Enter・Ctrl クリックなどは、ふつうのリンクとして開く */
      if (!editing && (e.detail === 0 || e.ctrlKey || e.metaKey || e.shiftKey)) return;
      /* 1回目で選び、選んだものをもう一度押すと開く（間が空いていてもよい）。開くのはふつうのリンクの動きに任せる */
      var was = el.classList.contains('sel'), now = Date.now();
      if (!editing && was && el.getAttribute('href') && now - opened > 500) { opened = now; return; }
      e.preventDefault(); if (!was) select(el);
    } else if ((el = t.closest('.qa [data-cat]'))) go(el.dataset.cat);
    else if (t.closest('.nav-b')) turn(-1);
    else if (t.closest('.nav-f')) turn(1);
    else if ((el = t.closest('[data-doc]'))) {
      /* Ctrl クリックなどは、ふつうのリンクとして新しいタブで開く */
      if (!editing && el.href && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
      e.preventDefault(); var id = el.dataset.doc; if (editing) { page(id); view(true); return; }
      /* スマホの一覧から開く時は、いつも記事の先頭から */
      var fresh = !read && !!$('.cl') && !$('.ct').clientHeight;
      if (fresh) $$('.txt').forEach(function (a) { if (a.dataset.page === id) a._top = 0; });
      if (fresh || id !== doc) { up = next(); read = true; doc = id; at++; note('pushState', '#' + id); page(id); view(true); }
    }
    else if ((el = t.closest('.ls'))) {
      if (!editing && (e.ctrlKey || e.metaKey || e.shiftKey)) return;
      e.preventDefault(); if (editing) { view(false); return; }
      /* 一覧から来ていれば履歴を戻り、記事を直接開いた時は一覧を足す */
      if (up && up < 45) history.go(-up); else { read = false; up = 0; at++; note('pushState', location.pathname + location.search); }
      view(false);
    }
    else if (t.closest('[data-home]')) {
      /* 最初の画面から来ていれば、見ていた場所に戻る。直接開いた時は、ふつうに最初の画面へ */
      if (!editing && !e.ctrlKey && !e.metaKey && !e.shiftKey && top && at < 45) { e.preventDefault(); history.go(-1 - at); }
    }
    else if ((el = t.closest('.xb'))) shake(el.closest('.win,.exp,.cw'));
    else if (t.closest('.panes')) select(null);
  });

  /* ×印を押すと、枠のドット単位で左右に揺れる（上下の動きに足し合わせるので、位置は飛ばない） */
  function shake(w) {
    if (!w || !w.animate) return;
    var u = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--u')) || 3;
    var win = w.classList.contains('win');
    w.animate([0, -1, 1, -1, 1, 0].map(function (n) { var f = { easing: 'step-end' }; f[win ? 'marginLeft' : 'translate'] = n * u + (win ? 'px' : 'px 0px'); return f; }), { duration: 240, composite: 'add' });
  }

  /* ---------- 白い膜のノイズ：点の密度を少しずつ変えて、グラデーションに見せる ---------- */
  function rnd(x, y) { var n = Math.imul(x + 1, 374761393) + Math.imul(y + 1, 668265263) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
  function noise() {
    var c = $('.film canvas'); if (!c) return;
    var film = c.parentNode, g = Math.max(1, +(narrow(760) && c.dataset.mg || c.dataset.g) || 3), W = film.clientWidth, H = film.clientHeight;
    var fw = getComputedStyle(film).getPropertyValue('--fw').trim(), len = /px$/.test(fw) ? parseFloat(fw) : H, down = film.classList.contains('top');
    var w = Math.ceil(W / g), h = Math.ceil(Math.min(H, len) / g), key = [w, h, g, len, down].join();
    if (c._key === key || !w || !h) return;
    c._key = key; c.width = w; c.height = h; c.style.width = w * g + 'px'; c.style.height = h * g + 'px';
    var x = c.getContext('2d'), im = x.createImageData(w, h), p = new Uint32Array(im.data.buffer), n = len / g;
    for (var j = 0, i = 0; j < h; j++) { var t = (j + .5) / n; if (down) t = 1 - t; for (var k = 0; k < w; k++, i++) if (rnd(k, j) < t) p[i] = 0xffffffff; }
    x.putImageData(im, 0, 0);
  }
  addEventListener('resize', noise);

  /* 枠のドットを、画面の画素の整数倍にそろえる（にじみ防止） */
  function snap() {
    var de = document.documentElement, r = dense(), d = parseFloat(getComputedStyle(de).getPropertyValue('--dot')) || 3;
    if (narrow(760)) d = Math.max(1, d * .6);
    de.style.setProperty('--u', Math.max(1, Math.round(d * r)) / r + 'px');
    /* 小窓の×のドット（画素の整数倍なので、どの画面でも形が崩れない） */
    de.style.setProperty('--d2', (narrow(900) ? Math.ceil(1.4 * r) : Math.max(1, Math.round(2 * r))) / r + 'px');
  }
  addEventListener('resize', snap);

  /* ---------- いちばん奥の泡 ----------
     泡ひとつずつに力をかけて動かす。長さの単位はドット。
     浮力（体積＝半径の3乗）と、水の抵抗（断面積＝半径の2乗 × 速さの2乗）がつり合う速さまで加速する。
     横には、ゆっくり変わる水の流れと、うしろにできる渦の揺り返しがかかる。ぶつかると押し合い、形と大きさは変わらない。
     計算はなめらかに続け、絵は1秒に fps 回だけ、動かないドットのマス目に描き直す（マスが点いたり消えたりして動いて見える） */
  var B = { list: [], t: 0, last: 0, acc: 0 };
  function bubbleSize(c, p) {
    var r = dense(), d = Math.max(1, Math.round(p.dot * (narrow(760) ? .7 : 1) * r)) / r, de = document.documentElement;
    var w = Math.ceil(de.clientWidth / d), h = Math.ceil(innerHeight / d);
    if (c.width !== w || c.height !== h) { c.width = w; c.height = h; c.style.width = w * d + 'px'; c.style.height = h * d + 'px'; }
    B.w = w; B.h = h;
    B.n = Math.max(p.count ? 3 : 0, Math.round(p.count * de.clientWidth * innerHeight / 1296000)); B.n = Math.min(B.n, 400);
  }
  function born(p, any) {
    /* 小さい泡ほど多い */
    var lo = Math.min(p.min, p.max), hi = Math.max(p.min, p.max), r = lo + (hi - lo) * Math.pow(Math.random(), 1.8);
    return { r: r, x: Math.random() * B.w, y: any ? Math.random() * (B.h + r) : B.h + r * 2 + Math.random() * B.h * .35, vx: 0, vy: 0, a: Math.random() * 6.283, s: Math.random() < .5 ? -1 : 1 };
  }
  function step(p, dt) {
    var G = p.lift * 2.2, K = .02 + p.drag * .0045, L = B.list, i, j, b, c; B.t += dt;
    for (i = 0; i < L.length; i++) {
      b = L[i]; 
      var m = b.r * b.r * b.r, A = b.r * b.r, sw = p.sway / 100;
      var flow = sw * 9 * (Math.sin(b.y * .021 + B.t * .43) + .6 * Math.sin(b.y * .047 - B.t * .29 + b.x * .013));
      var rx = b.vx - flow, ry = b.vy, v = Math.sqrt(rx * rx + ry * ry);
      b.a += dt * Math.min(9, 1.2 + v * .55 / b.r);
      var fx = -K * 8 * A * v * rx + m * sw * v * 1.6 * Math.sin(b.a) * b.s, fy = -m * G - K * 8 * A * v * ry;
      /* 泡のまわりの水も一緒に動くぶんの重さ（付加質量） */
      var q = dt / (m * 1.5); b.vx += Math.max(-400, Math.min(400, fx * q / dt)) * dt; b.vy += Math.max(-400, Math.min(400, fy * q / dt)) * dt;
    }
    for (i = 0; i < L.length; i++) for (j = i + 1; j < L.length; j++) {
      b = L[i]; c = L[j]; var dx = c.x - b.x, dy = c.y - b.y, s = b.r + c.r + 1; if (Math.abs(dx) > s || Math.abs(dy) > s) continue;
      var d = Math.sqrt(dx * dx + dy * dy) || .01; if (d >= s) continue;
      var nx = dx / d, ny = dy / d, o = s - d, mb = b.r * b.r * b.r, mc = c.r * c.r * c.r, k = mc / (mb + mc);
      b.x -= nx * o * k * .5; b.y -= ny * o * k * .5; c.x += nx * o * (1 - k) * .5; c.y += ny * o * (1 - k) * .5;
      var rv = (c.vx - b.vx) * nx + (c.vy - b.vy) * ny; if (rv < 0) { b.vx += rv * nx * k * 1.4; b.vy += rv * ny * k * 1.4; c.vx -= rv * nx * (1 - k) * 1.4; c.vy -= rv * ny * (1 - k) * 1.4; }
    }
    for (i = L.length - 1; i >= 0; i--) {
      b = L[i]; b.x += b.vx * dt; b.y += b.vy * dt;
      if (b.x < -b.r * 2) b.x += B.w + b.r * 4; else if (b.x > B.w + b.r * 2) b.x -= B.w + b.r * 4;
      if (b.y < -b.r * 2) { if (L.length > B.n) L.splice(i, 1); else L[i] = born(p); }
    }
  }
  /* 泡ひとつを、マス目のどこを塗るかに直す。輪郭は「円の中で、外と隣り合うマス」。直径をマスの数で決め、
     左上の角をマス目に合わせるので、形はいつも同じで、位置だけが1マスずつ動く */
  function plot(px, b, p, col) {
    var W = B.w, H = B.h, n = Math.max(3, Math.round(b.r * 2)), r = n / 2, x0 = Math.round(b.x - r), y0 = Math.round(b.y - r), x1 = x0 + n, y1 = y0 + n, cx = x0 + r, cy = y0 + r, i, j;
    var on = function (i, j) { var u = (i + .5 - cx) / r, v = (j + .5 - cy) / r; return u * u + v * v < 1; };
    var put = function (i, j) { if (i >= 0 && j >= 0 && i < W && j < H) px[j * W + i] = col; };
    for (j = y0; j < y1; j++) for (i = x0; i < x1; i++)
      if (on(i, j) && !(on(i - 1, j) && on(i + 1, j) && on(i, j - 1) && on(i, j + 1))) put(i, j);
    /* 左上の光：1マスの点。大きい泡では小さな円 */
    if (r < 2.6) return;
    var hx = Math.floor(cx - r * .4), hy = Math.floor(cy - r * .4), q = r < 7 ? .5 : r * .15 + .15;
    if (q > 1.4 && q < 2.3) q = 1.4; /* この間は四角になるので、円に見える十字の形にとどめる */
    n = Math.ceil(q);
    for (j = -n; j <= n; j++) for (i = -n; i <= n; i++) if (i * i + j * j <= q * q) put(hx + i, hy + j);
  }
  function draw(c, p) {
    var x = c.getContext('2d'), im = x.createImageData(B.w, B.h), px = new Uint32Array(im.data.buffer), h = parseInt(p.color.slice(1), 16), col = (255 << 24 | (h & 255) << 16 | (h & 65280) | h >> 16) >>> 0;
    B.list.forEach(function (b) { plot(px, b, p, col); }); x.putImageData(im, 0, 0);
  }
  function bubbles(now) {
    requestAnimationFrame(bubbles);
    var c = $('.bub'); if (!c) { B.last = 0; return; }
    if (c._raw !== c.dataset.p) {
      c._raw = c.dataset.p; var p = c._p = JSON.parse(c._raw); c._drawn = ''; var old = c._k, k = [p.min, p.max].join(); c._k = k; bubbleSize(c, p); if (old !== k) B.list = [];
      c.style.opacity = p.alpha / 100;
    }
    p = c._p; if (!B.list.length && B.n) { while (B.list.length < B.n) B.list.push(born(p, true)); for (var i = 0; i < 90; i++) step(p, 1 / 60); }
    while (B.list.length < B.n) B.list.push(born(p));
    var calm = matchMedia('(prefers-reduced-motion:reduce)').matches; if (calm && c._drawn === c._raw + B.w) return;
    /* 1秒を60コマに区切って計算する（画面の速さが変わっても、動きは同じ） */
    if (!calm && B.last && c._drawn && now - B.last < 1000 / p.fps - 4) return;
    B.acc = calm ? 0 : Math.min(1, B.acc + (B.last ? (now - B.last) / 1000 : 0)); B.last = now;
    while (B.acc >= 1 / 60) { step(p, 1 / 60); B.acc -= 1 / 60; }
    draw(c, p);
    c._drawn = c._raw + B.w;
  }
  addEventListener('resize', function () { var c = $('.bub'); if (!c || !c._p) return; bubbleSize(c, c._p); draw(c, c._p); /* すぐ描き直す（前の絵が引き伸ばされて一瞬見えるのを防ぐ） */ });

  /* ---------- キャラクターの登場：背景と同じ色の影絵と交互に点滅し、だんだん絵の時間が長くなる ---------- */
  function blink() {
    var c = $('.chara'), im = c && $('img', c), v = c ? c.dataset.blink.split(',') : [], n = Math.max(1, Math.round(+v[1])), f = [];
    if (!im || !im.animate || !(+v[0] > 0) || matchMedia('(prefers-reduced-motion:reduce)').matches) return;
    for (var k = 0; k < n; k++) { f.push({ offset: k / n, filter: 'url(#sil)', easing: 'step-end' }); f.push({ offset: (k + 1 - (k + 1) / (n + 1)) / n, filter: 'none', easing: 'step-end' }); }
    f.push({ offset: 1, filter: 'none' }); im.animate(f, +v[0] * 1000);
  }
  /* キャラクターは、絵が読み込めてから点滅して出る */
  function boot() {
    var de = document.documentElement, im = $('.chara img'); if (!de.classList.contains('boot')) return;
    var go = function () { de.classList.remove('boot'); blink(); };
    if (im && im.decode) im.decode().then(go, go); else go();
  }

  /* ポップアップは、最下部ではデスクトップバーの上に乗る（バーのアイコンを隠さない） */
  function dock() {
    var bar = $('#bar'), pop = $('.popup'); if (!bar || !pop) return;
    var up = Math.max(0, Math.round(document.documentElement.clientHeight - bar.getBoundingClientRect().top));
    pop.style.transform = up && up < innerHeight ? 'translateY(-' + up + 'px)' : '';
  }
  addEventListener('scroll', dock, { passive: true }); addEventListener('resize', dock); addEventListener('load', dock);

  /* 前の .html の付いたURLで開いた時は、付かないURLに直す。書き出したファイルをこの PC で直接開いた時は、逆にリンクへ .html を付ける */
  function tidy() {
    if (location.protocol === 'file:') $$('a[href]').forEach(function (a) {
      var m = /^(\.\/|[\w-]+)(#.*)?$/.exec(a.getAttribute('href')); if (m) a.setAttribute('href', (m[1] === './' ? 'index' : m[1]) + '.html' + (m[2] || ''));
    });
    else if (/\.html$/.test(location.pathname)) try { history.replaceState(history.state, '', location.pathname.replace(/(\/index)?\.html$/, function (x, i) { return i ? '/' : ''; }) + location.hash); } catch (e) { }
  }

  function start() {
    if (!editing) tidy();
    var c = $('.qa [aria-current]');
    var s = editing ? null : history.state, d = $('.txt:not([hidden])');
    if (c) {
      hist = [c.dataset.cat]; pos = 0;
      /* ほかのページから戻ってきた時や、読み込み直した時は、開いていたフォルダを出す */
      if (s && s.hist && s.hist.every(function (id) { return $('.pane[data-pane="' + id + '"]'); })) { hist = s.hist; pos = s.pos; show(hist[pos]); }
      mark('replaceState', { hist: hist, pos: pos });
    }
    snap(); noise(); boot(); if ($('.page')) requestAnimationFrame(bubbles);
    if (d) {
      doc = d.dataset.page; if (s && s.doc) { at = s.at; top = s.top; up = s.up || 0; } else top = !editing && fromHome();
      var hit = location.hash && page(hashId()); if (!hit && s && s.doc && at) page(s.doc);
      read = editing || !!hit; view(read);
      /* 番号のURLで開いた時は、決めたURLに直す */
      if (!editing) note('replaceState', hit ? '#' + doc : undefined);
    }
  }
  if (!editing) addEventListener('popstate', function (e) { if (hist.length) backFolder(e.state); else if (doc) backDoc(e.state); });
  start();
  window.Site = {
    narrow: narrow, go: go, blink: blink, page: page, select: select,
    cat: function () { return hist[pos]; },
    /* 編集画面で描き直した後に、開いていたフォルダへ戻す */
    restore: function (cat, doc) {
      if (cat && $('.pane[data-pane="' + cat + '"]')) { hist = [cat]; pos = 0; show(cat); }
      if (doc) { page(doc); view(true); }
      dock(); snap(); noise();
    }
  };
})();
