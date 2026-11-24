/* tab-add.js — 「作品を追加」タブ */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h;
  YQ.tabs = YQ.tabs || {};

  class Cancelled extends Error {}

  YQ.tabs.add = {
    init(root) {
      const previewBox = h('div', { class: 'ad-preview-card' });
      const form = YQ.WorkForm({ onChange: renderPreview });
      const submitBtn = h('button', { type: 'button', class: 'ad-btn primary big', onclick: submit }, '登録して公開する');
      const resetBtn = h('button', { type: 'button', class: 'ad-btn', onclick: () => { form.clear(); } }, '入力をリセット');

      function renderPreview() {
        const v = form.get();
        previewBox.replaceChildren(YQ.workCard(Object.assign({}, v, { imageUrl: form.drop.getUrl() })));
      }

      root.append(
        h('div', { class: 'ad-panel' },
          h('h2', { class: 'ad-h2' }, '作品を追加'),
          h('p', { class: 'ad-lead' }, '入力して「登録して公開する」を押すと、GitHub に直接反映されます（サイトには1〜2分ほどで反映）。'),
          h('div', { class: 'ad-add-grid' },
            h('div', { class: 'ad-add-main' }, form.el,
              h('div', { class: 'ad-actions' }, resetBtn, h('span', { class: 'ad-grow' }), submitBtn)),
            h('aside', { class: 'ad-add-side' },
              h('div', { class: 'ad-label small' }, 'サイト上の見え方'),
              previewBox,
              h('p', { class: 'ad-hint' }, '作品一覧では、同じ年の先頭に追加されます。位置は「作品を編集」タブでドラッグして変えられます。')))));
      renderPreview();

      async function submit() {
        const errs = form.validate(true);
        if (errs.length) {
          YQ.toast(errs[0], 'error');
          const bad = root.querySelector('.is-invalid');
          if (bad) bad.scrollIntoView({ block: 'center', behavior: 'smooth' });
          return;
        }
        const v = form.get();
        submitBtn.disabled = true;
        const prog = YQ.progress('作品を登録しています');
        try {
          let commit = null;
          for (let attempt = 0; attempt < 3 && !commit; attempt++) {
            prog.step(attempt ? '他の更新と重なったため、最新の状態から やり直しています' : '最新の作品データを取得しています');
            const [wf, taken] = await Promise.all([YQ.data.load('works'), v.image ? YQ.data.imageNames() : Promise.resolve(new Set())]);

            if (attempt === 0) { // 同じリンク・タイトルの確認
              const dup = wf.value.find(w => (v.link && YQ.workLink(w) === v.link) || w.title === v.title);
              if (dup && !(await YQ.confirm('すでに似た作品があります。\n「' + dup.title + '」（' + dup.year + '）\nそれでも追加しますか？', { okLabel: '追加する' }))) throw new Cancelled();
            }

            const work = { title: v.title, tag: v.tag, year: v.year };
            YQ.applyLink(work, v.link);
            const changes = [];
            if (v.image) {
              const name = YQ.data.uniqueImageName(v.imageBase, v.image.ext, taken);
              work.img = 'images/' + name;
              changes.push({ path: work.img, bytes: new Uint8Array(await v.image.blob.arrayBuffer()) });
            }
            if (v.detail || v.credit) work.detail = { detail: v.detail, credit: v.credit };
            YQ.data.insertWork(wf.value, work);
            changes.push({ path: YQ.PATHS.works, text: Serialize.worksFile(wf.header, wf.value, wf.footer) });

            prog.step('GitHub に反映しています');
            try {
              commit = await YQ.gh.commit({ message: '登録: ' + v.title, changes, expect: { [YQ.PATHS.works]: wf.sha } });
            } catch (e) {
              if (!(e instanceof YQ.gh.ConflictError) || attempt === 2) throw e;
            }
          }
          form.clear();
          await prog.done(h('div', null,
            h('p', { class: 'ad-strong' }, '「' + v.title + '」を公開しました。'),
            h('p', null, 'サイトへの反映まで、1〜2分ほどかかることがあります。'),
            h('p', { class: 'ad-links' },
              h('a', { href: YQ.SITE, target: '_blank', rel: 'noopener' }, 'サイトを開く ↗'), ' ／ ',
              h('a', { href: commit.url, target: '_blank', rel: 'noopener' }, 'GitHub の変更内容 ↗'))));
        } catch (e) {
          if (e instanceof Cancelled) prog.close();
          else await prog.fail(h('div', null, h('p', { class: 'ad-strong' }, '公開できませんでした。'), h('p', null, YQ.errMsg(e)), h('p', { class: 'ad-hint' }, '入力内容はそのまま残っています。')));
        } finally {
          submitBtn.disabled = false;
        }
      }
    },
    show() { /* noop */ }
  };
})();
