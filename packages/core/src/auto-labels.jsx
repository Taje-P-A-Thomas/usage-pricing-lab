'use client';
import { useEffect } from 'react';

// Links each "label + field" pair, and names fields inside tables from their column and row,
// so every input has an accessible name without touching each screen.
export function AutoLabels() {
  useEffect(() => {
    let n = 0;
    const ctl = 'input:not([type=hidden]):not([type=submit]):not([type=button]),select,textarea';
    const named = (/** @type {Element} */ el) =>
      el.getAttribute('aria-label') ||
      el.getAttribute('aria-labelledby') ||
      (el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`)) ||
      el.closest('label');
    /** @param {Element} row @returns {string | undefined} the first field's value in it */
    const fieldValue = (row) =>
      /** @type {HTMLInputElement | null} */ (row.querySelector('input,select'))?.value;
    const run = () => {
      /** @type {NodeListOf<HTMLLabelElement>} */ (
        document.querySelectorAll('label:not([for])')
      ).forEach((lb) => {
        if (lb.querySelector(ctl)) return;
        let el = lb.nextElementSibling;
        if (el && !el.matches(ctl)) el = el.matches('.row,.seg,div') ? el.querySelector(ctl) : null;
        if (!el || named(el)) return;
        if (!el.id) el.id = `f-auto-${++n}`;
        lb.htmlFor = el.id;
      });
      /** @type {NodeListOf<HTMLInputElement>} */ (document.querySelectorAll(ctl)).forEach((el) => {
        if (named(el)) return;
        const td = el.closest('td,th');
        if (td) {
          // A cell always sits in a row, and a row in a table section.
          const tr = /** @type {HTMLElement} */ (td.parentElement),
            table = td.closest('table');
          const col = [...tr.children].indexOf(td);
          const th = table?.querySelector('thead tr')?.children[col];
          // Join a header's parts with spaces so "Base fee / mo" and "US$" read as two words.
          const head = th
            ? [...th.childNodes]
                .map((c) => /** @type {string} */ (c.textContent).trim())
                .filter(Boolean)
                .join(' ')
            : '';
          const first = tr.children[0];
          const rowName =
            first && first !== td
              ? (fieldValue(first) || first.textContent || '').trim()
              : `row ${[.../** @type {HTMLElement} */ (tr.parentElement).children].indexOf(tr) + 1}`;
          const label = [head, rowName].filter(Boolean).join(', ');
          if (label) {
            el.setAttribute('aria-label', label);
            return;
          }
        }
        if (el.placeholder) el.setAttribute('aria-label', el.placeholder);
        else if (el.title) el.setAttribute('aria-label', el.title);
      });
      document.querySelectorAll('button').forEach((b) => {
        if (
          !b.getAttribute('aria-label') &&
          b.title &&
          /^[^\w]*$/.test(/** @type {string} */ (b.textContent).trim())
        )
          b.setAttribute('aria-label', b.title);
      });
    };
    run();
    /** @type {ReturnType<typeof setTimeout> | undefined} */
    let t;
    const mo = new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(run, 60);
    });
    mo.observe(document.body, { childList: true, subtree: true });
    return () => {
      mo.disconnect();
      clearTimeout(t);
    };
  }, []);
  return null;
}
