/* tab-guideline.js — 「GUIDELINE」タブ（サイトの見た目のまま、文字を直接編集。＋ボタンで項目を増やせる） */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h, ui = YQ.ui;
  YQ.tabs = YQ.tabs || {};

  // ボタンのアイコン（サイト側 content.js の CHIP_ICONS と同じ形）
  const CHIP_SVG = {
    x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.912-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
    discord: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/></svg>',
    link: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>'
  };
  const ICON_LABEL = { x: 'X', discord: 'Discord', link: 'リンク' };
  const KINDS = [['p', '通常の文'], ['lead', '大きな強調文'], ['small', '小さな注釈']];

  let data = null, loaded = null, base = '', page, bar, loadingEl, wrap;

  /* 空の項目を取り除いた「保存用」のデータ */
  function clean(d) {
    const sections = (d.sections || []).map(sec => {
      const blocks = (sec.blocks || []).map(b => {
        const o = YQ.clone(b);
        if (o.type === 'list') { o.items = (o.items || []).map(s => s.trim()).filter(Boolean); return o.items.length ? o : null; }
        if (o.type === 'chips') { o.items = (o.items || []).map(c => ({ icon: c.icon || 'link', label: (c.label || '').trim(), url: (c.url || '').trim() })).filter(c => c.label); return o.items.length ? o : null; }
        if (o.type === 'qa') { o.items = (o.items || []).map(c => ({ q: (c.q || '').trim(), a: (c.a || '').trim() })).filter(c => c.q || c.a); return o.items.length ? o : null; }
        o.text = (o.text || '').trim();
        if (o.url !== undefined) { o.url = o.url.trim(); if (!o.url) delete o.url; }
        return o.text ? o : null;
      }).filter(Boolean);
      return { heading: (sec.heading || '').trim(), box: !!sec.box, blocks };
    }).filter(s => s.heading || s.blocks.length);
    return { sections };
  }
  const sig = d => JSON.stringify(clean(d));
  function touch() {
    const dirty = sig(data) !== base;
    bar.update(dirty);
    YQ.setDirty('guideline', dirty);
  }

  /* ---------- ブロック ---------- */
  function textBlock(b) {
    const cls = 'gl-body' + (b.type === 'lead' ? ' gl-lead' : b.type === 'small' ? ' gl-small' + (b.url ? ' has-link' : '') : '');
    const p = h('p', { class: cls }, ui.ed(b, 'text', { placeholder: b.type === 'lead' ? '強調したい一文' : b.type === 'small' ? '小さな注釈' : '文章を入力', onInput: touch }));
    if (b.type !== 'small') return p;
    const url = ui.input(b, 'url', {
      placeholder: 'https://…（入れると、この注釈がリンクになります）', label: 'リンク先', empty: 'delete', normalize: true,
      onInput: () => { p.classList.toggle('has-link', !!b.url); touch(); }
    });
    return h('div', null, p, h('div', { class: 'ad-subfield' }, h('span', null, 'リンク先'), url));
  }

  function listBlock(b) {
    const rows = (b.items || []).map(t => ({ t }));
    const sync = () => { b.items = rows.map(r => r.t); touch(); };
    const ul = h('ul', { class: 'gl-forbidden ad-list' });
    const li = r => {
      const el = h('li', { class: 'ad-li' }, ui.handle('ad-h-li'), ui.ed(r, 't', { placeholder: '項目', onInput: sync }),
        ui.del(() => { rows.splice(rows.indexOf(r), 1); el.remove(); sync(); }, 'この項目を削除'));
      return el;
    };
    rows.forEach(r => ul.append(li(r)));
    YQ.makeSortable(ul, { item: '.ad-li', handle: '.ad-h-li', onReorder: (el, f, t) => { ui.move(rows, f, t); sync(); } });
    return h('div', null, ul, ui.add('項目を追加', () => {
      const r = { t: '' }; rows.push(r); const el = li(r); ul.append(el); YQ.fitAll(el); ui.focusLater(el); sync();
    }));
  }

  function chipsBlock(b) {
    b.items = b.items || [];
    const row = h('div', { class: 'gl-hashtag-row ad-chips' });
    const chip = c => {
      if (!c.icon) c.icon = 'link';
      const ic = h('span', { class: 'ad-chip-ic' });
      const paint = () => { ic.innerHTML = CHIP_SVG[c.icon] || ''; };
      paint();
      const sel = h('select', { class: 'ad-kind', title: 'アイコン', 'aria-label': 'アイコン', onchange: () => { c.icon = sel.value; paint(); touch(); } },
        Object.keys(ICON_LABEL).map(k => h('option', { value: k, selected: k === c.icon }, ICON_LABEL[k])));
      const el = h('div', { class: 'ad-chip' },
        ui.handle('ad-h-chip'),
        h('span', { class: 'gl-tag-chip' }, ic, ui.ed(c, 'label', { single: true, cls: 'ad-chip-label', placeholder: 'ボタンの文字', onInput: touch })),
        h('div', { class: 'ad-chip-meta' }, sel, ui.input(c, 'url', { placeholder: 'https://…（リンク先）', label: 'リンク先', normalize: true, onInput: touch })),
        ui.del(() => { b.items.splice(b.items.indexOf(c), 1); el.remove(); touch(); }, 'このボタンを削除'));
      return el;
    };
    b.items.forEach(c => row.append(chip(c)));
    YQ.makeSortable(row, { item: '.ad-chip', handle: '.ad-h-chip', onReorder: (el, f, t) => { ui.move(b.items, f, t); touch(); } });
    return h('div', null, row, ui.add('ボタンを追加', () => {
      const c = { icon: 'link', label: '', url: '' }; b.items.push(c); const el = chip(c); row.append(el); YQ.fitAll(el); ui.focusLater(el); touch();
    }));
  }

  function qaBlock(b) {
    b.items = b.items || [];
    const list = h('div', { class: 'qa-list ad-qa' });
    const item = it => {
      const el = h('div', { class: 'qa-item open ad-qa-item' },
        ui.handle('ad-h-qa'),
        h('div', { class: 'qa-question' }, h('span', { class: 'qa-q-label' }, 'Q'), ui.ed(it, 'q', { placeholder: '質問', onInput: touch })),
        h('div', { class: 'qa-answer' }, ui.ed(it, 'a', { placeholder: '答え', onInput: touch })),
        ui.del(() => { b.items.splice(b.items.indexOf(it), 1); el.remove(); touch(); }, 'この Q&A を削除'));
      return el;
    };
    b.items.forEach(it => list.append(item(it)));
    YQ.makeSortable(list, { item: '.ad-qa-item', handle: '.ad-h-qa', onReorder: (el, f, t) => { ui.move(b.items, f, t); touch(); } });
    return h('div', null, list, ui.add('Q&A を追加', () => {
      const it = { q: '', a: '' }; b.items.push(it); const el = item(it); list.append(el); YQ.fitAll(el); ui.focusLater(el); touch();
    }));
  }

  function blockEl(sec, b) {
    let content;
    if (b.type === 'list') content = listBlock(b);
    else if (b.type === 'chips') content = chipsBlock(b);
    else if (b.type === 'qa') content = qaBlock(b);
    else content = textBlock(b);
    const tools = h('div', { class: 'ad-block-tools' });
    const shell = h('div', { class: 'ad-block', dataset: { type: b.type } }, ui.handle('ad-h-block'), content, tools);
    if (b.type === 'p' || b.type === 'lead' || b.type === 'small') {
      const sel = h('select', {
        class: 'ad-kind', title: '文の種類', 'aria-label': '文の種類',
        onchange: () => { b.type = sel.value; const n = blockEl(sec, b); shell.replaceWith(n); YQ.fitAll(n); touch(); }
      }, KINDS.map(k => h('option', { value: k[0], selected: k[0] === b.type }, k[1])));
      tools.append(sel);
    }
    tools.append(ui.del(() => { sec.blocks.splice(sec.blocks.indexOf(b), 1); shell.remove(); touch(); }, 'このブロックを削除'));
    return shell;
  }

  /* ---------- セクション ---------- */
  const NEW_BLOCKS = [
    ['段落', () => ({ type: 'p', text: '' })],
    ['強調文', () => ({ type: 'lead', text: '' })],
    ['注釈', () => ({ type: 'small', text: '' })],
    ['箇条書き', () => ({ type: 'list', items: [''] })],
    ['ボタン', () => ({ type: 'chips', items: [{ icon: 'link', label: '', url: '' }] })],
    ['Q&A', () => ({ type: 'qa', items: [{ q: '', a: '' }] })]
  ];

  function sectionEl(sec) {
    sec.blocks = sec.blocks || [];
    const blocksEl = h('div', { class: 'ad-blocks' });
    sec.blocks.forEach(b => blocksEl.append(blockEl(sec, b)));
    YQ.makeSortable(blocksEl, { item: '.ad-block', handle: '.ad-h-block', onReorder: (el, f, t) => { ui.move(sec.blocks, f, t); touch(); } });

    const el = h('div', { class: 'gl-section ad-section' + (sec.box ? ' gl-box' : '') });
    const boxChk = h('input', { type: 'checkbox', checked: !!sec.box, onchange: () => { sec.box = boxChk.checked; el.classList.toggle('gl-box', sec.box); touch(); } });
    el.append(
      h('div', { class: 'ad-section-bar' },
        ui.handle('ad-h-section'), h('span', { class: 'ad-section-name' }, 'セクション'),
        h('label', { class: 'ad-check' }, boxChk, ' 枠で囲む'),
        h('span', { class: 'ad-grow' }),
        ui.del(async () => {
          if (!(await YQ.confirm('このセクション（見出しと中身すべて）を削除しますか？', { okLabel: '削除', danger: true }))) return;
          data.sections.splice(data.sections.indexOf(sec), 1); el.remove(); touch();
        }, 'このセクションを削除')),
      h('div', { class: 'gl-heading' }, ui.ed(sec, 'heading', { single: true, placeholder: '見出し', onInput: touch })),
      blocksEl,
      h('div', { class: 'ad-addbar' }, h('span', { class: 'ad-addbar-label' }, 'このセクションに追加:'),
        NEW_BLOCKS.map(nb => ui.add(nb[0], () => {
          const b = nb[1](); sec.blocks.push(b);
          const n = blockEl(sec, b); blocksEl.append(n); YQ.fitAll(n); ui.focusLater(n); touch();
        }))));
    return el;
  }

  function render() {
    const sectionsEl = h('div', { class: 'ad-sections' }, data.sections.map(sectionEl));
    YQ.makeSortable(sectionsEl, { item: '.ad-section', handle: '.ad-h-section', onReorder: (el, f, t) => { ui.move(data.sections, f, t); touch(); } });
    page.replaceChildren(
      h('h2', null, 'GUIDELINE'),
      sectionsEl,
      h('div', { class: 'ad-addsection' }, ui.add('セクションを追加', () => {
        data.sections.push({ heading: '新しいセクション', box: true, blocks: [{ type: 'p', text: '' }] });
        render(); touch();
        const last = page.querySelector('.ad-section:last-of-type');
        if (last) { last.scrollIntoView({ block: 'center', behavior: 'smooth' }); ui.focusLater(last.querySelector('.gl-heading')); }
      })));
    YQ.fitAll(page);
  }

  /* ---------- 読み込み・公開 ---------- */
  async function load(force) {
    if (!force && YQ.isDirty('guideline') && !(await YQ.confirm('未公開の変更は破棄されます。最新の状態を読み込みますか？', { okLabel: '読み込む', danger: true }))) return;
    loadingEl.hidden = false; wrap.hidden = true;
    try {
      loaded = await YQ.data.load('guideline');
      data = YQ.clone(loaded.value);
      base = sig(data);
      render();
    } catch (e) {
      YQ.toast('読み込みに失敗しました: ' + YQ.errMsg(e), 'error');
    }
    loadingEl.hidden = true; wrap.hidden = false;
    YQ.fitAll(page); // 表示してからでないと、テキスト欄の高さを測れない
    touch();
  }

  async function publish() {
    const c = clean(data);
    if (!c.sections.length) { YQ.toast('内容が空です。何か入力してください', 'error'); return; }
    if (!(await YQ.confirm('GUIDELINE ページの変更をサイトに公開します。\n（空の項目は自動で取り除かれます）', { okLabel: '公開する', title: '変更を公開' }))) return;
    bar.busy(true);
    const ok = await ui.publishFiles({
      title: 'GUIDELINE を公開しています', loaded: { guideline: loaded },
      texts: { guideline: Serialize.constFile(YQ.VARS.guideline, loaded.header, c, loaded.footer) }, message: 'GUIDELINE更新'
    });
    if (ok) await load(true);
    bar.busy(false); touch();
  }

  YQ.tabs.guideline = {
    loaded: false,
    init(root) {
      page = h('div', { class: 'static-page ad-wysiwyg' });
      wrap = h('div', { class: 'ad-preview-frame', hidden: true }, page);
      loadingEl = h('div', { class: 'ad-loading' }, h('div', { class: 'ad-spinner' }), 'GUIDELINE を読み込んでいます…');
      bar = YQ.publishBar({ onPublish: publish, onDiscard: async () => { if (await YQ.confirm('編集中の内容をすべて破棄して、最新の状態に戻しますか？', { okLabel: '破棄する', danger: true })) await load(true); } });
      root.append(h('div', { class: 'ad-panel' },
        h('h2', { class: 'ad-h2' }, 'GUIDELINE を編集'),
        h('p', { class: 'ad-lead' }, 'サイトと同じ見た目のまま、文字を直接書き換えられます。項目の左の ⠿ をドラッグすると並び替え、下の「＋」で項目を増やせます。'),
        ui.formatHint(),
        h('div', { class: 'ad-toolbar' }, h('span', { class: 'ad-grow' }),
          h('button', { type: 'button', class: 'ad-btn small', onclick: () => load() }, YQ.icon('refresh', 14), ' 最新を読み込む')),
        loadingEl, wrap), bar.el);
    },
    show() { if (!this.loaded) { this.loaded = true; load(); } else YQ.fitAll(page); }
  };
})();
