/* core.js — 共通ユーティリティ（DOM生成・ダイアログ・トースト・テキスト欄の自動伸縮など） */
(function () {
  'use strict';
  const YQ = (window.YQ = window.YQ || {});

  YQ.REPO = { owner: 'yomitanakane', repo: 'site', branch: 'main' };
  YQ.SITE = 'https://yomitanakane.com/';
  YQ.TAGS = ['楽曲', '映像', 'サイト', '出演', 'イラスト', 'その他'];

  YQ.$ = (sel, root) => (root || document).querySelector(sel);
  YQ.$$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));

  /* ---------- DOM ビルダー ---------- */
  function h(tag, attrs) {
    const el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(k => {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
        else if (k === 'dataset') Object.assign(el.dataset, v);
        else if (k.slice(0, 2) === 'on' && typeof v === 'function') el.addEventListener(k.slice(2), v);
        else if (k === 'for') el.htmlFor = v;
        else if (k in el && k !== 'list') el[k] = v;
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    for (let i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) { c.forEach(x => append(el, x)); return; }
    el.append(c.nodeType ? c : document.createTextNode(String(c)));
  }
  YQ.h = h;

  /* ---------- 小物 ---------- */
  YQ.uid = (() => { let n = 0; return () => 'u' + (++n) + Math.random().toString(36).slice(2, 6); })();
  YQ.clone = v => JSON.parse(JSON.stringify(v));
  YQ.same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  YQ.fmtBytes = n => (n >= 1048576 ? (n / 1048576).toFixed(2) + ' MB' : Math.max(1, Math.round(n / 1024)) + ' KB');
  YQ.sleep = ms => new Promise(r => setTimeout(r, ms));

  /** ファイル名用: 英数字・_・- だけにする */
  YQ.slug = name => {
    const base = String(name || '').replace(/\.[^.]+$/, '').normalize('NFKD').replace(/[^A-Za-z0-9_-]+/g, '_').replace(/^_+|_+$/g, '').replace(/_{2,}/g, '_');
    return (base || 'img_' + new Date().toISOString().slice(0, 10).replace(/-/g, '') + '_' + Math.random().toString(36).slice(2, 6)).slice(0, 48);
  };

  /** 作品画像のURL（公開サイト上の画像。file:// で開いたときは公開URLを使う） */
  YQ.imgUrl = path => (location.protocol === 'file:' ? YQ.SITE + path : '../' + path);

  /** YouTube の「通常の動画リンク」なら動画IDを返す（再生リスト・時刻指定つきは null） */
  YQ.youtubeId = u => {
    let url;
    try { url = new URL(String(u).trim()); } catch (e) { return null; }
    const host = url.hostname.replace(/^(www|m)\./, '');
    let id = null;
    if (host === 'youtu.be') id = url.pathname.slice(1).split('/')[0];
    else if (host === 'youtube.com' && url.pathname === '/watch') id = url.searchParams.get('v');
    if (!id || !/^[\w-]{11}$/.test(id)) return null;
    if (url.searchParams.has('list') || url.searchParams.has('t') || url.searchParams.has('start')) return null;
    return id;
  };
  /** 入力されたリンクを整える（スキームなしなら https:// を補う） */
  YQ.normalizeLink = s => {
    s = String(s || '').trim();
    if (!s) return '';
    if (/^(https?:|mailto:)/i.test(s)) return s;
    if (/^[\w.-]+@[\w.-]+\.[a-z]{2,}$/i.test(s)) return 'mailto:' + s;
    if (/^[a-z][a-z0-9+.-]*:/i.test(s)) return s;
    return 'https://' + s;
  };
  /** 画像の読み込み失敗時: まず GitHub 上の画像を直接読み（公開直後でサイトに未反映のとき）、それでもだめなら非表示にする */
  YQ.imgFallback = img => {
    const m = /(images\/[^/?#]+)$/.exec(img.getAttribute('src') || '');
    if (!img.dataset.fb && m && !/^(blob:|https:\/\/raw\.githubusercontent\.com)/.test(img.src)) {
      img.dataset.fb = '1';
      img.src = 'https://raw.githubusercontent.com/' + YQ.REPO.owner + '/' + YQ.REPO.repo + '/' + YQ.REPO.branch + '/' + m[1];
    } else img.style.visibility = 'hidden';
  };
  /** http(s) の正しいURLか（空白を含むものや host のないものは不可） */
  YQ.isHttpUrl = s => {
    if (!s || /\s/.test(s)) return false;
    try { const u = new URL(s); return /^https?:$/.test(u.protocol) && (/\./.test(u.hostname) || u.hostname === 'localhost'); } catch (e) { return false; }
  };
  /** 作品データから「リンク」文字列を取り出す */
  YQ.workLink = w => (w.ytId ? 'https://www.youtube.com/watch?v=' + w.ytId : w.url || '');
  /** 作品データにリンクを反映（YouTube の通常リンクは ytId、それ以外は url） */
  YQ.applyLink = (w, link) => {
    delete w.ytId; delete w.url;
    link = YQ.normalizeLink(link);
    if (!link) return;
    const id = YQ.youtubeId(link);
    if (id) w.ytId = id; else w.url = link;
  };

  /** エラーを利用者向けの文章にする */
  YQ.errMsg = e => {
    if (e && e.name === 'ConflictError') {
      return '他の場所でファイルが更新されていたため、上書きを避けて中止しました。「最新を読み込む」で最新の状態にしてから、もう一度操作してください。（' + (e.paths || []).join(', ') + '）';
    }
    return (e && e.message) || String(e);
  };

  /* ---------- アイコン（線画SVG） ---------- */
  const ICONS = {
    edit: '<path d="M4 20h4L18.5 9.5l-4-4L4 16v4z"/><path d="M13 7l4 4"/>',
    trash: '<path d="M4 7h16"/><path d="M9 7V4h6v3"/><path d="M6 7l1 13h10l1-13"/><path d="M10 11v6M14 11v6"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    grip: '<circle cx="9" cy="6" r="1.5"/><circle cx="15" cy="6" r="1.5"/><circle cx="9" cy="12" r="1.5"/><circle cx="15" cy="12" r="1.5"/><circle cx="9" cy="18" r="1.5"/><circle cx="15" cy="18" r="1.5"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    close: '<path d="M6 6l12 12M18 6L6 18"/>',
    external: '<path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    refresh: '<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>',
    search: '<circle cx="11" cy="11" r="6"/><path d="M20 20l-4-4"/>',
    gear: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>'
  };
  YQ.icon = (name, size) => {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('width', size || 16); s.setAttribute('height', size || 16);
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('fill', name === 'grip' ? 'currentColor' : 'none');
    s.setAttribute('stroke', name === 'grip' ? 'none' : 'currentColor');
    s.setAttribute('stroke-width', '2'); s.setAttribute('stroke-linecap', 'round'); s.setAttribute('stroke-linejoin', 'round');
    s.innerHTML = ICONS[name] || '';
    return s;
  };

  /* ---------- テキスト欄の自動伸縮 ---------- */
  YQ.autoGrow = ta => {
    if (!ta.offsetParent && !ta.getClientRects().length) return; // 非表示のときは計測できない
    ta.style.height = 'auto';
    ta.style.height = (ta.scrollHeight + (ta.offsetHeight - ta.clientHeight)) + 'px';
  };
  YQ.fitAll = root => YQ.$$('textarea.ad-auto', root).forEach(YQ.autoGrow);
  // ウィンドウ幅が変わると折り返し位置も変わるので、高さを取り直す
  let fitTimer;
  window.addEventListener('resize', () => { clearTimeout(fitTimer); fitTimer = setTimeout(() => YQ.fitAll(document), 120); });

  /* ---------- トースト ---------- */
  let toastBox;
  YQ.toast = (msg, kind, ms) => {
    if (!toastBox) { toastBox = h('div', { class: 'ad-toasts', 'aria-live': 'polite' }); document.body.append(toastBox); }
    const t = h('div', { class: 'ad-toast ' + (kind || 'info') }, msg);
    toastBox.append(t);
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 300); }, ms || (kind === 'error' ? 6000 : 3200));
  };

  /* ---------- ダイアログ ---------- */
  /**
   * YQ.dialog({ title, body, buttons:[{label, value, kind, onClick}], wide })
   * onClick は false を返すと閉じない。Promise<value> を返す（Esc / 背景クリックは undefined）。
   */
  YQ.dialog = function (opt) {
    return new Promise(resolve => {
      const overlay = h('div', { class: 'ad-overlay' });
      const box = h('div', { class: 'ad-dialog' + (opt.wide ? ' is-wide' : ''), role: 'dialog', 'aria-modal': 'true' });
      let closed = false;
      const close = v => {
        if (closed) return; closed = true;
        document.removeEventListener('keydown', onKey, true);
        overlay.remove();
        if (!document.querySelector('.ad-overlay')) document.documentElement.classList.remove('ad-noscroll');
        resolve(v);
      };
      const onKey = e => { if (e.key === 'Escape' && opt.dismissible !== false) { e.stopPropagation(); close(undefined); } };
      document.addEventListener('keydown', onKey, true);
      if (opt.dismissible !== false) overlay.addEventListener('pointerdown', e => { if (e.target === overlay) close(undefined); });

      if (opt.title) box.append(h('div', { class: 'ad-dialog-title' }, opt.title));
      box.append(h('div', { class: 'ad-dialog-body' }, typeof opt.body === 'string' ? h('p', null, opt.body) : opt.body));
      const foot = h('div', { class: 'ad-dialog-foot' });
      (opt.buttons || []).forEach(b => {
        foot.append(h('button', {
          type: 'button', class: 'ad-btn ' + (b.kind || ''),
          onclick: async () => {
            if (b.onClick) { const r = await b.onClick(close); if (r === false) return; }
            close(b.value);
          }
        }, b.label));
      });
      if (opt.buttons && opt.buttons.length) box.append(foot);
      overlay.append(box);
      document.body.append(overlay);
      document.documentElement.classList.add('ad-noscroll');
      YQ.fitAll(box);
      if (opt.onOpen) opt.onOpen(box, close);
      const first = box.querySelector('[autofocus], input, textarea') || foot.querySelector('.primary');
      if (first && opt.focus !== false) first.focus({ preventScroll: true });
    });
  };
  YQ.alert = (msg, title) => YQ.dialog({ title: title || 'お知らせ', body: msg, buttons: [{ label: 'OK', kind: 'primary', value: true }] });
  YQ.confirm = (msg, o) => {
    o = o || {};
    return YQ.dialog({
      title: o.title || '確認', body: msg,
      buttons: [{ label: o.cancelLabel || 'キャンセル', value: false }, { label: o.okLabel || 'OK', kind: o.danger ? 'danger' : 'primary', value: true }]
    }).then(v => v === true);
  };

  /** 進行状況つきの操作中オーバーレイ */
  YQ.progress = function (title) {
    const list = h('ul', { class: 'ad-steps' });
    const result = h('div', { class: 'ad-progress-result' });
    const body = h('div', null, h('div', { class: 'ad-spinner', 'aria-hidden': 'true' }), list, result);
    const spin = body.firstChild;
    const overlay = h('div', { class: 'ad-overlay' }, h('div', { class: 'ad-dialog' },
      h('div', { class: 'ad-dialog-title' }, title), h('div', { class: 'ad-dialog-body' }, body)));
    document.body.append(overlay);
    document.documentElement.classList.add('ad-noscroll');
    const foot = h('div', { class: 'ad-dialog-foot' });
    let li;
    const finish = (node, ok) => {
      if (li) li.classList.add('done');
      spin.remove();
      result.className = 'ad-progress-result ' + (ok ? 'ok' : 'ng');
      result.append(node);
      const dlg = overlay.firstChild;
      return new Promise(resolve => {
        foot.append(h('button', { type: 'button', class: 'ad-btn primary', onclick: () => { overlay.remove(); if (!document.querySelector('.ad-overlay')) document.documentElement.classList.remove('ad-noscroll'); resolve(); } }, '閉じる'));
        dlg.append(foot);
        foot.firstChild.focus();
      });
    };
    return {
      step(text) { if (li) li.classList.add('done'); li = h('li', null, text); list.append(li); },
      done(node) { return finish(typeof node === 'string' ? h('p', null, node) : node, true); },
      fail(node) { return finish(typeof node === 'string' ? h('p', null, node) : node, false); },
      close() { overlay.remove(); if (!document.querySelector('.ad-overlay')) document.documentElement.classList.remove('ad-noscroll'); }
    };
  };

  /* ---------- 未保存の変更 ---------- */
  const dirty = new Set();
  YQ.setDirty = (name, on) => { if (on) dirty.add(name); else dirty.delete(name); };
  YQ.anyDirty = () => dirty.size > 0;
  YQ.isDirty = name => dirty.has(name);
  window.addEventListener('beforeunload', e => { if (dirty.size) { e.preventDefault(); e.returnValue = ''; } });

  /* ---------- 公開バー（編集タブ共通の下部バー） ---------- */
  YQ.publishBar = function (o) {
    const status = h('span', { class: 'ad-pub-status' }, '変更はありません');
    const discard = h('button', { type: 'button', class: 'ad-btn', disabled: true, onclick: o.onDiscard }, '変更を破棄');
    const pub = h('button', { type: 'button', class: 'ad-btn primary', disabled: true, onclick: o.onPublish }, '変更を公開する');
    const el = h('div', { class: 'ad-pubbar' }, status, h('span', { class: 'ad-grow' }), discard, pub);
    return {
      el,
      update(isDirty, summary) {
        status.textContent = isDirty ? (summary || '未公開の変更があります') : '変更はありません';
        status.classList.toggle('is-dirty', !!isDirty);
        discard.disabled = !isDirty; pub.disabled = !isDirty;
      },
      busy(on) { pub.disabled = on || pub.disabled; if (!on) return; discard.disabled = true; }
    };
  };
})();
