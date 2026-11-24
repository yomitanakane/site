/* tab-works.js — 「作品を編集」タブ（一覧・編集・削除・ドラッグ並び替え・まとめて公開） */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h;
  YQ.tabs = YQ.tabs || {};

  const S = {
    items: [],       // 表示順。{ id, work, orig, newImage, previewUrl, removed }
    ids0: [],        // 読み込み時の並び
    sha: null, header: '',
    q: '', tag: ''
  };
  let grid, countEl, noteEl, bar, chips, loadingEl;

  const ytThumb = w => (w.ytId ? 'https://img.youtube.com/vi/' + w.ytId + '/mqdefault.jpg' : '');
  const srcOf = it => it.previewUrl || (it.work.img ? YQ.imgUrl(it.work.img) : ytThumb(it.work));
  const normalized = w => JSON.stringify(Serialize.cleanWork(w));

  function isEdited(it) { return !!it.newImage || normalized(it.work) !== normalized(it.orig); }
  function isReordered() { return !YQ.same(S.items.map(i => i.id), S.ids0); }
  function stats() {
    const removed = S.items.filter(i => i.removed).length;
    const edited = S.items.filter(i => !i.removed && isEdited(i)).length;
    return { removed, edited, reordered: isReordered() };
  }
  function update() {
    const s = stats();
    const parts = [];
    if (s.reordered) parts.push('並び替え');
    if (s.edited) parts.push('編集 ' + s.edited + '件');
    if (s.removed) parts.push('削除 ' + s.removed + '件');
    const dirty = parts.length > 0;
    bar.update(dirty, '未公開の変更: ' + parts.join('・'));
    YQ.setDirty('works', dirty);
    S.items.forEach(it => {
      const t = grid.querySelector('[data-id="' + it.id + '"]');
      if (t) { t.classList.toggle('is-edited', !it.removed && isEdited(it)); t.classList.toggle('is-removed', it.removed); }
    });
  }

  /* ---------- タイル ---------- */
  function tile(it) {
    const w = it.work, src = srcOf(it);
    const t = h('div', { class: 'ad-tile' + (it.removed ? ' is-removed' : ''), dataset: { id: it.id }, title: 'ドラッグで並び替え ／ クリックで編集' },
      h('div', { class: 'thumb-wrap' },
        src ? h('img', { class: 'ad-thumb-img', src, alt: '', loading: 'lazy', draggable: false, onerror: e => YQ.imgFallback(e.target) }) : h('div', { class: 'ad-thumb-empty' }, '画像なし'),
        h('div', { class: 'ad-tile-actions' },
          h('button', { type: 'button', class: 'ad-icon-btn', title: '編集', 'aria-label': '編集', onclick: e => { e.stopPropagation(); openEditor(it); } }, YQ.icon('edit')),
          it.removed
            ? h('button', { type: 'button', class: 'ad-icon-btn', title: '削除を取り消す', 'aria-label': '削除を取り消す', onclick: e => { e.stopPropagation(); it.removed = false; replaceTile(it); update(); } }, YQ.icon('undo'))
            : h('button', { type: 'button', class: 'ad-icon-btn danger', title: '削除', 'aria-label': '削除', onclick: e => { e.stopPropagation(); it.removed = true; replaceTile(it); update(); } }, YQ.icon('trash'))),
        h('span', { class: 'ad-tile-badge edited' }, '変更あり'),
        h('span', { class: 'ad-tile-badge removed' }, '削除予定')),
      h('div', { class: 'work-bottom' },
        h('span', { class: 'work-tag', 'data-tag': w.tag }, w.tag),
        h('span', { class: 'work-year' }, w.year)),
      h('div', { class: 'work-title' }, w.title));
    t.addEventListener('click', e => { if (!e.target.closest('button')) openEditor(it); });
    return t;
  }
  function replaceTile(it) {
    const old = grid.querySelector('[data-id="' + it.id + '"]');
    const n = tile(it);
    if (old) old.replaceWith(n); else grid.append(n);
    applyFilter();
  }
  function renderGrid() {
    grid.replaceChildren(...S.items.map(tile));
    applyFilter();
  }

  /* ---------- 検索・絞り込み ---------- */
  const filtering = () => !!(S.q || S.tag);
  function applyFilter() {
    const q = S.q.trim().toLowerCase();
    let shown = 0;
    S.items.forEach(it => {
      const w = it.work, t = grid.querySelector('[data-id="' + it.id + '"]');
      if (!t) return;
      const hay = [w.title, w.tag, w.year, w.detail && w.detail.detail, w.detail && w.detail.credit].join(' ').toLowerCase();
      const ok = (!q || hay.indexOf(q) >= 0) && (!S.tag || w.tag === S.tag);
      t.hidden = !ok;
      if (ok) shown++;
    });
    countEl.textContent = filtering() ? shown + ' / ' + S.items.length + ' 件' : S.items.length + ' 件';
    noteEl.hidden = !filtering();
    if (chips) chips.forEach(c => c.el.classList.toggle('is-on', c.tag === S.tag));
  }

  /* ---------- 編集ダイアログ ---------- */
  async function openEditor(it) {
    const w = it.work;
    const existingUrl = srcOf(it) || null;
    const prev = h('div', { class: 'ad-preview-card' });
    const form = YQ.WorkForm({ onChange: renderPrev });
    form.set(w, existingUrl, true);
    function renderPrev() {
      const v = form.get();
      prev.replaceChildren(YQ.workCard(Object.assign({}, v, { imageUrl: form.drop.getUrl() || existingUrl })));
    }
    renderPrev();
    const body = h('div', { class: 'ad-editor-dialog' },
      form.el,
      h('aside', { class: 'ad-add-side' }, h('div', { class: 'ad-label small' }, 'サイト上の見え方'), prev));
    const res = await YQ.dialog({
      title: '作品を編集', wide: true, body, focus: false,
      buttons: [
        { label: 'この作品を削除', kind: 'danger-ghost', value: 'delete' },
        { label: 'キャンセル', value: 'cancel' },
        { label: '更新する', kind: 'primary', value: 'ok', onClick: () => { const errs = form.validate(false); if (errs.length) { YQ.toast(errs[0], 'error'); return false; } } }
      ]
    });
    if (res === 'ok') {
      const v = form.get();
      w.title = v.title; w.tag = v.tag; w.year = v.year;
      if (v.link !== YQ.workLink(w)) YQ.applyLink(w, v.link); // リンクを触っていなければ元の書き方のまま
      if (v.detail || v.credit) w.detail = { detail: v.detail, credit: v.credit }; else delete w.detail;
      if (v.image) { it.newImage = { result: v.image, base: v.imageBase }; it.previewUrl = form.drop.getUrl(); }
      replaceTile(it); update();
    } else if (res === 'delete') {
      it.removed = true; replaceTile(it); update();
    }
  }

  /* ---------- 読み込み ---------- */
  async function load(force) {
    if (!force && YQ.isDirty('works') && !(await YQ.confirm('未公開の変更は破棄されます。最新の状態を読み込みますか？', { okLabel: '読み込む', danger: true }))) return;
    loadingEl.hidden = false; grid.hidden = true;
    try {
      const wf = await YQ.data.load('works');
      S.sha = wf.sha; S.header = wf.header; S.footer = wf.footer;
      S.items = wf.value.map(w => ({ id: YQ.uid(), work: YQ.clone(w), orig: YQ.clone(w), newImage: null, previewUrl: null, removed: false }));
      S.ids0 = S.items.map(i => i.id);
      renderGrid();
    } catch (e) {
      YQ.toast('読み込みに失敗しました: ' + YQ.errMsg(e), 'error');
    }
    loadingEl.hidden = true; grid.hidden = false;
    update();
  }

  /* ---------- 公開 ---------- */
  async function publish() {
    const s = stats();
    const lines = [];
    if (s.reordered) lines.push('・並び順を変更');
    if (s.edited) lines.push('・' + s.edited + '件を編集');
    if (s.removed) lines.push('・' + s.removed + '件を削除');
    const newImgs = S.items.filter(i => !i.removed && i.newImage).length;
    if (newImgs) lines.push('・画像を ' + newImgs + '枚 差し替え');
    if (!(await YQ.confirm('次の内容をサイトに公開します。\n' + lines.join('\n'), { okLabel: '公開する', title: '変更を公開' }))) return;

    bar.busy(true);
    const prog = YQ.progress('変更を公開しています');
    try {
      prog.step('最新の状態を確認しています');
      const cur = await YQ.data.load('works');
      if (cur.sha !== S.sha) throw new YQ.gh.ConflictError([YQ.PATHS.works]);
      const remoteNames = await YQ.data.imageNames();
      const taken = new Set(remoteNames);

      const changes = [], finalWorks = [], toDelete = new Set(), blobsByPath = new Map();
      for (const it of S.items) {
        const w = YQ.clone(it.work);
        if (it.removed) { if (it.orig.img) toDelete.add(it.orig.img); continue; }
        if (it.newImage) {
          const name = YQ.data.uniqueImageName(it.newImage.base, it.newImage.result.ext, taken);
          w.img = 'images/' + name;
          changes.push({ path: w.img, bytes: new Uint8Array(await it.newImage.result.blob.arrayBuffer()) });
          blobsByPath.set(w.img, it.previewUrl);
          if (it.orig.img && it.orig.img !== w.img) toDelete.add(it.orig.img);
        }
        finalWorks.push(w);
      }
      const used = new Set(finalWorks.map(w => w.img).filter(Boolean));
      toDelete.forEach(p => {
        if (!used.has(p) && /^images\//.test(p) && remoteNames.has(p.slice(7).toLowerCase())) changes.push({ path: p, remove: true });
      });
      changes.push({ path: YQ.PATHS.works, text: Serialize.worksFile(S.header, finalWorks, S.footer) });

      const only = (s.removed + s.edited === 1 && !s.reordered) ? S.items.find(i => i.removed || isEdited(i)) : null;
      const message = (!s.edited && !s.removed && s.reordered) ? '並び替え'
        : only ? (only.removed ? '削除: ' : '編集: ') + only.work.title
        : '作品を更新（編集' + s.edited + '件・削除' + s.removed + '件' + (s.reordered ? '・並び替え' : '') + '）';

      prog.step('GitHub に反映しています');
      const commit = await YQ.gh.commit({ message, changes, expect: { [YQ.PATHS.works]: S.sha } });

      // 公開後の状態を読み直す（新しい画像は反映待ちの間、手元のプレビューを使う）
      const wf = await YQ.data.load('works');
      S.sha = wf.sha; S.header = wf.header; S.footer = wf.footer;
      S.items = wf.value.map(w => ({ id: YQ.uid(), work: YQ.clone(w), orig: YQ.clone(w), newImage: null, previewUrl: (w.img && blobsByPath.get(w.img)) || null, removed: false }));
      S.ids0 = S.items.map(i => i.id);
      renderGrid(); update();
      await prog.done(h('div', null,
        h('p', { class: 'ad-strong' }, '公開しました。'),
        h('p', null, 'サイトへの反映まで、1〜2分ほどかかることがあります。'),
        h('p', { class: 'ad-links' },
          h('a', { href: YQ.SITE, target: '_blank', rel: 'noopener' }, 'サイトを開く ↗'), ' ／ ',
          h('a', { href: commit.url, target: '_blank', rel: 'noopener' }, 'GitHub の変更内容 ↗'))));
    } catch (e) {
      await prog.fail(h('div', null, h('p', { class: 'ad-strong' }, '公開できませんでした。'), h('p', null, YQ.errMsg(e)), h('p', { class: 'ad-hint' }, '編集中の内容はそのまま残っています。')));
    } finally {
      bar.busy(false); update();
    }
  }

  /* ---------- 初期化 ---------- */
  YQ.tabs.works = {
    loaded: false,
    init(root) {
      countEl = h('span', { class: 'ad-count' });
      const search = h('input', { type: 'search', class: 'ad-input ad-search', placeholder: 'タイトル・年・タグで検索', 'aria-label': '検索', oninput: e => { S.q = e.target.value; applyFilter(); } });
      chips = [{ tag: '', label: 'すべて' }].concat(YQ.TAGS.map(t => ({ tag: t, label: t }))).map(c => {
        const el = h('button', { type: 'button', class: 'ad-chip-btn' + (c.tag ? '' : ' is-on'), 'data-tag': c.tag, onclick: () => { S.tag = c.tag; applyFilter(); } }, c.label);
        return { tag: c.tag, el };
      });
      noteEl = h('div', { class: 'ad-note', hidden: true }, '検索・絞り込み中は並び替えできません。絞り込みを解除してください。');
      loadingEl = h('div', { class: 'ad-loading' }, h('div', { class: 'ad-spinner' }), '作品データを読み込んでいます…');
      grid = h('div', { class: 'ad-grid', hidden: true });
      bar = YQ.publishBar({ onPublish: publish, onDiscard: async () => { if (await YQ.confirm('編集中の内容をすべて破棄して、最新の状態に戻しますか？', { okLabel: '破棄する', danger: true })) await load(true); } });

      root.append(h('div', { class: 'ad-panel' },
        h('h2', { class: 'ad-h2' }, '作品を編集・並び替え'),
        h('p', { class: 'ad-lead' }, '作品をドラッグすると並び替えられます。クリックすると編集できます。変更は下の「変更を公開する」を押すまで公開されません。'),
        h('div', { class: 'ad-toolbar' },
          h('div', { class: 'ad-searchwrap' }, YQ.icon('search', 15), search),
          h('div', { class: 'ad-chips' }, chips.map(c => c.el)),
          h('span', { class: 'ad-grow' }), countEl,
          h('button', { type: 'button', class: 'ad-btn small', onclick: () => load() }, YQ.icon('refresh', 14), ' 最新を読み込む')),
        noteEl, loadingEl, grid),
        bar.el);

      YQ.makeSortable(grid, {
        item: '.ad-tile', disabled: filtering,
        onReorder(el, from, to) {
          const [it] = S.items.splice(from, 1);
          S.items.splice(to, 0, it);
          update();
        }
      });
    },
    show() { if (!this.loaded) { this.loaded = true; load(); } }
  };
})();
