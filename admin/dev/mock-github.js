// Minimal in-memory GitHub REST API mock (the Git Data API subset the admin tool uses), for testing without touching the real repo.
// 更新ツール(admin/)を、本物のGitHubに書き込まずにテストするための模擬APIサーバー（開発用・本番では使われません）。
// usage: node admin/dev/mock-github.js [seedDir=リポジトリのルート] [port=9100]
// テスト手順: 1) このサーバーを起動  2) サイトを localhost で配信し admin/index.html を開く
//   3) ブラウザのコンソールで localStorage.yq_api_base='http://localhost:9100'; localStorage.yq_admin_token='test-token'  4) リロード
// ※ localhost で開いたときだけ API の向き先を差し替えられる（本番でトークンが他所に送られないように）。
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const seedDir = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
const port = +process.argv[3] || 9100;
const OWNER = 'yomitanakane', REPO = 'site', TOKEN = 'test-token';

const sha1 = b => crypto.createHash('sha1').update(b).digest('hex');
const blobSha = b => sha1(Buffer.concat([Buffer.from('blob ' + b.length + '\0'), b]));
const blobs = new Map(), trees = new Map(), commits = new Map();
let head = null, interleaveOnce = false;
const history = []; // { sha, message, changed: [paths] }

function addTree(files) { const sha = sha1(JSON.stringify([...files.entries()].sort())); trees.set(sha, new Map(files)); return sha; }
function addCommit(tree, parents, message) { const sha = sha1(JSON.stringify([tree, parents, message, Math.random()])); commits.set(sha, { tree, parents, message }); return sha; }

(function seed() {
  const files = new Map();
  (function walk(dir, rel) {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      if (e.name === '.git' || e.name === 'node_modules') continue;
      const p = path.join(dir, e.name), r = rel ? rel + '/' + e.name : e.name;
      if (e.isDirectory()) walk(p, r);
      else { const b = fs.readFileSync(p); const s = blobSha(b); blobs.set(s, b); files.set(r, s); }
    }
  })(seedDir, '');
  head = addCommit(addTree(files), [], 'seed');
  history.push({ sha: head, message: 'seed', changed: [] });
  console.log('mock github seeded: ' + files.size + ' files');
})();

const headFiles = () => trees.get(commits.get(head).tree);
const filesAt = ref => (ref === 'main' ? headFiles() : (commits.has(ref) ? trees.get(commits.get(ref).tree) : null));

function send(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Headers': 'Authorization, Content-Type, Accept, X-GitHub-Api-Version',
    'Access-Control-Allow-Methods': 'GET, POST, PATCH, OPTIONS'
  });
  res.end(body == null ? '' : JSON.stringify(body));
}
const err = (res, status, message) => send(res, status, { message });

http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  if (req.method === 'OPTIONS') return send(res, 204);
  let chunks = [];
  req.on('data', c => chunks.push(c));
  req.on('end', () => {
    let body = null;
    const raw = Buffer.concat(chunks).toString('utf8');
    if (raw) { try { body = JSON.parse(raw); } catch (e) { return err(res, 400, 'Problems parsing JSON'); } }
    try { route(req, res, url, body); } catch (e) { console.error(e); err(res, 500, String(e)); }
  });
}).listen(port, () => console.log('mock github on ' + port));

function route(req, res, url, body) {
  const p = decodeURIComponent(url.pathname);

  /* ---- テスト用の内部API ---- */
  if (p === '/__state') return send(res, 200, { head, history: history.map(h => ({ message: h.message, changed: h.changed })), fileCount: headFiles().size });
  if (p === '/__file') { const s = headFiles().get(url.searchParams.get('path')); return s ? send(res, 200, { text: blobs.get(s).toString('utf8'), sha: s }) : err(res, 404, 'Not Found'); }
  if (p === '/__filebytes') { const s = headFiles().get(url.searchParams.get('path')); return s ? send(res, 200, { size: blobs.get(s).length, head: blobs.get(s).subarray(0, 16).toString('hex') }) : err(res, 404, 'Not Found'); }
  if (p === '/__interleave') { interleaveOnce = true; return send(res, 200, { ok: true }); }
  if (p === '/__inject') { // 別の人が直接ファイルを更新した状況を作る
    const files = new Map(headFiles()); const b = Buffer.from(body.text, 'utf8'); const s = blobSha(b); blobs.set(s, b); files.set(body.path, s);
    const c = addCommit(addTree(files), [head], 'external: ' + body.path); head = c; history.push({ sha: c, message: 'external: ' + body.path, changed: [body.path] });
    return send(res, 200, { head });
  }

  const m = p.match(/^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/);
  if (!m || m[1] !== OWNER || m[2] !== REPO) return err(res, 404, 'Not Found');
  const sub = m[3] || '';
  const write = req.method !== 'GET';
  if (write && req.headers.authorization !== 'Bearer ' + TOKEN) return err(res, 401, 'Bad credentials');

  if (sub === '' && req.method === 'GET') return send(res, 200, { full_name: OWNER + '/' + REPO, permissions: { push: true, pull: true } });

  let r;
  if ((r = sub.match(/^\/git\/ref\/heads\/(.+)$/)) && req.method === 'GET') return r[1] === 'main' ? send(res, 200, { object: { sha: head } }) : err(res, 404, 'Not Found');
  if ((r = sub.match(/^\/git\/commits\/([0-9a-f]+)$/)) && req.method === 'GET') { const c = commits.get(r[1]); return c ? send(res, 200, { sha: r[1], tree: { sha: c.tree }, parents: c.parents.map(sha => ({ sha })) }) : err(res, 404, 'Not Found'); }
  if ((r = sub.match(/^\/git\/blobs\/([0-9a-f]+)$/)) && req.method === 'GET') { const b = blobs.get(r[1]); return b ? send(res, 200, { sha: r[1], encoding: 'base64', content: b.toString('base64') }) : err(res, 404, 'Not Found'); }

  if ((r = sub.match(/^\/contents\/(.*)$/)) && req.method === 'GET') {
    const files = filesAt(url.searchParams.get('ref') || 'main');
    if (!files) return err(res, 404, 'No commit found for the ref');
    const fp = r[1].replace(/\/$/, '');
    if (files.has(fp)) {
      const b = blobs.get(files.get(fp));
      return send(res, 200, { type: 'file', name: path.basename(fp), path: fp, sha: files.get(fp), size: b.length, encoding: 'base64', content: b.toString('base64').replace(/(.{60})/g, '$1\n') });
    }
    const out = [];
    for (const [k, s] of files) if (k.startsWith(fp + '/') && !k.slice(fp.length + 1).includes('/')) out.push({ type: 'file', name: k.slice(fp.length + 1), path: k, sha: s, size: blobs.get(s).length });
    return out.length ? send(res, 200, out) : err(res, 404, 'Not Found');
  }

  if (sub === '/git/blobs' && req.method === 'POST') {
    const b = body.encoding === 'base64' ? Buffer.from(body.content, 'base64') : Buffer.from(body.content, 'utf8');
    const s = blobSha(b); blobs.set(s, b); return send(res, 201, { sha: s });
  }
  if (sub === '/git/trees' && req.method === 'POST') {
    const baseC = [...commits.values()].find(c => c.tree === body.base_tree);
    const base = trees.get(body.base_tree);
    if (!base) return err(res, 422, 'base tree not found');
    const files = new Map(base);
    for (const e of body.tree) {
      if (e.sha === null) { if (!files.has(e.path)) return err(res, 422, 'GitRPC::BadObjectState: tree entry to delete does not exist: ' + e.path); files.delete(e.path); }
      else { if (!blobs.has(e.sha)) return err(res, 422, 'tree.sha references a missing blob'); files.set(e.path, e.sha); }
    }
    void baseC;
    return send(res, 201, { sha: addTree(files) });
  }
  if (sub === '/git/commits' && req.method === 'POST') {
    if (!trees.has(body.tree)) return err(res, 422, 'tree not found');
    return send(res, 201, { sha: addCommit(body.tree, body.parents, body.message) });
  }
  if ((r = sub.match(/^\/git\/refs\/heads\/(.+)$/)) && req.method === 'PATCH') {
    if (interleaveOnce) { // 行き違い: 先に別の push が入った状況
      interleaveOnce = false;
      const files = new Map(headFiles()); const b = Buffer.from('other ' + Date.now()); const s = blobSha(b); blobs.set(s, b); files.set('other.txt', s);
      const c = addCommit(addTree(files), [head], 'someone else pushed'); head = c; history.push({ sha: c, message: 'someone else pushed', changed: ['other.txt'] });
    }
    const c = commits.get(body.sha);
    if (!c) return err(res, 422, 'Object does not exist');
    if (c.parents[0] !== head) return err(res, 422, 'Update is not a fast forward');
    const before = headFiles(), after = trees.get(c.tree);
    const changed = [...new Set([...before.keys(), ...after.keys()])].filter(k => before.get(k) !== after.get(k));
    head = body.sha; history.push({ sha: head, message: c.message, changed });
    return send(res, 200, { ref: 'refs/heads/' + r[1], object: { sha: head } });
  }
  return err(res, 404, 'Not Found: ' + req.method + ' ' + sub);
}
