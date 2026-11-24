/* sorter.js — ドラッグで並び替え（マウス・タッチ対応／並びが滑らかに動く）。
 *
 * YQ.makeSortable(container, {
 *   item: '.ad-tile',        // 並び替える子要素のセレクタ（container の直接の子）
 *   handle: '.ad-handle',    // 指定するとその部分からだけドラッグ開始。省略すると要素全体（入力欄・ボタンを除く）
 *   onReorder(el, from, to)  // 並びが変わったあとに呼ばれる
 *   disabled: () => bool
 * })
 */
(function () {
  'use strict';
  const YQ = window.YQ;

  YQ.makeSortable = function (container, opts) {
    const o = Object.assign({
      item: '*', handle: null, ignore: 'input, textarea, select, button, a, label, [contenteditable]',
      threshold: 5, holdMs: 320, onReorder: null, disabled: null
    }, opts);
    let st = null, suppressClick = false;

    const list = () => Array.from(container.children).filter(el => el.matches(o.item));
    const directItem = t => { let el = t; while (el && el.parentElement !== container) el = el.parentElement; return el && el.matches(o.item) ? el : null; };
    const sib = (el, dir) => { let n = dir > 0 ? el.nextElementSibling : el.previousElementSibling; while (n && n === st.item) n = dir > 0 ? n.nextElementSibling : n.previousElementSibling; return n; };

    container.addEventListener('pointerdown', onDown);
    container.addEventListener('click', e => { if (suppressClick) { e.stopPropagation(); e.preventDefault(); } }, true);

    function onDown(e) {
      if (st || (o.disabled && o.disabled())) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      const item = directItem(e.target);
      if (!item) return;
      if (o.handle) {
        const hd = e.target.closest(o.handle);
        if (!hd || !item.contains(hd)) return;
      } else if (e.target.closest(o.ignore)) return;
      e.stopPropagation(); // 入れ子の並び替えで、外側が反応しないように
      st = { item, pointerId: e.pointerId, type: e.pointerType, sx: e.clientX, sy: e.clientY, lx: e.clientX, ly: e.clientY, started: false, ready: true };
      if (e.pointerType !== 'mouse' && !o.handle) { // タッチで全体ドラッグ: 長押しで開始（スクロールと区別）
        st.ready = false;
        st.timer = setTimeout(() => { if (st) st.ready = true; }, o.holdMs);
      }
      window.addEventListener('pointermove', onMove, { passive: false });
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    }

    function unbind() {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
      window.removeEventListener('touchmove', blockTouch);
    }
    const blockTouch = e => { if (st && st.started) e.preventDefault(); };

    function onMove(e) {
      if (!st || e.pointerId !== st.pointerId) return;
      st.lx = e.clientX; st.ly = e.clientY;
      if (!st.started) {
        if (Math.hypot(st.lx - st.sx, st.ly - st.sy) < o.threshold) return;
        if (!st.ready) { clearTimeout(st.timer); unbind(); st = null; return; } // タッチでスクロール中
        start();
      }
      e.preventDefault();
      place();
    }

    function start() {
      const item = st.item, r = item.getBoundingClientRect(), cs = getComputedStyle(item);
      st.started = true;
      st.index = list().indexOf(item);
      st.saved = item.getAttribute('style');
      st.offX = st.sx - r.left; st.offY = st.sy - r.top;
      const ph = document.createElement('div');
      ph.className = 'ad-sort-ph';
      ph.style.width = r.width + 'px'; ph.style.height = r.height + 'px';
      ph.style.margin = [cs.marginTop, cs.marginRight, cs.marginBottom, cs.marginLeft].join(' ');
      ph.style.flex = '0 0 auto';
      st.ph = ph;
      container.insertBefore(ph, item);
      Object.assign(item.style, {
        position: 'fixed', left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px',
        margin: '0', zIndex: '1000', pointerEvents: 'none', transition: 'none'
      });
      item.classList.add('is-dragging');
      document.documentElement.classList.add('ad-sorting');
      window.addEventListener('touchmove', blockTouch, { passive: false });
      st.raf = requestAnimationFrame(scrollLoop);
    }

    function place() {
      const item = st.item;
      item.style.left = (st.lx - st.offX) + 'px';
      item.style.top = (st.ly - st.offY) + 'px';
      const others = list().filter(el => el !== item && el.offsetParent !== null);
      let target = null;
      for (const el of others) {
        const r = el.getBoundingClientRect();
        if (st.lx >= r.left && st.lx <= r.right && st.ly >= r.top && st.ly <= r.bottom) { target = el; break; }
      }
      if (!target) return;
      const r = target.getBoundingClientRect();
      const column = others.every(el => Math.abs(el.getBoundingClientRect().left - r.left) < 2); // 縦一列のリストか
      const before = column ? st.ly < r.top + r.height / 2 : st.lx < r.left + r.width / 2;
      if (before ? sib(target, -1) === st.ph : sib(target, 1) === st.ph) return; // すでにその位置
      // FLIP: 並びを変える前後の位置差でスライド
      const first = new Map(others.map(el => [el, el.getBoundingClientRect()]));
      container.insertBefore(st.ph, before ? target : sib(target, 1));
      others.forEach(el => {
        const a = first.get(el), b = el.getBoundingClientRect();
        const dx = a.left - b.left, dy = a.top - b.top;
        if ((dx || dy) && el.animate) el.animate([{ transform: 'translate(' + dx + 'px,' + dy + 'px)' }, { transform: 'none' }], { duration: 180, easing: 'cubic-bezier(.2,.8,.2,1)' });
      });
    }

    function scrollLoop() {
      if (!st || !st.started) return;
      const m = 90, y = st.ly;
      let dy = 0;
      if (y < m) dy = -Math.ceil((m - y) / 4);
      else if (y > window.innerHeight - m) dy = Math.ceil((y - (window.innerHeight - m)) / 4);
      if (dy) { window.scrollBy({ top: dy, behavior: 'instant' }); place(); }
      st.raf = requestAnimationFrame(scrollLoop);
    }

    function onUp(e) {
      if (!st || (e && e.pointerId !== st.pointerId)) return;
      unbind();
      clearTimeout(st.timer);
      cancelAnimationFrame(st.raf);
      if (!st.started) { st = null; return; }
      const item = st.item, ph = st.ph, from = item.getBoundingClientRect();
      suppressClick = true;
      setTimeout(() => { suppressClick = false; }, 60);
      container.insertBefore(item, ph);
      ph.remove();
      if (st.saved == null) item.removeAttribute('style'); else item.setAttribute('style', st.saved);
      item.classList.remove('is-dragging');
      document.documentElement.classList.remove('ad-sorting');
      const now = item.getBoundingClientRect();
      if (item.animate) item.animate([{ transform: 'translate(' + (from.left - now.left) + 'px,' + (from.top - now.top) + 'px)' }, { transform: 'none' }], { duration: 170, easing: 'ease-out' });
      const to = list().indexOf(item), index = st.index;
      st = null;
      if (to !== index && o.onReorder) o.onReorder(item, index, to);
    }
  };
})();
