// Runs the corner's browser scripts headlessly under Deno, for quick checks:
//   deno run -A tools/globe_check.js [seed]
const root = new URL('../', import.meta.url);
globalThis.window = globalThis;
globalThis.location = { hash: '' };
globalThis.matchMedia = () => ({ matches: false, addEventListener() {} });
globalThis.document = {
  documentElement: { classList: { add() {} }, getAttribute() { return null; }, setAttribute() {}, removeAttribute() {} },
  addEventListener() {}, querySelector() { return null; }, querySelectorAll() { return []; },
};
globalThis.addEventListener = () => {};
globalThis.MutationObserver = class { observe() {} };
globalThis.localStorage = { getItem() { return null; }, setItem() {} };

export async function load(...files) {
  for (const f of files) (0, eval)(await Deno.readTextFile(new URL(f, root)));
}
