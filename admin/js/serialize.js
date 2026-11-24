/* serialize.js — データファイル(works.js など)を読みやすい形で書き出す。ブラウザ・Node 両対応。 */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.Serialize = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;
  const str = s => JSON.stringify(String(s));
  const key = k => (IDENT.test(k) ? k : str(k));

  /** JS リテラルに整形（短いものは1行、長いものは複数行）。 */
  function toJs(v, indent, width) {
    indent = indent || '';
    width = width || 110;
    if (v === null || v === undefined) return 'null';
    if (typeof v === 'string') return str(v);
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    const pad = indent + '  ';
    if (Array.isArray(v)) {
      if (!v.length) return '[]';
      const items = v.map(x => toJs(x, pad, width));
      const inline = '[' + items.join(', ') + ']';
      if (inline.indexOf('\n') < 0 && indent.length + inline.length <= width) return inline;
      return '[\n' + items.map(s => pad + s + ',').join('\n') + '\n' + indent + ']';
    }
    const entries = Object.keys(v).filter(k => v[k] !== undefined).map(k => [k, toJs(v[k], pad, width)]);
    if (!entries.length) return '{}';
    const inline = '{ ' + entries.map(e => key(e[0]) + ': ' + e[1]).join(', ') + ' }';
    if (inline.indexOf('\n') < 0 && indent.length + inline.length <= width) return inline;
    return '{\n' + entries.map(e => pad + key(e[0]) + ': ' + e[1] + ',').join('\n') + '\n' + indent + '}';
  }

  /** `from` 以降で最初に現れる値（[...] や {...}）が閉じる位置（末尾の ; を含む）を返す。文字列・コメントは読み飛ばす。 */
  function endOfInitializer(text, from) {
    let depth = 0, started = false;
    for (let i = text.indexOf('=', from) + 1; i < text.length; i++) {
      const c = text[i], n = text[i + 1];
      if (c === '/' && n === '/') { i = text.indexOf('\n', i); if (i < 0) return text.length; continue; }
      if (c === '/' && n === '*') { const j = text.indexOf('*/', i + 2); if (j < 0) return text.length; i = j + 1; continue; }
      if (c === '"' || c === "'" || c === '`') { for (i++; i < text.length && text[i] !== c; i++) if (text[i] === '\\') i++; continue; }
      if (c === '[' || c === '{' || c === '(') { depth++; started = true; }
      else if (c === ']' || c === '}' || c === ')') {
        depth--;
        if (started && depth === 0) { let j = i + 1; while (text[j] === ' ' || text[j] === '\t') j++; return text[j] === ';' ? j + 1 : j; }
      }
    }
    return text.length;
  }

  /** `const NAME = ...` より前（header）と、後ろ（footer）を取り出す。手書きのコメントなどを保存時に失わないため。 */
  function splitConst(text, name) {
    const m = new RegExp('(^|\\n)\\s*(const|let|var)\\s+' + name + '\\s*=').exec(text);
    if (!m) return { header: '', footer: '\n', found: false };
    const start = m.index + (m[1] ? m[1].length : 0);
    const footer = text.slice(endOfInitializer(text, start)).replace(/^[ \t]*\r?\n?/, '\n').replace(/^\n+/, '\n');
    return { header: text.slice(0, start), footer: footer.trim() ? footer.replace(/\s*$/, '\n') : '\n', found: true };
  }

  /** `header` + `const NAME = value;` + `footer` の形のファイルを作る。 */
  function constFile(name, header, value, footer) {
    return (header || '') + 'const ' + name + ' = ' + toJs(value) + ';' + (footer || '\n');
  }

  /* ---------- works.js ---------- */
  const WORK_KEYS = ['title', 'tag', 'year', 'ytId', 'url', 'img', 'detail'];
  const SEP_DASHES = '----------------------------------------------------------------';

  function cleanWork(w) {
    const o = {};
    WORK_KEYS.forEach(k => { if (w[k] !== undefined && w[k] !== null && w[k] !== '') o[k] = w[k]; });
    Object.keys(w).forEach(k => { if (!(k in o) && w[k] !== undefined && w[k] !== null && w[k] !== '') o[k] = w[k]; });
    if (o.year !== undefined) o.year = String(o.year);
    if (o.detail && typeof o.detail === 'object') {
      const d = {};
      ['detail', 'credit'].forEach(k => { if (o.detail[k]) d[k] = o.detail[k]; });
      if (Object.keys(d).length) o.detail = d; else delete o.detail;
    }
    return o;
  }

  /** works.js 全体を作る。年が変わるところに区切りコメントを入れる。 */
  function worksFile(header, works, footer) {
    const lines = [];
    let last = null;
    works.forEach(w => {
      const c = cleanWork(w);
      if (c.year !== last) { lines.push('  // ' + SEP_DASHES + ' ' + c.year); last = c.year; }
      lines.push('  ' + toJs(c, '  ', 1e9) + ',');
    });
    return (header || '') + 'const WORKS = [\n' + lines.join('\n') + '\n];' + (footer || '\n');
  }

  return { toJs, splitConst, constFile, cleanWork, worksFile };
});
