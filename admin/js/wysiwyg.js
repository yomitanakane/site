/* wysiwyg.js — GUIDELINE / CONTACT の「見たまま編集」用の小さな部品。
 * サイトと同じ CSS クラスの要素の中に入力欄を置き、文字の大きさ・余白をそのまま見ながら編集できるようにする。 */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h;
  const ui = (YQ.ui = {});

  /** obj[key] に直接つながった、サイトの文字と同じ見た目のテキスト欄（自動で高さが伸びる） */
  ui.ed = function (obj, key, o) {
    o = o || {};
    const ta = h('textarea', { class: 'ad-ed ad-auto ' + (o.cls || ''), rows: 1, placeholder: o.placeholder || '', spellcheck: false, lang: 'ja', 'aria-label': o.label || o.placeholder || '' });
    ta.value = obj[key] == null ? '' : obj[key];
    ta.addEventListener('input', () => { obj[key] = ta.value; YQ.autoGrow(ta); if (o.onInput) o.onInput(); });
    if (o.single) ta.addEventListener('keydown', e => { if (e.key === 'Enter') e.preventDefault(); });
    return ta;
  };

  /** 1行の小さな入力欄（URL・日付など） */
  ui.input = function (obj, key, o) {
    o = o || {};
    const el = h('input', { type: 'text', class: 'ad-mini-input ' + (o.cls || ''), placeholder: o.placeholder || '', spellcheck: false, 'aria-label': o.label || o.placeholder || '' });
    el.value = obj[key] == null ? '' : obj[key];
    el.addEventListener('input', () => { if (o.empty === 'delete' && !el.value) delete obj[key]; else obj[key] = el.value; if (o.onInput) o.onInput(); });
    if (o.normalize) el.addEventListener('blur', () => { if (el.value.trim()) { el.value = YQ.normalizeLink(el.value); el.dispatchEvent(new Event('input')); } });
    return el;
  };

  ui.handle = cls => h('span', { class: 'ad-handle ' + cls, title: 'ドラッグで並び替え', 'aria-label': '並び替え' }, YQ.icon('grip', 14));
  ui.del = (fn, title) => h('button', { type: 'button', class: 'ad-mini danger', title: title || '削除', 'aria-label': title || '削除', onclick: fn }, YQ.icon('trash', 14));
  ui.add = (label, fn) => h('button', { type: 'button', class: 'ad-add', onclick: fn }, YQ.icon('plus', 13), label);
  ui.move = (arr, from, to) => { const x = arr.splice(from, 1)[0]; arr.splice(to, 0, x); };
  ui.focusLater = el => requestAnimationFrame(() => { const t = el.querySelector('textarea, input'); if (t) t.focus({ preventScroll: false }); });

  /** 文章中の **太字** と改行だけを使えることを示すヒント */
  ui.formatHint = () => h('div', { class: 'ad-hint ad-formathint' }, '文章中の ', h('code', null, '**太字**'), ' は太字、Enter は改行になります。');

  /** 今日の日付 YYYY/MM/DD */
  ui.today = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return d.getFullYear() + '/' + p(d.getMonth() + 1) + '/' + p(d.getDate()); };

  /**
   * 「読み込み→編集→公開」の共通の流れ。
   * opt: { name, files: { key: {path,var} ... }, ... } ではなく、各タブが個別に使えるよう最小限のヘルパーだけ提供する。
   */
  ui.publishFiles = async function (o) {
    // o: { title, loaded: {key: {sha, header}}, texts: {key: text} (変更のあるものだけ), message }
    const keys = Object.keys(o.texts);
    const prog = YQ.progress(o.title);
    try {
      prog.step('最新の状態を確認しています');
      for (const k of keys) {
        const cur = await YQ.gh.getFileSha(YQ.PATHS[k]);
        if (cur !== o.loaded[k].sha) throw new YQ.gh.ConflictError([YQ.PATHS[k]]);
      }
      prog.step('GitHub に反映しています');
      const changes = keys.map(k => ({ path: YQ.PATHS[k], text: o.texts[k] }));
      const expect = {}; keys.forEach(k => { expect[YQ.PATHS[k]] = o.loaded[k].sha; });
      const commit = await YQ.gh.commit({ message: o.message, changes, expect });
      await prog.done(h('div', null,
        h('p', { class: 'ad-strong' }, '公開しました。'),
        h('p', null, 'サイトへの反映まで、1〜2分ほどかかることがあります。'),
        h('p', { class: 'ad-links' },
          h('a', { href: YQ.SITE, target: '_blank', rel: 'noopener' }, 'サイトを開く ↗'), ' ／ ',
          h('a', { href: commit.url, target: '_blank', rel: 'noopener' }, 'GitHub の変更内容 ↗'))));
      return true;
    } catch (e) {
      await prog.fail(h('div', null, h('p', { class: 'ad-strong' }, '公開できませんでした。'), h('p', null, YQ.errMsg(e)), h('p', { class: 'ad-hint' }, '編集中の内容はそのまま残っています。')));
      return false;
    }
  };
})();
