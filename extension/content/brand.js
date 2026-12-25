/**
 * The name, assistant's name and colour WonderWorks is using now (its admin's Branding page), as the bridge last read
 * them from the site. The helper's own panels are written with the built-in names; this renames them as they are
 * drawn. It touches only the helper's own panel and pages, never the employer's page.
 */
(() => {
  if (globalThis.wjBrand) return;
  let own = {};
  const roots = new Set();

  const words = (text) => {
    let out = text;
    if (own.name && own.name !== "WonderWorks") {
      const possessive = /s$/i.test(own.name) ? "'" : "'s";
      out = out.replace(/WonderWorks'(?!s)/g, () => own.name + possessive).replace(/WonderWorks/g, () => own.name);
    }
    if (own.assistant && own.assistant !== "Wonder") out = out.replace(/\bWonder\b(?! (?:Woman|Apps))/g, () => own.assistant);
    return out;
  };

  function draw(node) {
    if (node.nodeType === Node.TEXT_NODE) {
      if (/^(STYLE|SCRIPT|TEXTAREA)$/.test(node.parentNode?.nodeName ?? "")) return;
      const next = words(node.data);
      if (next !== node.data) node.data = next;
      return;
    }
    for (const a of ["aria-label", "title", "placeholder"]) {
      const now = node.getAttribute?.(a);
      if (now && words(now) !== now) node.setAttribute(a, words(now));
    }
    for (const child of node.childNodes ?? []) draw(child);
  }

  function dress(root) {
    draw(root);
    const at = root.host ?? root.documentElement;
    if (own.color) at?.style.setProperty("--wj-brand", own.color);
    else at?.style.removeProperty("--wj-brand");
  }

  /** Keeps one of the helper's own roots (its panel's shadow root, or its page) under the branding. */
  function follow(root) {
    if (roots.has(root)) return;
    roots.add(root);
    dress(root);
    new MutationObserver((changes) => {
      for (const c of changes) {
        if (c.type === "characterData") draw(c.target);
        else for (const n of c.addedNodes) draw(n);
      }
    }).observe(root, { childList: true, characterData: true, subtree: true });
  }

  globalThis.wjBrand = { words, follow };
  chrome.storage.local
    .get("wj.brand")
    .then((kept) => {
      own = kept?.["wj.brand"] ?? {};
      for (const r of roots) dress(r);
    })
    .catch(() => undefined);
  // The helper's own pages; on anyone else's page only the panel follows, once it's drawn.
  if (location.protocol === "chrome-extension:") follow(document);
})();
