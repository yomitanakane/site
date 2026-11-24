/* tab-contact.js — 「CONTACT」タブ（連絡先・プルダウン・プロフィール・URLs・Log を、サイトの見た目のまま編集） */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h, ui = YQ.ui;
  YQ.tabs = YQ.tabs || {};

  let C = null, URLS = null, LOG = null;       // 編集中のデータ
  let loaded = {};                              // { contact, urls, log } 読み込み時の { sha, header, value }
  let base = {};                                // 読み込み時の「保存用」JSON
  let page, bar, loadingEl, wrap;

  /* ---------- 保存用に整える ---------- */
  const rowClean = r => {
    const o = { label: (r.label || '').trim(), value: (r.value || '').trim() };
    if (r.link && r.link.trim()) o.link = r.link.trim();
    if (r.profileLine) o.profileLine = true;
    return o;
  };
  const clean = {
    contact: c => ({
      topRows: (c.topRows || []).map(rowClean).filter(r => r.label || r.value),
      discordNote: (c.discordNote || '').trim(),
      infoAccordion: (c.infoAccordion || []).map(a => ({ title: (a.title || '').trim(), body: (a.body || '').trim() })).filter(a => a.title || a.body),
      profileRows: (c.profileRows || []).map(rowClean).filter(r => r.label || r.value)
    }),
    urls: l => l.map(u => ({ label: (u.label || '').trim(), url: (u.url || '').trim() })).filter(u => u.label && u.url),
    log: l => l.map(x => ({ date: (x.date || '').trim(), text: (x.text || '').trim() })).filter(x => x.date || x.text)
  };
  const cur = () => ({ contact: C, urls: URLS, log: LOG });
  const sigOf = key => JSON.stringify(clean[key](cur()[key]));
  const changedKeys = () => ['contact', 'urls', 'log'].filter(k => sigOf(k) !== base[k]);
  function touch() {
    const ks = changedKeys();
    const names = { contact: '連絡先・プロフィール', urls: 'URLs', log: 'Log' };
    bar.update(ks.length > 0, '未公開の変更: ' + ks.map(k => names[k]).join('・'));
    YQ.setDirty('contact', ks.length > 0);
  }

  /* ---------- 行（ラベル + 内容） ---------- */
  function rowEl(arr, row) {
    const el = h('div', { class: 'contact-row ad-row' + (row.profileLine ? ' profile-line' : '') });
    const label = h('span', { class: 'contact-label' });
    if (!row.profileLine) label.append(ui.ed(row, 'label', { single: true, placeholder: '項目名', onInput: touch }));
    const value = h('span', { class: 'contact-value' }, ui.ed(row, 'value', { placeholder: row.profileLine ? '説明の文章' : '内容', onInput: touch }));
    if (!row.profileLine) {
      value.append(h('div', { class: 'ad-subfield' }, h('span', null, 'リンク先'),
        ui.input(row, 'link', { placeholder: 'https://… またはメールアドレス（任意。入れると内容がリンクになります）', label: 'リンク先', empty: 'delete', normalize: true, onInput: touch })));
    }
    el.append(ui.handle('ad-h-row'), label, value,
      ui.del(() => { arr.splice(arr.indexOf(row), 1); el.remove(); touch(); }, 'この行を削除'));
    return el;
  }
  function rowsEl(arr) {
    const box = h('div', { class: 'ad-rows' }, arr.map(r => rowEl(arr, r)));
    YQ.makeSortable(box, { item: '.ad-row', handle: '.ad-h-row', onReorder: (el, f, t) => { ui.move(arr, f, t); touch(); } });
    return box;
  }
  function addRow(arr, box, row) {
    arr.push(row);
    const el = rowEl(arr, row); box.append(el); YQ.fitAll(el); ui.focusLater(el); touch();
  }

  /* ---------- プルダウン ---------- */
  function accordion() {
    const list = h('div', { class: 'ad-accs' });
    const item = a => {
      const el = h('div', { class: 'contact-info-details ad-acc' },
        h('div', { class: 'contact-info-summary' }, ui.handle('ad-h-acc'), ui.ed(a, 'title', { single: true, cls: 'ad-acc-title', placeholder: 'ボタンの文字（例: ○○について）', onInput: touch }),
          ui.del(() => { C.infoAccordion.splice(C.infoAccordion.indexOf(a), 1); el.remove(); touch(); }, 'このプルダウンを削除')),
        h('div', { class: 'contact-info-body' }, ui.ed(a, 'body', { placeholder: '開いたときに表示される文章', onInput: touch })));
      return el;
    };
    C.infoAccordion.forEach(a => list.append(item(a)));
    YQ.makeSortable(list, { item: '.ad-acc', handle: '.ad-h-acc', onReorder: (el, f, t) => { ui.move(C.infoAccordion, f, t); touch(); } });
    return h('div', { class: 'contact-info-accordion' }, list,
      h('div', { class: 'ad-acc-add' }, ui.add('プルダウンを追加', () => {
        const a = { title: '', body: '' }; C.infoAccordion.push(a); const el = item(a); list.append(el); YQ.fitAll(el); ui.focusLater(el); touch();
      })));
  }

  /* ---------- URLs ---------- */
  function urlsSection() {
    const preview = h('div', { class: 'contact-urls-grid ad-urls-prev' });
    const paint = () => preview.replaceChildren(...URLS.filter(u => (u.label || '').trim()).map(u => h('span', { class: 'contact-url-btn' }, u.label)));
    const rows = h('div', { class: 'ad-urlrows' });
    const row = u => {
      const el = h('div', { class: 'ad-urlrow' }, ui.handle('ad-h-url'),
        ui.input(u, 'label', { placeholder: '表示名', label: '表示名', cls: 'ad-url-label', onInput: () => { paint(); touch(); } }),
        ui.input(u, 'url', { placeholder: 'https://…', label: 'URL', cls: 'ad-url-url', normalize: true, onInput: touch }),
        ui.del(() => { URLS.splice(URLS.indexOf(u), 1); el.remove(); paint(); touch(); }, 'このURLを削除'));
      return el;
    };
    URLS.forEach(u => rows.append(row(u)));
    YQ.makeSortable(rows, { item: '.ad-urlrow', handle: '.ad-h-url', onReorder: (el, f, t) => { ui.move(URLS, f, t); paint(); touch(); } });
    paint();
    return h('div', { class: 'contact-urls-details' },
      h('div', { class: 'contact-urls-summary' }, 'URLs'),
      preview,
      h('div', { class: 'ad-caption' }, '↑ サイトでの見え方（クリックしても開きません）。下の一覧で編集・並び替えします。'),
      rows,
      ui.add('URLを追加', () => { const u = { label: '', url: '' }; URLS.push(u); const el = row(u); rows.append(el); ui.focusLater(el); touch(); }));
  }

  /* ---------- Log ---------- */
  function logSection() {
    const list = h('div', { class: 'contact-log-list ad-loglist' });
    const row = x => {
      const el = h('div', { class: 'contact-log-row ad-logrow' }, ui.handle('ad-h-log'),
        h('span', { class: 'contact-log-date' }, ui.input(x, 'date', { placeholder: '2026/01/01', label: '日付', cls: 'ad-log-date', onInput: touch })),
        h('span', { class: 'contact-log-text' }, ui.ed(x, 'text', { placeholder: '更新内容', onInput: touch })),
        ui.del(() => { LOG.splice(LOG.indexOf(x), 1); el.remove(); touch(); }, 'この行を削除'));
      return el;
    };
    LOG.forEach(x => list.append(row(x)));
    YQ.makeSortable(list, { item: '.ad-logrow', handle: '.ad-h-log', onReorder: (el, f, t) => { ui.move(LOG, f, t); touch(); } });
    return h('div', { class: 'contact-urls-details' },
      h('div', { class: 'contact-urls-summary' }, 'Log'),
      ui.add('更新履歴を追加（先頭に今日の日付で）', () => {
        const x = { date: ui.today(), text: '' }; LOG.unshift(x); const el = row(x); list.prepend(el); YQ.fitAll(el); ui.focusLater(el.querySelector('.contact-log-text')); touch();
      }),
      list);
  }

  /* ---------- 全体 ---------- */
  function render() {
    const topBox = rowsEl(C.topRows);
    const profBox = rowsEl(C.profileRows);
    page.replaceChildren(
      h('h2', null, 'CONTACT'),
      h('div', { class: 'contact-box' },
        h('div', { class: 'contact-box-body' },
          topBox,
          h('div', { class: 'ad-add-inline' }, ui.add('連絡先を追加', () => addRow(C.topRows, topBox, { label: '', value: '' }))),
          h('div', { class: 'contact-note' }, ui.ed(C, 'discordNote', { placeholder: '連絡先の下に出す小さな注意書き（空なら非表示）', onInput: touch }))),
        accordion()),
      h('div', { class: 'contact-box' },
        h('div', { class: 'contact-box-body' },
          profBox,
          h('div', { class: 'ad-add-inline' },
            ui.add('項目を追加', () => addRow(C.profileRows, profBox, { label: '', value: '' })),
            ui.add('説明の行を追加', () => addRow(C.profileRows, profBox, { label: '', value: '', profileLine: true }))))),
      urlsSection(),
      logSection());
    YQ.fitAll(page);
  }

  /* ---------- 読み込み・公開 ---------- */
  async function load(force) {
    if (!force && YQ.isDirty('contact') && !(await YQ.confirm('未公開の変更は破棄されます。最新の状態を読み込みますか？', { okLabel: '読み込む', danger: true }))) return;
    loadingEl.hidden = false; wrap.hidden = true;
    try {
      const [c, u, l] = await Promise.all([YQ.data.load('contact'), YQ.data.load('urls'), YQ.data.load('log')]);
      loaded = { contact: c, urls: u, log: l };
      C = YQ.clone(c.value); URLS = YQ.clone(u.value); LOG = YQ.clone(l.value);
      C.topRows = C.topRows || []; C.infoAccordion = C.infoAccordion || []; C.profileRows = C.profileRows || [];
      base = { contact: sigOf('contact'), urls: sigOf('urls'), log: sigOf('log') };
      render();
    } catch (e) {
      YQ.toast('読み込みに失敗しました: ' + YQ.errMsg(e), 'error');
    }
    loadingEl.hidden = true; wrap.hidden = false;
    YQ.fitAll(page); // 表示してからでないと、テキスト欄の高さを測れない
    touch();
  }

  async function publish() {
    const ks = changedKeys();
    if (!ks.length) return;
    if (!(await YQ.confirm('CONTACT ページの変更をサイトに公開します。\n（空の項目は自動で取り除かれます）', { okLabel: '公開する', title: '変更を公開' }))) return;
    bar.busy(true);
    const texts = {};
    ks.forEach(k => { texts[k] = Serialize.constFile(YQ.VARS[k], loaded[k].header, clean[k](cur()[k]), loaded[k].footer); });
    const message = ks.length === 1 && ks[0] === 'urls' ? 'URLs更新' : ks.length === 1 && ks[0] === 'log' ? 'Log更新' : 'CONTACT更新';
    const ok = await ui.publishFiles({ title: 'CONTACT を公開しています', loaded, texts, message });
    if (ok) await load(true);
    bar.busy(false); touch();
  }

  YQ.tabs.contact = {
    loaded: false,
    init(root) {
      page = h('div', { class: 'static-page ad-wysiwyg' });
      wrap = h('div', { class: 'ad-preview-frame', hidden: true }, page);
      loadingEl = h('div', { class: 'ad-loading' }, h('div', { class: 'ad-spinner' }), 'CONTACT を読み込んでいます…');
      bar = YQ.publishBar({ onPublish: publish, onDiscard: async () => { if (await YQ.confirm('編集中の内容をすべて破棄して、最新の状態に戻しますか？', { okLabel: '破棄する', danger: true })) await load(true); } });
      root.append(h('div', { class: 'ad-panel' },
        h('h2', { class: 'ad-h2' }, 'CONTACT を編集'),
        h('p', { class: 'ad-lead' }, 'サイトと同じ見た目のまま、文字を直接書き換えられます。項目の左の ⠿ をドラッグすると並び替え、「＋」で項目を増やせます。'),
        ui.formatHint(),
        h('div', { class: 'ad-toolbar' }, h('span', { class: 'ad-grow' }),
          h('button', { type: 'button', class: 'ad-btn small', onclick: () => load() }, YQ.icon('refresh', 14), ' 最新を読み込む')),
        loadingEl, wrap), bar.el);
    },
    show() { if (!this.loaded) { this.loaded = true; load(); } else YQ.fitAll(page); }
  };
})();
