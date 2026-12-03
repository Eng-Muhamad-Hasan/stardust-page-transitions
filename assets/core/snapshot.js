/**
 * A live copy of what is on screen right now, for presets with `snapshot: true` (Inner).
 *
 * Routers replace the old page as soon as the route changes, so a transition that shows the
 * old and new page together needs a copy of the old one. The copy:
 * - lives in a shadow root, so its ids, radio groups and styles can't clash with the real page;
 * - carries its own copy of the page's CSS (constructed stylesheets), because Astro removes the
 *   old page's styles when it swaps in the new page, and stylesheets are applied synchronously
 *   (a cloned <link> would load late and flash unstyled);
 * - is scrolled to the same position, keeps sticky/fixed elements where they were, freezes CSS
 *   animations at their end state, copies form values, canvas pixels and video frames, and
 *   replaces custom elements (Astro islands, web components) with plain boxes so nothing
 *   re-runs or re-hydrates.
 *
 * Browser-only. Not imported by presets (they stay plain Node-loadable); the engine calls it.
 */

const sheetCache = new WeakMap(); // original CSSStyleSheet → constructed copy

// Created on first capture, not at import: this module is also evaluated during server
// rendering (Next.js renders client components on the server), where CSSStyleSheet doesn't exist.
let freezeSheet = null;
const freeze = () => {
  if (!freezeSheet) {
    freezeSheet = new CSSStyleSheet();
    freezeSheet.replaceSync(`
      *, *::before, *::after {
        animation-delay: -1000s !important;
        animation-play-state: paused !important;
        transition: none !important;
        caret-color: transparent !important;
      }
      .pt-snap-html { position: absolute; inset: 0; overflow: hidden; }
    `);
  }
  return freezeSheet;
};

function rulesText(sheet, depth = 0) {
  let text = '';
  for (const rule of sheet.cssRules) {
    if (rule instanceof CSSImportRule) {
      if (rule.styleSheet && depth < 5) {
        try {
          const inner = rulesText(rule.styleSheet, depth + 1);
          const media = rule.media?.mediaText;
          text += media ? `@media ${media} {${inner}}` : inner;
        } catch {}
      }
    } else {
      text += rule.cssText + '\n';
    }
  }
  return text;
}

// Constructed copies of every same-origin stylesheet (cross-origin ones can't be read).
function copyStylesheets(doc) {
  const out = [];
  for (const sheet of doc.styleSheets) {
    if (sheet.disabled) continue;
    try {
      // Reuse the copy unless rules were added since (CSS-in-JS keeps inserting into one sheet).
      const count = sheet.cssRules.length;
      const cached = sheetCache.get(sheet);
      if (cached && cached.count === count) {
        out.push(cached.copy);
        continue;
      }
      const media = sheet.media?.mediaText;
      const copy = new CSSStyleSheet(media ? { media } : undefined);
      copy.replaceSync(rulesText(sheet));
      sheetCache.set(sheet, { count, copy });
      out.push(copy);
    } catch {
      // cross-origin sheet (e.g. a font CDN); its @font-face rules still apply globally
    }
  }
  for (const sheet of doc.adoptedStyleSheets ?? []) out.push(sheet);
  return out;
}

const isTransparent = (c) => !c || c === 'transparent' || /rgba?\([^)]*,\s*0\)$/.test(c) || /\/\s*0\)$/.test(c);

/** The colour actually painted behind the page (body, else html, else white). */
export function pageBackground(doc = document) {
  const body = getComputedStyle(doc.body).backgroundColor;
  if (!isTransparent(body)) return body;
  const html = getComputedStyle(doc.documentElement).backgroundColor;
  return isTransparent(html) ? '#fff' : html;
}

/**
 * Copy the visible page into a new element (a shadow host filling its parent).
 * `exclude` is the overlay itself (it lives inside <body> and must not copy itself).
 */
export function captureScreen({ doc = document, exclude = null } = {}) {
  const win = doc.defaultView;
  const host = doc.createElement('div');
  host.className = 'pt-snapshot';
  host.setAttribute('aria-hidden', 'true');
  host.inert = true;
  host.style.cssText = 'position:absolute;inset:0;overflow:hidden;';
  const root = host.attachShadow({ mode: 'open' });
  root.adoptedStyleSheets = [...copyStylesheets(doc), freeze()];

  // html → body wrappers keep class-based selectors (.dark, .page-home …) working
  const htmlBox = doc.createElement('div');
  htmlBox.className = `pt-snap-html ${doc.documentElement.className}`.trim();
  htmlBox.style.background = pageBackground(doc);
  const bodyBox = doc.createElement('div');
  bodyBox.className = doc.body.className;
  const bs = getComputedStyle(doc.body);
  bodyBox.style.cssText = `${doc.body.style.cssText};margin:${bs.margin};padding:${bs.padding};min-height:100%;`;
  htmlBox.appendChild(bodyBox);

  // Deep-copy the body's children, minus the overlay and anything that shouldn't run or play.
  const originals = [];
  const copies = [];
  for (const child of doc.body.childNodes) {
    if (child === exclude) continue;
    if (child.nodeType === 1 && child.matches('script, noscript, template, .pt-overlay')) continue;
    // (an overlay nested inside a wrapper, e.g. React's root div, is removed in the walk below)
    const copy = child.cloneNode(true);
    bodyBox.appendChild(copy);
    if (child.nodeType === 1) {
      originals.push(child, ...child.querySelectorAll('*'));
      copies.push(copy, ...copy.querySelectorAll('*'));
    }
  }

  // Walk original ↔ copy pairs (same order: copies were made before any change).
  const scrolled = [];
  for (let i = 0; i < originals.length; i++) {
    const o = originals[i];
    const c = copies[i];
    if (!c || !bodyBox.contains(c)) continue; // inside something already removed
    const tag = o.localName;
    if (o === exclude || o.classList?.contains('pt-overlay') || tag === 'script' || tag === 'noscript' || tag === 'audio') {
      c.remove();
      continue;
    }
    c.removeAttribute('autofocus');
    if (o.scrollTop || o.scrollLeft) scrolled.push([c, o.scrollTop, o.scrollLeft]);
    if (tag === 'input' || tag === 'textarea') {
      try {
        if (o.type !== 'file') c.value = o.value;
        if ('checked' in o) c.checked = o.checked;
      } catch {}
    } else if (tag === 'select') {
      c.selectedIndex = o.selectedIndex;
    } else if (tag === 'img') {
      c.loading = 'eager';
      c.decoding = 'sync';
    } else if (tag === 'canvas') {
      try {
        c.getContext('2d')?.drawImage(o, 0, 0);
      } catch {}
    } else if (tag === 'video' || tag === 'iframe') {
      // a still frame for videos; an empty box of the same size for iframes (no reload)
      const cs = getComputedStyle(o);
      const box = doc.createElement(tag === 'video' ? 'canvas' : 'div');
      box.className = o.className;
      box.style.cssText = `${o.style.cssText};display:${cs.display === 'inline' ? 'inline-block' : cs.display};width:${o.offsetWidth}px;height:${o.offsetHeight}px;background:${cs.backgroundColor};`;
      if (tag === 'video') {
        box.width = o.videoWidth || o.offsetWidth;
        box.height = o.videoHeight || o.offsetHeight;
        try {
          box.getContext('2d').drawImage(o, 0, 0, box.width, box.height);
        } catch {}
      }
      c.replaceWith(box);
    } else if (tag.includes('-') && win.customElements?.get(tag)) {
      // A defined custom element would upgrade again inside the copy (an Astro island would
      // hydrate a second time). Keep its light-DOM content in a plain box instead.
      const box = doc.createElement('div');
      for (const a of c.attributes) if (a.name === 'class' || a.name === 'style' || a.name.startsWith('data-astro-cid')) box.setAttribute(a.name, a.value);
      box.style.display = getComputedStyle(o).display;
      while (c.firstChild) box.appendChild(c.firstChild);
      c.replaceWith(box);
    }
  }

  root.appendChild(htmlBox);
  // Scroll the copy like the page: sticky elements stick, fixed ones stay where they were.
  host.__ptAfterAttach = () => {
    htmlBox.scrollTop = win.scrollY;
    htmlBox.scrollLeft = win.scrollX;
    for (const [c, top, left] of scrolled) {
      c.scrollTop = top;
      c.scrollLeft = left;
    }
  };
  return host;
}

/** Put a capture into its slot and apply the scroll positions (needs layout). */
export function placeSnapshot(slot, host) {
  slot.replaceChildren(host);
  host.__ptAfterAttach?.();
}
