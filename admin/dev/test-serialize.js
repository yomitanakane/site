const fs = require('fs'), vm = require('vm'), path = require('path');
// usage: node admin/dev/test-serialize.js [リポジトリのルート]  — データファイルの読み書き（serialize.js）の検証
const ROOT = path.resolve(process.argv[2] || path.join(__dirname, '../..'));
const S = require(path.join(ROOT, 'admin/js/serialize.js'));
let fails = 0;
const eq = (name, a, b) => { const ok = JSON.stringify(a) === JSON.stringify(b); if (!ok) { fails++; console.log('FAIL', name, '\n  got   ', JSON.stringify(a), '\n  expect', JSON.stringify(b)); } else console.log('ok  ', name); };

// 1) header/footer split with tricky content (brackets in strings and comments, trailing code)
const tricky = '/* head ] [ */\n// note\nconst X = [\n  { a: "]};[", b: \'x]\' }, // trailing ] comment\n  /* ] */ { a: `t]` },\n];\n\n// footer comment\nfoo();\n';
const p = S.splitConst(tricky, 'X');
eq('header', p.header, '/* head ] [ */\n// note\n');
eq('footer', p.footer, '\n\n// footer comment\nfoo();\n'.replace(/^\n\n/, '\n'));
const rebuilt = S.constFile('X', p.header, [{ a: '1' }], p.footer);
eq('rebuilt keeps footer', rebuilt.endsWith('// footer comment\nfoo();\n'), true);

// 2) plain file: footer is just a newline
eq('plain footer', S.splitConst('const Y = [1,2];\n', 'Y').footer, '\n');
eq('plain footer no newline', S.splitConst('const Y = [1,2];', 'Y').footer, '\n');

// 3) the real files round-trip and keep their text outside the data
for (const [file, name] of [['works.js', 'WORKS'], ['URLs.js', 'URL_ITEMS'], ['Log.js', 'LOG_ITEMS'], ['guideline-data.js', 'GUIDELINE_CONTENT'], ['contact-data.js', 'CONTACT_CONTENT']]) {
  const text = fs.readFileSync(path.join(ROOT, file), 'utf8').replace(/\r\n/g, '\n');
  const ctx = {}; vm.createContext(ctx); vm.runInContext(text + ';this.V=' + name + ';', ctx);
  const parts = S.splitConst(text, name);
  const out = name === 'WORKS' ? S.worksFile(parts.header, ctx.V, parts.footer) : S.constFile(name, parts.header, ctx.V, parts.footer);
  const ctx2 = {}; vm.createContext(ctx2); vm.runInContext(out + ';this.V=' + name + ';', ctx2);
  const norm = v => JSON.stringify(name === 'WORKS' ? v.map(w => { const c = S.cleanWork(w); return JSON.stringify(c, Object.keys(c).sort()); }) : v);
  eq(file + ' round-trip (semantic)', norm(ctx2.V), norm(ctx.V));
  eq(file + ' footer', parts.footer, '\n');
  // second round must be byte-identical (idempotent formatting)
  const parts2 = S.splitConst(out, name);
  const out2 = name === 'WORKS' ? S.worksFile(parts2.header, ctx2.V, parts2.footer) : S.constFile(name, parts2.header, ctx2.V, parts2.footer);
  eq(file + ' idempotent', out2 === out, true);
}
console.log(fails ? fails + ' FAILED' : 'all passed');
process.exit(fails ? 1 : 0);
