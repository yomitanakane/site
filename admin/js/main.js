/* main.js — 起動・タブ切り替え・GitHub トークンの設定 */
(function () {
  'use strict';
  const YQ = window.YQ, h = YQ.h;

  const TABS = [
    ['add', '作品を追加'],
    ['works', '作品を編集'],
    ['guideline', 'GUIDELINE'],
    ['contact', 'CONTACT']
  ];
  const inited = {};
  let current = null, tabBtns = {}, panels = {}, appEl, setupEl;

  /* ---------- GitHub トークンの設定フォーム ---------- */
  function tokenForm(onDone) {
    const input = h('input', { type: 'password', class: 'ad-input', placeholder: 'github_pat_… を貼り付け', autocomplete: 'off', spellcheck: false, 'aria-label': 'GitHub トークン' });
    const status = h('div', { class: 'ad-hint' });
    const save = h('button', {
      type: 'button', class: 'ad-btn primary',
      onclick: async () => {
        const t = input.value.trim();
        if (!t) { status.className = 'ad-hint warn'; status.textContent = 'トークンを貼り付けてください。'; return; }
        save.disabled = true; status.className = 'ad-hint'; status.textContent = '接続を確認しています…';
        const prev = YQ.gh.hasToken();
        YQ.gh.setToken(t);
        try {
          const r = await YQ.gh.checkAccess();
          if (!r.canPush) throw new Error(r.name + ' には接続できましたが、書き込み権限がありません。トークンの権限「Contents: Read and write」を確認してください。');
          status.className = 'ad-hint ok'; status.textContent = '接続できました（' + r.name + '）。';
          input.value = '';
          if (onDone) onDone();
        } catch (e) {
          if (!prev) YQ.gh.setToken('');
          status.className = 'ad-hint warn'; status.textContent = YQ.errMsg(e);
        }
        save.disabled = false;
      }
    }, '保存して接続');
    input.addEventListener('keydown', e => { if (e.key === 'Enter') save.click(); });

    return h('div', { class: 'ad-tokenform' },
      h('p', null, 'このツールは、GitHub のトークン（合言葉のようなもの）を使って、サイトのリポジトリへ直接書き込みます。最初の1回だけ、次の手順で作成してください。'),
      h('ol', { class: 'ad-steps-list' },
        h('li', null, h('a', { href: 'https://github.com/settings/personal-access-tokens/new', target: '_blank', rel: 'noopener' }, 'トークン作成ページ ↗'), ' を開く（GitHub にログインしている必要があります）'),
        h('li', null, 'Token name: ', h('b', null, 'サイト更新ツール'), '（なんでもOK）／ Expiration: お好みの期間（最長1年）'),
        h('li', null, 'Repository access: ', h('b', null, 'Only select repositories'), ' → ', h('b', null, YQ.REPO.owner + '/' + YQ.REPO.repo), ' を選ぶ'),
        h('li', null, 'Permissions → Repository permissions → ', h('b', null, 'Contents'), ' を ', h('b', null, 'Read and write'), ' にする'),
        h('li', null, '「Generate token」を押し、表示された ', h('code', null, 'github_pat_…'), ' をコピーして、下に貼り付ける')),
      h('div', { class: 'ad-tokenrow' }, input, save),
      status,
      h('p', { class: 'ad-hint' }, 'トークンはこのブラウザの中にだけ保存され、GitHub 以外へは送られません。共用のパソコンでは、使い終わったら「設定」から削除してください。'));
  }

  function showSetup() {
    appEl.hidden = true;
    setupEl.hidden = false;
    setupEl.replaceChildren(h('div', { class: 'ad-panel ad-setup-card' },
      h('h2', { class: 'ad-h2' }, 'はじめに: GitHub と接続します'),
      tokenForm(() => { setupEl.hidden = true; start(); })));
  }

  async function openSettings() {
    const body = h('div', null,
      h('p', null, '接続先: ', h('b', null, YQ.REPO.owner + '/' + YQ.REPO.repo), '（', YQ.REPO.branch, ' ブランチ）'),
      h('p', null, YQ.gh.hasToken() ? 'トークンは設定済みです。入れ替えるときは、新しいトークンを貼り付けてください。' : 'トークンが未設定です。'),
      tokenForm(() => { YQ.toast('トークンを更新しました', 'ok'); }));
    const res = await YQ.dialog({
      title: '設定', wide: false, body,
      buttons: [{ label: 'トークンを削除', kind: 'danger-ghost', value: 'logout' }, { label: '閉じる', kind: 'primary', value: 'close' }]
    });
    if (res === 'logout') {
      if (YQ.anyDirty() && !(await YQ.confirm('未公開の変更があります。トークンを削除すると、続きの公開ができなくなります。削除しますか？', { okLabel: '削除', danger: true }))) return;
      YQ.gh.setToken('');
      YQ.setDirty('works', false); YQ.setDirty('guideline', false); YQ.setDirty('contact', false);
      location.reload();
    }
  }

  /* ---------- タブ ---------- */
  function showTab(key) {
    if (!panels[key]) key = 'add';
    if (current === key) return;
    if (!inited[key]) { YQ.tabs[key].init(panels[key]); inited[key] = true; }
    TABS.forEach(t => {
      const on = t[0] === key;
      panels[t[0]].hidden = !on;
      tabBtns[t[0]].classList.toggle('is-on', on);
      tabBtns[t[0]].setAttribute('aria-selected', String(on));
    });
    current = key;
    try { history.replaceState(null, '', '#' + key); } catch (e) { /* file:// など */ }
    YQ.tabs[key].show();
    YQ.fitAll(panels[key]);
    window.scrollTo({ top: 0, behavior: 'instant' });
  }

  function start() {
    appEl.hidden = false;
    const key = (location.hash || '').replace('#', '');
    current = null;
    showTab(TABS.some(t => t[0] === key) ? key : 'add');
  }

  function boot() {
    const tabsEl = h('div', { class: 'ad-tabs', role: 'tablist' }, TABS.map(t => {
      const b = h('button', { type: 'button', class: 'ad-tab-btn', role: 'tab', 'aria-selected': 'false', onclick: () => showTab(t[0]) }, t[1]);
      tabBtns[t[0]] = b;
      return b;
    }));
    const top = h('div', { class: 'ad-top' },
      h('div', { class: 'ad-top-inner' },
        h('div', { class: 'ad-brand' }, h('img', { src: YQ.imgUrl('images/Icon.png'), alt: '', width: 28, height: 28, draggable: false }), h('span', null, 'サイト更新ツール')),
        tabsEl,
        h('span', { class: 'ad-grow' }),
        h('a', { class: 'ad-toplink', href: YQ.SITE, target: '_blank', rel: 'noopener' }, 'サイトを開く ', YQ.icon('external', 13)),
        h('button', { type: 'button', class: 'ad-toplink', onclick: openSettings }, YQ.icon('gear', 14), ' 設定')));
    const main = h('div', { class: 'ad-main' }, TABS.map(t => { panels[t[0]] = h('div', { class: 'ad-tabpanel', id: 'tab-' + t[0], role: 'tabpanel', hidden: true }); return panels[t[0]]; }));
    appEl = h('div', { class: 'ad-app', hidden: true }, top, main);
    setupEl = h('div', { class: 'ad-app ad-setup', hidden: true });
    document.body.append(appEl, setupEl);
    window.addEventListener('hashchange', () => { const k = location.hash.replace('#', ''); if (TABS.some(t => t[0] === k)) showTab(k); });
    if (YQ.gh.hasToken()) start(); else showSetup();
  }

  YQ.app = { boot, showTab, openSettings };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
