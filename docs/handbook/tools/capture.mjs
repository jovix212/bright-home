// Cropped, DPR-2 guide screenshots with automatically placed pointer positions.
// usage: node shots2.mjs <outDir> <email> <password> <plan.json> <pins.json> [--prelogin]
import { spawn } from "node:child_process";
import { writeFileSync, readFileSync, existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os"; import { join } from "node:path";
const [out, email, password, planFile, pinsFile] = process.argv.slice(2);
const plan = JSON.parse(readFileSync(planFile, "utf8"));
const pins = existsSync(pinsFile) ? JSON.parse(readFileSync(pinsFile, "utf8")) : {};
const port = 9400 + Math.floor(Math.random() * 400);
const chrome = spawn("/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${mkdtempSync(join(tmpdir(), "s2-"))}`, "--hide-scrollbars", "--window-size=1440,900", "about:blank"], { stdio: "ignore" });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let t; for (let i = 0; i < 40; i++) { try { t = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(); if (t.length) break; } catch {} await sleep(250); }
const ws = new WebSocket(t.find(x => x.type === "page").webSocketDebuggerUrl); await new Promise(r => ws.addEventListener("open", r));
let id = 0; const pend = new Map(); ws.addEventListener("message", e => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } });
const send = (method, params = {}) => new Promise(r => { const i = ++id; pend.set(i, r); ws.send(JSON.stringify({ id: i, method, params })); });
const js = async e => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.result?.value;
const go = async u => { await send("Page.navigate", { url: u }); await sleep(3500); };
const base = "http://localhost:3016";
const size = s => send("Emulation.setDeviceMetricsOverride", { width: s.w ?? 1440, height: s.h ?? 900, deviceScaleFactor: 2, mobile: (s.w ?? 1440) < 768 });
const FIND = `window.__pick = (spec) => {
  let el = null;
  if (spec.sel && !spec.text) el = document.querySelector(spec.sel);
  else { const c = [...document.querySelectorAll(spec.sel || 'a,button,h1,h2,h3,h4,label,legend,summary,span,strong,p,li,div,th,select,input')]
      .filter(e => { const r = e.getBoundingClientRect(); return r.width && r.height && (e.innerText || e.value || e.placeholder || '').trim().startsWith(spec.text); });
    c.sort((a, b) => (a.getBoundingClientRect().width * a.getBoundingClientRect().height) - (b.getBoundingClientRect().width * b.getBoundingClientRect().height)); el = c[0] || null; }
  if (!el) return null; const r = el.getBoundingClientRect(); return { x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height }; };`;
await send("Page.enable");
async function shoot(shot) {
  await size(shot);
  let url = shot.url;
  if (shot.findFrom) { await go(base + shot.findFrom); url = await js(shot.find); if (!url) { console.log("MISSING", shot.name); return; } }
  if (url) await go(url.startsWith("http") ? url : base + url);
  if (shot.before) { await js(shot.before); await sleep(shot.wait ?? 1500); }
  await js(`document.querySelectorAll('nextjs-portal').forEach(e => e.remove()); ${shot.scroll ?? "window.scrollTo(0,0)"}; true`); await sleep(400);
  await js(FIND);
  let clip = shot.clip;
  if (shot.clipAround) { const r = await js(`__pick(${JSON.stringify(shot.clipAround)})`); if (r) { const p = shot.pad ?? 24; clip = { x: Math.max(0, r.x - p), y: Math.max(0, r.y - p), w: r.w + 2 * p, h: r.h + 2 * p, ...(shot.clipFix || {}) }; } }
  const vw = shot.w ?? 1440, vh = shot.h ?? 900, sy = await js("scrollY");
  clip = clip ?? { x: 0, y: sy, w: vw, h: vh };
  if (shot.clip) clip = { ...clip, y: clip.y + sy };
  const display = shot.display ?? 700; const off = 17 * clip.w / display;
  const list = [];
  for (const [i, spec] of (shot.pins || []).entries()) {
    const r = await js(`__pick(${JSON.stringify(spec)})`);
    if (!r) { console.log("  pin missing", shot.name, i + 1, JSON.stringify(spec)); continue; }
    // Placement: left (default) or right of the target, "inside" its right end, or "top" above its middle.
    let x = spec.side === "right" ? r.x + r.w + off : spec.side === "inside" ? r.x + r.w - off : spec.side === "top" ? r.x + r.w / 2 : r.x - off;
    let y = spec.side === "top" ? r.y - off * 0.7 : r.y + r.h / 2;
    x = Math.min(Math.max(x, clip.x + off * 0.9), clip.x + clip.w - off * 0.9);
    list.push({ n: spec.n ?? String(i + 1), x: +(100 * (x - clip.x) / clip.w).toFixed(1), y: +(100 * (y - clip.y) / clip.h).toFixed(1) });
  }
  const img = await send("Page.captureScreenshot", { format: "png", clip: { x: clip.x, y: clip.y, width: clip.w, height: clip.h, scale: 1 }, captureBeyondViewport: true });
  writeFileSync(join(out, `${shot.name}.png`), Buffer.from(img.result.data, "base64"));
  pins[shot.name] = { w: Math.round(clip.w), h: Math.round(clip.h), pins: list };
  console.log("ok", shot.name, Math.round(clip.w) + "x" + Math.round(clip.h), list.length + " pins");
}
const pre = plan.filter(s => s.prelogin), post = plan.filter(s => !s.prelogin);
for (const s of pre) await shoot(s);
await size({}); await go(`${base}/login`);
await js(`(() => { const set = (el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); };
  set(document.querySelector('#login-id, input[type=email]'), ${JSON.stringify(email)}); set(document.querySelector('input[type=password]'), ${JSON.stringify(password)}); document.querySelector('form').requestSubmit(); return true; })()`);
await sleep(4000);
for (const s of post) await shoot(s);
writeFileSync(pinsFile, JSON.stringify(pins, null, 1));
ws.close(); chrome.kill();
