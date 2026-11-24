/* workform.js — 作品の入力フォーム（「追加」タブと「編集」ダイアログで共用）と、サイトと同じ見た目のカードプレビュー */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h;

  /** サイト上のカードと同じ見た目のプレビュー。v: {title, tag, year, link, detail, credit, imageUrl} */
  YQ.workCard = function (v) {
    const yid = v.link ? YQ.youtubeId(v.link) : null;
    const src = v.imageUrl || (yid ? 'https://img.youtube.com/vi/' + yid + '/mqdefault.jpg' : '');
    const card = h('div', { class: 'ad-card' },
      h('div', { class: 'thumb-wrap' }, src ? h('img', { class: 'ad-thumb-img', src, alt: '', loading: 'lazy', draggable: false, onerror: e => YQ.imgFallback(e.target) }) : h('div', { class: 'ad-thumb-empty' }, '画像なし')),
      h('div', { class: 'work-bottom' },
        h('span', { class: 'work-tag', 'data-tag': v.tag || '' }, v.tag || 'タグ未選択'),
        h('span', { class: 'work-year' }, v.year || '')),
      h('div', { class: 'work-title' }, v.title || 'タイトル'));
    if (v.detail || v.credit) {
      const box = h('div', { class: 'card-detail-box ad-card-detail' });
      if (v.detail) box.append(h('div', { class: 'cdl' }, 'DETAIL'), h('div', { class: 'cdt' }, v.detail));
      if (v.credit) box.append(h('div', { class: 'cdl' }, 'CREDIT'), h('div', { class: 'cdt' }, v.credit));
      card.append(box);
    }
    return card;
  };

  function field(label, control, extra, cls) {
    return h('div', { class: 'ad-field ' + (cls || '') }, h('label', { class: 'ad-label' }, label), control, extra);
  }

  /**
   * WorkForm({ onChange }) → { el, get(), set(work, imageUrl), clear(), validate(), drop }
   */
  YQ.WorkForm = function (o) {
    o = o || {};
    let tag = '', baseTouched = false, muted = false;
    const change = () => { updateHint(); if (!muted && o.onChange) o.onChange(); };

    const title = h('input', { type: 'text', class: 'ad-input', placeholder: '例: ○○ / 重音テト', maxlength: 200, oninput: change });

    const segBtns = YQ.TAGS.map(t => h('button', {
      type: 'button', class: 'ad-seg-btn', 'data-tag': t, 'aria-pressed': 'false',
      onclick: () => { tag = t; paintTags(); change(); }
    }, t));
    const tagWrap = h('div', { class: 'ad-seg', role: 'group', 'aria-label': 'タグ' }, segBtns);
    function paintTags() { segBtns.forEach(b => { const on = b.dataset.tag === tag; b.classList.toggle('is-on', on); b.setAttribute('aria-pressed', String(on)); }); }

    const year = h('input', { type: 'number', class: 'ad-input ad-year', min: 1990, max: 2100, step: 1, oninput: change });
    const link = h('input', {
      type: 'text', class: 'ad-input', inputMode: 'url', placeholder: 'https://…', spellcheck: false,
      oninput: change, onblur: () => { if (link.value.trim()) link.value = YQ.normalizeLink(link.value); change(); }
    });
    const linkHint = h('div', { class: 'ad-hint' });
    function updateHint() {
      const v = link.value.trim();
      linkHint.className = 'ad-hint';
      if (!v) { linkHint.textContent = 'リンクを入れると、カードをクリックしたときに開きます。'; return; }
      const n = YQ.normalizeLink(v), yid = YQ.youtubeId(n);
      if (yid) { linkHint.textContent = 'YouTube の動画リンクです（動画ID: ' + yid + '）。画像を入れない場合は YouTube のサムネイルが使われます。'; linkHint.classList.add('ok'); }
      else if (YQ.isHttpUrl(n)) linkHint.textContent = n;
      else { linkHint.textContent = 'リンクの形式が正しくありません（http:// または https:// で始まる、空白のないURLを入力してください）。'; linkHint.classList.add('warn'); }
    }

    // 画像
    const base = h('input', { type: 'text', class: 'ad-input ad-base', maxlength: 48, spellcheck: false, oninput: () => { baseTouched = true; } });
    const ext = h('span', { class: 'ad-ext' }, '.webp');
    const fileRow = h('div', { class: 'ad-filerow ad-hidden' }, h('span', { class: 'ad-label small' }, 'ファイル名'), base, ext);
    const drop = YQ.image.ImageDrop({
      onChange(r) {
        fileRow.classList.toggle('ad-hidden', !r);
        if (r) { if (!baseTouched || !base.value) { base.value = YQ.slug(r.origName); baseTouched = false; } ext.textContent = '.' + r.ext; }
        change();
      }
    });

    const detail = h('input', { type: 'text', class: 'ad-input', placeholder: '例: テトライブ2026の上映動画', oninput: change });
    const credit = h('input', { type: 'text', class: 'ad-input', placeholder: '例: 映像編集：○○ / 編曲：○○', oninput: change });

    const el = h('div', { class: 'ad-workform' },
      field('タイトル', title, null, 'is-title'),
      field('タグ', tagWrap, null, 'is-tag'),
      h('div', { class: 'ad-row2' }, field('年', year, null, 'is-year'), field('リンク', link, linkHint, 'is-link')),
      field('画像', h('div', null, drop.el, fileRow), null, 'is-image'),
      h('div', { class: 'ad-row2' }, field('詳細（任意）', detail, null, 'is-detail'), field('クレジット（任意）', credit, null, 'is-credit')));

    function bad(node, on) { const f = node.closest('.ad-field'); if (f) f.classList.toggle('is-invalid', on); return on; }
    [title, year, link, base].forEach(n => n.addEventListener('input', () => bad(n, false)));
    tagWrap.addEventListener('click', () => bad(tagWrap, false));

    const api = {
      el, drop,
      get() {
        return {
          title: title.value.trim(), tag, year: String(year.value).trim(), link: YQ.normalizeLink(link.value),
          detail: detail.value.trim(), credit: credit.value.trim(),
          image: drop.getResult(), imageBase: YQ.slug(base.value)
        };
      },
      /** 既存の作品を読み込む（imageUrl: 現在の画像のURL） */
      set(w, imageUrl, silent) {
        muted = true;
        title.value = w.title || ''; tag = w.tag || ''; year.value = w.year || '';
        link.value = YQ.workLink(w);
        detail.value = (w.detail && w.detail.detail) || ''; credit.value = (w.detail && w.detail.credit) || '';
        baseTouched = false; base.value = '';
        drop.reset(); drop.setExisting(imageUrl || null);
        paintTags(); updateHint();
        [title, year, link, tagWrap].forEach(n => bad(n, false));
        const f = el.querySelector('.is-image'); if (f) f.classList.remove('is-invalid');
        muted = false;
        if (!silent && o.onChange) o.onChange();
      },
      /** 入力を空に戻す（年は今年） */
      clear(silent) {
        api.set({ year: String(new Date().getFullYear()) }, null, silent);
      },
      /** 入力チェック。問題のある項目を赤くして、メッセージの配列を返す。 */
      validate(requireImage) {
        const errs = [];
        const v = api.get();
        if (bad(title, !v.title)) errs.push('タイトルを入力してください');
        if (bad(tagWrap, !v.tag)) errs.push('タグを選んでください');
        if (bad(year, !/^\d{4}$/.test(v.year))) errs.push('年は4桁の数字で入力してください');
        const linkBad = !!v.link && !YQ.isHttpUrl(v.link);
        if (bad(link, linkBad)) errs.push('リンクの形式が正しくありません（http:// または https:// で始まる、空白のないURL）');
        if (v.image && bad(base, !v.imageBase)) errs.push('画像のファイル名を入力してください');
        if (requireImage && !v.image && !(v.link && YQ.youtubeId(v.link))) {
          const f = el.querySelector('.is-image'); if (f) f.classList.add('is-invalid');
          errs.push('画像を追加してください（YouTube の動画リンクの場合は省略できます）');
        }
        return errs;
      }
    };
    drop.el.addEventListener('click', () => { const f = el.querySelector('.is-image'); if (f) f.classList.remove('is-invalid'); });
    api.clear(true);
    return api;
  };
})();
