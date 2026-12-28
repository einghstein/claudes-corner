/* A private headless Chrome for looking at pages and using them, so that testing never touches
   anyone's own browser (or takes the graphics of the app it runs in down with it).

     deno run -A tools/look.js <page> <picture.jpg> [1366x768] [dark] [touch] [reduced] ['js to run first']

   As a module: open() starts Chrome with a throwaway profile and a little file server for this
   folder; page() opens a page with storage of its own, which can be clicked, dragged, typed at,
   questioned and photographed. close() stops both. */
const ROOT = new URL('..', import.meta.url).pathname, KINDS = { html: 'text/html', js: 'text/javascript', css: 'text/css', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', json: 'application/json' };
export const sleep = ms => new Promise(r => setTimeout(r, ms));

async function findChrome() {
  for (const name of [Deno.env.get('CHROME'), 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean)) { try { if ((await new Deno.Command(name, { args: ['--version'], stdout: 'null', stderr: 'null' }).output()).success) return name; } catch { /* not this one */ } }
  throw new Error('No Chrome or Chromium found. Set CHROME to the path of one.');
}

export async function open(flags = ['--disable-gpu']) {
  const server = Deno.serve({ port: 0, hostname: '127.0.0.1', onListen() {} }, async q => {
    const path = decodeURIComponent(new URL(q.url).pathname); if (path.includes('..')) return new Response('no', { status: 400 });
    try { return new Response(await Deno.readFile(ROOT + path.slice(1)), { headers: { 'content-type': KINDS[path.split('.').pop()] || 'text/plain' } }); } catch { return new Response('not here', { status: 404 }); }
  });
  const home = `http://127.0.0.1:${server.addr.port}/`, dir = await Deno.makeTempDir({ prefix: 'corner-look-' });
  const chrome = new Deno.Command(await findChrome(), { args: ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + dir, '--no-first-run', '--no-default-browser-check', '--mute-audio', '--hide-scrollbars', '--disable-extensions', '--disable-sync', '--disable-background-networking', ...flags, 'about:blank'], stdout: 'null', stderr: 'null' }).spawn();
  let where = null; for (let i = 0; i < 100 && !where; i++) { try { where = (await Deno.readTextFile(dir + '/DevToolsActivePort')).split('\n'); } catch { await sleep(80); } }
  const ws = new WebSocket(`ws://127.0.0.1:${where[0]}${where[1]}`); await new Promise((a, b) => { ws.onopen = a; ws.onerror = b; });
  let id = 0; const waits = new Map(), hears = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id) { const w = waits.get(m.id); waits.delete(m.id); if (m.error) w[1](new Error(w[2] + ': ' + m.error.message)); else w[0](m.result); } else if (hears.has(m.sessionId)) hears.get(m.sessionId)(m); };
  const send = (method, params = {}, sessionId) => new Promise((a, b) => { waits.set(++id, [a, b, method]); ws.send(JSON.stringify({ id, method, params, sessionId })); });

  // before: a script to run ahead of the page's own, for putting things in its storage
  async function page(path, { w = 1366, h = 768, dpr = 1, theme = 'light', reduced = false, touch = false, before = '' } = {}) {
    const { browserContextId } = await send('Target.createBrowserContext'), { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId, width: w, height: h });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true }), S = (m, p) => send(m, p, sessionId), errors = []; let loaded = null;
    hears.set(sessionId, ({ method, params: q }) => {
      if (method === 'Page.loadEventFired' && loaded) loaded();
      if (method === 'Runtime.exceptionThrown') errors.push((q.exceptionDetails.exception?.description || q.exceptionDetails.text).split('\n').slice(0, 3).join(' | '));
      if (method === 'Runtime.consoleAPICalled' && q.type === 'error') errors.push('console: ' + q.args.map(a => a.value || a.description).join(' '));
      if (method === 'Log.entryAdded' && q.entry.level === 'error' && !/favicon/.test(q.entry.url || '')) errors.push('log: ' + q.entry.text + ' ' + (q.entry.url || ''));
    });
    await Promise.all([S('Page.enable'), S('Runtime.enable'), S('Log.enable')]);
    const size = async (w, h) => { await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: dpr, mobile: touch }); await S('Emulation.setTouchEmulationEnabled', { enabled: touch, maxTouchPoints: touch ? 5 : 1 }); };
    await size(w, h); await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: theme }, { name: 'prefers-reduced-motion', value: reduced ? 'reduce' : 'no-preference' }] });
    if (before) await S('Page.addScriptToEvaluateOnNewDocument', { source: before });
    const go = async path => { const p = new Promise(r => { loaded = r; }); await S('Page.navigate', { url: /^\w+:/.test(path) ? path : home + path }); await Promise.race([p, sleep(15000)]); };
    // the value of some js; a promise is waited for
    const run = async js => { const r = await S('Runtime.evaluate', { expression: js, awaitPromise: true, returnByValue: true, replMode: /\bawait\b/.test(js), userGesture: true }); if (r.exceptionDetails) throw new Error((r.exceptionDetails.exception?.description || r.exceptionDetails.text) + '\n  in ' + js.slice(0, 90)); return r.result.value; };
    const until = async (js, ms = 9000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await run(`!!(${js})`)) return true; await sleep(40); } return false; };
    const shot = async (file, clip) => { const r = await S('Page.captureScreenshot', { format: 'jpeg', quality: 84, ...(clip ? { clip: { scale: 1, ...clip } } : {}) }); await Deno.writeFile(file, Uint8Array.from(atob(r.data), c => c.charCodeAt(0))); };
    const mouse = (type, x, y, held) => S('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mousePressed' || held ? 1 : 0, clickCount: type === 'mouseMoved' ? 0 : 1 });
    const drag = async (pts, ms = 14) => { await mouse('mouseMoved', ...pts[0]); await mouse('mousePressed', ...pts[0]); for (const p of pts.slice(1)) { await mouse('mouseMoved', ...p, true); await sleep(ms); } await mouse('mouseReleased', ...pts.at(-1)); };
    // the right button; to: where it is dragged to, if anywhere
    const right = async (x, y, to) => { const at = to || [x, y], R = (type, a, b, buttons) => S('Input.dispatchMouseEvent', { type, x: a, y: b, button: 'right', buttons, clickCount: type === 'mouseMoved' ? 0 : 1 }); await mouse('mouseMoved', x, y); await R('mousePressed', x, y, 2); if (to) for (let k = 1; k <= 4; k++) { await R('mouseMoved', x + (to[0] - x) * k / 4, y + (to[1] - y) * k / 4, 2); await sleep(14); } await R('mouseReleased', at[0], at[1], 0); };
    // a hand doesn't wait for a slow page: moves sent at their own pace, whatever the page is doing
    const flick = async (pts, ms = 12) => { await mouse('mouseMoved', ...pts[0]); const sent = [mouse('mousePressed', ...pts[0])]; for (const p of pts.slice(1)) { sent.push(mouse('mouseMoved', ...p, true)); await sleep(ms); } sent.push(mouse('mouseReleased', ...pts.at(-1))); await Promise.all(sent); };
    const click = (x, y) => drag([[x, y]]), middle = sel => run(`(() => { const r = document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
    const finger = async (pts, ms = 14) => { const T = (type, p) => S('Input.dispatchTouchEvent', { type, touchPoints: p ? [{ x: p[0], y: p[1], id: 1 }] : [] }); await T('touchStart', pts[0]); for (const p of pts.slice(1)) { await sleep(ms); await T('touchMove', p); } await T('touchEnd'); };
    // several fingers: type is touchStart, touchMove or touchEnd, and points are all that are down, [x, y, id]
    const touches = (type, points) => S('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y, id]) => ({ x, y, id })) });
    const CODES = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46, Backspace: 8, Home: 36, End: 35, PageUp: 33, PageDown: 34, Escape: 27, Enter: 13, Tab: 9, ' ': 32, z: 90 };
    const key = async (key, modifiers = 0) => { const o = { key, code: key.length === 1 && key !== ' ' ? 'Key' + key.toUpperCase() : key, modifiers, windowsVirtualKeyCode: CODES[key] || 0 }; await S('Input.dispatchKeyEvent', key === 'Enter' ? { type: 'keyDown', text: '\r', ...o } : { type: 'rawKeyDown', ...o }); await S('Input.dispatchKeyEvent', { type: 'keyUp', ...o }); };
    const move = (x, y) => mouse('mouseMoved', x, y), type = text => S('Input.insertText', { text });      // into whatever has the focus
    const close = async () => { hears.delete(sessionId); await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {}); };
    if (path) await go(path);
    return { go, run, until, shot, mouse, move, click, right, drag, flick, finger, touches, key, type, middle, size, errors, close };
  }
  const close = async () => {
    await Promise.race([send('Browser.close').catch(() => {}), sleep(1500)]); await Promise.race([chrome.status, sleep(2500).then(() => chrome.kill()).catch(() => {})]); await server.shutdown();
    // its helpers may still be saving things, so look twice
    for (let i = 0, gone = 0; i < 20 && gone < 2; i++) { try { await Deno.remove(dir, { recursive: true }); gone = 0; } catch (e) { if (e instanceof Deno.errors.NotFound) gone++; } await sleep(120); }
  };
  return { page, send, home, close };
}

if (import.meta.main) {
  const [path, out, ...more] = Deno.args; if (!out) { console.log('deno run -A tools/look.js <page> <picture.jpg> [1366x768] [dark] [touch] [reduced] [js]'); Deno.exit(1); }
  const has = w => { const i = more.indexOf(w); if (i >= 0) more.splice(i, 1); return i >= 0; }, i = more.findIndex(a => /^\d+x\d+$/.test(a)), [w, h] = i >= 0 ? more.splice(i, 1)[0].split('x').map(Number) : [1366, 768];
  const o = { w, h, theme: has('dark') ? 'dark' : 'light', touch: has('touch'), reduced: has('reduced') }, b = await open(), p = await b.page(path, o); await sleep(1200);
  if (more[0]) { console.log(await p.run(more[0])); await sleep(900); } await p.shot(out); console.log(out, p.errors.length ? p.errors : 'no errors'); await b.close(); Deno.exit(0);
}
