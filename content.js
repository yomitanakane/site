/**
 * content.js — GUIDELINE / CONTACT ページを描画するスクリプト（通常は編集不要）
 *
 * 文章などのデータは次のファイルにあります。
 *   guideline-data.js … GUIDELINE ページ
 *   contact-data.js   … CONTACT ページ（連絡先・プルダウン・プロフィール）
 *   URLs.js           … CONTACT ページの「URLs」
 *   Log.js            … CONTACT ページの「Log」
 * これらは更新ツール（admin/）から、画面上で見たまま編集できます。
 */
(function () {

  /* ---------- 共通ヘルパー ---------- */
  const esc = s => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

  // 本文用: HTMLエスケープ後に **太字** と改行(\n または <br>)だけを反映する
  const fmt = s => esc(s)
    .replace(/&lt;br\s*\/?&gt;/gi, "\n")
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\r?\n/g, "<br>");

  // リンク先: javascript: などは無効化する
  const safeUrl = u => {
    const s = String(u || "").trim();
    return /^(https?:|mailto:|\/|\.|#)/i.test(s) ? s : (s && !/^[a-z][a-z0-9+.-]*:/i.test(s) ? "https://" + s : "#");
  };
  const isMail = u => /^mailto:/i.test(u);
  const linkAttrs = u => (isMail(u) ? "" : ' target="_blank" rel="noopener"');

  const CHIP_ICONS = {
    x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-4.714-6.231-5.401 6.231H2.744l7.73-8.835L1.254 2.25H8.08l4.253 5.622 5.912-5.622zm-1.161 17.52h1.833L7.084 4.126H5.117z"/></svg>',
    discord: '<svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028c.462-.63.874-1.295 1.226-1.994a.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03z"/></svg>',
    link: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 4h6v6"/><path d="M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>'
  };

  /* ---------- GUIDELINE ---------- */
  let qaSeq = 0;

  function renderBlock(b) {
    switch (b.type) {
      case "lead":
        return `<p class="gl-body gl-lead">${fmt(b.text)}</p>`;
      case "small":
        return b.url
          ? `<p class="gl-body gl-small has-link"><a href="${esc(safeUrl(b.url))}"${linkAttrs(safeUrl(b.url))}>${fmt(b.text)}</a></p>`
          : `<p class="gl-body gl-small">${fmt(b.text)}</p>`;
      case "list":
        return `<ul class="gl-forbidden">${(b.items || []).map(t => `<li>${fmt(t)}</li>`).join("")}</ul>`;
      case "chips":
        return `<div class="gl-hashtag-row">${(b.items || []).map(c => {
          const u = safeUrl(c.url);
          return `<a class="gl-tag-chip" href="${esc(u)}"${linkAttrs(u)}>${CHIP_ICONS[c.icon] || ""}${esc(c.label)}</a>`;
        }).join("")}</div>`;
      case "qa":
        return `<div class="qa-list">${(b.items || []).map(item => {
          const i = qaSeq++;
          return `
      <div class="qa-item" id="qa-${i}">
        <button class="qa-question" onclick="toggleQA(${i})" aria-expanded="false">
          <span class="qa-q-label">Q</span>
          <span>${fmt(item.q)}</span>
          <svg class="qa-chevron" width="16" height="16" viewBox="0 0 16 16" fill="none">
            <path d="M3 6l5 5 5-5" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </button>
        <div class="qa-answer" aria-hidden="true">${fmt(item.a)}</div>
      </div>`;
        }).join("")}</div>`;
      default: // "p"
        return `<p class="gl-body">${fmt(b.text)}</p>`;
    }
  }

  function injectGuideline() {
    const container = document.getElementById("guideline-content");
    if (!container || typeof GUIDELINE_CONTENT === "undefined") return;
    qaSeq = 0;
    const sections = (GUIDELINE_CONTENT.sections || []).map(sec => `
      <div class="gl-section${sec.box ? " gl-box" : ""}">
        ${sec.heading ? `<div class="gl-heading">${esc(sec.heading)}</div>` : ""}
        ${(sec.blocks || []).map(renderBlock).join("\n        ")}
      </div>`).join("\n");
    container.innerHTML = `
      <h2>GUIDELINE</h2>
${sections}
    `;
  }

  /* ---------- CONTACT ---------- */
  function renderContactRow(row) {
    const href = row.link || (row.email ? "mailto:" + row.email : "");
    const val = href
      ? `<a href="${esc(safeUrl(href))}"${linkAttrs(safeUrl(href))}>${fmt(row.value)}</a>`
      : fmt(row.value);
    const cls = row.profileLine ? "contact-row profile-line" : "contact-row";
    return `
      <div class="${cls}">
        <span class="contact-label">${esc(row.label || "")}</span>
        <span class="contact-value">${val}</span>
      </div>`;
  }

  function injectContact() {
    const container = document.getElementById("contact-content");
    if (!container || typeof CONTACT_CONTENT === "undefined") return;
    const C = CONTACT_CONTENT;

    const topRows = (C.topRows || []).map(renderContactRow).join("");
    const discordNote = C.discordNote ? `<div class="contact-note">${fmt(C.discordNote)}</div>` : "";

    // プルダウン（Profileより上・デフォルト閉じ・ボックス下部に連結）
    let infoSection = "";
    if (C.infoAccordion && C.infoAccordion.length > 0) {
      const items = C.infoAccordion.map(item => `
        <details class="contact-info-details">
          <summary class="contact-info-summary">${fmt(item.title)}</summary>
          <div class="contact-info-body">${fmt(item.body)}</div>
        </details>`).join("");
      infoSection = `<div class="contact-info-accordion">${items}</div>`;
    }

    const profileRows = (C.profileRows || []).map(renderContactRow).join("");

    // URLsセクション（URLs.js の URL_ITEMS を使用）
    let urlsSection = "";
    if (typeof URL_ITEMS !== "undefined" && URL_ITEMS.length > 0) {
      const urlButtons = URL_ITEMS.map(item => `
        <a class="contact-url-btn" href="${esc(safeUrl(item.url))}" target="_blank" rel="noopener">${esc(item.label)}</a>
      `).join("");
      urlsSection = `
        <details class="contact-urls-details" open>
          <summary class="contact-urls-summary">URLs</summary>
          <div class="contact-urls-grid">${urlButtons}</div>
        </details>`;
    }

    // Logセクション（Log.js の LOG_ITEMS を使用、デフォルト閉じ）
    let logSection = "";
    if (typeof LOG_ITEMS !== "undefined" && LOG_ITEMS.length > 0) {
      const logRows = LOG_ITEMS.map(item => `
        <div class="contact-log-row">
          <span class="contact-log-date">${esc(item.date)}</span>
          <span class="contact-log-text">${fmt(item.text)}</span>
        </div>
      `).join("");
      logSection = `
        <details class="contact-urls-details">
          <summary class="contact-urls-summary">Log</summary>
          <div class="contact-log-list">${logRows}</div>
        </details>`;
    }

    container.innerHTML = `
      <h2>CONTACT</h2>
      <div class="contact-box">
        <div class="contact-box-body">${topRows}${discordNote}</div>
        ${infoSection}
      </div>
      <div class="contact-box">
        <div class="contact-box-body">${profileRows}</div>
      </div>
      ${urlsSection}${logSection}`;
  }

  function init() {
    injectGuideline();
    injectContact();
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();

/* Q&A トグル（グローバル関数として定義） */
function toggleQA(index) {
  const item = document.getElementById("qa-" + index);
  if (!item) return;
  const isOpen = item.classList.contains("open");
  // 全部閉じる
  document.querySelectorAll(".qa-item.open").forEach(el => {
    el.classList.remove("open");
    el.querySelector(".qa-question").setAttribute("aria-expanded", "false");
    el.querySelector(".qa-answer").setAttribute("aria-hidden", "true");
  });
  // クリックしたのが閉じてたなら開く
  if (!isOpen) {
    item.classList.add("open");
    item.querySelector(".qa-question").setAttribute("aria-expanded", "true");
    item.querySelector(".qa-answer").setAttribute("aria-hidden", "false");
  }
}
