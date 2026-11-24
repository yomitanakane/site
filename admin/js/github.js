/* github.js — GitHub API クライアントと「まとめて1コミット」処理。
 * サイトのリポジトリ（yomitanakane/site の main）へ直接反映する。 */
(function () {
  'use strict';
  const YQ = window.YQ;
  const R = YQ.REPO;
  const TOKEN_KEY = 'yq_admin_token';

  class GHError extends Error {
    constructor(msg, status, data) { super(msg); this.name = 'GHError'; this.status = status; this.data = data; }
  }
  /** 取得した時点から、別の場所でファイルが更新されていた */
  class ConflictError extends Error {
    constructor(paths) { super('別の場所で更新されています: ' + paths.join(', ')); this.name = 'ConflictError'; this.paths = paths; }
  }

  let token = '';
  try { token = localStorage.getItem(TOKEN_KEY) || ''; } catch (e) { /* ストレージ不可 */ }

  /** テスト用: localhost で開いているときだけ API の向き先を差し替えられる（本番でトークンが他所へ送られないように） */
  function apiBase() {
    try {
      if (['localhost', '127.0.0.1'].indexOf(location.hostname) >= 0) {
        const o = localStorage.getItem('yq_api_base');
        if (o) return o.replace(/\/$/, '');
      }
    } catch (e) { /* noop */ }
    return 'https://api.github.com';
  }
  const repoPath = p => '/repos/' + R.owner + '/' + R.repo + p;
  const encPath = p => p.split('/').map(encodeURIComponent).join('/');

  async function req(method, path, body) {
    const headers = { Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body) headers['Content-Type'] = 'application/json';
    let res;
    try {
      res = await fetch(apiBase() + path, { method, headers, body: body ? JSON.stringify(body) : undefined, cache: 'no-store' });
    } catch (e) {
      throw new GHError('GitHub に接続できません。ネットワークを確認してください。', 0);
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch (e) { /* JSON 以外 */ }
    if (!res.ok) {
      let msg = (data && data.message) || res.statusText || 'エラー';
      if (res.status === 401) msg = 'トークンが無効か、期限が切れています。右上の「設定」から入れ直してください。';
      else if (res.status === 403 && /rate limit/i.test(msg)) msg = 'GitHub のアクセス回数制限に達しました。しばらく待ってからやり直してください。';
      else if (res.status === 403 || res.status === 404) msg += '（トークンの権限が「Contents: Read and write」で、リポジトリ ' + R.owner + '/' + R.repo + ' を選んでいるか確認してください）';
      throw new GHError(msg, res.status, data);
    }
    return data;
  }

  function fromBase64(b64) {
    const bin = atob(String(b64).replace(/\s/g, ''));
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }
  function toBase64(bytes) {
    let s = '';
    for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }

  YQ.gh = {
    GHError, ConflictError,
    hasToken: () => !!token,
    setToken(t) {
      token = String(t || '').trim();
      try { if (token) localStorage.setItem(TOKEN_KEY, token); else localStorage.removeItem(TOKEN_KEY); } catch (e) { /* noop */ }
    },
    apiBase,

    /** 接続とトークン権限の確認 */
    async checkAccess() {
      const repo = await req('GET', repoPath(''));
      return { name: repo.full_name, canPush: !!(repo.permissions && repo.permissions.push), branch: R.branch };
    },

    async getHead() {
      const ref = await req('GET', repoPath('/git/ref/heads/' + R.branch));
      const commit = await req('GET', repoPath('/git/commits/' + ref.object.sha));
      return { commitSha: commit.sha, treeSha: commit.tree.sha };
    },

    /** ファイルを取得（テキストとして）。sha は Git の blob sha。 */
    async getFile(path, ref) {
      const q = '?ref=' + encodeURIComponent(ref || R.branch);
      const f = await req('GET', repoPath('/contents/' + encPath(path) + q));
      if (Array.isArray(f) || f.type !== 'file') throw new GHError(path + ' はファイルではありません', 400);
      let b64 = f.content;
      if (f.encoding !== 'base64' || !b64) b64 = (await req('GET', repoPath('/git/blobs/' + f.sha))).content;
      return { path, sha: f.sha, size: f.size, text: new TextDecoder('utf-8').decode(fromBase64(b64)) };
    },
    async getFileSha(path, ref) {
      const f = await req('GET', repoPath('/contents/' + encPath(path) + '?ref=' + encodeURIComponent(ref || R.branch)));
      return f.sha;
    },
    /** ディレクトリ内のファイル名一覧 */
    async listDir(path) {
      const l = await req('GET', repoPath('/contents/' + encPath(path) + '?ref=' + encodeURIComponent(R.branch)));
      return Array.isArray(l) ? l.map(x => ({ name: x.name, type: x.type, size: x.size })) : [];
    },

    /**
     * 複数ファイルを1つのコミットで反映する。
     * changes: [{path, text} | {path, bytes} | {path, remove:true}]
     * expect : { path: 取得時のblob sha } — 反映直前にその sha と違えば ConflictError（上書き事故の防止）
     * 他の人の push と行き違った場合は、最新の先頭に載せ替えて自動で再試行する。
     */
    async commit(o) {
      // 1) ファイルの実体（blob）を先に作る
      const entries = [];
      for (const c of o.changes) {
        if (c.remove) { entries.push({ path: c.path, mode: '100644', type: 'blob', sha: null }); continue; }
        const blob = await req('POST', repoPath('/git/blobs'), c.text != null
          ? { content: c.text, encoding: 'utf-8' }
          : { content: toBase64(c.bytes), encoding: 'base64' });
        entries.push({ path: c.path, mode: '100644', type: 'blob', sha: blob.sha });
      }
      // 2) 先頭を取得 → 期待どおりか確認 → ツリー/コミット作成 → ブランチ更新
      for (let attempt = 0; attempt < 4; attempt++) {
        const head = await this.getHead();
        const conflicts = [];
        for (const p of Object.keys(o.expect || {})) {
          let sha = null;
          try { sha = await this.getFileSha(p, head.commitSha); } catch (e) { if (!(e instanceof GHError) || e.status !== 404) throw e; }
          if (sha !== o.expect[p]) conflicts.push(p);
        }
        if (conflicts.length) throw new ConflictError(conflicts);
        const tree = await req('POST', repoPath('/git/trees'), { base_tree: head.treeSha, tree: entries });
        const commit = await req('POST', repoPath('/git/commits'), { message: o.message, tree: tree.sha, parents: [head.commitSha] });
        try {
          await req('PATCH', repoPath('/git/refs/heads/' + R.branch), { sha: commit.sha, force: false });
          return { sha: commit.sha, url: 'https://github.com/' + R.owner + '/' + R.repo + '/commit/' + commit.sha };
        } catch (e) {
          if (e instanceof GHError && e.status === 422 && attempt < 3) continue; // 行き違い → 最新から再試行
          throw e;
        }
      }
      throw new GHError('反映に失敗しました（他の更新と競合しました）。もう一度お試しください。', 409);
    }
  };
})();
