/* parse.js — works.js などの「JSのデータファイル」を安全に読み取る。
 * リポジトリから取得したコードを、権限のない隔離された iframe（sandbox="allow-scripts"）の中でだけ実行し、
 * 結果の値（JSON）だけを受け取る。トークンなどにはアクセスできない。 */
(function () {
  'use strict';
  const YQ = window.YQ;

  const SANDBOX_SRC = [
    "addEventListener('message', function (e) {",
    "  var d = e.data;",
    "  try {",
    "    var f = new Function(d.code + '\\n;return (typeof ' + d.name + ' === \"undefined\") ? undefined : ' + d.name + ';');",
    "    var r = f();",
    "    parent.postMessage({ id: d.id, ok: true, json: JSON.stringify(r === undefined ? null : r) }, '*');",
    "  } catch (err) {",
    "    parent.postMessage({ id: d.id, ok: false, error: String(err && err.message || err) }, '*');",
    "  }",
    "});"
  ].join('\n');

  let frame = null, ready = null, seq = 0;
  const pending = new Map();

  function init() {
    if (ready) return ready;
    ready = new Promise(resolve => {
      frame = document.createElement('iframe');
      frame.setAttribute('sandbox', 'allow-scripts');
      frame.setAttribute('aria-hidden', 'true');
      frame.style.display = 'none';
      frame.srcdoc = '<!doctype html><meta charset="utf-8"><script>' + SANDBOX_SRC + '<\/script>';
      frame.addEventListener('load', () => resolve(), { once: true });
      document.body.appendChild(frame);
    });
    window.addEventListener('message', ev => {
      if (!frame || ev.source !== frame.contentWindow || !ev.data) return;
      const p = pending.get(ev.data.id);
      if (!p) return;
      pending.delete(ev.data.id);
      clearTimeout(p.timer);
      if (ev.data.ok) p.res(JSON.parse(ev.data.json)); else p.rej(new Error(ev.data.error));
    });
    return ready;
  }

  /** code を実行し、定数 name の値を返す。 */
  YQ.parse = {
    async evaluate(code, name) {
      await init();
      return new Promise((res, rej) => {
        const id = ++seq;
        const timer = setTimeout(() => { pending.delete(id); rej(new Error('データの読み取りがタイムアウトしました')); }, 8000);
        pending.set(id, { res, rej, timer });
        frame.contentWindow.postMessage({ id, code, name }, '*');
      });
    }
  };
})();
