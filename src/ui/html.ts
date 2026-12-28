/** Markup that is already safe to insert. */
export class Html {
  constructor(readonly value: string) {}
  toString() {
    return this.value;
  }
}

const ESCAPES: Record<string, string> = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};
export const escapeHtml = (s: string): string => s.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

type Value = Html | string | number | false | null | undefined | Value[];

function render(v: Value): string {
  if (v instanceof Html) return v.value;
  if (Array.isArray(v)) return v.map(render).join('');
  if (v === false || v === null || v === undefined) return '';
  return escapeHtml(String(v));
}

/**
 * Builds markup, escaping every interpolated value unless it is itself the
 * result of `html`. SMS text and imported files can therefore never inject
 * markup, without each call site having to remember to escape.
 */
export const html = (strings: TemplateStringsArray, ...values: Value[]): Html =>
  new Html(strings.reduce((out, s, i) => out + s + (i < values.length ? render(values[i]) : ''), ''));

export const setHtml = (el: Element, content: Html): void => {
  // eslint-disable-next-line no-restricted-syntax -- the one place markup is inserted
  el.innerHTML = content.value;
};
