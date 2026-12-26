export function esc(s: string): string {
  // XML 1.0에서 쓸 수 없는 제어 문자와 짝이 없는 대리 문자는 버린다.
  return s.toWellFormed().replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
export function attr(s: string): string {
  return esc(s).replace(/"/g, '&quot;').replace(/'/g, '&apos;').replace(/\r?\n/g, '&#10;').replace(/\t/g, '&#9;');
}
export function num(v: number): string {
  if (!Number.isFinite(v)) return '0';
  const r = Math.round(v * 1e10) / 1e10;
  return Object.is(r, -0) ? '0' : r.toFixed(10).replace(/\.?0+$/, '');
}
export function cell(n: string, v: string | number, f?: string, u?: string): string {
  return `<Cell N='${n}' V='${typeof v === 'number' ? num(v) : attr(v)}'${u ? ` U='${u}'` : ''}${f ? ` F='${attr(f)}'` : ''}/>`;
}
export const HEAD = `<?xml version='1.0' encoding='utf-8' ?>\n`;
export const NS = `xmlns='http://schemas.microsoft.com/office/visio/2012/main' xmlns:r='http://schemas.openxmlformats.org/officeDocument/2006/relationships' xml:space='preserve'`;
