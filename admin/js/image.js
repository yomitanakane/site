/* image.js — 画像の最適化（縮小・WebP変換。機械的な処理のみ）とドラッグ&ドロップ欄 */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h;
  const SETTINGS_KEY = 'yq_img_settings';
  const DEFAULTS = { short: 600, quality: 80 };

  function loadSettings() {
    try {
      const s = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null');
      if (s && s.short > 0 && s.quality > 0) return Object.assign({}, DEFAULTS, s);
    } catch (e) { /* noop */ }
    return Object.assign({}, DEFAULTS);
  }
  function saveSettings(s) { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(s)); } catch (e) { /* noop */ } }

  async function decode(file) {
    if (window.createImageBitmap) {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch (e) { /* 次の方法へ */ }
      try { return await createImageBitmap(file); } catch (e) { /* 次の方法へ */ }
    }
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally { setTimeout(() => URL.revokeObjectURL(url), 5000); }
  }
  const srcSize = s => ({ w: s.naturalWidth || s.width, h: s.naturalHeight || s.height });
  function canvasOf(w, hh) { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; }
  function draw(src, w, hh) {
    const c = canvasOf(w, hh), g = c.getContext('2d');
    g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
    g.drawImage(src, 0, 0, w, hh);
    return c;
  }
  const toBlob = (c, type, q) => new Promise(res => c.toBlob(res, type, q));
  const EXT = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp', 'image/gif': 'gif' };

  /**
   * 画像を縮小して WebP に変換する（生成・加工はしない）。
   * 短辺 short px・長辺 long px を超える場合のみ縮小。大きすぎる場合は品質を段階的に下げる。
   */
  async function optimize(file, opt) {
    opt = Object.assign({ short: DEFAULTS.short, long: 1200, quality: DEFAULTS.quality, maxKB: 160 }, opt);
    const img = await decode(file);
    const o = srcSize(img);
    const s = Math.min(1, opt.short / Math.min(o.w, o.h), opt.long / Math.max(o.w, o.h));
    const tw = Math.max(1, Math.round(o.w * s)), th = Math.max(1, Math.round(o.h * s));

    // 大きく縮小するときは半分ずつ縮めて画質を保つ
    let cur = img, cw = o.w, ch = o.h;
    while (cw / 2 >= tw && ch / 2 >= th) {
      const nw = Math.ceil(cw / 2), nh = Math.ceil(ch / 2);
      cur = draw(cur, nw, nh); cw = nw; ch = nh;
    }
    let canvas = draw(cur, tw, th);
    if (img.close) img.close();

    let q = opt.quality / 100, mime = 'image/webp';
    let blob = await toBlob(canvas, mime, q);
    if (!blob || blob.type !== 'image/webp') { // WebP に非対応のブラウザ → JPEG（透過部分は白）
      const j = canvasOf(tw, th), g = j.getContext('2d');
      g.fillStyle = '#fff'; g.fillRect(0, 0, tw, th); g.drawImage(canvas, 0, 0);
      canvas = j; mime = 'image/jpeg';
      blob = await toBlob(canvas, mime, q);
    }
    for (let i = 0; i < 4 && blob.size > opt.maxKB * 1024 && q > 0.5; i++) { q -= 0.07; blob = await toBlob(canvas, mime, q); }

    // 縮小不要で、元のほうが軽い（またはGIF）ときは元のファイルをそのまま使う
    const keep = s === 1 && EXT[file.type] && (file.type === 'image/gif' || file.size <= blob.size);
    return {
      blob: keep ? file : blob,
      mime: keep ? file.type : mime,
      ext: keep ? EXT[file.type] : (mime === 'image/webp' ? 'webp' : 'jpg'),
      width: keep ? o.w : tw, height: keep ? o.h : th,
      origSize: file.size, origWidth: o.w, origHeight: o.h, original: keep,
      origName: file.name || ''
    };
  }

  /* ---------- ドラッグ&ドロップ欄 ---------- */
  // ウィンドウ外れにファイルを落としても、ブラウザがその画像を開いてしまわないように
  window.addEventListener('dragover', e => { if (e.dataTransfer && Array.prototype.indexOf.call(e.dataTransfer.types || [], 'Files') >= 0) e.preventDefault(); });
  window.addEventListener('drop', e => { if (e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length) e.preventDefault(); });

  /**
   * ImageDrop({ onChange(result|null) }) → { el, getResult(), setExisting(url), reset(), process(file) }
   * 画像を受け取ると最適化し、結果（blob など）を onChange で返す。
   */
  function ImageDrop(o) {
    o = o || {};
    const st = { result: null, file: null, busy: false, url: null, existing: null, token: 0 };
    const settings = loadSettings();

    const input = h('input', { type: 'file', accept: 'image/*', class: 'ad-hidden', onchange: e => { const f = e.target.files && e.target.files[0]; if (f) take(f); e.target.value = ''; } });
    const img = h('img', { alt: '', draggable: false, onerror: e => YQ.imgFallback(e.target) });
    const showSrc = url => { img.style.visibility = ''; delete img.dataset.fb; img.src = url; };
    const thumb = h('div', { class: 'ad-drop-thumb' }, img);
    const info = h('div', { class: 'ad-drop-info' });
    const empty = h('div', { class: 'ad-drop-empty' },
      h('div', { class: 'ad-drop-icon', 'aria-hidden': 'true' }, '＋'),
      h('div', { class: 'ad-drop-text' }, 'ここに画像をドラッグ＆ドロップ'),
      h('div', { class: 'ad-drop-sub' }, 'クリックして選択 ／ Ctrl+V で貼り付け'));
    const filled = h('div', { class: 'ad-drop-filled' }, thumb, info);
    const zone = h('div', {
      class: 'ad-drop', tabindex: '0', role: 'button', 'aria-label': '画像を選択',
      onclick: e => { if (!e.target.closest('button')) input.click(); },
      onkeydown: e => { if ((e.key === 'Enter' || e.key === ' ') && e.target === zone) { e.preventDefault(); input.click(); } },
      ondragenter: e => { e.preventDefault(); zone.classList.add('is-over'); },
      ondragover: e => { e.preventDefault(); zone.classList.add('is-over'); },
      ondragleave: e => { if (!zone.contains(e.relatedTarget)) zone.classList.remove('is-over'); },
      ondrop: e => {
        e.preventDefault(); zone.classList.remove('is-over');
        const f = e.dataTransfer && Array.from(e.dataTransfer.files).find(x => /^image\//.test(x.type));
        if (f) take(f); else YQ.toast('画像ファイルをドロップしてください', 'error');
      }
    }, empty, filled);

    // 設定（折りたたみ）
    const shortIn = h('input', { type: 'number', min: 100, max: 4000, step: 50, value: settings.short, class: 'ad-num' });
    const qualIn = h('input', { type: 'number', min: 30, max: 100, step: 5, value: settings.quality, class: 'ad-num' });
    const onSet = () => {
      settings.short = Math.min(4000, Math.max(100, Number(shortIn.value) || DEFAULTS.short));
      settings.quality = Math.min(100, Math.max(30, Number(qualIn.value) || DEFAULTS.quality));
      saveSettings(settings);
      if (st.file) take(st.file);
    };
    shortIn.addEventListener('change', onSet); qualIn.addEventListener('change', onSet);
    const details = h('details', { class: 'ad-drop-settings' },
      h('summary', null, '最適化の設定'),
      h('div', { class: 'ad-drop-settings-body' },
        h('label', null, '短辺の最大 ', shortIn, ' px'),
        h('label', null, '品質 ', qualIn, ' %'),
        h('span', { class: 'ad-hint' }, '縮小とWebP変換のみ行います（画像の生成・加工はしません）')));

    const el = h('div', { class: 'ad-dropwrap' }, zone, details, input);

    function revoke() { if (st.url) { URL.revokeObjectURL(st.url); st.url = null; } }
    function render() {
      zone.classList.toggle('has-image', !!(st.result || st.existing || st.busy));
      info.textContent = '';
      if (st.busy) {
        info.append(h('div', { class: 'ad-drop-line' }, '最適化しています…'));
        return;
      }
      if (st.result) {
        const r = st.result, pct = Math.round((1 - r.blob.size / r.origSize) * 100);
        showSrc(st.url);
        info.append(
          h('div', { class: 'ad-drop-line strong' }, r.original ? '元の画像をそのまま使用します' : '最適化しました'),
          h('div', { class: 'ad-drop-line' }, '元: ' + YQ.fmtBytes(r.origSize) + '（' + r.origWidth + '×' + r.origHeight + '）'),
          h('div', { class: 'ad-drop-line' }, '→ ' + YQ.fmtBytes(r.blob.size) + '（' + r.width + '×' + r.height + '、' + r.ext.toUpperCase() + (pct > 0 ? '、' + pct + '% 削減' : '') + '）'),
          h('div', { class: 'ad-drop-btns' },
            h('button', { type: 'button', class: 'ad-btn small', onclick: e => { e.stopPropagation(); input.click(); } }, '別の画像に変更'),
            h('button', { type: 'button', class: 'ad-btn small', onclick: e => { e.stopPropagation(); reset(); } }, st.existing ? '現在の画像に戻す' : '取り消し')));
      } else if (st.existing) {
        showSrc(st.existing);
        info.append(
          h('div', { class: 'ad-drop-line strong' }, '現在の画像'),
          h('div', { class: 'ad-drop-line' }, '差し替えるには、新しい画像をここへドロップ（または クリックして選択）してください。'));
      }
    }

    async function take(file) {
      if (!/^image\//.test(file.type)) { YQ.toast('画像ファイルを選んでください', 'error'); return; }
      const my = ++st.token;
      st.busy = true; st.file = file; render();
      try {
        const r = await optimize(file, { short: settings.short, quality: settings.quality });
        if (my !== st.token) return;
        revoke();
        st.result = r; st.url = URL.createObjectURL(r.blob);
      } catch (e) {
        if (my !== st.token) return;
        st.file = null; st.result = null;
        YQ.toast('画像を読み込めませんでした（PNG / JPEG / WebP / GIF に対応）', 'error');
      }
      st.busy = false; render();
      if (o.onChange) o.onChange(st.result);
    }
    function reset() {
      st.token++; st.busy = false; st.file = null; st.result = null; revoke(); render();
      if (o.onChange) o.onChange(null);
    }

    // Ctrl+V で貼り付け（この欄が表示されているときだけ）
    document.addEventListener('paste', e => {
      if (!el.isConnected || !el.offsetParent) return;
      const f = e.clipboardData && Array.from(e.clipboardData.files).find(x => /^image\//.test(x.type));
      if (f) { e.preventDefault(); take(f); }
    });

    render();
    return {
      el,
      getResult: () => st.result,
      getUrl: () => st.url,
      process: take,
      reset,
      setExisting(url) { st.existing = url || null; render(); },
      setBusyless() { render(); }
    };
  }

  YQ.image = { optimize, ImageDrop };
})();
