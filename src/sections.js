/* ON-Q — hero typography, scroll-fill statement, proof cards.
 * GSAP 3.13 (ScrollTrigger + SplitText). Talks to the WebGL scene (main.js)
 * through window events:
 *   onq:intro       preloader (re)starts  → hide the hero
 *   onq:ready       film has landed       → reveal the hero
 *   onq:transition  {target: 0|1}         → hero leaves for the spiral / comes back
 */
const { gsap, ScrollTrigger, SplitText } = window;
gsap.registerPlugin(ScrollTrigger, SplitText);

const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp01 = (v) => Math.max(0, Math.min(1, v));
const NS = "http://www.w3.org/2000/svg";

// ---------------------------------------------------------------------------
// SVG marks stay vector: fetched and inlined so they can be filtered/animated
// ---------------------------------------------------------------------------
async function inlineSvgs() {
  const els = [...document.querySelectorAll("[data-svg]")];
  await Promise.all(els.map(async (el) => {
    try {
      const res = await fetch(new URL("../" + el.dataset.svg, import.meta.url));
      el.innerHTML = await res.text();
      const svg = el.querySelector("svg");
      if (!svg) return;
      svg.setAttribute("aria-hidden", "true");
      svg.setAttribute("focusable", "false");
      // wrap the drawing in a <g> so the boil filter has something to sit on
      const g = document.createElementNS(NS, "g");
      while (svg.firstChild) g.appendChild(svg.firstChild);
      svg.appendChild(g);
      el._svg = svg;
      el._g = g;
    } catch (_) { /* a missing icon must never break the page */ }
  }));
}

// ---------------------------------------------------------------------------
// 8 fps "boil": every 125 ms each active mark swaps its displacement seed and
// jitters a hair — the hand-drawn, stop-motion twitch.
// ---------------------------------------------------------------------------
const boiling = new Set();
let boilFrame = 0;
function boil(el, on) {
  if (!el) return;
  if (on && !REDUCED) boiling.add(el);
  else {
    boiling.delete(el);
    el._g && el._g.removeAttribute("filter");
    if (el._svg) el._svg.style.transform = "";
  }
}
// rate, twitch and warp come from the controls (Icons · hand-drawn)
let boilAcc = 0;
function boilStep() {
  boilFrame = (boilFrame + 1) % 3;
  const j = opt("iconJitter");
  for (const el of boiling) {
    el._g && el._g.setAttribute("filter", `url(#boil-${boilFrame})`);
    if (el._svg) {
      const r = (Math.random() - 0.5) * 3.2 * j;
      const x = (Math.random() - 0.5) * 1.4 * j;
      const y = (Math.random() - 0.5) * 1.4 * j;
      el._svg.style.transform = `translate(${x}px, ${y}px) rotate(${r}deg)`;
    }
  }
}
gsap.ticker.add((t, dms) => {
  boilAcc += (dms || 16) / 1000;
  const frame = 1 / Math.max(1, opt("iconFps"));
  if (boilAcc < frame) return;
  boilAcc = boilAcc % frame;
  boilStep();
});
function applyIconWarp() {
  document.querySelectorAll('.sr-defs filter[id^="boil-"] feDisplacementMap').forEach((d) => d.setAttribute("scale", opt("iconWarp")));
}
// stepped (stop-motion) ease for hand-drawn marks: as many steps as frames at the icon rate
const stepsFor = (dur) => `steps(${Math.max(1, Math.round(dur * opt("iconFps")))})`;

// ---------------------------------------------------------------------------
// LIVE PARAMS — the controls panel (main.js, press H) owns them; read lazily
// ---------------------------------------------------------------------------
const lerp = (a, b, k) => a + (b - a) * k;
// a marker stroke as a filled ribbon: thin start → full → thin end; while it is
// still being drawn (prog < 1) its head narrows to a pen tip
function taperD(pts, lw, prog = 1, ends = 0.14) {
  const n = pts.length;
  if (n < 2 || prog <= 0) return "";
  const acc = [0];
  for (let i = 1; i < n; i++) acc.push(acc[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const Lf = acc[n - 1] || 1, Ld = Lf * Math.min(1, prog);
  const P2 = [], S2 = [];
  for (let i = 0; i < n; i++) {
    if (acc[i] <= Ld) { P2.push(pts[i]); S2.push(acc[i]); continue; }
    const f = (Ld - acc[i - 1]) / Math.max(1e-6, acc[i] - acc[i - 1]);
    P2.push([lerp(pts[i - 1][0], pts[i][0], f), lerp(pts[i - 1][1], pts[i][1], f)]); S2.push(Ld); break;
  }
  const m = P2.length; if (m < 2) return "";
  const L = [], R = [];
  for (let i = 0; i < m; i++) {
    const a = P2[Math.max(0, i - 1)], b = P2[Math.min(m - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const s = S2[i];
    const hw = (lw / 2) * Math.pow(Math.max(0.04, Math.min(1, s / (ends * Lf), (Lf - s) / (ends * Lf))), 0.6)
      * (prog < 1 ? Math.min(1, 0.12 + (Ld - s) / (0.05 * Lf)) : 1);
    L.push([P2[i][0] - ty * hw, P2[i][1] + tx * hw]); R.push([P2[i][0] + ty * hw, P2[i][1] - tx * hw]);
  }
  const f2 = (q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  return "M" + L.map(f2).join(" L") + " L" + R.reverse().map(f2).join(" L") + " Z";
}
const DEF = { reelGrain: 0.45, reelSheen: 0.3, oneSnap: true, loopExit: "film", oneLen: 820, oneNeck: 40, oneExit: 0.17, guidesOne: true, workFilm: true, loopTickOn: "#6f6b64", loopTickPulse: 14, svcStep: 60, svcLead: 0.9, svcCurve: 0.62, svcDim: 0.7, svcSnap: true, guidesServices: true, loopSpokeW: 12, thumbSepia: true, filmReveal: "line", orbitStyle: "ruler", paintRows: 16, paintWMin: 34, paintWMax: 120, paintWobble: 9, workSepiaOn: false, perfSize: 0.55, guides: "all", paintHot: true, paintTip: 0.05, paintLag: 0.3, gapParallax: false, filmChroma: 0, filmLens: 0.3, filmLensHold: 0.16, filmParallax: 0.08, paintLead: 0.34, carLine: 14, replay: true, titleReveal: "melt", meltSpeed: 26, meltAmt: 1.5, meltGrow: 7, meltSpread: 3, titleDir: "down", liqDur: 1.4, liqStagger: 0.25, liqBlur: 4, liqGoo: 30,
  liqNoise: 22, liqSoft: 40, stScroll: 200, stSize: 1.2, stSmooth: 0.07, stFx: "liquid", stBlur: 3.2, stNoise: 11,
  dryOn: true, dryRough: 2.6, dryWobble: 0.045, dryGaps: 0.13, dryGrain: 0.89, dryStreak: 0.4,
  iconFps: 8, iconJitter: 0.6, iconWarp: 1.4, blinkEvery: 14 };
const opt = (k) => { const P = window.__onqP; return P && P[k] !== undefined ? P[k] : DEF[k]; };
// heat spreads to the neighbouring letters (≈3 each side, falling off), so the
// melt reads as a small liquid group around the front — not one letter, not a word
const spreadW = (d) => { const r = Math.max(0, opt("meltSpread")); return d === 0 ? 1 : d > r ? 0 : Math.pow(1 - d / (r + 1), 1.2); };
function spreadHeat(src) {
  const r = Math.ceil(Math.max(0, opt("meltSpread"))), out = new Array(src.length).fill(0);
  for (let i = 0; i < src.length; i++) {
    const v = src[i]; if (v <= 0) continue;
    for (let d = -r; d <= r; d++) { const j = i + d; if (j < 0 || j >= src.length) continue; const w = v * spreadW(Math.abs(d)); if (w > out[j]) out[j] = w; }
  }
  return out;
}
let REMK = 1;                                          // 1 at the 1440 frame (1rem = 16px)
const measureRem = () => { REMK = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16 || 1; };
measureRem();
window.addEventListener("resize", measureRem);

// ---------------------------------------------------------------------------
// LIQUID — the "gooey" type look (metaballs): blur the glyphs so neighbours
// bleed into each other, then crush the alpha back to a hard edge
// (feColorMatrix threshold). A little noise displacement makes it run like
// paint. Reveal = a soft gradient front sweeps the line (CSS mask on the
// line, the filter on its wrapper) while blur + wobble drain to 0, so the
// letters condense out of a blob and settle crisp. Filter removed when done.
// ---------------------------------------------------------------------------
const DEFS = document.querySelector(".sr-defs defs");
let liqSeq = 0;
function makeLiqFilter([x, y, w, h] = [-12, -45, 124, 190]) {
  const id = `liq-${liqSeq++}`;
  const f = document.createElementNS(NS, "filter");
  f.setAttribute("id", id);
  f.setAttribute("x", `${x}%`); f.setAttribute("y", `${y}%`);
  f.setAttribute("width", `${w}%`); f.setAttribute("height", `${h}%`);
  f.setAttribute("color-interpolation-filters", "sRGB");
  f.innerHTML =
    `<feTurbulence type="fractalNoise" baseFrequency="0.011 0.034" numOctaves="2" seed="${3 + liqSeq * 7}" result="n"/>` +
    `<feDisplacementMap in="SourceGraphic" in2="n" scale="0" xChannelSelector="R" yChannelSelector="G" result="d"/>` +
    `<feGaussianBlur in="d" stdDeviation="0" result="b"/>` +
    `<feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 1 0"/>`;
  DEFS.appendChild(f);
  const [, disp, blur, cm] = f.children;
  const o = {
    id, b: -1, d: -1, a: -1, busy: false,
    set(b, d) {
      if (Math.abs(b - o.b) > 0.01) { o.b = b; blur.setAttribute("stdDeviation", b.toFixed(2)); }
      if (Math.abs(d - o.d) > 0.05) { o.d = d; disp.setAttribute("scale", d.toFixed(2)); }
    },
    // edge sits where blurred alpha = 0.45; m scales the alpha INSIDE the
    // threshold, so a letter with m → 0 shrinks to its densest core and vanishes
    goo(a, m = 1) {
      const key = a * 1000 + Math.round(m * 200);
      if (key === o.a) return;
      o.a = key;
      cm.setAttribute("values", `1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 ${(a * m).toFixed(3)} ${(0.5 - a * 0.45).toFixed(2)}`);
    },
  };
  return o;
}

// a title = its designed lines, each inside a .line-mask wrapper
const TG = [];
function titleGroup(lines) {
  const g = { lines: lines.map((line) => ({ line, wrap: line.parentElement, f: null })), shown: false, tl: null };
  TG.push(g);
  return g;
}
const isLiquid = () => revealMode() === "liquid";
function liqClear(L) {
  L.wrap.style.filter = "";
  L.wrap.classList.remove("liq-wrap");
  L.line.classList.remove("liq-line");
  L.line.style.translate = "";
}
function liqPrep(L, up) {
  L.f = L.f || makeLiqFilter();
  L.f.goo(opt("liqGoo"));
  gsap.set(L.line, { yPercent: 0 });
  L.wrap.classList.add("liq-wrap");
  L.line.classList.add("liq-line");
  L.line.style.setProperty("--liq-to", up ? "to top" : "to bottom");
  L.line.style.setProperty("--liq-soft", `${opt("liqSoft")}%`);
  L.wrap.style.filter = `url(#${L.f.id})`;
}
function liqApply(L, p, up) {
  const q = 1 - p;
  L.line.style.setProperty("--lp", `${(p * (100 + opt("liqSoft"))).toFixed(2)}%`);
  L.f.set(opt("liqBlur") * REMK * Math.pow(q, 1.2), opt("liqNoise") * REMK * q * q);
  L.line.style.translate = `0 ${((up ? 1 : -1) * 0.08 * q).toFixed(3)}em`;   // drips in along the flow
}
// MELT — the statement's liquid as a reveal: a front runs through the letters;
// each letter condenses out of nothing (its alpha ramps up under the gooey
// threshold, so it grows like a drop), flashes brand red at the front, and the
// word it sits in melts (blur + wobble) and settles crisp as it cools.
const MELT = { groups: new Set(), pool: [] };
function meltPrep(g) {
  if (g.melt) return g.melt;
  const chars = [];
  g.lines.forEach((L) => {
    const sp = SplitText.create(L.line, { type: "words,chars", charsClass: "mchar", wordsClass: "mword", ignore: ".ul__mark" });
    sp.chars.forEach((el) => chars.push({ el, s: 0, a: -1, hot: false, f: null }));
  });
  g.melt = { chars, p: 1, up: false, out: false };
  return g.melt;
}
// per LETTER: each one has its own gooey filter while it forms / is warm.
// Forming = its alpha rises INSIDE the threshold under a heavy blur, so it
// grows out of nothing from the densest part of its strokes ("вжух"), then the
// blur drains and it settles crisp. Out = the same backwards, wobbling more and
// drifting up — it shrinks into nothing like smoke.
const MELT_POOL_MAX = 48;
function meltFilter(it) {
  if (!it.f) {
    it.f = MELT.pool.find((f) => !f.busy) || (MELT.pool.length < MELT_POOL_MAX ? (MELT.pool[MELT.pool.length] = makeLiqFilter([-60, -40, 220, 180])) : null);
    if (it.f) { it.f.busy = true; it.el.style.filter = `url(#${it.f.id})`; }
  }
  return it.f;
}
function meltRelease(it) {
  if (it.f) { it.f.busy = false; it.f = null; }
  it.el.style.filter = "";
}
function meltRender(g, dt = 0) {
  const m = g.melt, N = m.chars.length;
  const RAMP = 2.5;                                       // a letter grows over ~2.5 letters of front travel
  const n = m.p * (N + RAMP);
  const k = opt("meltAmt") * REMK;
  let warm = false;
  // pass 1: alpha + heat per letter (in reading order)
  m.chars.forEach((it, idx) => {
    const i = m.up ? N - 1 - idx : idx;
    const a = Math.min(1, Math.max(0, (n - i) / RAMP));
    const hot = !m.out && a > 0 && a < 1 && m.p > 0 && m.p < 1;
    if (hot !== it.hot) { it.hot = hot; it.el.classList.toggle("is-hot", hot); }
    const target = hot ? 1 : 0;
    it.s += (target - it.s) * (1 - Math.exp(-(target > it.s ? 18 : 2.6) * dt));
    if (it.s < 0.002 && !hot) it.s = 0;
    it.a = a;
  });
  // pass 2: heat spreads to ~3 neighbours, then each warm letter gets its filter
  const heat = spreadHeat(m.chars.map((it) => it.s));
  m.chars.forEach((it, idx) => {
    const a = it.a, s = heat[idx];
    const forming = a > 0 && a < 1;
    if (forming || s > 0.015) {
      warm = true;
      const f = meltFilter(it);
      const grow = 1 - a;
      if (f) {
        f.goo(opt("liqGoo"), a);
        f.set(k * (opt("stBlur") * s + opt("meltGrow") * grow), k * (opt("stNoise") * (s + (m.out ? 2.2 : 0.7) * grow)));
        it.el.style.opacity = "";
      } else it.el.style.opacity = a.toFixed(3);             // pool exhausted: plain fade
    } else {
      meltRelease(it);
      it.el.style.opacity = a >= 1 ? "" : a <= 0 ? "0" : a.toFixed(3);
    }
    it.el.style.translate = m.out && a < 1 ? `0 ${(-0.14 * (1 - a)).toFixed(3)}em` : "";   // smoke drifts up
  });
  return warm;
}
function meltStop(g) {
  const m = g.melt;
  if (!m) return;
  MELT.groups.delete(g);
  m.chars.forEach((it) => {
    meltRelease(it);
    it.s = 0; it.a = -1; it.hot = false;
    it.el.classList.remove("is-hot");
    it.el.style.opacity = ""; it.el.style.translate = "";
  });
}
gsap.ticker.add((t, dms) => {
  const dt = Math.min(0.05, (dms || 16) / 1000);
  for (const g of MELT.groups) {
    const warm = meltRender(g, dt);
    const running = g.tl && g.tl.isActive();
    if (!warm && !running) {
      MELT.groups.delete(g);
      if (g.melt.p >= 1) meltStop(g);                    // fully in: hand back clean letters
    }
  }
});
const revealMode = () => (REDUCED ? "mask" : opt("titleReveal"));

function titleSet(g, shown) {
  g.tl && g.tl.kill();
  g.tl = null;
  g.shown = shown;
  const mode = revealMode();
  if (g.melt) meltStop(g);
  if (mode === "melt") {
    const m = meltPrep(g);
    g.lines.forEach((L) => { liqClear(L); gsap.set(L.line, { yPercent: 0 }); L.wrap.classList.add("liq-wrap"); });
    m.p = shown ? 1 : 0;
    m.out = false;
    meltRender(g, 0);
    if (shown) meltStop(g);
    return;
  }
  const liquid = isLiquid();
  g.lines.forEach((L) => {
    liqClear(L);
    if (liquid) {
      gsap.set(L.line, { yPercent: 0 });
      if (!shown) { L.line.classList.add("liq-line"); L.line.style.setProperty("--lp", "0%"); }
    } else gsap.set(L.line, { yPercent: shown ? 0 : 115 });
  });
}
function titleIn(g, { dur = 1.15, stagger = 0.1 } = {}) {
  g.tl && g.tl.kill();
  g.shown = true;
  const tl = gsap.timeline();
  g.tl = tl;
  if (revealMode() === "melt") {
    const m = meltPrep(g);
    g.lines.forEach((L) => { liqClear(L); gsap.set(L.line, { yPercent: 0 }); L.wrap.classList.add("liq-wrap"); });
    m.up = opt("titleDir") === "up";
    m.out = false;
    m.p = 0;
    meltRender(g, 0);
    MELT.groups.add(g);
    // keep the group on the melt ticker for as long as the front is moving
    const keep = () => MELT.groups.add(g);
    tl.to(m, { p: 1, duration: (m.chars.length + 2.5) / opt("meltSpeed"), ease: "none", onStart: keep, onUpdate: keep, onComplete: keep });
    return tl;
  }
  if (g.melt) meltStop(g);
  if (!isLiquid()) {
    g.lines.forEach(liqClear);
    tl.fromTo(g.lines.map((L) => L.line), { yPercent: 115 }, { yPercent: 0, duration: dur, ease: "expo.out", stagger });
    return tl;
  }
  const up = opt("titleDir") === "up";
  const order = up ? [...g.lines].reverse() : g.lines;
  order.forEach((L, i) => {
    liqPrep(L, up);
    liqApply(L, 0, up);
    const st = { p: 0 };
    tl.to(st, { p: 1, duration: opt("liqDur"), ease: "power2.out", onUpdate: () => liqApply(L, st.p, up), onComplete: () => liqClear(L) }, i * opt("liqStagger"));
  });
  return tl;
}
function titleOut(g) {
  g.tl && g.tl.kill();
  g.shown = false;
  const tl = gsap.timeline();
  g.tl = tl;
  if (revealMode() === "melt") {
    const m = meltPrep(g);
    m.out = true;                                           // smoke: shrinks to nothing, drifting up
    MELT.groups.add(g);
    const keep = () => MELT.groups.add(g);
    tl.to(m, { p: 0, duration: ((m.chars.length + 2.5) / opt("meltSpeed")) * 0.6, ease: "power1.in", onStart: keep, onUpdate: keep, onComplete: keep });
    return tl;
  }
  if (!isLiquid()) {
    tl.to(g.lines.map((L) => L.line), { yPercent: -115, duration: 0.6, ease: "power3.in", stagger: 0.05 });
    return tl;
  }
  const up = opt("titleDir") === "up";
  const order = up ? g.lines : [...g.lines].reverse();   // melts away against the flow
  order.forEach((L, i) => {
    liqPrep(L, up);
    const st = { p: 1 };
    tl.to(st, { p: 0, duration: opt("liqDur") * 0.5, ease: "power2.in", onUpdate: () => liqApply(L, st.p, up) }, i * opt("liqStagger") * 0.4);
  });
  return tl;
}

// REPLAY — reveals are one-shot; with "Replay when back in view" on (controls),
// a block resets once it is fully off screen and plays again when it returns.
function replayable(trigger, start, play, reset) {
  let played = false;
  const go = () => { if (!played) { played = true; play(); } };
  const back = () => { if (played && opt("replay")) { played = false; reset(); } };
  ScrollTrigger.create({ trigger, start, onEnter: go });
  ScrollTrigger.create({ trigger, start: "top bottom", end: "bottom top", onLeave: back, onLeaveBack: back, onEnterBack: go });
}

// ---------------------------------------------------------------------------
// DRY MARKER — hover marks (card hatch, CTA fill, film hatch, nav underline,
// receipt ring) get a worn felt-tip look: torn, wobbly edges (displacement)
// and a nib that skips (noise-thresholded holes through the ink).
// ---------------------------------------------------------------------------
const DRY = {};
function buildDry() {
  const mk = (id, seed) => {
    const f = document.createElementNS(NS, "filter");
    f.setAttribute("id", id);
    f.setAttribute("x", "-8%"); f.setAttribute("y", "-8%"); f.setAttribute("width", "116%"); f.setAttribute("height", "116%");
    f.setAttribute("color-interpolation-filters", "sRGB");
    f.innerHTML =
      `<feTurbulence type="fractalNoise" baseFrequency="0.045" numOctaves="3" seed="${seed}" result="w"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="w" scale="2" xChannelSelector="R" yChannelSelector="G" result="r"/>` +
      `<feTurbulence type="fractalNoise" baseFrequency="0.5 0.17" numOctaves="3" seed="${seed + 7}" result="g"/>` +
      `<feColorMatrix in="g" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  9 0 0 0 -3" result="h"/>` +
      `<feComposite in="r" in2="h" operator="in"/>`;
    DEFS.appendChild(f);
    const c = f.children;
    return { warp: c[0], disp: c[1], grain: c[2], cm: c[3] };
  };
  DRY.full = mk("dry", 4);
  DRY.lite = mk("dry-lite", 21);                       // thin lines: rougher edge, fewer skips
  applyDry();
}
function applyDry() {
  if (!DRY.full) return;
  const set = (d, gaps, rough) => {
    d.warp.setAttribute("baseFrequency", opt("dryWobble"));
    d.disp.setAttribute("scale", rough.toFixed(2));
    const g = opt("dryGrain");
    d.grain.setAttribute("baseFrequency", `${g.toFixed(3)} ${(g * opt("dryStreak")).toFixed(3)}`);
    const K = 9, c = 0.26 + gaps * 0.3;              // holes where the noise < c
    d.cm.setAttribute("values", `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${K} 0 0 0 ${(-K * c).toFixed(3)}`);
  };
  set(DRY.full, opt("dryGaps"), opt("dryRough"));
  set(DRY.lite, opt("dryGaps") * 0.4, opt("dryRough") * 0.6);
  document.body.classList.toggle("dry-on", !!opt("dryOn"));
}

// ---------------------------------------------------------------------------
// 01 · HERO — lines rise out of masks; star + wave underline draw at 8 fps
// ---------------------------------------------------------------------------
const hero = document.getElementById("hero");
const H = {};
function prepHero() {
  H.title = [...hero.querySelectorAll(".hero__line")];
  H.title.forEach((line) => {                         // one mask per designed line
    const mask = document.createElement("span");
    mask.className = "line-mask";
    mask.style.display = "block";
    line.parentNode.insertBefore(mask, line);
    mask.appendChild(line);
  });
  H.sub = SplitText.create(hero.querySelector(".hero__sub"), { type: "lines", mask: "lines" }).lines;
  H.side = [...hero.querySelectorAll(".hero__side")].map((el) => SplitText.create(el, { type: "lines", mask: "lines" }).lines).flat();
  H.tg = titleGroup(H.title);
  H.star = hero.querySelector(".hero__star");
  H.wave = hero.querySelector(".hero__title .ul__mark");
  titleSet(H.tg, false);
  gsap.set([...H.sub, ...H.side], { yPercent: 110 });
  gsap.set(H.star, { scale: 0, rotate: -30, transformOrigin: "60% 60%" });
  gsap.set(H.wave, { clipPath: "inset(0 100% 0 0)" });
}

let heroTl = null;
let heroShown = false;
function heroIn() {
  if (heroShown || !hero) return;
  heroShown = true;
  hero.classList.add("is-in");
  heroTl && heroTl.kill();
  boil(H.star, true);
  boil(H.wave, true);
  const titleTl = titleIn(H.tg, { dur: 1.15, stagger: 0.1 });
  // rule: text first, then the hand-drawn marks next to it
  const textDone = titleTl.duration();
  heroTl = gsap.timeline({ defaults: { overwrite: "auto" } })
    .add(titleTl, 0)
    .to(H.star, { scale: 1, rotate: 0, duration: 0.42, ease: stepsFor(0.42) }, textDone)
    .to(H.wave, { clipPath: "inset(0 0% 0 0)", duration: 0.75, ease: stepsFor(0.75) }, textDone + 0.12)
    .to(H.sub, { yPercent: 0, duration: 0.95, ease: "expo.out", stagger: 0.07 }, 0.5)
    .to(H.side, { yPercent: 0, duration: 0.85, ease: "expo.out", stagger: 0.06 }, 0.65);
  if (REDUCED) heroTl.progress(1);
}
function heroOut(instant) {
  if (!hero) return;
  if (!heroShown && !instant) return;
  heroShown = false;
  heroTl && heroTl.kill();
  const done = () => { hero.classList.remove("is-in"); boil(H.star, false); boil(H.wave, false); };
  if (instant || REDUCED) {
    titleSet(H.tg, false);
    gsap.set([...H.sub, ...H.side], { yPercent: 110 });
    gsap.set(H.star, { scale: 0 });
    gsap.set(H.wave, { clipPath: "inset(0 100% 0 0)" });
    done();
    return;
  }
  heroTl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: done })
    .add(titleOut(H.tg), 0.15)                          // the marks go first, then the text fades out like smoke
    .to(H.wave, { clipPath: "inset(0 0 0 100%)", duration: 0.35, ease: stepsFor(0.35) }, 0)
    .to(H.star, { scale: 0, rotate: 25, duration: 0.3, ease: stepsFor(0.3) }, 0.05)
    .to([...H.sub, ...H.side], { yPercent: -110, duration: 0.5, ease: "power3.in", stagger: 0.03 }, 0)
    // park them below again so the next reveal rises from the same side
    .call(() => titleSet(H.tg, false))
    .set([...H.sub, ...H.side], { yPercent: 110 })
    .set(H.wave, { clipPath: "inset(0 100% 0 0)" });
}

// ---------------------------------------------------------------------------
// 03 · STATEMENT — fills from grey to cream with scroll; the fill front
// flickers Fire Red; the quote underline draws when the fill completes
// ---------------------------------------------------------------------------
const statement = document.getElementById("statement");
const F = { chars: [], target: 0, cur: 0, n: -1, done: false };
function prepStatement() {
  const split = SplitText.create(statement, { type: "words,chars", charsClass: "char", ignore: ".ul__mark, .eye" });
  F.chars = split.chars;
  // the eye after "watch," appears once the fill has reached it
  F.eye = statement.querySelector(".eye");
  F.eyeAt = F.eye ? F.chars.filter((c) => c.compareDocumentPosition(F.eye) & Node.DOCUMENT_POSITION_FOLLOWING).length : -1;
  F.mark = statement.querySelector(".ul__mark");
  F.markAt = F.chars.length - "foryou.".length;        // first char of "for you."
  statement.appendChild(F.mark); // SplitText wraps it in a word box — keep it on the heading so Figma coords hold
  applyStSize();
  // sticky: the statement docks in the middle of the screen and only fills
  // while it is pinned (scroll length = "Pinned scroll (vh)" in the controls)
  ScrollTrigger.create({
    trigger: statement,
    pin: !REDUCED,
    start: "center center",
    end: () => `+=${(window.innerHeight * opt("stScroll")) / 100}`,
    invalidateOnRefresh: true,
    // one-shot by default: the fill only moves forward (Replay toggle: follows the scroll)
    onUpdate: (self) => { F.target = opt("replay") ? self.progress : Math.max(F.target, self.progress); },
    onLeave: () => { F.target = 1; },
    onLeaveBack: () => { if (opt("replay")) F.target = 0; },
  });
  gsap.ticker.add(fillTick);
  ScrollTrigger.create({
    trigger: statement, start: "top 75%", end: () => `+=${window.innerHeight * (0.25 + opt("stScroll") / 100)}`,
    invalidateOnRefresh: true,
    onUpdate: (self) => { SX.stProg = self.progress; },
  });
  measureStretch();
  buildStPath();
  ScrollTrigger.addEventListener("refresh", buildStPath);
  gsap.ticker.add(stretchTick);
  ScrollTrigger.addEventListener("refresh", measureStretch);   // re-measure on resize / layout changes
}
function applyStSize() { statement.style.setProperty("--st-k", opt("stSize")); }
// --- letter fx at the fill front ---
// Each char keeps a "heat" s: it rises fast while the char is at the fill
// front (.is-hot) and drains over ~1 s after. Two looks, picked in the
// controls (Statement → Letter effect):
//  · liquid  — the word around the front melts (gooey blur + wobble scaled by
//              s, same filter as the titles) and settles crisp as it cools
//  · stretch — the hot letter widens and the rest of its row slides aside
const SX = { k: 1.6, items: [], words: [], pool: [], active: false, dirty: false, laid: false };
// the carousel's marker line comes back here: in from the right edge, over the
// text, down the left, under it, up the right, and curls in to the centre —
// drawn as the statement fills
function buildStPath() {
  let svg = statement.querySelector(".st-path");
  if (!svg) {
    svg = document.createElementNS(NS, "svg"); svg.setAttribute("class", "st-path"); svg.setAttribute("aria-hidden", "true");
    svg.appendChild(document.createElementNS(NS, "path")); statement.appendChild(svg);
  }
  const w = statement.offsetWidth, h = statement.offsetHeight, vw = document.documentElement.clientWidth;
  const pad = h * 0.32;
  // v26: the line comes in from the wall of cards (right, above), crosses the
  // centre over the text, runs down the left side round it and on down to the logos
  const P = [[w + pad * 0.7, -pad * 1.9], [w * 0.7, -pad * 0.95], [w * 0.32, -pad * 0.8], [-pad * 0.75, h * 0.12],
    [-pad * 0.95, h * 0.72], [w * 0.08, h + pad * 1.3], [w * 0.22, h + pad * 3.6]];
  // Catmull-Rom → cubic Béziers (smooth, few joints)
  let d = `M ${P[0][0].toFixed(1)} ${P[0][1].toFixed(1)}`;
  for (let i = 0; i < P.length - 1; i++) {
    const p0 = P[i - 1] || P[i], p1 = P[i], p2 = P[i + 1], p3 = P[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C ${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const big = Math.max(vw, h) * 2;
  svg.setAttribute("viewBox", `${-big} ${-big} ${2 * big + w} ${2 * big + h}`);
  svg.style.left = `${-big}px`; svg.style.top = `${-big}px`; svg.style.width = `${2 * big + w}px`; svg.style.height = `${2 * big + h}px`;
  const path = svg.firstChild; path.setAttribute("d", d);
  const L = path.getTotalLength(); path.style.strokeDasharray = `${L} ${L}`; SX.stLen = L; SX.stPath = path;
  path.style.strokeDashoffset = String(L * (1 - (SX.stProg || 0)));
}
// where the line starts, on screen — the wall's line (js/ribbon.js) runs into it
window.__onqStPath = () => {
  const p = SX.stPath;
  if (!p || !p.isConnected) return null;
  const pt = p.getPointAtLength(0), m = p.getScreenCTM();
  return m ? [pt.x * m.a + pt.y * m.c + m.e, pt.x * m.b + pt.y * m.d + m.f] : null;
};
function measureStretch() {
  SX.active = !REDUCED;
  if (!SX.active) return;
  const els = [...statement.querySelectorAll(".char")];
  els.forEach((el) => (el.style.transform = ""));
  SX.laid = false;
  SX.items.forEach((it) => { if (it.f) { it.f.busy = false; it.f = null; } it.el.style.filter = ""; });
  const top = statement.getBoundingClientRect().top;
  const lineH = parseFloat(getComputedStyle(statement).fontSize) * 0.82;
  const words = new Map();
  SX.items = els.map((el) => {
    const r = el.getBoundingClientRect();
    const isChar = el.classList.contains("char");
    const it = { el, w: r.width, row: Math.floor((r.top + r.height / 2 - top) / lineH), isChar, s: 0 };
    const wEl = isChar && el.parentElement !== statement ? el.parentElement : null;
    if (wEl) {
      if (!words.has(wEl)) words.set(wEl, { el: wEl, items: [], f: null });
      words.get(wEl).items.push(it);
    }
    return it;
  });
  SX.words = [...words.values()];
}
function stretchTick(t, dms) {
  if (!SX.active || !SX.items.length) return;
  const fx = opt("stFx");
  const doStretch = fx === "stretch" || fx === "both";
  const doLiquid = fx === "liquid" || fx === "both";
  const dt = Math.min(0.05, (dms || 16) / 1000);
  let moving = false;
  for (const it of SX.items) {
    const target = it.isChar && it.el.classList.contains("is-hot") ? 1 : 0;
    const rate = target > it.s ? 18 : 2.6;                // snap open, ease back over ~1 s
    const ns = it.s + (target - it.s) * (1 - Math.exp(-rate * dt));
    if (Math.abs(ns - it.s) > 0.0005 || ns > 0.002) moving = true;
    it.s = ns < 0.002 && target === 0 ? 0 : ns;
  }
  // liquid: a pool of filters goes to the LETTERS that are still warm — the
  // melt runs letter by letter with the fill, the rest of the word stays put
  const heat = spreadHeat(SX.items.map((it) => (it.isChar ? it.s : 0)));
  SX.items.forEach((it, idx) => {
    const s = heat[idx];
    if (doLiquid && it.isChar && s > 0.015) {
      if (!it.f) {
        it.f = SX.pool.find((f) => !f.busy) || (SX.pool.length < 32 ? (SX.pool[SX.pool.length] = makeLiqFilter([-60, -40, 220, 180])) : null);
        if (it.f) { it.f.busy = true; it.el.style.filter = `url(#${it.f.id})`; }
      }
      if (it.f) { it.f.goo(opt("liqGoo")); it.f.set(opt("stBlur") * REMK * s, opt("stNoise") * REMK * s); }
    } else if (it.f) { it.f.busy = false; it.f = null; it.el.style.filter = ""; }
  });
  if (!doStretch) {
    if (SX.laid) { SX.items.forEach((it) => (it.el.style.transform = "")); SX.laid = false; }
    return;
  }
  if (!moving && !SX.dirty && SX.laid) return;
  SX.dirty = moving;
  SX.laid = true;
  // stretch: lay each row out again with the extra widths
  const rows = new Map();
  for (const it of SX.items) {
    if (!rows.has(it.row)) rows.set(it.row, []);
    rows.get(it.row).push(it);
  }
  for (const row of rows.values()) {
    const extra = row.map((it) => it.s * (SX.k - 1) * it.w);
    const total = extra.reduce((a, b) => a + b, 0);
    let cum = 0;
    row.forEach((it, i) => {
      const tx = cum + extra[i] / 2 - total / 2;
      cum += extra[i];
      const sx = it.isChar ? 1 + it.s * (SX.k - 1) : 1;
      it.el.style.transform = Math.abs(tx) < 0.05 && sx === 1 ? "" : `translateX(${tx.toFixed(2)}px)` + (sx !== 1 ? ` scaleX(${sx.toFixed(3)})` : "");
    });
  }
}

function fillTick() {
  F.cur += (F.target - F.cur) * (REDUCED ? 1 : opt("stSmooth"));
  if (SX.stPath) SX.stPath.style.strokeDashoffset = String(SX.stLen * (1 - (SX.stProg || 0)));
  if (Math.abs(F.target - F.cur) < 0.0005) F.cur = F.target;
  const total = F.chars.length;
  const n = Math.round(F.cur * (total + 2) * 10) / 10; // fill front, in chars
  if (n === F.n) return;
  F.n = n;
  for (let i = 0; i < total; i++) {
    const c = F.chars[i];
    const on = i < n - 1.5;
    const hot = !on && i < n;                            // 1–2 chars at the front
    c.classList.toggle("is-on", on);
    c.classList.toggle("is-hot", hot);
  }
  if (F.eye) {
    const eyeOn = n >= F.eyeAt - 1.5;                     // as the last letters of "watch," fill
    if (eyeOn !== F.eyeOn) {
      F.eyeOn = eyeOn; F.eye.classList.toggle("is-on", eyeOn); boil(F.eye, eyeOn);
      gsap.delayedCall(0.7, measureStretch);                // the words moved apart: stretch re-reads them
    }
  }
  // the quote underline draws while "for you." is filling, not after
  const markOn = n >= F.markAt + 4;                       // front on "you."
  if (markOn !== F.markOn) {
    F.markOn = markOn;
    gsap.to(F.mark, markOn
      ? { clipPath: "inset(0 0% 0 0)", duration: 0.7, ease: stepsFor(0.7), overwrite: true }
      : { clipPath: "inset(0 100% 0 0)", duration: 0.3, ease: stepsFor(0.3), overwrite: true });
    boil(F.mark, markOn);
  }
  const complete = F.cur > 0.985;
  if (complete !== F.done) {
    F.done = complete;
    if (complete) tryOpenStats();
  }
}

// ---------------------------------------------------------------------------
// 03 · STATS — the strip unrolls left → right like a carpet: a rolled cylinder
// rides the reveal edge and lays the strip down flat behind it. Cards don't
// rotate — they are printed on the strip, so they just come out from under
// the roll (with a hint of drag as they leave it).
// Opens once the fill is done AND the strip is ≥ 20% into the viewport.
// ---------------------------------------------------------------------------
const stats = document.getElementById("stats");
const S = { inView: false, open: false, tl: null };
function prepStats() {
  S.cards = [...stats.querySelectorAll(".stat__in")];
  stats.style.setProperty("--clip", "100%");
  stats.style.setProperty("--edge", "0%");
  // 20% of the strip is in view; one-shot unless "Replay" is on in the controls
  replayable(stats, "top 80%", () => { S.inView = true; tryOpenStats(); }, () => {
    S.inView = false; S.open = false;
    S.tl && S.tl.kill(); S.tl = null;
    stats.style.setProperty("--clip", "100%");
    stats.style.setProperty("--edge", "0%");
    stats.style.setProperty("--ro", "0");
    gsap.set(S.cards, { xPercent: 0 });
  });
  // hover: icons twitch at 8 fps only while hovered
  stats.querySelectorAll(".stat").forEach((card) => {
    const icons = card.querySelectorAll(".boil");
    card.addEventListener("mouseenter", () => S.open && icons.forEach((i) => boil(i, true)));
    card.addEventListener("mouseleave", () => icons.forEach((i) => boil(i, false)));
  });
}
function tryOpenStats() {
  if (!S.inView || !F.done || S.open) return;
  S.open = true;
  S.tl && S.tl.kill();
  const p = { e: 0 };
  const set = () => {
    const e = p.e;
    stats.style.setProperty("--clip", `${(1 - e) * 100}%`);
    stats.style.setProperty("--edge", `${e * 100}%`);
    stats.style.setProperty("--rw", `${0.5 + 3.2 * (1 - e)}rem`);       // the roll thins out
    stats.style.setProperty("--ro", `${Math.min(1, e * 30, (1 - e) * 8)}`);
  };
  set();
  S.tl = gsap.timeline()
    .to(p, { e: 1, duration: 1.8, ease: "power2.inOut", onUpdate: set }, 0)
    // each card is dragged a touch toward the roll and settles as it's laid down
    .fromTo(S.cards, { xPercent: 4 }, { xPercent: 0, duration: 1.1, ease: "power3.out", stagger: 0.42 }, 0.05);
  if (REDUCED) S.tl.progress(1);
}
function closeStats() {
  if (!S.open) return;
  S.open = false;
  S.tl && S.tl.timeScale(2.2).reverse();
}

// ---------------------------------------------------------------------------
// SCRIBBLE HOVER — reusable: any element with [data-scribble] gets a marker
// hatch drawn top-left → bottom-right on hover (zig-zag up/down strokes), then
// trimmed away in the same direction on leave. Colour = the border grey.
// Usage later on buttons: <button data-scribble>…</button>
// ---------------------------------------------------------------------------
// Diagonal hatch: strokes run along the anti-diagonal (bottom-left ↔ top-right)
// and the hatch advances from the top-left corner to the bottom-right corner,
// zig-zagging edge to edge like a pen scribbling a block in.
function scribbleSegments(w, h, seed = 1, stepK = 0.13) {
  const r = (() => { let a = seed * 9301 + 49297; return () => ((a = (a * 9301 + 49297) % 233280) / 233280); })();
  const pad = h * 0.08;
  const step = Math.max(14, h * stepK);              // spacing along the diagonal
  // a point on the line x + y = c, at the "upper-right" or "lower-left" edge
  const ur = (c) => (c <= w ? [c, -pad] : [w + pad, c - w]);
  const ll = (c) => (c <= h ? [-pad, c] : [c - h, h + pad]);
  const pts = [];
  let c = step * 0.4, up = true;
  pts.push(ll(c));
  while (c < w + h - step * 0.3) {
    c += step * (0.8 + r() * 0.4);
    const p = up ? ur(c) : ll(c);
    pts.push([p[0] + (r() - 0.5) * step * 0.3, p[1] + (r() - 0.5) * step * 0.3]);
    up = !up;
  }
  const segs = [];
  for (let i = 0; i < pts.length - 1; i++) segs.push([pts[i], pts[i + 1]]);
  return segs;
}
function attachScribble(el, i) {
  const h = 219;                                      // design units; scales with the box
  const box = el.getBoundingClientRect();
  const w = box.width && box.height ? (box.width / box.height) * h : 448;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "scribble");
  svg.setAttribute("viewBox", `0 0 ${w.toFixed(1)} ${h}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  // one <path> per stroke so each can have its own width: the pen starts as a
  // hairline in the top-left and gets heavier stroke by stroke (marker pressure)
  const segs = scribbleSegments(w, h, i + 3);
  const n = segs.length;
  const thin = h * 0.006, thick = h * 0.1;
  const parts = segs.map(([a, b], k) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} L ${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke-linecap", "round");
    const t = n > 1 ? k / (n - 1) : 1;
    p.setAttribute("stroke-width", (thin + (thick - thin) * Math.pow(t, 0.8)).toFixed(2));
    svg.appendChild(p);
    return { p, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  el.prepend(svg);
  let acc = 0;
  parts.forEach((q) => { q.start = acc; acc += q.len; });
  const total = acc;
  // visible window of the whole scribble = [tail … head] along its length
  const pen = { head: 0, tail: 0 };
  const draw = () => {
    for (const q of parts) {
      const a = Math.max(0, Math.min(q.len, pen.tail - q.start));
      const b = Math.max(0, Math.min(q.len, pen.head - q.start));
      q.p.style.strokeDasharray = `0 ${a} ${Math.max(0, b - a)} ${q.len * 2}`;
      q.p.style.visibility = b - a > 0.01 ? "visible" : "hidden";
    }
  };
  draw();
  // ONE-SHOT flourish (not a highlight): sweeps corner to corner and erases
  // right behind itself. Mouse-leave does nothing.
  let tl = null;
  el.addEventListener("mouseenter", () => {
    if (REDUCED || (tl && tl.isActive())) return;      // let a running sweep finish
    Object.assign(pen, { head: 0, tail: 0 });
    tl = gsap.timeline({ onUpdate: draw, onComplete: draw })
      .to(pen, { head: total, duration: 0.6, ease: "power2.inOut" }, 0)    // pen draws in
      .to(pen, { tail: total, duration: 0.6, ease: "power2.inOut" }, 0.28); // and trims out right behind
  });
}
function prepScribbles() {
  document.querySelectorAll("[data-scribble]").forEach((el, i) => attachScribble(el, i));
}

// ---------------------------------------------------------------------------
// LOGOS — seamless infinite loop for any number of names: measure one set,
// clone it until the track covers the viewport twice, then slide by exactly
// one set width and wrap. Rebuilt on resize (rem sizes change with the width).
// ---------------------------------------------------------------------------
const L = { tween: null, speed: 3 };                 // speed in rem / second
function buildLogos() {
  L.tweens = L.tweens || [];
  L.tweens.forEach((t) => t.kill()); L.tweens = [];
  document.querySelectorAll(".logos__track").forEach((track) => {
    if (!track._src) track._src = [...track.children].map((li) => li.cloneNode(true));
    gsap.set(track, { x: 0 });
    track.replaceChildren(...track._src.map((li) => li.cloneNode(true)));
    const gap = parseFloat(getComputedStyle(track).columnGap) || 0;
    const setW = track.scrollWidth + gap;            // one full set incl. the gap to the next set
    const sets = Math.max(2, Math.ceil((window.innerWidth * 2) / setW) + 2);
    for (let k = 1; k < sets; k++) track._src.forEach((li) => { const c = li.cloneNode(true); c.setAttribute("aria-hidden", "true"); track.appendChild(c); });
    // hover ring (marker, like "too much") on every pill
    track.querySelectorAll("li").forEach((li) => {
      if (li.querySelector(".lg__ring")) return;
      li.insertAdjacentHTML("beforeend", '<svg class="lg__ring" viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true"><path pathLength="1" d="M34 12 C86 -1 182 4 195 42 C206 74 148 97 92 96 C34 95 3 80 6 50 C9 22 58 5 124 8"/></svg>');
    });
    if (REDUCED) return;
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    const dir = Number(track.dataset.dir || -1);
    // left-running rows go 0 → −set; right-running rows go −set → 0 (seamless either way)
    const tw = gsap.fromTo(track, { x: dir < 0 ? 0 : -setW }, { x: dir < 0 ? -setW : 0, duration: setW / (L.speed * rem), ease: "none", repeat: -1 });
    L.tweens.push(tw);
    track._tw = tw;
    if (!track._hover) {
      // hover a pill: both rows ease to a stop and that pill gets ringed
      track._hover = true;
      let hot = null;
      const set = (li) => {
        if (hot === li) return;
        if (hot) hot.classList.remove("is-hot");
        hot = li;
        if (li) li.classList.add("is-hot");
        // both rows move as one: hovering any logo stops them all
        L.hover = !!li;
      };
      track.addEventListener("pointerover", (e) => { if (e.pointerType !== "touch") set(e.target.closest("li")); });
      track.addEventListener("pointerleave", () => set(null));
    }
  });
}
// the client logos wait until the pinned statement has moved on: they start
// below the screen when its pin ends, then are pulled up by the scroll, each
// row trailing the one before a little
function prepLogosEntry() {
  const label = document.querySelector(".proof__logos-label");
  const rows = [...document.querySelectorAll(".logos")];
  if (!label || !statement) return;
  const place = () => {
    const vh = window.innerHeight, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
    label.style.marginTop = `${Math.max(9.5 * rem, vh / 2 - statement.offsetHeight / 2 + 2 * rem)}px`;
  };
  place();
  ScrollTrigger.addEventListener("refreshInit", place);
  if (REDUCED) return;
  [label, ...rows].forEach((el, i) => {
    gsap.fromTo(el, { y: () => window.innerHeight * (0.06 + 0.025 * i) }, {
      y: 0, ease: "none",
      scrollTrigger: { trigger: label, start: "top bottom", end: "top 45%", scrub: 0.6, invalidateOnRefresh: true },
    });
  });
}
// marquee speed: a touch faster while you scroll, eased to a stop on hover
L.ts = 1;
gsap.ticker.add((t, dms) => {
  const dt = Math.min(0.05, (dms || 16) / 1000);
  const v = Math.abs(window.__onqLenis?.velocity || 0);
  const target = L.hover ? 0 : 1 + Math.min(2.5, v / 12);
  L.ts += (target - L.ts) * (1 - Math.exp(-(L.hover ? 7 : 4) * dt));
  (L.tweens || []).forEach((tw) => tw.timeScale(L.ts));
});
let logosResize = 0;
window.addEventListener("resize", () => {
  clearTimeout(logosResize);
  logosResize = setTimeout(buildLogos, 150);
});

// ---------------------------------------------------------------------------
// 04 · BRAND FILM — the film is always full-screen underneath; a MASK opens
// over it, smoothly with scroll, no stops:
//   nothing → a thin strip that stretches across the screen → full screen.
// The shot inside eases from 110% to 100% over the reveal. Half-way, one
// orange marker hatch sweeps corner to corner INSIDE the mask (one-shot).
// ---------------------------------------------------------------------------
const FILM = { p: 0, swept: false };

// generic marker hatch (same engine as the card hover): diagonal zig-zag from
// the top-left to the bottom-right, each stroke heavier than the last, the
// tail erasing right behind the pen. Returns play().
function makeHatch(svg, w, h, { seed = 7, step = 0.13, thin = 0.006, thick = 0.1, dur = 0.6, lag = 0.28 } = {}) {
  const segs = scribbleSegments(w, h, seed, step);
  const n = segs.length;
  const parts = segs.map(([a, b], k) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} L ${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke-linecap", "round");
    const t = n > 1 ? k / (n - 1) : 1;
    p.setAttribute("stroke-width", (h * (thin + (thick - thin) * Math.pow(t, 0.8))).toFixed(2));
    svg.appendChild(p);
    return { p, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  let acc = 0;
  parts.forEach((q) => { q.start = acc; acc += q.len; });
  const total = acc;
  const pen = { head: 0, tail: 0 };
  const draw = () => {
    for (const q of parts) {
      const a = Math.max(0, Math.min(q.len, pen.tail - q.start));
      const b = Math.max(0, Math.min(q.len, pen.head - q.start));
      q.p.style.strokeDasharray = `0 ${a} ${Math.max(0, b - a)} ${q.len * 2}`;
      q.p.style.visibility = b - a > 0.01 ? "visible" : "hidden";
    }
  };
  draw();
  let tl = null;
  return function play() {
    if (REDUCED || (tl && tl.isActive())) return;
    Object.assign(pen, { head: 0, tail: 0 });
    tl = gsap.timeline({ onUpdate: draw, onComplete: draw })
      .to(pen, { head: total, duration: dur, ease: "power2.inOut" }, 0)
      .to(pen, { tail: total, duration: dur, ease: "power2.inOut" }, lag);
  };
}

// concave lens for the film while it is revealed: a displacement map that pulls
// the picture outward toward the rim (pincushion), strength by scale
let LENS = null;
function filmLens() {
  return (k, el) => {
    if (!LENS) {
      const n = 256, cv = document.createElement("canvas"); cv.width = cv.height = n;
      const g = cv.getContext("2d"), im = g.createImageData(n, n);
      for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
        const u = (x / (n - 1)) * 2 - 1, v = (y / (n - 1)) * 2 - 1, r2 = u * u + v * v, o = (y * n + x) * 4;
        // fisheye: the middle swells toward you, the rim is squeezed (sample toward the centre)
        const f = (1 - Math.min(1, r2 * 0.5)) * 127;
        im.data[o] = 128 - Math.max(-127, Math.min(127, u * f));
        im.data[o + 1] = 128 - Math.max(-127, Math.min(127, v * f));
        im.data[o + 2] = 128; im.data[o + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      const f = document.createElementNS(NS, "filter");
      f.setAttribute("id", "filmLens"); f.setAttribute("x", "0"); f.setAttribute("y", "0"); f.setAttribute("width", "1"); f.setAttribute("height", "1");
      f.setAttribute("primitiveUnits", "objectBoundingBox"); f.setAttribute("color-interpolation-filters", "sRGB");
      const ch = (name, scale, row) => `<feDisplacementMap in="SourceGraphic" in2="m" scale="0" xChannelSelector="R" yChannelSelector="G" result="d${name}"/>` +
        `<feColorMatrix in="d${name}" type="matrix" values="${row} 0 0 0 1 0" result="c${name}"/>`;
      f.innerHTML = `<feImage href="${cv.toDataURL()}" x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="m"/>` +
        ch("r", 1, "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0 ") + ch("g", 1, "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0 ") + ch("b", 1, "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0 ") +
        `<feComposite in="cr" in2="cg" operator="arithmetic" k1="0" k2="1" k3="1" k4="0" result="rg"/>` +
        `<feComposite in="rg" in2="cb" operator="arithmetic" k1="0" k2="1" k3="1" k4="0"/>`;
      DEFS.appendChild(f);
      LENS = { disps: [...f.querySelectorAll("feDisplacementMap")], on: false, k: -1 };
    }
    if (Math.abs(k - LENS.k) < 0.0005 && Math.abs((LENS.caIn ?? 1) - (LENS.ca ?? 1)) < 0.002) return;
    LENS.k = k; LENS.caIn = LENS.ca;
    const on = k > 0.002;
    // red bends most, blue least → soft colour fringes toward the rim (chromatic aberration)
    const ca = opt("filmChroma") * (LENS.ca == null ? 1 : LENS.ca);
    if (on) LENS.disps.forEach((d, i) => d.setAttribute("scale", (k * (1 - ca * i)).toFixed(4)));
    if (on !== LENS.on) { LENS.on = on; el.style.filter = on ? "url(#filmLens)" : ""; }
  };
}
// cream marker paint, bottom → up: thick marker rows laid down just ahead of the
// light section, which rides up glued to the painted part (its top edge sits
// ~20% of the screen behind the paint front). Returns paint(frontY) with the
// front in viewBox px (900 = bottom of the screen, 0 = top).
function buildPaint(svg, ink = "#faf6ee") {
  if (!svg) return () => {};
  svg.innerHTML = "";
  const H = 900, W = 1440, LEAD = 90, SWEEP = 160;
  // many lighter strokes instead of a few fat ones: each has its own weight,
  // tilt and timing, and its line wobbles like a hand-held marker. The rows
  // still overlap, so the colour closes up just as before (a flat coat follows)
  let rowsD = [], key = "";
  const hot = { g: document.createElementNS(NS, "g"), ps: [] }, cream = { g: document.createElementNS(NS, "g"), ps: [] };
  hot.g.setAttribute("class", "paint__marks"); cream.g.setAttribute("class", "paint__marks");
  const coat = document.createElementNS(NS, "rect");
  coat.setAttribute("x", "0"); coat.setAttribute("width", String(W)); coat.setAttribute("fill", ink);
  svg.appendChild(hot.g); svg.appendChild(coat); svg.appendChild(cream.g);
  svg.style.visibility = "hidden";
  function build() {
    const rows = Math.max(6, Math.round(opt("paintRows"))), wMin = opt("paintWMin"), wMax = Math.max(wMin, opt("paintWMax")), wob = opt("paintWobble");
    let seed = 3; const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
    const rowH = H / rows;
    rowsD = [];
    for (let i = 0; i < rows + 1; i++) {
      const y = H - (i + 0.5) * rowH;                         // row 0 at the bottom
      const l2r = rnd() < 0.62 ? i % 2 === 0 : i % 2 === 1;   // mostly zig-zag, sometimes twice the same way
      const x0 = l2r ? -160 - rnd() * 120 : W + 160 + rnd() * 120, x1 = l2r ? W + 160 : -160;
      const tilt = (rnd() - 0.5) * rowH * 1.4;
      const ya = y - tilt / 2, yb = y + tilt / 2, qx = W / 2 + (rnd() - 0.5) * 420, qy = y + (rnd() - 0.5) * rowH * 0.9;
      // the wobble: two slow waves + a little hand tremor
      const f1 = 1.2 + rnd() * 1.8, f2 = 4 + rnd() * 5, p1 = rnd() * 6.28, p2 = rnd() * 6.28, a1 = wob * (0.6 + rnd() * 0.8), a2 = wob * (0.2 + rnd() * 0.35);
      const pts = [];
      for (let s = 0; s <= 64; s++) {
        const u = s / 64;
        const bx = (1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * qx + u * u * x1;
        const by = (1 - u) * (1 - u) * ya + 2 * (1 - u) * u * qy + u * u * yb;
        pts.push([bx, by + a1 * Math.sin(u * f1 * 6.283 + p1) + a2 * Math.sin(u * f2 * 6.283 + p2) + (rnd() - 0.5) * wob * 0.25]);
      }
      // weight: mostly mid, a few thin scribbles, the odd heavy pass
      const r = rnd(), w = r < 0.22 ? wMin * (0.7 + rnd() * 0.5) : r > 0.86 ? wMax * (0.9 + rnd() * 0.2) : lerp(wMin, wMax, 0.35 + rnd() * 0.45);
      rowsD.push({ pts, y, w: Math.max(rowH * 1.15, w), lag: (rnd() - 0.5) * 70 });
      // a thin companion stroke now and then, off the row line
      if (rnd() < 0.4) {
        const off = (rnd() - 0.5) * rowH;
        rowsD.push({ pts: pts.map(([x, yy], k) => [x, yy + off + wob * 0.6 * Math.sin(k * 0.21 + p2)]), y: y + off, w: wMin * (0.35 + rnd() * 0.4), lag: (rnd() - 0.2) * 90 });
      }
    }
    const fit = (set, fill) => {
      while (set.ps.length < rowsD.length) { const p = document.createElementNS(NS, "path"); p.setAttribute("fill", fill); set.g.appendChild(p); set.ps.push(p); }
      set.ps.forEach((p, i) => { if (i >= rowsD.length) p.setAttribute("d", ""); });
    };
    fit(hot, "#f24219"); fit(cream, ink);
  }
  const lay = (set, front) => rowsD.forEach((r, i) => {
    const el = set.ps[i];
    const k = Math.min(1, Math.max(0, (r.y + LEAD + r.lag - front) / SWEEP));
    if (k <= 0.001) { el.setAttribute("d", ""); return; }
    el.setAttribute("d", taperD(r.pts, r.w, k, 0.12));
  });
  const S = { cream: null, hot: null, t: 0 };
  return (target, snap) => {
    const k2 = `${opt("paintRows")}|${opt("paintWMin")}|${opt("paintWMax")}|${opt("paintWobble")}`;
    if (k2 !== key) { key = k2; build(); }
    // the orange leads by a small tip and settles fast; the cream follows ~0.3 s behind
    const now = performance.now(), dt = Math.min(0.1, S.t ? (now - S.t) / 1000 : 0); S.t = now;
    const tip = opt("paintTip") * H;
    if (snap || S.cream == null) { S.cream = target; S.hot = target - tip; }
    else {
      S.hot += (target - tip - S.hot) * (1 - Math.exp(-dt / 0.08));
      S.cream += (target - S.cream) * (1 - Math.exp(-dt / Math.max(0.02, opt("paintLag"))));
      // a fast scroll must never outrun the paint: the cream may lag only so far that
      // its solid coat still covers the incoming section's top edge (no hard cut)
      const maxLag = opt("paintLead") * H - LEAD - 60;
      if (S.cream > target + maxLag) S.cream = target + maxLag;
      if (S.hot > S.cream - tip) S.hot = S.cream - tip;                 // the orange stays ahead
    }
    hot.g.style.display = opt("paintHot") ? "" : "none";
    if (opt("paintHot")) lay(hot, S.hot);
    const front = S.cream;
    lay(cream, front);
    const top = Math.max(0, front + LEAD + 35);
    coat.setAttribute("y", top.toFixed(1)); coat.setAttribute("height", Math.max(0, H - top).toFixed(1));
    svg.style.visibility = Math.min(front, S.hot) < H + LEAD + 60 ? "visible" : "hidden";
  };
}
function prepFilm() {
  const sec = document.getElementById("film");
  if (!sec) return;
  const stage = document.getElementById("filmStage");
  const frame = document.getElementById("filmFrame");
  const media = frame.querySelector(".film__media");
  const hatchSvg = document.getElementById("filmMarker");
  const sweep = makeHatch(hatchSvg, 1440, 900, { seed: 11, step: 0.11, thin: 0.006, thick: 0.085, dur: 1.05, lag: 0.45 });

  FILM.sweep = sweep;
  const unSweep = () => { if (opt("replay")) FILM.swept = false; };
  ScrollTrigger.create({ trigger: sec, start: "top bottom", end: "bottom top", onLeave: unSweep, onLeaveBack: unSweep });
  // ---- reveal: logo arch → tilt → inverted Q → full screen (Figma 351:2585) ----
  // keyframes in the storyboard's 1190 × 723 frame; W/H = the stadium's own
  // width/height before rotation, cx/cy = centre as a share of the screen
  const inner = frame.querySelector(".film__inner");
  const ARCH = { W: 572, H: 989, cy: (229 + 989 / 2) / 723 };
  const KF = [
    { p: 0.0, W: ARCH.W * 0.6, H: ARCH.H, rot: 0, cx: 0.5, cy: ARCH.cy },          // narrower as it rises…
    { p: 0.4, W: ARCH.W * 0.62, H: ARCH.H, rot: 2, cx: 0.5, cy: ARCH.cy - 0.2 }, // rides in faster than the shot inside: pokes up higher first, then widens
    { p: 1.0, W: -1, H: -1, rot: 90, cx: 0.5, cy: 0.5 },                       // opens to the full screen
  ];
  const lens = filmLens();
  // one smooth curve through the storyboard shapes: monotone cubic per channel,
  // so the mask never stops between steps (velocity carries through each shape)
  const spline = (xs, ys, x) => {
    const n = xs.length;
    let i = 0; while (i < n - 2 && x > xs[i + 1]) i++;
    const d = [], m = [];
    for (let k = 0; k < n - 1; k++) d.push((ys[k + 1] - ys[k]) / (xs[k + 1] - xs[k]));
    for (let k = 0; k < n; k++) {
      if (k === 0) m.push(d[0] * 0.5); else if (k === n - 1) m.push(0);
      else m.push(d[k - 1] * d[k] <= 0 ? 0 : (2 * d[k - 1] * d[k]) / (d[k - 1] + d[k]));
    }
    const h = xs[i + 1] - xs[i], t = Math.min(1, Math.max(0, (x - xs[i]) / h));
    const t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * ys[i] + (t3 - 2 * t2 + t) * h * m[i] + (-2 * t3 + 3 * t2) * ys[i + 1] + (t3 - t2) * h * m[i + 1];
  };
  // v83 default: a thin line in the middle of the frame stretches out to the full
  // width while the section rises, then opens up and down into the full screen
  // (pill → full-width strip → rounded panel → full screen, one flowing curve)
  const LX = [0, 0.45, 1];
  const shapeLine = (p) => {
    const vw = window.innerWidth, vh = window.innerHeight, k = vw / 1440;
    const W = spline(LX, [vw * 0.16, vw, vw], p);
    const H = spline(LX, [6 * k, 16 * k, vh], p);
    const t = Math.min(1, Math.max(0, (p - 0.72) / 0.28)), sq = t * t * (3 - 2 * t);
    return { W, H, rad: Math.min(H / 2, 28 * k * (1 - sq)), rot: 0, cx: vw / 2, cy: vh / 2 };
  };
  const shape = (p) => {
    if (opt("filmReveal") !== "arch") return shapeLine(p);
    const vw = window.innerWidth, vh = window.innerHeight, k = vw / 1190;
    const xs = KF.map((f) => f.p);
    const W = spline(xs, KF.map((f) => (f.W < 0 ? vh : f.W * k)), p);
    const H = spline(xs, KF.map((f) => (f.H < 0 ? vw : f.H * k)), p);
    const round = spline(xs, KF.map((f) => (f.W < 0 ? 0 : 1)), p);   // stadium → square corners at the very end
    return {
      W, H, rad: (Math.min(W, H) / 2) * Math.max(0, Math.min(1, round)),
      rot: spline(xs, KF.map((f) => f.rot), p), cx: spline(xs, KF.map((f) => f.cx), p) * vw, cy: spline(xs, KF.map((f) => f.cy), p) * vh,
    };
  };
  const PAR = 0.1;
  const apply = (p, scrollP) => {
    const s = shape(p), vw = window.innerWidth, vh = window.innerHeight;
    frame.style.width = `${s.W.toFixed(1)}px`; frame.style.height = `${s.H.toFixed(1)}px`;
    frame.style.borderRadius = `${s.rad.toFixed(1)}px`;
    frame.style.left = `${s.cx.toFixed(1)}px`; frame.style.top = `${s.cy.toFixed(1)}px`;
    frame.style.transform = `translate(-50%, -50%) rotate(${s.rot.toFixed(3)}deg)`;
    // the shot stays upright and screen-fixed: undo the mask's rotation and offset
    inner.style.transform = `rotate(${(-s.rot).toFixed(3)}deg) translate(${(vw / 2 - s.cx).toFixed(1)}px, ${(vh / 2 - s.cy).toFixed(1)}px)`;
    FILM.zoom = 1.1 - 0.1 * Math.min(1, p);
    // lens: strongest while it is a small window; once open it keeps a gentle
    // barrel at the rim, like the orbit's lens
    // chromatic aberration is an in-between effect: full while the mask is
    // small, fading out as it opens, gone once the film is fully open
    if (LENS) LENS.ca = 1 - smooth01((p - 0.35) / 0.6);
    lens(lerp(opt("filmLens"), opt("filmLensHold"), smooth01((p - 0.5) / 0.48)), media);
  };
  const smooth01 = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const st = ScrollTrigger.create({
    trigger: sec, start: "top bottom", end: () => `+=${window.innerHeight * 2}`,   // in (1 screen) + pinned (1 screen)
    invalidateOnRefresh: true,
    onUpdate: (self) => {
      FILM.p = self.progress;
      apply(self.progress, Math.min(1, (window.scrollY - (sec.offsetTop - window.innerHeight)) / (sec.offsetHeight + window.innerHeight)));
      // (the orange marker sweep over the open film is retired — only the paint-over transition keeps its orange)
    },
  });
  apply(0, 0);
  ScrollTrigger.addEventListener("refresh", () => apply(st.progress, 0.5));
  // the shot drifts inside its frame the whole way through the section (parallax)
  FILM.zoom = 1.1;
  gsap.ticker.add(() => {
    const r = sec.getBoundingClientRect(), vh = window.innerHeight;
    const sp = Math.min(1, Math.max(0, (vh - r.top) / (r.height + vh)));
    media.style.transform = `translateY(${((sp * 2 - 1) * vh * opt("filmParallax")).toFixed(1)}px) scale(${FILM.zoom.toFixed(4)})`;
  });

  // ---- paint-over: the cream of the next section is laid on with the marker ----
  // ---- fill, bottom → up: the light section rides up glued to the paint ----
  const paint = buildPaint(document.getElementById("filmPaint"));
  const gapEl = document.getElementById("gap");
  paint(2000, true);
  gsap.ticker.add(() => {
    if (!gapEl) return;
    const vh = window.innerHeight, top = gapEl.getBoundingClientRect().top;
    if (top > vh * 1.5 || top < -vh * 0.5) {
      const side = top > 0 ? 1 : -1;                                  // a jump straight across also re-snaps
      if (FILM.paintOn || FILM.paintSide !== side) { FILM.paintOn = false; FILM.paintSide = side; paint(side > 0 ? 2000 : -2000, true); }
      FILM.paint = top > 0 ? 0 : 1; return;
    }
    FILM.paintSide = 0;
    FILM.paintOn = true;
    FILM.paint = Math.min(1, Math.max(0, (vh - top) / vh));
    const lead = opt("paintLead") * vh;                            // the paint runs this far ahead of the section
    paint(((top - lead) / vh) * 900);
  });

  // ---- WATCH cursor ----------------------------------------------------
  const watch = document.getElementById("watch");
  const body = watch.querySelector(".watch__body");
  const pill = watch.querySelector(".watch__pill");
  const tail = watch.querySelector(".watch__tail");
  const M = { x: 0, y: 0, tx: 0, ty: 0, inside: false, vis: 0, a: Math.PI / 4 };
  const LIMIT = (55 * Math.PI) / 180;                   // the lens mount tilts ±55°
  stage.addEventListener("pointermove", (e) => {
    const r = stage.getBoundingClientRect();
    M.tx = e.clientX - r.left; M.ty = e.clientY - r.top;
    if (!M.inside) { M.x = M.tx; M.y = M.ty; }
    M.inside = e.pointerType !== "touch";
  });
  stage.addEventListener("pointerleave", () => { M.inside = false; });
  stage.addEventListener("click", () => {
    if (M.vis < 0.5) return;
    gsap.fromTo(pill, { scale: 0.88 }, { scale: 1, duration: 0.5, ease: "back.out(3)" });
    // hook for the real player: open the film here once the cut is ready
  });
  gsap.ticker.add((t, dms) => {
    const dt = Math.min(0.05, (dms || 16) / 1000);
    const active = M.inside && FILM.p > 0.86 && !(FILM.paint > 0.05);
    stage.classList.toggle("is-watch", active);
    M.vis += ((active ? 1 : 0) - M.vis) * (1 - Math.exp(-12 * dt));
    if (M.vis < 0.002 && !active) { body.style.setProperty("--ws", 0); return; }
    const k = 1 - Math.exp(-9 * dt);                     // the pill trails the pointer a touch
    M.x += (M.tx - M.x) * k;
    M.y += (M.ty - M.y) * k;
    // the lens points straight at the centre of the film (pans to the side
    // facing it, tilts up to ±80°), so above centre it looks down and below
    // centre it clearly looks up
    const cx = stage.clientWidth / 2, cy = stage.clientHeight / 2;
    const dx = cx - M.x, dy = cy - M.y;
    let tilt = Math.atan2(dy, Math.max(Math.abs(dx), 1));
    tilt = Math.max(-LIMIT, Math.min(LIMIT, tilt));
    const target = dx >= 0 ? tilt : Math.PI - tilt;
    const diff = Math.atan2(Math.sin(target - M.a), Math.cos(target - M.a));
    M.a += diff * (1 - Math.exp(-7 * dt));
    const rx = pill.offsetWidth * 0.43, ry = pill.offsetHeight * 0.36;
    tail.style.transform = `translate(${(Math.cos(M.a) * rx).toFixed(2)}px, ${(Math.sin(M.a) * ry).toFixed(2)}px) rotate(${M.a.toFixed(4)}rad)`;
    watch.style.transform = `translate(${M.x.toFixed(1)}px, ${M.y.toFixed(1)}px) translate(-50%, -50%)`;
    body.style.setProperty("--ws", M.vis.toFixed(3));
  });
}

// ---------------------------------------------------------------------------
// BLINK — hand-drawn eyes close now and then, at 8 fps: a lid in the
// background colour drops over each eye (half → shut → shut → half → open)
// and a short closed-eye stroke shows while shut. Boxes are in SVG units.
// ---------------------------------------------------------------------------
const BLINKS = {
  // eye after "watch," (76 × 43): the almond under the lashes
  eye: { boxes: [[-1.5, 12.5, 77.5, 44.5]], from: "top", lid: "#0d0d0c", line: "#f04e23" },   // the whole almond under the lashes (measured: x 0–76, y 13–43)
  // alien (60 × 80, shown flipped): its two big eyes; visual top = raw bottom
  alien: { boxes: [[13.2, 35.6, 31.8, 64.6], [32.5, 34.6, 49.6, 62.9]], from: "bottom", lid: "#faf6ee", line: "#e2360e" },
};
function prepBlinks() {
  document.querySelectorAll("[data-blink]").forEach((el) => {
    const cfg = BLINKS[el.dataset.blink];
    if (!cfg || !el._g) return;
    const lids = [], lines = [];
    cfg.boxes.forEach(([x0, y0, x1, y1]) => {
      const r = document.createElementNS(NS, "rect");
      Object.entries({ x: x0, y: y0, width: x1 - x0, height: y1 - y0, rx: (x1 - x0) / 3, fill: cfg.lid }).forEach(([k, v]) => r.setAttribute(k, v));
      r.setAttribute("class", "blink-lid");
      r.style.transformOrigin = cfg.from === "top" ? "50% 0%" : "50% 100%";
      r.style.transform = "scaleY(0)";
      const l = document.createElementNS(NS, "path");
      const ym = (y0 + y1) / 2, inset = (x1 - x0) * 0.12, sag = (y1 - y0) * (cfg.from === "top" ? 0.12 : -0.12);
      l.setAttribute("d", `M ${x0 + inset} ${ym} Q ${(x0 + x1) / 2} ${ym + sag} ${x1 - inset} ${ym}`);
      Object.entries({ fill: "none", stroke: cfg.line, "stroke-width": Math.max(1.8, (y1 - y0) * 0.09), "stroke-linecap": "round" }).forEach(([k, v]) => l.setAttribute(k, v));
      l.style.visibility = "hidden";
      el._g.appendChild(r); el._g.appendChild(l);
      lids.push(r); lines.push(l);
    });
    const FRAMES = [0.55, 1, 1, 0.55, 0];               // one frame = 1/8 s
    const blinkOnce = () => {
      FRAMES.forEach((v, i) => setTimeout(() => {
        lids.forEach((r) => (r.style.transform = `scaleY(${v})`));
        lines.forEach((l) => (l.style.visibility = v >= 1 ? "visible" : "hidden"));
      }, i * (1000 / Math.max(1, opt("iconFps")))));
    };
    const loop = () => {
      if (!REDUCED) {
        blinkOnce();
        if (Math.random() < 0.25) setTimeout(blinkOnce, (5 * 1000) / Math.max(1, opt("iconFps")) + 180);   // sometimes a double blink
      }
      const every = opt("blinkEvery") * 1000;          // average gap (controls), irregular
      setTimeout(loop, every * (0.65 + Math.random() * 0.7));
    };
    setTimeout(loop, 1500 + Math.random() * 2000);
  });
}

// ---------------------------------------------------------------------------
// 05 · THE GAP — light section slides over the film. Reveal, once in view:
// title lines rise from masks, the alien pops in (8 fps, blinks), the table
// is drawn line by line like a pen (trim paths), stage icons pop in turn,
// bars run along their rows (ON-Q's orange bar last, the whole line), then
// the lead copy and the receipt print in.
// ---------------------------------------------------------------------------
function prepGap() {
  const gap = document.getElementById("gap");
  if (!gap) return;
  const q = (s) => [...gap.querySelectorAll(s)];
  const lines = q(".gap__line");
  lines.forEach((line) => {
    const m = document.createElement("span");
    m.className = "line-mask"; m.style.display = "block";
    line.parentNode.insertBefore(m, line); m.appendChild(line);
  });
  const alien = gap.querySelector(".gap__alien");
  const hRules = q(".rule--h"), vRules = q(".rule--v");
  const rowLabels = q(".row-label");
  const bars = q(".bar"), notes = q(".note");
  const sun = gap.querySelector(".gap__sun");
  const lead = SplitText.create(gap.querySelector(".gap__lead"), { type: "lines", mask: "lines" }).lines;
  const aside = SplitText.create(gap.querySelector(".gap__aside"), { type: "lines", mask: "lines" }).lines;
  const receipt = gap.querySelector(".receipt");
  const rRows = [...receipt.querySelectorAll(".receipt__row")], rRules = [...receipt.querySelectorAll(".receipt__rule")];
  const total = receipt.querySelector(".receipt__total");
  const loopTotal = makeTooMuchLoop(receipt.querySelector(".receipt__circle"));

  // UI is smooth; only the hand-drawn marks (alien, sun) move at 8 fps.
  // The stage header (icons + names) stays exactly as designed — no animation.
  const gapG = titleGroup(lines);
  titleSet(gapG, false);
  gsap.set([alien, sun], { "--pop": 0 });
  gsap.set(hRules, { scaleX: 0 });
  gsap.set(vRules, { scaleY: 0 });
  gsap.set([...rowLabels, ...notes], { autoAlpha: 0, y: 6 });
  gsap.set(bars, { scaleX: 0 });
  gsap.set([...lead, ...aside], { yPercent: 110 });
  gsap.set(receipt, { yPercent: -101 });                 // still inside the printer (above the slot)
  gsap.set(total, { autoAlpha: 0, scale: 1.35, rotate: -5 });

  const draw = "power3.inOut";
  let alienCall = null;
  const tl = gsap.timeline({ paused: true, defaults: { overwrite: "auto" }, onComplete: () => loopTotal.start() })
    // own clock (melt / liquid / mask); the alien pops in once the title is there
    .call(() => {
      const t = titleIn(gapG, { dur: 1.2 / 1.9, stagger: 0.12 / 1.9 });
      alienCall && alienCall.kill();
      alienCall = gsap.delayedCall(t.duration(), () => gsap.to(alien, { "--pop": 1, duration: 0.42, ease: stepsFor(0.42) }));   // graphic: 8 fps
    }, null, 0.001)
    // the grid is drawn smoothly: frame, then columns, then rows
    .to(hRules[0], { scaleX: 1, duration: 1.3, ease: draw }, 0.35)
    .to(vRules, { scaleY: 1, duration: 1.1, ease: draw, stagger: 0.09 }, 0.7)
    .to(hRules.slice(1), { scaleX: 1, duration: 1.2, ease: draw, stagger: 0.12 }, 0.95)
    .to(rowLabels, { autoAlpha: 1, y: 0, duration: 0.8, ease: "power2.out", stagger: 0.12 }, 1.3)
    // bars run along their rows; studio and agency stop short, ON-Q runs the whole line
    .to(bars[0], { scaleX: 1, duration: 1.1, ease: draw }, 1.5)
    .to(bars[1], { scaleX: 1, duration: 1.1, ease: draw }, 1.75)
    .to(notes[0], { autoAlpha: 1, y: 0, duration: 0.6, ease: "power2.out" }, 2.25)
    .to(notes[1], { autoAlpha: 1, y: 0, duration: 0.6, ease: "power2.out" }, 2.45)
    .to(bars[2], { scaleX: 1, duration: 1.6, ease: "power3.inOut" }, 2.0)
    .to(notes[2], { autoAlpha: 1, y: 0, duration: 0.6, ease: "power2.out" }, 2.9)
    .to(sun, { "--pop": 1, duration: 0.38, ease: stepsFor(0.38) }, 3.45)                        // graphic: 8 fps
    // copy + receipt
    .to(lead, { yPercent: 0, duration: 1.1, ease: "expo.out", stagger: 0.08 }, 2.3)
    .to(aside, { yPercent: 0, duration: 1, ease: "expo.out", stagger: 0.07 }, 2.5)
    .add(printReceipt(receipt), 2.5)                                                       // feeds out of the slot: chk-chk-chk
    .to(total, { autoAlpha: 1, scale: 1, rotate: 0, duration: 0.7, ease: "back.out(2)" }, 4.45);
  const boilers = [alien, sun];

  // Footer Parallax Effect (Osmo) — same as the Lynksen footer (initRevealParallax):
  // the sheet slides up out of the clipped wrapper, the dark layer fades out
  const sheet = gap.querySelector(".gap__sheet");
  const dark = gap.querySelector(".gap__dark");
  if (!REDUCED && opt("gapParallax")) {
    const ptl = gsap.timeline({
      scrollTrigger: { trigger: gap, start: "clamp(top bottom)", end: "clamp(top top)", scrub: true },
    });
    ptl.from(sheet, { yPercent: -25, ease: "none" });
    ptl.from(dark, { opacity: 0.5, ease: "none" }, "<");
    // measure everything inside where it really ends up, not 25% higher
    ScrollTrigger.addEventListener("refreshInit", () => gsap.set(sheet, { yPercent: 0 }));
    ScrollTrigger.addEventListener("refresh", () => ptl.render(ptl.totalTime(), true, true));
  }

  // one-shot (stays revealed when scrolling back up) unless "Replay" is on
  replayable(gap, "top 80%",        // reveal as soon as ~20% of it is in view
    () => { tl.timeScale(1.9).play(0); boilers.forEach((b) => boil(b, true)); },   // ~2× quicker than the full choreography
    () => { tl.pause(0); alienCall && alienCall.kill(); gsap.killTweensOf(alien); gsap.set(alien, { "--pop": 0 }); titleSet(gapG, false); boilers.forEach((b) => boil(b, false)); loopTotal.stop(); });
  if (REDUCED) tl.progress(1);
}

// A receipt printer: the paper feeds down out of the slot in short jerks —
// a quick push, a tiny pause, the next line — like a till printing line by line.
function printReceipt(receipt) {
  const STEPS = 11;
  const tl = gsap.timeline();
  for (let i = 1; i <= STEPS; i++) {
    const to = -101 + (101 * i) / STEPS;
    tl.to(receipt, { yPercent: to, duration: 0.085, ease: "power2.out" }, (i - 1) * 0.16);
  }
  return tl;
}

// "TOO MUCH" gets circled in marker on a loop: the ring draws on (trim path),
// holds for a second twitching at 8 fps, trims back off, waits ~3 s, again.
function makeTooMuchLoop(svg) {
  if (!svg) return { start() {}, stop() {} };
  svg._svg = svg; svg._g = svg.querySelector("g");      // so boil() can twitch it
  const path = svg.querySelector("path");
  const len = path.getTotalLength();
  gsap.set(path, { strokeDasharray: len, strokeDashoffset: len });
  let tl = null;
  return {
    start() {
      if (REDUCED || tl) return;
      tl = gsap.timeline({ repeat: -1, repeatDelay: 3, delay: 0.6 })
        .to(path, { strokeDashoffset: 0, duration: 0.75, ease: "power2.inOut" })
        .add(() => boil(svg, true))
        .to({}, { duration: 1.1 })
        .add(() => boil(svg, false))
        .to(path, { strokeDashoffset: len, duration: 0.6, ease: "power2.in" });
    },
    stop() { tl && tl.kill(); tl = null; boil(svg, false); gsap.set(path, { strokeDashoffset: len }); },
  };
}

// ---------------------------------------------------------------------------
// NAVBAR — hidden through the preloader, drops in with the page reveal, slides
// away while scrolling down and comes back on any scroll up. Over light
// sections ([data-theme="light"]) it switches to its light theme.
// The CTA fills with marker on hover (darker brand orange) and stays filled
// while hovered; on leave the marker is trimmed away.
// ---------------------------------------------------------------------------
const NAV = { ready: false, shown: false, lastY: 0, acc: 0 };
function navShow(on, instant) {
  if (NAV.shown === on && !instant) return;
  NAV.shown = on;
  const nav = document.getElementById("nav");
  gsap.to(nav, {
    yPercent: on ? 0 : -101,
    duration: instant || REDUCED ? 0 : on ? 0.75 : 0.5,
    ease: on ? "expo.out" : "power3.in",
    overwrite: true,
  });
}
function attachFill(el, seed) {
  const box = el.getBoundingClientRect();
  const h = 36, w = box.height ? (box.width / box.height) * h : 120;
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "cta-fill");
  svg.setAttribute("viewBox", `0 0 ${w.toFixed(1)} ${h}`);
  svg.setAttribute("preserveAspectRatio", "none");
  svg.setAttribute("aria-hidden", "true");
  const segs = scribbleSegments(w, h, seed, 0.42);
  const parts = segs.map(([a, b], k) => {
    const p = document.createElementNS(NS, "path");
    p.setAttribute("d", `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} L ${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
    p.setAttribute("fill", "none");
    p.setAttribute("stroke-linecap", "round");
    p.setAttribute("stroke-width", (h * (0.34 + 0.3 * (k / Math.max(1, segs.length - 1)))).toFixed(2)); // thin → thick marker
    svg.appendChild(p);
    return { p, len: Math.hypot(b[0] - a[0], b[1] - a[1]) };
  });
  el.prepend(svg);
  let acc = 0;
  parts.forEach((q) => { q.start = acc; acc += q.len; });
  const total = acc;
  const pen = { head: 0, tail: 0 };
  const draw = () => {
    for (const q of parts) {
      const a = Math.max(0, Math.min(q.len, pen.tail - q.start));
      const b = Math.max(0, Math.min(q.len, pen.head - q.start));
      q.p.style.strokeDasharray = `0 ${a} ${Math.max(0, b - a)} ${q.len * 2}`;
      q.p.style.visibility = b - a > 0.01 ? "visible" : "hidden";
    }
  };
  draw();
  let tw = null;
  return {
    fill(delay = 0) {
      tw && tw.kill();
      if (pen.tail >= total) Object.assign(pen, { head: 0, tail: 0 });   // fully cleared → start from the top-left
      tw = gsap.to(pen, { head: total, duration: REDUCED ? 0 : 0.42, delay, ease: "power2.out", onUpdate: draw });
    },
    clear() {
      tw && tw.kill();
      tw = gsap.to(pen, { tail: pen.head, duration: REDUCED ? 0 : 0.36, ease: "power2.in", onUpdate: draw,
        onComplete: () => { Object.assign(pen, { head: 0, tail: 0 }); draw(); } });
    },
  };
}
// nav links: hover = focus (others dim), an orange wave runs through the letters
// (like the statement fill), and a thin graffiti underline — a fresh random
// path every time — draws in and trims away (one-shot, like the card hatch)
function underlinePath() {
  const r = (a, b) => a + Math.random() * (b - a);
  const n = 6 + Math.floor(Math.random() * 3);
  const pts = [];
  const slope = r(-1.2, 1.2);
  for (let i = 0; i <= n; i++) {
    const x = (i / n) * 100 + (i && i < n ? r(-3, 3) : 0);
    pts.push([x, 5 + slope * (i / n - 0.5) + r(-1.6, 1.6)]);
  }
  if (Math.random() < 0.5) pts[0][1] += r(-2.4, 2.4);          // a little flick at the start…
  if (Math.random() < 0.6) pts.push([100 + r(1, 4), pts[n][1] + r(-3.2, -1.2)]);  // …or a hook at the end
  let d = `M ${pts[0][0].toFixed(2)} ${pts[0][1].toFixed(2)}`;
  for (let i = 1; i < pts.length; i++) {                        // smooth through the midpoints
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    d += ` Q ${x0.toFixed(2)} ${y0.toFixed(2)} ${((x0 + x1) / 2).toFixed(2)} ${((y0 + y1) / 2).toFixed(2)}`;
  }
  const last = pts[pts.length - 1];
  d += ` T ${last[0].toFixed(2)} ${last[1].toFixed(2)}`;
  return d;
}
function prepNavLinks(nav) {
  const list = nav.querySelector(".nav__links");
  if (list) prepLinkList(list);
}
// any list of links (the navbar, the footer columns): focus-dim, orange letter wave, graffiti underline
function prepLinkList(list) {
  list.querySelectorAll("a").forEach((link) => {
    const chars = SplitText.create(link, { type: "chars", charsClass: "nav-ch" }).chars;
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "nav-ul");
    svg.setAttribute("viewBox", "0 0 100 10");
    svg.setAttribute("preserveAspectRatio", "none");
    svg.setAttribute("aria-hidden", "true");
    const path = document.createElementNS(NS, "path");
    svg.appendChild(path);
    link.appendChild(svg);
    path.style.visibility = "hidden";
    const pen = { head: 0, tail: 0 };
    let len = 1, tl = null, wave = null;
    const draw = () => {
      path.style.strokeDasharray = `0 ${pen.tail} ${Math.max(0, pen.head - pen.tail)} ${len * 2}`;
      path.style.visibility = pen.head - pen.tail > 0.2 ? "visible" : "hidden";
    };
    link.addEventListener("mouseenter", () => {
      list.classList.add("is-focus");
      link.classList.add("is-hot");
      if (REDUCED) return;
      // a new line every time
      tl && tl.kill();
      path.setAttribute("d", underlinePath());
      len = path.getTotalLength();
      Object.assign(pen, { head: 0, tail: 0 });
      tl = gsap.timeline({ onUpdate: draw, onComplete: draw })
        .to(pen, { head: len, duration: 0.42, ease: "power2.out" }, 0)
        .to(pen, { tail: len, duration: 0.4, ease: "power2.in" }, 0.32);
      // orange wave through the letters
      wave && wave.kill();
      const base = getComputedStyle(link).color;
      wave = gsap.timeline({ onComplete: () => gsap.set(chars, { clearProps: "color" }) })
        .to(chars, { color: "#f24219", duration: 0.1, ease: "none", stagger: 0.03 }, 0)
        .to(chars, { color: base, duration: 0.22, ease: "power1.out", stagger: 0.03 }, 0.1);
    });
    link.addEventListener("mouseleave", () => {
      link.classList.remove("is-hot");
      if (!list.querySelector(".is-hot")) list.classList.remove("is-focus");
    });
  });
}

function prepNav() {
  const nav = document.getElementById("nav");
  if (!nav) return;
  prepNavLinks(nav);
  gsap.set(nav, { y: 0, yPercent: -101 });
  nav.classList.add("is-ready");
  // CTA: a plain pill; on hover a drop of the same liquid squeezes out of its
  // left end and becomes the arrow button — the gooey filter (blur + alpha
  // threshold) on the two blobs draws the neck between them, stretching and
  // pinching like the logo's connector. Text + arrow sit above, crisp.
  document.querySelectorAll(".cta").forEach(wireCta);
  function wireCta(cta) {
  const drop = cta.querySelector(".cta__blob--arrow");
  const icon = cta.querySelector(".cta__arrow");
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // a button that sits on the left edge (the footer's) slides right as the drop comes out,
  // so the drop lands where the pill started instead of poking past the edge
  const shift = cta.hasAttribute("data-shift");
  gsap.set(drop, { x: 0, scaleX: 0.6, scaleY: 0.86 });
  gsap.set(icon, { x: 0, autoAlpha: 0 });
  cta.addEventListener("mouseenter", () => {
    if (REDUCED) { gsap.set(drop, { x: -2.55 * rem(), scaleX: 1, scaleY: 1 }); gsap.set(icon, { x: -2.55 * rem(), autoAlpha: 1 }); return; }
    const X = -2.55 * rem();
    gsap.to(drop, { x: X, duration: 0.85, ease: "expo.out", overwrite: true });
    gsap.to(drop, { keyframes: { scaleX: [0.6, 1.28, 1], ease: "none" }, duration: 0.7, ease: "power2.out" });   // stretches sideways only
    gsap.to(drop, { scaleY: 1, duration: 0.5, ease: "power2.out" });
    gsap.to(icon, { x: X, duration: 0.85, ease: "expo.out", overwrite: true });
    gsap.to(icon, { autoAlpha: 1, duration: 0.3, delay: 0.16 });
    if (shift) gsap.to(cta, { x: -X, duration: 0.85, ease: "expo.out", overwrite: "auto" });
  });
  cta.addEventListener("mouseleave", () => {
    gsap.to(drop, { x: 0, scaleX: 0.6, scaleY: 0.86, duration: 0.55, ease: "power3.inOut", overwrite: true });
    gsap.to(icon, { x: 0, duration: 0.55, ease: "power3.inOut", overwrite: true });
    gsap.to(icon, { autoAlpha: 0, duration: 0.18 });
    if (shift) gsap.to(cta, { x: 0, duration: 0.55, ease: "power3.inOut", overwrite: "auto" });
  });
  }
  // show / hide on scroll direction + theme by what is under the bar
  const lights = [...document.querySelectorAll('[data-theme="light"]')];
  gsap.ticker.add(() => {
    const y = window.scrollY;
    const dy = y - NAV.lastY;
    NAV.lastY = y;
    // the reveal event may fire before the navbar is wired up — fall back to the page state
    if (!NAV.ready && NAV.armed && document.body.classList.contains("is-ready")) NAV.ready = true;
    if (NAV.ready) {
      if (y < 80) navShow(true);
      else {
        NAV.acc = Math.sign(dy) === Math.sign(NAV.acc) ? NAV.acc + dy : dy;   // a small, consistent move wins
        if (NAV.acc > 12) navShow(false);
        else if (NAV.acc < -8) navShow(true);
      }
    }
    const mid = nav.offsetHeight / 2;
    const light = lights.some((el) => { const r = el.getBoundingClientRect(); return r.top <= mid && r.bottom >= mid; });
    nav.classList.toggle("is-light", light);
  });
  NAV.armed = true;
  window.addEventListener("onq:intro", () => { NAV.ready = false; NAV.armed = false; navShow(false, true); });
  window.addEventListener("onq:ready", () => { NAV.armed = true; });
  window.addEventListener("onq:ready", () => { NAV.ready = true; NAV.shown = false; gsap.delayedCall(0.05, () => navShow(true)); });
  if (document.body.classList.contains("is-ready")) { NAV.ready = true; navShow(true); }
}

// ---------------------------------------------------------------------------
// CURSOR — a hand-drawn cursor that changes with what it's over:
//   pencil (default, tip = pointer) · eyes (cards — rubber-hose, they look
//   where you move and blink) · camera + WATCH (the film) · arrow (links) ·
//   the pencil dives into CTAs (shrinks to a brand-red drop) · hidden over the
//   logo ticker. Marks twitch at the icon frame rate like the other drawings.
// ---------------------------------------------------------------------------
const CUR_SVG = {
  // Figma 365:442 (rubber-hose icons, brush marker) — the pencil is mirrored so its tip is the hotspot (top-left)
  pencil: `<svg viewBox="0 0 60.7336 52.9734" width="61" height="53" fill="#f24219"><g transform="translate(60.7336 0) scale(-1 1)"><path fill-rule="evenodd" clip-rule="evenodd" d="M36.8048 0.161081C37.2117 0.037169 37.6646 -0.034311 38.1417 0.0165499C38.7958 0.0864597 39.288 0.355401 39.6397 0.64155C39.8766 0.76246 40.0935 0.92239 40.2833 1.11518C44.5442 0.84758 51.665 0.467981 54.4454 0.537058H54.4522C55.2967 0.560594 55.9892 0.607621 56.5518 0.694284C57.0861 0.776615 57.7285 0.925669 58.3174 1.29292C58.4665 1.38591 58.5975 1.48666 58.7159 1.58784C59.033 1.66493 59.3652 1.78506 59.6583 1.99116C60.2573 2.41273 60.4191 2.97999 60.4796 3.27827C60.4919 3.33936 60.4989 3.38134 60.504 3.40717C60.5462 3.49467 60.6023 3.61695 60.6446 3.74897C60.7103 3.95419 60.785 4.29905 60.6846 4.70796C60.6078 5.02018 60.4521 5.24558 60.3907 5.33003C60.3534 5.60288 60.2974 5.88079 60.2569 6.08393C60.1823 6.45819 60.0789 6.97068 59.9434 7.72065C59.6614 9.28164 59.0547 12.5803 58.3926 15.8681C57.953 18.5694 57.4469 21.286 56.9053 22.8261L56.9063 22.8271C56.7954 23.1458 56.7238 23.3846 56.6758 23.5615C56.8121 23.9028 56.8857 24.3144 56.8214 24.8017C56.7478 25.3584 56.5077 25.7467 56.3751 25.9326C56.2341 26.1299 56.094 26.2649 56.0206 26.332C55.877 26.4631 55.7464 26.5515 55.713 26.5742C55.662 26.6087 55.6155 26.6375 55.5919 26.6523C55.4851 26.7189 55.412 26.7613 55.2354 26.8759C54.8983 27.0947 54.2369 27.5433 53.0616 28.4404L53.0626 28.4414C51.9444 29.2972 50.2092 30.8551 47.9981 32.833C45.8322 34.7704 43.2875 37.0384 40.669 39.1914C38.0599 41.3365 35.312 43.4213 32.7276 44.9726C31.152 45.9183 29.4645 46.7716 27.8028 47.2568C27.6281 47.4845 27.4141 47.6884 27.1573 47.8505C26.9663 47.9712 26.6156 48.2262 26.0528 48.6406C25.529 49.0262 24.8818 49.504 24.1993 49.9814C22.9299 50.8694 21.1883 52.0124 19.6758 52.4697L19.6749 52.4687C16.9482 53.2959 14.4076 53.1192 11.8546 51.8427C9.34129 50.5906 6.92669 47.9243 5.1905 45.7265L5.18268 45.7167C4.31433 44.6061 3.23244 43.1858 2.30182 41.7128C1.40545 40.294 0.493073 38.5859 0.169988 36.916L0.169011 36.9169C-0.484384 33.5801 0.871199 30.5102 2.27546 28.415C3.19021 27.0502 4.74945 25.8886 5.88971 25.1044C6.50343 24.6824 7.1054 24.2988 7.57721 23.996C7.67772 23.9315 7.76796 23.8709 7.85065 23.8173C8.65689 21.8463 10.2233 19.9623 11.8887 18.2998C13.998 16.1942 16.6597 14.0648 19.3458 12.0849C22.0412 10.0982 24.8317 8.21089 27.2139 6.60346C28.3038 5.86809 29.2883 5.20116 30.1426 4.61323C31.1779 3.73406 32.062 3.0023 32.7325 2.47749C33.861 1.59422 34.5965 1.01563 35.0274 0.727487C35.1433 0.650027 35.32 0.537266 35.5245 0.438425C35.61 0.397083 36.1179 0.137116 36.8048 0.161081ZM7.57819 30.0664C7.02713 30.5079 6.63254 30.8942 6.42878 31.1982C5.42041 32.7027 4.86205 34.2827 5.03229 35.6796L5.07624 35.956L5.07721 35.9638C5.21226 36.6653 5.68482 37.6928 6.4737 38.954C7.15846 39.9688 7.98944 40.9986 8.87702 42.1005L9.22175 42.5126C10.5251 44.0274 12.5284 45.928 13.9835 47.3124C14.0183 47.3309 14.0516 47.351 14.086 47.3681L14.0909 47.371C15.4563 48.0536 16.6742 48.1557 18.2257 47.6845L18.2296 47.6835C18.7248 47.5337 19.513 47.0971 20.4698 46.4697C19.6468 46.066 18.8526 45.5846 18.1026 45.0576C15.9952 43.5768 13.9964 41.5843 12.3145 39.4121C10.6325 37.2396 9.20391 34.8055 8.29303 32.3974C8.00625 31.6392 7.761 30.857 7.57819 30.0664ZM13.3741 26.1757C13.8939 26.8906 14.5464 27.786 15.2803 28.7949C18.691 33.2964 23.8506 40.1053 25.7559 42.6152C25.8241 42.603 25.8945 42.5892 25.9669 42.5732C26.3319 42.3078 26.7739 41.9886 27.2794 41.623L14.6592 25.0234C14.2023 25.4336 13.7722 25.8192 13.3741 26.1757ZM35.7706 6.71186C35.1002 7.24588 34.2027 7.88737 33.168 8.60249C29.1088 12.0583 22.715 17.7899 17.7335 22.2656C18.9536 23.9663 21.0213 26.8511 23.1612 29.8388C23.2551 29.6423 23.3922 29.4628 23.5733 29.3173C26.4721 26.9883 38.0797 17.6307 40.9805 15.29C41.5644 14.8189 42.3929 14.8583 42.9307 15.3486C43.073 15.4077 43.2028 15.5029 43.3048 15.6328C43.5286 15.918 43.5576 16.2929 43.4141 16.6005C43.3767 16.9877 43.1909 17.3604 42.8643 17.624C39.9642 19.964 28.3536 29.3251 25.4522 31.6562C25.2249 31.8388 24.9602 31.9416 24.6905 31.9736C26.9181 35.0836 29.025 38.0244 30.129 39.5624C34.37 36.5019 40.3385 32.1997 44.9776 28.8242C46.9777 27.0347 48.7767 25.426 50.0235 24.4716L50.0264 24.4697C50.2125 24.3276 50.3886 24.1961 50.5538 24.0722C49.165 22.3665 45.498 17.9078 43.2032 15.0273L43.1993 15.0224C40.8213 12.0149 37.524 7.65964 36.4053 6.21675C36.2108 6.36627 35.9989 6.52994 35.7706 6.71186ZM51.7393 5.55854C48.9715 5.63375 45.1023 5.83411 42.0489 6.01557C42.2038 6.34562 42.3668 6.68917 42.5391 7.04194C43.3479 8.69778 44.327 10.5127 45.46 12.0253L45.9249 12.6201C47.0868 14.0606 48.7637 15.8382 50.4014 17.5087C51.1183 18.24 51.833 18.957 52.4854 19.6083C53.1398 16.7878 53.9105 12.8175 54.4669 9.84272C54.205 8.88015 53.9043 7.93746 53.503 7.3769C53.0642 6.76415 52.4156 6.13768 51.7393 5.55854Z"/></g></svg>`,
  // Figma 365:442 (rubber-hose icons, brush marker)
  eyes: `<svg viewBox="0 0 63.8136 59.4883" width="64" height="60" fill="#f24219"><g><g class="cur__lids"><path fill-rule="evenodd" clip-rule="evenodd" d="M47.4753 0.00585938C48.5378 0.0625021 49.424 0.502351 50.0818 0.9375C50.8528 1.06557 51.7614 1.3219 52.5974 1.875L52.5964 1.87598C53.5557 2.50902 54.4165 3.40365 55.1433 4.27441C55.8866 5.16492 56.5972 6.1611 57.2371 7.10254L57.7361 7.84277C58.9209 9.63288 60.2255 11.8666 61.0613 14.0742L61.2371 14.5488C61.495 15.2723 61.7079 15.9942 61.8894 16.7148C62.5341 18.1553 63.1245 19.6875 63.4334 21.1123C63.786 22.7108 63.8361 24.3078 63.8064 25.8154C63.7916 26.5696 63.7563 27.3243 63.7244 28.0449C63.692 28.774 63.6627 29.4745 63.658 30.1621C63.6532 30.8568 63.6699 31.579 63.6882 32.3301C63.7064 33.0732 63.7267 33.8474 63.7273 34.6094C63.7286 36.1176 63.6555 37.7047 63.2898 39.127C62.9456 40.4701 62.3022 41.5739 61.6804 42.5078C61.6531 42.7589 61.6276 43.0144 61.5974 43.2744C61.4357 44.6674 61.2195 46.2018 60.783 47.5303L60.7791 47.541C59.8968 50.1874 58.5453 51.6332 57.3191 53.1055L57.3201 53.1064C55.9615 54.762 53.6812 57.0468 52.1033 58.1309L52.1023 58.1299C51.3369 58.6606 50.5814 59.0851 49.7029 59.3076C48.8408 59.526 48.048 59.4982 47.4089 59.4678C45.7797 59.3901 43.6971 58.8598 41.9343 57.8916L41.9226 57.8848C40.2649 56.9625 38.6621 55.7603 37.0798 53.8408C35.6661 52.1278 33.62 49.3323 32.6003 46.6484C32.1688 45.5124 31.9294 44.4042 31.7722 43.3447C31.5211 44.4097 31.2018 45.4808 30.7556 46.5518L30.7546 46.5557C29.72 49.0273 27.855 51.5628 26.6697 53.1914C25.5152 54.7777 24.1538 56.6662 22.4089 57.7979L22.3972 57.8047C20.726 58.8753 18.9687 59.0782 17.6267 59.1455L17.0779 59.168C15.5992 59.2208 13.5724 59.2006 11.5798 58.2256C11.5757 58.2235 11.5713 58.2208 11.5671 58.2188C9.90146 57.3918 7.89922 55.9821 6.48414 53.959C5.74123 52.9041 5.2301 51.7245 4.81617 50.6309C4.60698 50.0781 4.40807 49.5067 4.21753 48.9609C4.02327 48.4045 3.83411 47.8648 3.62964 47.3242L3.62867 47.3213C2.85402 45.2645 1.47152 42.2788 0.848394 39.207L0.847417 39.2051C0.241128 36.2053 -0.0874968 32.3877 0.0202686 29.4775C0.0795052 27.8793 0.354207 26.581 0.646245 25.4102C0.946918 24.2048 1.22055 23.2845 1.42457 22.0967L1.42554 22.0889C1.63895 20.8684 1.75088 19.4683 1.9441 17.7969C2.12278 16.2513 2.37299 14.4793 2.9021 12.9854L2.90308 12.9824C3.93099 10.0926 5.96578 7.90576 7.01832 6.57715C7.02195 6.57262 7.0264 6.568 7.03003 6.56348C8.32332 4.95479 9.52875 3.64591 11.2556 2.52344C11.9762 2.05188 12.9041 1.47338 13.8953 1.01855C14.8518 0.579695 16.1135 0.138379 17.448 0.191406C18.8721 0.248165 20.0983 0.899628 20.9236 1.41016C21.3643 1.68279 21.7807 1.97418 22.1326 2.22363C22.1336 2.22435 22.1345 2.22582 22.1355 2.22656C22.3006 2.30932 22.4649 2.39501 22.6238 2.48926C22.6434 2.50089 22.6626 2.51357 22.6824 2.52539C22.727 2.54747 22.7717 2.56937 22.8152 2.59277L22.8162 2.5918C22.8179 2.5928 22.8193 2.59478 22.8211 2.5957C22.8228 2.59656 22.8252 2.59673 22.8269 2.59766L22.8259 2.59863C23.1493 2.77141 23.4438 2.97091 23.7166 3.18457C25.0836 4.10963 26.6317 5.39728 27.6921 7.04883C28.0668 7.63241 28.3503 8.24157 28.5769 8.83691C29.425 9.86414 30.3041 11.0599 30.9031 12.3965C31.3758 13.4514 31.7435 14.5851 32.0418 15.7734C32.1817 15.0411 32.3598 14.31 32.5994 13.6006C33.4425 11.0942 34.9786 8.12742 36.5701 6.27246L36.5769 6.26562C37.5525 5.13718 38.6452 4.48886 39.5671 4.0293C40.6424 3.49338 41.0557 3.37418 41.6755 2.99219C42.2735 2.62001 42.6678 2.22285 43.6238 1.49316C44.2961 0.979999 45.5905 0.023798 47.1804 0L47.4753 0.00585938ZM45.6287 6.28906C45.2525 6.58893 44.798 6.939 44.3064 7.24414L44.2996 7.24805C43.4597 7.76574 42.282 8.26251 41.7976 8.50391C41.16 8.82171 40.7232 9.11407 40.3591 9.53516C39.2927 10.7813 38.0333 13.1284 37.3377 15.1973L37.3367 15.2002C36.6745 17.1609 36.7052 18.9553 36.3386 21.8994C36.2336 22.7429 36.1195 23.5719 36.0105 24.3926C36.0536 25.9949 36.0975 27.7908 36.1179 29.2285C36.1385 30.6764 36.0742 32.1919 36.0427 33.5811C36.0193 34.6144 36.0127 35.5989 36.0603 36.5303C36.1275 37.1023 36.195 37.6681 36.2595 38.2217L36.363 39.1826C36.6783 41.1004 37.1631 42.922 37.7654 44.6914C38.1956 45.9551 38.7048 47.2615 39.2459 48.417C39.6336 48.9806 40.0352 49.5262 40.4275 50.0264L40.9363 50.6592L40.9373 50.6602C42.0708 52.0353 43.1642 52.8524 44.3416 53.5088L44.5466 53.6172C45.0496 53.8711 45.5979 54.0693 46.1238 54.2119C46.2896 54.2366 46.4626 54.259 46.6472 54.2744L47.0847 54.3027L47.0945 54.3037C47.6236 54.3333 48.1571 54.3659 48.6941 54.3691C48.8161 54.3062 48.9972 54.2001 49.2615 54.0166L49.2722 54.0098C50.314 53.294 52.2533 51.3989 53.4548 49.9346L53.4666 49.9209C54.8172 48.2981 55.5008 47.5651 56.0359 45.96C56.2975 45.1595 56.4705 44.0769 56.6306 42.6982C56.78 41.412 56.9226 39.807 57.1472 38.3652C57.3653 36.9298 57.695 35.3683 57.948 34.0098C58.2135 32.584 58.4184 31.2737 58.4705 30.0625C58.5789 27.5406 58.2266 24.9081 57.8455 22.3604L57.8445 22.3516C57.4725 19.8082 57.1424 17.8149 56.3943 15.8662L56.3894 15.8535C55.7085 14.0512 54.555 12.0791 53.4334 10.4043C52.5332 9.59682 50.7715 7.90124 49.5759 6.98438C49.1643 6.6687 48.7785 6.32751 48.4636 6.04883C48.3596 5.95677 48.2624 5.87171 48.1716 5.79199C48.0845 5.79068 47.9949 5.78914 47.9021 5.78809C47.6829 5.78561 47.1871 5.78607 46.7673 5.71094C46.6591 5.69154 46.554 5.66313 46.4519 5.63086C46.2037 5.82671 45.96 6.02491 45.6287 6.28906ZM15.9812 5.56348C15.3357 5.85964 14.6563 6.27442 13.988 6.71191L13.9812 6.71582C12.9118 7.41093 12.0976 8.23943 10.9373 9.68164C9.55007 11.4327 8.28624 12.7678 7.61402 14.6572C7.29377 15.5628 7.08952 16.826 6.91089 18.3711C6.80742 19.2663 6.70626 20.2922 6.58667 21.2812C6.60319 21.4235 6.60196 21.5704 6.57691 21.7188C6.52893 22.0027 6.45853 22.3703 6.37574 22.7979C6.36719 22.849 6.36011 22.8999 6.35132 22.9502C6.28505 23.3353 6.20816 23.7076 6.12964 24.0654C5.73641 26.0755 5.24101 28.6723 5.10328 30.4336C5.06942 30.8923 5.04186 31.3303 5.01929 31.7529C5.09104 33.8704 5.35347 36.2564 5.74878 38.2129L5.85132 38.6875C6.39907 41.0417 7.40339 43.1558 8.30835 45.5586C8.47573 46.0012 8.62953 46.438 8.77613 46.8545C9.19439 47.9437 9.51784 48.7291 10.0945 49.6699L10.2712 49.9502L10.2732 49.9531C10.7982 50.7719 11.4694 51.7427 12.1687 52.6162C12.2462 52.713 12.325 52.8056 12.4011 52.8975C12.8552 53.2277 13.3276 53.5103 13.7839 53.7373C14.6096 54.1392 15.581 54.2189 16.8982 54.1719L17.3923 54.1494C18.4796 54.089 19.1314 53.9589 19.7 53.5947C20.5107 53.0641 21.328 52.0335 22.6267 50.249C23.9004 48.4989 25.3748 46.455 26.1404 44.6279C26.9041 42.7948 27.1879 40.9406 27.6003 38.373C27.9889 35.964 28.3009 33.3017 28.3386 30.6348V30.626C28.3887 27.7889 28.3583 24.6895 27.8845 22.2578C27.6633 21.1494 27.2563 20.0369 26.7605 18.8496C26.301 17.7494 25.6761 16.3924 25.2517 15.1943C24.8163 13.965 24.5193 12.6816 24.281 11.8115C24.0162 10.8445 23.7873 10.2222 23.4841 9.75C23.4665 9.72263 23.4468 9.69622 23.4285 9.66895C23.3985 9.64615 23.3669 9.62494 23.3377 9.60059C23.0489 9.35991 22.3828 8.73783 21.9265 8.33398C21.3574 7.83029 20.7884 7.36091 20.3132 7.04785C20.0795 6.89488 19.8376 6.72536 19.6101 6.56445C19.2385 6.40963 18.7708 6.26243 18.2332 6.125C17.8555 6.02849 17.4958 5.94884 17.1453 5.87012C16.8484 5.80346 16.4372 5.71226 16.1169 5.6084C16.0733 5.59424 16.0314 5.57587 15.989 5.55957C15.9865 5.56072 15.9837 5.56229 15.9812 5.56348Z"/><g class="cur__pupils"><path d="M49.7888 23.6602C50.1694 23.76 51.3789 23.7409 52.0486 24.2207C52.7184 24.7107 53.299 25.4807 53.8289 26.5605C53.9122 26.7319 53.991 26.9198 54.0701 27.1182C52.8982 28.4626 51.8528 29.7373 51.3689 30.1904C52.144 30.7054 54.3588 32.9502 56.2283 34.3057C56.2609 34.4997 56.2883 34.6977 56.3084 34.9004C56.4483 36.4104 56.2689 38.2908 56.0789 39.8408C55.8989 41.3807 55.568 42.9407 55.198 44.1807C54.838 45.4105 54.4084 46.2906 53.8884 47.2305C53.3585 48.1604 52.7585 49.231 52.0486 49.791C51.3388 50.3607 50.3987 50.5405 49.6189 50.6006C48.839 50.6606 48.0284 50.6702 47.3884 50.1504C46.7386 49.6404 46.2087 48.5607 45.7488 47.501C45.2789 46.4511 44.9586 45.1609 44.5886 43.8311C44.2086 42.5111 43.7283 41.0605 43.5183 39.5605C43.2983 38.0706 43.1286 36.3906 43.2986 34.8506C43.4686 33.3007 44.1586 31.6507 44.5486 30.3008C44.9486 28.9608 45.1987 27.7803 45.6687 26.7803C46.1486 25.7905 46.6685 24.8902 47.3884 24.3203C48.0985 23.7505 49.5288 23.5206 49.9587 23.3506L49.7888 23.6602Z"/><path d="M20.0974 23.8604C20.4674 23.9203 21.6973 23.7009 22.3074 24.2207C22.9174 24.7507 23.2576 26.0305 23.7576 27.0205C23.8058 27.1159 23.8555 27.2105 23.906 27.3047C22.8005 28.5791 21.8292 29.7586 21.3679 30.1904C22.126 30.6938 24.2646 32.854 26.1082 34.2168C26.124 34.3313 26.1426 34.4458 26.158 34.5605C26.3679 36.1404 26.6178 38.06 26.5378 39.6299C26.4578 41.1998 26.0382 42.6503 25.6482 43.9902C25.2682 45.3402 24.8283 46.6707 24.2283 47.6807C23.6183 48.6906 22.7675 49.5906 22.0076 50.0605C21.2477 50.5303 20.4474 50.5005 19.6775 50.4805C18.9077 50.4705 18.1173 50.4498 17.3875 49.96C16.6676 49.4798 15.8173 48.5398 15.3474 47.5801C14.8776 46.6102 14.8781 45.49 14.5681 44.2002C14.2581 42.9004 13.7183 41.3506 13.4783 39.8008C13.2483 38.2408 12.998 36.4501 13.158 34.8701C13.318 33.2803 13.9475 31.6504 14.4275 30.2705C14.9075 28.8906 15.4481 27.5606 16.0281 26.6006C16.608 25.6307 17.218 24.9105 17.908 24.4805C18.5978 24.0606 19.7875 24.1102 20.1677 24.0303L20.0974 23.8604Z"/></g></g></g></svg>`,
  // Figma 365:442 (rubber-hose icons, brush marker)
  camera: `<svg viewBox="0 0 66.9068 65.8002" width="67" height="66" fill="#f24219"><g><path d="M26.7988 41.9407C27.2689 42.0206 28.8491 41.9602 29.5791 42.4202C30.309 42.8802 30.9592 43.8607 31.1992 44.6907C31.4391 45.5306 31.2887 46.6208 31.0088 47.4407C30.7288 48.2606 30.2082 49.0409 29.4883 49.6008C28.7682 50.1607 27.5683 50.7505 26.6885 50.7805C25.8086 50.8004 24.8787 50.2802 24.2187 49.7502C23.5489 49.2204 23.0092 48.3906 22.6992 47.6008C22.3892 46.8108 22.1484 45.8702 22.3584 45.0002C22.5684 44.1303 23.2585 42.9604 23.9385 42.3704C24.6285 41.7804 26.0487 41.6004 26.4687 41.4504L26.7988 41.9407Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M28.7539 34.1545C29.5134 34.1385 30.7895 34.1538 31.831 34.6653L31.8301 34.6663C32.7032 35.093 33.3404 35.7881 33.7852 36.3489C33.7997 36.354 33.8146 36.3593 33.8291 36.3645C34.5267 36.6156 35.326 36.9737 35.9756 37.6233C36.6179 38.2658 37.0311 39.1348 37.3213 39.8713C37.4028 40.0782 37.4835 40.3063 37.5635 40.5354C37.8271 40.8581 38.0782 41.2182 38.2656 41.6125C38.6945 42.5154 38.7717 43.3772 38.7363 44.135C38.8196 44.5398 38.8763 44.9674 38.8887 45.4368C38.9191 46.603 38.9156 48.1901 38.165 49.7405L38.1621 49.7473C38.0211 50.0339 37.8436 50.3371 37.6436 50.6477C37.5678 50.9129 37.4901 51.1628 37.4072 51.3889C37.4051 51.3946 37.4025 51.4008 37.4004 51.4065C36.7567 53.1139 35.9 53.9997 35.0547 54.8342L35.0537 54.8333C34.2411 55.6453 33.1752 56.6377 31.5586 57.2219C31.5525 57.2241 31.5461 57.2266 31.54 57.2288C30.2161 57.6921 28.467 57.8734 27.1045 57.9387L26.5469 57.9602C25.0696 58.003 23.5001 57.9233 21.9922 57.4944L21.9873 57.4934C20.7819 57.1476 19.0327 56.6162 17.7021 55.2424C17.032 54.5504 16.4941 53.6371 16.0967 52.845C15.6846 52.0236 15.351 51.1829 15.1269 50.5276L15.1279 50.5266C14.5934 48.9736 14.7012 48.1122 14.7197 46.8508C14.7198 46.8462 14.7196 46.8409 14.7197 46.8362C14.7342 46.1801 14.7474 45.1792 14.8135 44.178C14.8773 43.2109 14.9999 42.0599 15.291 41.1321C15.8445 39.3347 16.7366 38.2007 17.9814 37.1389L17.9902 37.1321C19.2573 36.0638 21.3942 35.0201 22.7969 34.6331C23.7461 34.3713 24.486 34.4264 25.1103 34.5374C25.401 34.5891 25.5896 34.6316 25.75 34.6633C26.1223 34.3688 26.5993 34.2036 27.1103 34.2346C27.0899 34.2334 27.1149 34.235 27.2236 34.2307C27.3227 34.2268 27.4458 34.2201 27.6055 34.2102C27.9095 34.1913 28.322 34.1637 28.7539 34.1545ZM24.4102 38.4758C24.1775 38.4345 24.0712 38.4307 23.8613 38.4885C22.9441 38.7415 21.3412 39.5382 20.5684 40.1897C20.1664 40.5333 19.8693 40.8379 19.6367 41.178C19.6841 41.2025 19.7313 41.2297 19.7764 41.261C20.3385 41.6515 20.4781 42.4241 20.0879 42.9866C19.9353 43.2065 19.6974 43.4537 19.5371 43.6223C19.3426 43.8269 19.1434 44.0352 18.9502 44.2629C18.8991 44.3232 18.8503 44.382 18.8047 44.4397V44.4417C18.7459 45.3323 18.7343 46.2214 18.7187 46.925C18.6999 48.1868 18.6594 48.4219 18.8252 48.97L18.9102 49.2288L18.9121 49.2336C19.0281 49.5729 19.1849 49.9786 19.3682 50.3977C19.4001 50.4328 19.4307 50.4683 19.4639 50.5002C19.5855 50.6174 19.7239 50.7286 19.9062 50.8586L20.6123 51.3352L20.6191 51.3391C21.3715 51.8428 22.639 52.4103 23.834 52.9329L24.9824 53.4368L24.9863 53.4387C25.1767 53.5241 25.3614 53.6131 25.5381 53.7024L26.0439 53.967C26.1712 53.9658 26.3008 53.965 26.4316 53.9612L26.9512 53.9407C27.92 53.8923 28.9187 53.7818 29.6777 53.6038C29.9335 53.4117 30.211 53.2235 30.4853 53.0852C30.8149 52.9171 31.1533 52.8013 31.4551 52.717C31.7033 52.512 31.9574 52.2743 32.2353 51.9963L32.2441 51.9875L32.7187 51.5042C33.1358 51.0561 33.4023 50.6685 33.6533 50.0061C33.9943 49.0713 34.3199 47.2536 34.5029 45.8987L34.5723 45.3489C34.6119 44.9893 34.6598 44.6476 34.6904 44.4065C34.7243 44.1394 34.7422 43.9652 34.7471 43.8235C34.7543 43.6091 34.7342 43.4996 34.6533 43.3293C34.5908 43.1979 34.3867 42.9322 33.8662 42.4407C33.4596 42.0567 32.7384 41.4304 32.2178 40.8645C31.8752 40.4921 31.5196 40.014 31.2275 39.6116C30.6335 39.1209 30.1837 38.8322 29.9277 38.7454L29.915 38.7405C29.6478 38.648 29.1923 38.6076 28.4492 38.6389C27.8914 38.6625 26.8528 38.7579 26.1465 38.7288C25.3627 38.6964 24.6415 38.517 24.4102 38.4758Z"/><path d="M19.8389 11.0999C20.1189 11.1799 20.9988 11.2901 21.5088 11.5901C22.0187 11.89 22.6983 12.3099 22.8984 12.8997C23.1084 13.4897 22.8885 14.4701 22.7285 15.1301C22.5786 15.7899 22.4887 16.4197 21.999 16.8596C21.519 17.2896 20.5084 17.6897 19.8184 17.7297C19.1385 17.7696 18.4983 17.5098 17.8984 17.0999C17.3085 16.6798 16.5585 15.9096 16.2685 15.2297C15.9887 14.5598 15.9792 13.68 16.1992 13.05C16.4092 12.4302 16.9887 11.8902 17.5586 11.4602C18.1386 11.0302 19.3092 10.63 19.6592 10.47L19.8389 11.0999Z"/><path d="M44.459 13.2405C44.8193 13.3104 46.0884 13.3004 46.6084 13.6702C47.1384 14.0502 47.4484 14.9602 47.6084 15.5002C47.7684 16.0402 47.7283 16.43 47.5684 16.9299C47.4184 17.4299 47.1189 18.1502 46.6689 18.5002C46.2189 18.8602 45.5287 19.0703 44.8887 19.0803C44.2487 19.0903 43.3283 18.8403 42.8184 18.5403C42.3085 18.2403 42.0191 17.7597 41.8291 17.2698C41.6292 16.7799 41.4686 16.2101 41.6484 15.5803C41.8184 14.9503 42.2991 13.9002 42.8691 13.5002C43.4391 13.0905 44.6984 13.1901 45.0586 13.1301L44.459 13.2405Z"/><path fill-rule="evenodd" clip-rule="evenodd" d="M21.5195 0.165284C22.2554 0.0464095 23.4825 -0.120437 24.581 0.131104L24.7988 0.186768L24.8105 0.190675C26.5231 0.691897 27.8192 1.96549 28.709 2.99536L29.0654 3.41919L29.0713 3.427C29.3189 3.73025 29.5385 4.05532 29.7353 4.38013C30.8664 5.38313 32.1263 6.62592 32.8252 7.68189C33.4835 8.66174 33.7631 9.62585 33.9092 10.4719C34.3359 9.88245 34.826 9.40829 35.2295 9.04517C35.9441 8.40203 36.2621 8.18458 36.6826 7.76489C37.0601 7.38256 37.1525 7.17784 37.7412 6.4729C38.2146 5.90616 38.9238 5.16346 40.0205 4.7229L40.0264 4.71997C41.0026 4.33121 42.1639 4.23534 43.0381 4.21021C43.3001 4.20268 43.5606 4.20257 43.8125 4.20532C44.222 4.03395 44.6864 3.98074 45.1533 4.0813C45.2298 4.0977 45.4008 4.12461 45.7373 4.17505C46.0385 4.22021 46.4243 4.27778 46.8271 4.34692C46.999 4.37643 47.1874 4.41049 47.3857 4.44946C48.0833 4.4083 49.0353 4.41254 49.832 4.74146C50.6748 5.08968 51.3655 5.75686 51.8643 6.29321C52.1272 6.576 52.378 6.86895 52.5947 7.12134C52.8211 7.3849 53.0065 7.59916 53.1738 7.77271C53.2877 7.89079 53.4095 8.00612 53.5371 8.12525L54.0703 8.55689C54.2361 8.69333 54.4078 8.83827 54.5771 8.98755C55.2117 9.54688 56.0559 10.3744 56.5391 11.4543C56.9866 12.4455 57.0664 13.5198 57.0635 14.3469C57.1946 14.8351 57.2879 15.3338 57.3037 15.8147C57.3331 16.7061 57.0831 17.5564 56.8018 18.2659C56.7124 18.9495 56.5349 19.6817 56.1055 20.5491C56.1029 20.5542 56.1002 20.5596 56.0977 20.5647C55.8981 20.96 55.6439 21.3571 55.3779 21.7356C55.3522 21.8284 55.3269 21.9232 55.2978 22.012C55.0898 22.6476 54.7361 23.2813 53.958 23.8245L53.9492 23.8303C53.8026 23.9311 53.6401 24.0204 53.4707 24.1057C53.3998 24.1883 53.333 24.2678 53.2695 24.342L53.2617 24.3518C53.1201 24.5156 52.9887 24.6905 52.8252 24.9153C52.6771 25.1188 52.4682 25.4121 52.2432 25.6868C51.767 26.2678 51.1312 26.8763 50.1631 27.3157C50.21 27.3498 50.2577 27.3844 50.3037 27.4221C50.6043 27.6691 50.853 27.9743 51.0322 28.3196C52.0378 28.8612 53.1381 29.5589 54.0166 30.925C54.1789 31.0487 54.611 31.3909 54.9521 31.9456C55.3185 32.5412 55.487 33.1975 55.584 33.8342C55.6495 34.2645 55.6911 34.7685 55.7178 35.3625C56.5317 35.2434 57.714 35.108 58.8535 35.0081C59.7301 34.9312 60.7095 34.8632 61.5186 34.8499C61.7932 34.7551 62.0899 34.7202 62.3906 34.7542C62.4615 34.7556 62.5821 34.7589 62.7139 34.7737C63.1409 34.8216 63.6223 34.9654 64.1211 35.2903L64.1221 35.2883C64.2563 35.3748 64.7751 35.687 65.209 36.009C65.439 36.1798 65.7076 36.3964 65.9551 36.6516C66.0197 36.7183 66.0886 36.7977 66.1611 36.886C66.263 36.9377 66.3467 36.9965 66.4111 37.052C66.5309 37.1554 66.6077 37.2617 66.6523 37.3323C66.7377 37.4676 66.7782 37.5898 66.7949 37.6448C66.815 37.7107 66.827 37.7684 66.834 37.8079C66.8488 37.892 66.8542 37.9736 66.8564 38.0452C66.9073 38.2684 66.9214 38.5037 66.8906 38.7434C66.8901 38.9362 66.867 39.1445 66.8057 39.3635C66.7772 39.4651 66.7421 39.5562 66.709 39.636C66.6598 40.7571 66.5787 42.5688 66.5 44.3733C66.5066 44.6597 66.5126 44.9511 66.5195 45.2444C66.5626 47.0629 66.6077 48.9526 66.5976 49.9592C66.5953 50.417 66.6011 50.7547 66.6055 51.0188C66.6092 51.2498 66.6151 51.5218 66.6025 51.7463C66.5878 52.0086 66.5422 52.3958 66.3379 52.8127C66.1669 53.1615 65.9289 53.4201 65.8652 53.4924L65.8662 53.4934C65.3467 54.0892 64.6899 54.2575 64.2959 54.3098C64.287 54.3247 64.2798 54.3408 64.2705 54.3557C63.981 54.8168 63.5775 55.094 63.2178 55.2512C62.8776 55.3998 62.5441 55.4576 62.2793 55.4817C62.273 55.4822 62.2661 55.4822 62.2598 55.4827C61.7825 55.5213 61.1732 55.4756 60.6523 55.425C60.0857 55.37 59.4388 55.2895 58.8144 55.2083C57.4776 55.0343 56.3632 54.8812 55.8428 54.8694C55.838 54.8693 55.8329 54.8686 55.8281 54.8684C55.7894 54.8673 55.7574 54.8697 55.7324 54.8704C55.726 54.8747 55.7194 54.8797 55.7129 54.884C55.6292 54.9396 55.4531 55.0529 55.2178 55.1458C55.1067 55.1896 54.9883 55.2244 54.8643 55.2522C54.8328 55.6882 54.8066 56.075 54.7803 56.4016C54.7467 56.8163 54.7119 57.1833 54.6777 57.5071C54.7091 57.6108 54.7363 57.6954 54.7617 57.7649C54.777 57.8066 54.8692 58.0484 54.8975 58.1282C54.9462 58.2656 55.0146 58.4762 55.0469 58.7268C55.1237 59.3247 54.9567 59.8252 54.7334 60.2532L54.7344 60.2542C54.4013 60.8955 53.8664 61.2842 53.4209 61.5237C53.3818 61.5447 53.3404 61.5615 53.3008 61.5813C53.2732 61.6611 53.2449 61.7428 53.2139 61.8235C52.9989 62.3829 52.6375 63.0979 51.9736 63.7063C51.9296 63.787 51.8815 63.8677 51.8271 63.9456C51.4629 64.4669 51.0052 64.7048 50.8115 64.7942C50.5895 64.8966 50.398 64.9454 50.3008 64.968C49.9922 65.0397 49.6614 65.0523 49.5478 65.0579C49.3513 65.0675 49.087 65.0759 48.75 65.0852C48.0572 65.1043 46.9941 65.129 45.292 65.179L45.2881 65.1799C38.4715 65.3701 15.5727 65.8101 9.04492 65.8H9.04101C7.43086 65.7951 6.42653 65.7793 5.84472 65.7454C5.69438 65.7366 5.54113 65.7255 5.39648 65.7083C5.28904 65.6955 5.03691 65.664 4.76269 65.5754C4.64564 65.5376 4.31079 65.4245 3.96386 65.1555C3.58907 64.8649 2.87895 64.1059 2.99902 62.9114C2.99942 62.9073 2.99959 62.9027 2.99999 62.8987C2.75063 62.5749 2.52654 62.2384 2.31542 61.9006C2.27788 61.8787 2.23502 61.8556 2.1914 61.8284C1.98416 61.6989 1.71915 61.5106 1.45312 61.2336C0.409073 60.1467 0.140555 58.5323 0.0419872 56.5764V56.5696C-0.155669 52.4289 0.39564 40.2588 0.633784 36.3489V36.342C0.697536 35.3373 0.76402 34.6059 0.842768 34.0637C0.915687 33.5618 1.02626 33.0079 1.27929 32.4973C1.4034 32.2471 1.57565 32.0095 1.71093 31.842C1.76307 31.6775 1.81936 31.4808 1.8916 31.2141C1.97441 30.9084 2.08525 30.4959 2.22558 30.093C2.43633 29.4881 2.85872 28.4521 3.80566 27.6995C3.92227 27.5673 4.03409 27.465 4.12207 27.3948C4.48369 27.1064 4.84591 26.9768 5.07031 26.9163C5.30601 26.8527 5.61835 26.8035 5.97851 26.8342C6.15912 26.8497 6.44399 26.8927 6.76464 27.0295C6.8079 27.048 6.85424 27.0704 6.90332 27.095C7.44776 27.1318 8.38684 27.1581 9.94335 27.1321C10.7313 27.1177 11.758 27.09 12.9648 27.0559C12.1957 26.6052 11.4883 26.0838 10.8994 25.5579C9.55482 24.3567 8.72293 22.9353 7.9873 21.5266L7.68554 20.926C6.98746 19.4727 6.33191 17.6862 5.93652 16.3118C5.76612 15.7195 5.48571 14.8651 5.32421 14.1262C5.14619 13.3115 5.03616 12.355 5.24023 11.302L5.24316 11.2854C5.46096 10.2051 6.02423 9.23141 6.47656 8.53345C6.71662 8.16304 6.96759 7.80967 7.18457 7.50513C7.41273 7.18488 7.59282 6.93432 7.74414 6.7063C8.20777 6.00751 8.91777 4.50569 10.4277 3.46021L10.4316 3.45728C11.8146 2.50403 13.8937 1.89816 15.1728 1.50806L15.1768 1.5061C16.5068 1.10337 17.9465 0.753864 19.3779 0.560792C19.5063 0.525985 19.6391 0.500304 19.7764 0.488526C19.7882 0.486648 19.8281 0.480249 19.9082 0.466065C20.0146 0.44722 20.1452 0.422231 20.3135 0.388917C20.6347 0.325304 21.0664 0.238487 21.5195 0.165284ZM44.6113 31.3225C37.8239 31.1647 16.6609 32.0093 10.0342 32.1301H10.0303C8.59729 32.1541 7.57147 32.1359 6.83496 32.0969C6.79949 32.2203 6.76151 32.3593 6.71777 32.5208C6.63591 32.8229 6.52569 33.2334 6.38769 33.6272L6.38574 33.634C6.22862 34.0784 6.03699 34.4408 5.79492 34.759C5.79378 34.7665 5.79216 34.7745 5.79101 34.7825C5.74168 35.1222 5.68522 35.694 5.62402 36.6584C5.59446 37.1441 5.5597 37.7475 5.52343 38.4397C5.52514 43.2822 5.46666 52.1407 5.51855 55.3342V55.3391C5.53127 56.2781 5.52526 56.8955 5.5166 57.3098C5.51447 57.4116 5.51091 57.5018 5.50878 57.5793C5.55695 57.6583 5.60919 57.7492 5.66406 57.8547C6.02792 58.5545 6.8136 59.4222 7.62402 59.8879L7.7871 59.9758L7.79101 59.9778C7.94694 60.0571 8.24722 60.2213 8.49804 60.5208C9.11519 60.5543 10.0486 60.5949 11.4492 60.6409H11.4521C12.3906 60.6731 13.6452 60.7088 15.126 60.7473C24.541 60.6297 39.7939 60.3311 45.1455 60.1819L48.4502 60.0911C48.4611 60.0839 48.4718 60.0763 48.4824 60.0696C48.5056 60.0489 48.5289 60.0295 48.5518 60.011C48.5993 59.8841 48.6455 59.7341 48.7266 59.4583C48.7814 59.2718 48.8567 59.0141 48.9561 58.7375L49.0644 58.4553C49.1645 58.2063 49.3065 57.9151 49.5205 57.6311C49.5616 57.5766 49.6043 57.5239 49.6475 57.4739C49.6896 57.1606 49.7408 56.6924 49.7969 55.9993L49.9287 54.2141C50.141 51.1436 50.4249 46.2512 50.5977 42.1975C50.5159 41.1655 50.4658 40.2522 50.4902 39.6575L50.5019 39.4377C50.5273 39.0818 50.5872 38.6789 50.7295 38.2854C50.7458 37.547 50.7552 36.9096 50.749 36.4084L50.7324 35.7688C50.7301 35.7056 50.7263 35.6446 50.7236 35.5862C50.5844 35.5134 50.4488 35.4279 50.3213 35.3264C49.6028 34.7543 48.3099 33.6053 47.2822 32.9202C46.9312 32.6861 46.5436 32.3259 46.2764 31.8245C45.6701 31.6426 44.9319 31.4298 44.6113 31.3225ZM61.0693 38.8635C60.5534 38.8868 59.9107 38.9313 59.2031 38.9934C57.8911 39.1085 56.6113 39.2626 55.9873 39.3674C55.91 39.4814 55.8128 39.6022 55.6934 39.7219C55.6076 42.4396 55.4356 45.9291 55.2549 49.1018C55.292 49.6155 55.3163 50.0607 55.3184 50.3997L55.3125 50.6389C55.3494 50.724 55.3825 50.8061 55.4111 50.8821C55.5849 50.8698 55.7636 50.8648 55.9482 50.8704C56.3546 50.8806 56.9213 50.9372 57.5312 51.01C58.1629 51.0371 58.8636 51.0746 59.5342 51.1116C59.9919 51.1368 60.4367 51.1593 60.8496 51.1799C60.8518 51.1769 60.8543 51.1741 60.8564 51.1711C61.0508 50.9042 61.2874 50.707 61.5264 50.5686L61.5615 50.5491C61.9181 50.3521 62.2586 50.2878 62.4746 50.2629C62.5174 50.258 62.5597 50.2551 62.6006 50.2522C62.6004 50.1539 62.5981 50.0493 62.5986 49.9387V49.929C62.6082 49.0127 62.5648 47.2089 62.5205 45.3391C62.4773 43.5144 62.4325 41.6186 62.4482 40.6184L62.4492 40.6077C62.4525 40.4488 62.459 40.2973 62.4687 40.1526C62.2933 40.0875 62.1024 40.0013 61.917 39.8821C61.9109 39.8781 61.9045 39.8734 61.8984 39.8694C61.6759 39.7228 61.4676 39.5294 61.2978 39.2864C61.2008 39.1473 61.1272 39.004 61.0693 38.8635ZM32.5605 20.4895C32.4461 20.7537 32.3173 21.015 32.1699 21.2678L32.1709 21.2688C31.807 21.9039 31.3513 22.4532 30.8877 22.9397C30.6193 23.5293 30.2444 24.1936 29.5908 24.718C29.2109 25.0227 28.7951 25.2198 28.3926 25.3567C28.2295 25.522 28.0542 25.6963 27.873 25.8733C28.0979 26.1277 28.3137 26.3711 28.501 26.5833C31.9816 26.4831 35.4216 26.3937 38.3701 26.344C38.2024 26.2196 38.0404 26.0959 37.8867 25.9758C37.2491 25.4776 36.5657 24.8985 36.1074 24.5247C35.9177 24.3699 35.7099 24.2203 35.4561 24.0422C35.2227 23.8785 34.9137 23.6653 34.6269 23.4446C34.0429 22.9949 33.2889 22.3222 32.8291 21.2756C32.7154 21.0169 32.6282 20.7525 32.5605 20.4895ZM22.4297 4.7981C21.8123 4.81627 21.1582 4.88854 20.415 4.96704L20.4131 4.96802C19.1689 5.09856 17.8146 5.40972 16.4805 5.81372L16.4795 5.81275C14.9411 6.28194 13.6617 6.69622 12.9853 7.16235C12.7426 7.33107 12.5788 7.50854 12.3867 7.78442C12.2773 7.94158 12.1668 8.1185 12.0166 8.36353C11.8747 8.59511 11.6973 8.88588 11.4932 9.1936C11.2896 9.50041 11.0541 9.82945 10.8496 10.1165C10.6339 10.4192 10.434 10.7014 10.2529 10.9807C10.1041 11.2103 9.98958 11.4091 9.90039 11.5774C9.97579 11.7634 10.0135 11.9682 10.001 12.1819C9.98665 12.425 9.93894 12.7517 9.89746 13.0383C9.87235 13.2118 9.84911 13.3943 9.82324 13.5833C9.93333 13.9901 10.0749 14.4217 10.2607 15.0676C10.6003 16.2481 11.1701 17.7829 11.7314 18.9553L11.9736 19.4387C12.1857 19.8449 12.384 20.203 12.5762 20.5237C13.1113 20.8413 13.8405 21.2469 14.4355 21.6799L14.6816 21.8635C15.2565 22.308 15.8341 22.8449 16.2646 23.2112C16.6099 23.5049 16.9026 23.728 17.1621 23.8879C17.38 23.9014 17.6502 23.8982 18 23.8713C18.4714 23.8351 19.4197 23.7175 20.1748 23.7102C20.6402 23.7032 21.0775 23.7398 21.4365 23.7766C21.8306 23.817 22.0618 23.8467 22.3477 23.8704C22.8138 23.7597 23.2907 23.6295 23.7822 23.4954C23.9764 23.3468 24.2126 23.1483 24.4902 22.887C24.7658 22.6275 25.0411 22.3487 25.3301 22.0549C25.6062 21.7742 25.9116 21.4611 26.1982 21.1887L26.207 21.1819C27.4146 20.0453 27.8929 19.6839 28.2666 19.0315L28.2793 19.009C28.6534 18.3729 28.7499 17.6978 29.1074 16.1604C29.1951 15.7732 29.3085 15.3725 29.4043 15.0325C29.5076 14.6659 29.5974 14.345 29.6699 14.0334C29.824 13.3713 29.8217 13.0428 29.793 12.9055C29.7716 12.8233 29.6751 12.6082 29.2207 12.0735C28.8697 11.6605 28.1152 10.8628 27.6084 10.0334C27.1384 9.27626 26.7401 8.38922 26.4424 7.76978C26.2018 7.26918 26.0026 6.89041 25.8174 6.59985C25.6065 6.42902 25.3865 6.22378 25.251 6.09692C25.0436 5.90288 24.8414 5.7132 24.625 5.52759C24.137 5.109 23.8312 4.93817 23.7168 4.90357L23.7119 4.90161C23.465 4.82638 23.0559 4.77968 22.4297 4.7981ZM43.168 8.70825C42.3975 8.7304 41.9046 8.81727 41.6973 8.89771C41.6242 8.92709 41.4938 9.00033 41.1953 9.35767C41.0274 9.55873 40.8989 9.73086 40.6631 10.0295C40.4542 10.2941 40.1927 10.6156 39.8789 10.9329L39.8701 10.9417C39.3836 11.4282 38.5711 12.0922 38.2393 12.3909C37.7612 12.8211 37.5377 13.0966 37.4385 13.2932C37.3055 13.557 37.1915 13.9587 37.1113 14.554C37.0473 15.0294 37.0172 15.5052 36.9834 16.0471C36.9843 16.1735 36.9864 16.2886 36.9922 16.3899L37.0352 17.1438C37.0481 17.3267 37.0634 17.4592 37.0898 17.595C37.1318 17.8099 37.2136 18.0665 37.4766 18.5852L37.7207 19.0354C37.9982 19.5282 38.3681 20.1361 38.7627 20.7258C38.8455 20.8496 38.929 20.9686 39.0098 21.0842C39.5596 21.5341 40.0807 21.9795 40.6572 22.4299C40.8617 22.5897 41.0529 22.7311 41.2275 22.8567C41.2773 22.8616 41.3329 22.8684 41.3955 22.8752C41.59 22.8964 41.8207 22.9259 42.0742 22.9817L42.335 23.0471L42.3477 23.051C42.6504 23.1388 42.9513 23.2473 43.2178 23.3459C43.4981 23.4498 43.7405 23.5416 43.9893 23.6252C44.1678 23.6853 44.3302 23.7302 44.4775 23.7668C44.918 23.7509 45.4357 23.7182 45.9629 23.6663C46.0715 23.6268 46.1897 23.5816 46.3184 23.5286C46.7833 23.3367 47.4803 23.0104 48.207 22.7737C48.4381 22.6984 48.7016 22.6246 48.9775 22.552C49.0369 22.4713 49.1048 22.3798 49.1855 22.2688C49.3578 22.032 49.5794 21.7316 49.8486 21.4192L50.5127 20.6438C50.7364 20.3804 50.9601 20.112 51.1768 19.8401C51.6205 19.283 51.9252 18.8403 52.0771 18.5413C52.3489 17.99 52.35 17.7982 52.4228 16.5491C52.4405 16.2091 52.4766 15.818 52.5029 15.4973C52.5319 15.144 52.5553 14.8143 52.5625 14.4983C52.5781 13.8093 52.5035 13.4514 52.4385 13.3069C52.4365 13.3025 52.4346 13.2976 52.4326 13.2932C52.3648 13.1403 52.1439 12.8416 51.6016 12.3635C51.42 12.2035 51.2277 12.0453 51.0215 11.8782C50.7106 11.8268 50.4049 11.7111 50.1269 11.5227C49.8141 11.3106 49.0781 10.7668 48.4824 10.343C47.7865 9.84791 47.1728 9.43667 46.8232 9.25317C46.3176 8.99317 46.1416 8.91656 45.998 8.87232C45.8838 8.83713 45.7064 8.79719 45.2041 8.76685C45.1982 8.76649 45.1914 8.76533 45.1855 8.76489C44.6218 8.72635 43.8832 8.68774 43.168 8.70825Z"/></g></svg><span class="cur__label">Watch</span>`,
  // rubber-hose glove (drawn for the Works slider): open over a side case, a fist while you drag
  grab: `<svg viewBox="0 0 64 64" width="64" height="64" fill="#faf6ee" stroke="#f24219" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><g>
    <g class="g-open"><path d="M20 48 C19 44 16 41 12 38 C7 35 7 28 12 29 C15 30 18 33 21 35 C20 28 19 22 19 16 C19 10 26 10 26 16 L26.5 27 C26 20 26 13 27 9 C28 3 35 3 35 9 L35 27 C35 21 35 16 36 13 C37 8 44 8 43.5 14 C43 20 43 26 43 30 C46 31 48 35 47 40 C46 44 45 46 44 48 Z"/>
      <path fill="none" d="M25 36 C25 39 25 41 26 43 M31.5 37 L31.5 43 M38 36 C38 39 38 41 37 43"/></g>
    <g class="g-shut"><path d="M20 48 C15 45 12 39 13 33 C13.5 28 17 25 21 25.5 C22 21 29 20 30 24.5 C31 20 38 20 38.5 24.5 C40 20.5 47 22 46.5 27.5 C50 30 50 38 47 43 C46 45.5 45 47 44 48 Z"/>
      <path fill="none" d="M21 25.5 C20 30 22 34 27 34 M30 24.5 C29 29 31 33 36 33 M38.5 24.5 C38 29 40 33 45 32 M15 37 C20 35 26 37 31 39 C33 40 33 42 31 42.5"/></g>
    <path d="M17 50 C17 46 47 46 47 50 L48 57.5 C48 62 16 62 16 57.5 Z"/><path fill="none" d="M18.5 54 C26 56 38 56 45.5 54"/>
  </g></svg>`,
  link: `<svg viewBox="0 0 40 40" width="40" height="40" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><g>
    <path d="M9.4 31.2 Q19.6 21.4 30.2 10"/><path d="M16.8 9.6 Q23.8 8.8 30.6 9.6 Q31.6 16.6 31.2 23.8"/></g></svg>`,
};
const CUR = { el: null, st: "pencil", parts: {}, x: -100, y: -100, tx: -100, ty: -100, vx: 0, vy: 0, rot: 0, px: 0, py: 0, on: false, over: null };
function curState() {
  const t = CUR.over;
  if (!t || !t.closest) return "pencil";
  if (t.closest("#filmStage") && document.getElementById("filmStage")?.classList.contains("is-watch")) return "watch";
  if (t.closest("[data-cursor='draw']")) return "draw";
  // Works slider: eyes on the case in the middle, a grabbing glove on the sides
  const wt = t.closest(".work__track");
  if (wt) {
    if (wt.classList.contains("is-drag")) return "grab";
    const sl = t.closest(".work__slide");
    return sl && Math.abs(+sl.dataset.d || 0) < 0.5 ? "eyes" : "grab";
  }
  if (t.closest(".cta, button, [data-cursor='cta']")) return "cta";
  if (t.closest(".logos, [data-cursor='hide']")) return "hide";
  if (t.closest(".stat, .receipt, [data-cursor='eyes']")) return "eyes";
  // links: the cursor steps aside — the link's own label + underline do the talking
  if (t.closest("a, [data-cursor='link']")) return "hide";
  // (film cards in the WebGL strip aren't clickable yet: no eyes over them)
  return "pencil";
}
function curShow(next) {
  if (next === CUR.st) return;
  const prev = CUR.st; CUR.st = next;
  const P_ = CUR.parts;
  // over a doodle the pencil turns over, tip down, ready to draw
  CUR.el.classList.toggle("is-draw", next === "draw");
  const part = (s) => (s === "watch" ? P_.camera : s === "cta" ? P_.dot : s === "hide" ? null : s === "draw" ? P_.pencil : P_[s]);
  if (part(prev) === part(next)) return;
  const out = part(prev), inn = part(next);
  if (out) {
    gsap.to(out, prev === "pencil" && next === "cta"
      ? { scale: 0.15, rotate: -50, opacity: 0, duration: 0.32, ease: "power3.in", overwrite: true }   // the pencil dives into the button
      : { scale: 0.2, rotate: -14, opacity: 0, duration: 0.22, ease: "power2.in", overwrite: true });
    boil(out, false);
  }
  if (inn) {
    if (next === "cta") gsap.fromTo(inn, { scale: 1.6, opacity: 1 }, { scale: 0, opacity: 1, duration: 0.5, delay: 0.12, ease: "power3.in", overwrite: true });
    else gsap.fromTo(inn, { scale: 0.3, rotate: 16, opacity: 0 }, { scale: 1, rotate: 0, opacity: 1, duration: 0.5, delay: 0.06, ease: "back.out(2.2)", overwrite: true });
    if (next !== "cta") boil(inn, true);
  }
}
// ---------------------------------------------------------------------------
// ICON PACK (Figma 501:7647) — the brand's marker doodles as live vectors.
// Each one is drawn on by a marker sweeping top → bottom (an 8 fps stepped mask with a torn
// edge that re-tears every frame), stands, does its little bit (the alien blinks, the clapper
// claps, the pizza gets a slice cut…) and is rubbed out the same way, top → bottom.
// Parts that move are pulled out of the single Figma path by box (eyes, heart, screen…)
// or cut out with a clip (clapper stick, pizza tip).
// ---------------------------------------------------------------------------
const ICONS = {
  a: { act: "blink", part: [15, 30, 70, 59] },                       // skull — eyes
  b: { act: "beat", part: [22, 11, 62, 55] },                        // speech bubble — heart
  c: { act: "blink", part: [12, 33, 52, 66] },                       // alien — eyes
  e: { act: "spin" },                                                // star
  i: { act: "rays", part: [23, 25, 53, 59] },                        // sun — the disc (rays turn round it)
  m: { act: "wobble" },                                              // ice lolly
  n: { act: "cut", clip: [[-18, -38, 102, 102, 193.7, 24.5, 73.7, -115.5], [-18, -38, 102, 102, 10.3, 179.5, -109.7, 39.5]] },   // pizza — tip · crust
  o: { act: "hop" },
  p: { act: "hop" },                                                 // note
  r: { act: "blinkAll" },                                            // eye
  t: { act: "ring" },                                                // phone
  u: { act: "flicker", part: [12, 15, 56, 51] },                     // TV — screen
  x: { act: "pop" },                                                 // burst
  k: { act: "clap", src: "assets/svg/footer-clapper.svg", clip: [[-10, -20, 70, -20, 70, 13.9, -10, 24.3], [-10, 24.3, 70, 13.9, 70, 70, -10, 70]] },   // clapperboard — stick · board
};
const icCache = {};
function icLoad(k) {
  if (!icCache[k]) {
    icCache[k] = fetch(new URL("../" + (ICONS[k].src || `assets/svg/icons/${k}.svg`), import.meta.url)).then((r) => r.text()).then((t) => {
      const s = new DOMParser().parseFromString(t, "image/svg+xml").querySelector("svg");
      const [, , w, h] = s.getAttribute("viewBox").split(/[\s,]+/).map(Number);
      const paths = [...s.querySelectorAll("path")].map((p) => ({ d: p.getAttribute("d"), rule: p.getAttribute("fill-rule") || "nonzero" }));
      return { w, h, paths };
    }).catch(() => null);
  }
  return icCache[k];
}
function svgEl(tag, attrs, parent) {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, attrs[k]);
  if (parent) parent.appendChild(e);
  return e;
}
// box of one sub-path (Figma writes absolute M L C H V Z)
function subBox(s) {
  const tk = s.match(/[A-Za-z]|-?(?:\d+\.?\d*|\.\d+)(?:e-?\d+)?/g) || [];
  let c = "M", x = 0, y = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, i = 0;
  const add = () => { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; };
  while (i < tk.length) {
    if (/[A-Za-z]/.test(tk[i])) { c = tk[i++].toUpperCase(); if (c === "Z") continue; }
    if (c === "H") { x = +tk[i++]; add(); } else if (c === "V") { y = +tk[i++]; add(); } else if (c === "Z") i++;
    else { x = +tk[i]; y = +tk[i + 1]; i += 2; add(); }
  }
  return x1 < x0 ? null : [x0, y0, x1, y1];
}
// the sub-paths that sit wholly inside r, and the rest
function icSplit(d, r) {
  const inn = [], out = [];
  d.split(/(?=M)/).forEach((s) => { const b = subBox(s); (b && b[0] >= r[0] && b[1] >= r[1] && b[2] <= r[2] && b[3] <= r[3] ? inn : out).push(s); });
  return [inn.join(""), out.join("")];
}
let icN = 0;
// the drawing itself, split into the parts its action moves: { fig, P: { part, rest } | { a, b } }
function icBuild(parent, data, key, color) {
  const C = ICONS[key], fig = svgEl("g", {}, parent), P = {};
  const add = (g, d, rule) => svgEl("path", { d, fill: color, "fill-rule": rule }, g);
  if (C.part) {
    const [inn, out] = icSplit(data.paths[0].d, C.part);
    P.rest = svgEl("g", {}, fig); add(P.rest, out, data.paths[0].rule);
    P.part = svgEl("g", {}, fig); add(P.part, inn, data.paths[0].rule);
  } else if (C.clip) {
    const defs = svgEl("defs", {}, fig);
    ["a", "b"].forEach((nm, i) => {
      const id = `icc${++icN}`;
      svgEl("polygon", { points: C.clip[i].join(" ") }, svgEl("clipPath", { id }, defs));
      P[nm] = svgEl("g", { "clip-path": `url(#${id})` }, fig);        // the clip rides with the part
      data.paths.forEach((p) => add(P[nm], p.d, p.rule));
    });
  } else data.paths.forEach((p) => add(fig, p.d, p.rule));
  return { fig, P };
}
// a mounted icon: <svg> › <g mask> (boil filter goes here) › fig
function icMount(box, data, key, color) {
  const { w, h } = data, id = `icm${++icN}`;
  const svg = svgEl("svg", { viewBox: `0 0 ${w} ${h}`, preserveAspectRatio: "xMidYMid meet", class: "ic", "aria-hidden": "true", focusable: "false" });
  const mask = svgEl("mask", { id, maskUnits: "userSpaceOnUse", x: -w, y: -h, width: 3 * w, height: 3 * h }, svgEl("defs", {}, svg));
  const mp = svgEl("path", { fill: "#fff" }, mask);
  const g = svgEl("g", { mask: `url(#${id})` }, svg);
  const { fig, P } = icBuild(g, data, key, color);
  box.appendChild(svg);
  const I = { svg, g, fig, P, mp, w, h, key, st: { d: 0, e: 0 }, tilt: (Math.random() - 0.5) * 0.14, last: "" };
  icMask(I, true);
  return I;
}
// the visible band: from the eraser's edge (e) down to the marker's edge (d); both edges torn
function icMask(I, force) {
  const { w, h, st } = I, key = `${st.d.toFixed(3)}|${st.e.toFixed(3)}`;
  if (!force && key === I.last) return;
  I.last = key;
  const at = (v) => (v <= 0 ? -1.2 * h : v >= 1 ? 2.2 * h : -0.1 * h + v * 1.2 * h);
  const yE = at(st.e), yD = at(st.d);
  if (yD <= yE) { I.mp.setAttribute("d", ""); return; }
  const line = (y, back) => {
    const pts = [];
    for (let k = 0; k <= 9; k++) {
      const x = -w + (3 * w * k) / 9;
      const torn = y > -h && y < 2 * h ? (Math.random() - 0.5) * 0.11 * h + I.tilt * (x - w / 2) : 0;
      pts.push(`${x.toFixed(1)} ${(y + torn).toFixed(1)}`);
    }
    return (back ? pts.reverse() : pts).join("L");
  };
  I.mp.setAttribute("d", `M${line(yE, false)}L${line(yD, true)}Z`);
}
// draw on / rub out, top → bottom, stepped at the icon rate
function icDraw(I, dur = 0.9) {
  I.st.e = 0;
  return gsap.fromTo(I.st, { d: 0 }, { d: 1, duration: REDUCED ? 0 : dur, ease: stepsFor(dur), onUpdate: () => icMask(I), onComplete: () => icMask(I, true) });
}
function icErase(I, dur = 0.75) {
  return gsap.fromTo(I.st, { e: 0 }, { e: 1, duration: REDUCED ? 0 : dur, ease: stepsFor(dur), onUpdate: () => icMask(I), onComplete: () => icMask(I, true) });
}
// a marker dash: a filled, tapered, wobbly stroke from (x0,y0) toward (x1,y1), t of the way
function grungeStroke(x0, y0, x1, y1, wd, t = 1) {
  const n = 7, dx = (x1 - x0) * t, dy = (y1 - y0) * t, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
  const top = [], bot = [];
  for (let i = 0; i <= n; i++) {
    const u = i / n, px = x0 + dx * u, py = y0 + dy * u;
    const hw = wd * 0.5 * (0.5 + 0.5 * Math.sin(Math.PI * Math.min(1, u * 0.9 + 0.12))) * (0.75 + Math.random() * 0.5);
    const j = (Math.random() - 0.5) * wd * 0.3;
    top.push(`${(px + nx * (hw + j)).toFixed(2)} ${(py + ny * (hw + j)).toFixed(2)}`);
    bot.unshift(`${(px - nx * (hw - j)).toFixed(2)} ${(py - ny * (hw - j)).toFixed(2)}`);
  }
  return `M${top.join("L")}L${bot.join("L")}Z`;
}
// a burst of marker dashes (drawn on, held, rubbed off) — added to a timeline at `at`
function icDashes(tl, parent, color, lines, wd, at) {
  const f = 1 / Math.max(1, opt("iconFps"));
  const g = svgEl("g", { filter: "url(#dry-lite)" }, parent);
  const ps = lines.map(() => svgEl("path", { fill: color }, g));
  lines.forEach((l, i) => {
    const s = at + i * f * 0.5;
    [0.45, 1].forEach((t, k) => tl.call(() => ps[i].setAttribute("d", grungeStroke(...l, wd, t)), null, s + k * f));
    [1, 1].forEach((t, k) => tl.call(() => ps[i].setAttribute("d", grungeStroke(...l, wd, t)), null, s + (k + 2) * f));
    tl.call(() => ps[i].setAttribute("d", grungeStroke(l[2] - (l[2] - l[0]) * 0.45, l[3] - (l[3] - l[1]) * 0.45, l[2], l[3], wd * 0.8, 1)), null, s + 4 * f);
    tl.call(() => ps[i].setAttribute("d", ""), null, s + 5 * f);
  });
  tl.call(() => g.remove(), null, at + (lines.length * 0.5 + 6) * f);
}
// the little bit each icon does, stop-motion at the icon rate
function icAct(I, color = "#F24219") {
  const tl = gsap.timeline();
  if (REDUCED || !I) return tl;
  const C = ICONS[I.key], f = 1 / Math.max(1, opt("iconFps")), { w, h, fig, P } = I;
  const seq = (tg, origin, frames, at = 0) => frames.forEach((v, i) => tl.to(tg, { ...v, svgOrigin: origin, duration: f, ease: "steps(1)" }, at + i * f));
  const mid = (r) => `${(r[0] + r[2]) / 2} ${(r[1] + r[3]) / 2}`;
  const host = fig.ownerSVGElement ? fig.parentNode : fig;
  switch (C.act) {
    case "blink":
      seq(P.part, mid(C.part), [{ scaleY: 0.5 }, { scaleY: 0.08 }, { scaleY: 0.08 }, { scaleY: 0.55 }, { scaleY: 1 }]);
      seq(P.part, mid(C.part), [{ scaleY: 0.1 }, { scaleY: 1 }], 8 * f);              // …and a quick second one
      break;
    case "blinkAll":
      seq(fig, `${w / 2} ${h / 2}`, [{ scaleY: 0.5 }, { scaleY: 0.06 }, { scaleY: 0.06 }, { scaleY: 0.5 }, { scaleY: 1 }]);
      break;
    case "beat":
      seq(P.part, mid(C.part), [{ scale: 1.25 }, { scale: 1 }, { scale: 1.16 }, { scale: 1 }]);
      seq(P.part, mid(C.part), [{ scale: 1.25 }, { scale: 1 }, { scale: 1.16 }, { scale: 1 }], 7 * f);
      break;
    case "spin":
      seq(fig, `${w / 2} ${h * 0.55}`, [{ rotation: 20, scale: 1.08 }, { rotation: 44, scale: 1.12 }, { rotation: 64, scale: 1.04 }, { rotation: 72, scale: 1 }]);
      tl.set(fig, { rotation: 0, svgOrigin: `${w / 2} ${h * 0.55}` });
      break;
    case "rays":
      seq(P.rest, mid(C.part), [{ rotation: 15 }, { rotation: 30 }, { rotation: 45 }]);
      seq(P.part, mid(C.part), [{ scale: 1.18 }, { scale: 0.94 }, { scale: 1 }]);
      tl.set(P.rest, { rotation: 0, svgOrigin: mid(C.part) });
      seq(P.rest, mid(C.part), [{ rotation: 15 }, { rotation: 30 }, { rotation: 45 }], 5 * f);
      tl.set(P.rest, { rotation: 0, svgOrigin: mid(C.part) });
      break;
    case "wobble":
      seq(fig, `${w / 2} ${h}`, [{ rotation: -10 }, { rotation: 8 }, { rotation: -6 }, { rotation: 4 }, { rotation: -2 }, { rotation: 0 }]);
      break;
    case "cut": {
      // a marker slash across the middle, then the tip slides off and back
      icDashes(tl, host, color, [[2, 8, 82, 90]], 4.5, 0);
      seq(P.a, "60 30", [{ x: 4, y: -3.5, rotation: -4 }, { x: 10, y: -8.5, rotation: -9 }, { x: 10.5, y: -9, rotation: -9 }, { x: 10.5, y: -9, rotation: -9 }, { x: 10, y: -8.5, rotation: -9 }, { x: 4, y: -3.5, rotation: -4 }, { x: 0, y: 0, rotation: 0 }], 3 * f);
      break;
    }
    case "hop":
      [0, 6].forEach((o) => seq(fig, `${w / 2} ${h}`, [{ y: -0.08 * h, scaleY: 1.06, scaleX: 0.96 }, { y: -0.16 * h, scaleY: 1.04, scaleX: 1 }, { y: -0.06 * h, scaleY: 1, scaleX: 1 }, { y: 0, scaleY: 0.88, scaleX: 1.08 }, { y: 0, scaleY: 1, scaleX: 1 }], o * f));
      break;
    case "ring":
      seq(fig, `${w / 2} ${h}`, [{ rotation: -9 }, { rotation: 9 }, { rotation: -9 }, { rotation: 9 }, { rotation: -6 }, { rotation: 4 }, { rotation: 0 }]);
      icDashes(tl, host, color, [[w * 1.02, h * 0.18, w * 1.32, h * 0.04], [w * 1.06, h * 0.34, w * 1.38, h * 0.36], [-w * 0.02, h * 0.18, -w * 0.32, h * 0.04], [-w * 0.06, h * 0.34, -w * 0.38, h * 0.36]], Math.max(w, h) * 0.06, 0);
      break;
    case "flicker":
      seq(P.part, mid(C.part), [{ opacity: 0.15 }, { opacity: 1 }, { opacity: 0.25 }, { opacity: 0.25 }, { opacity: 1 }, { opacity: 0.4 }, { opacity: 1 }]);
      seq(fig, `${w / 2} ${h}`, [{ y: -0.05 * h }, { y: 0 }], 2 * f);
      break;
    case "pop":
      seq(fig, `${w / 2} ${h / 2}`, [{ scale: 1.22, rotation: 8 }, { scale: 0.9, rotation: -4 }, { scale: 1.08, rotation: 2 }, { scale: 1, rotation: 0 }]);
      seq(fig, `${w / 2} ${h / 2}`, [{ scale: 1.22, rotation: 8 }, { scale: 0.9, rotation: -4 }, { scale: 1.08, rotation: 2 }, { scale: 1, rotation: 0 }], 6 * f);
      break;
    case "clap":
      // the stick snaps shut on the board (a shudder and a "clack"), lifts, and does it again
      [0, 7].forEach((o) => {
        seq(P.a, "3 23", [{ rotation: 6 }, { rotation: 13 }, { rotation: 13 }, { rotation: 13 }, { rotation: 5 }, { rotation: 0 }], o * f);
        seq(fig, `${w / 2} ${h}`, [{ x: 1.2, y: 0.6 }, { x: -1, y: 0 }, { x: 0, y: 0 }], (o + 1) * f);
        icDashes(tl, host, color, [[w * 1.0, h * 0.28, w * 1.22, h * 0.12], [w * 1.04, h * 0.44, w * 1.3, h * 0.44]], 3.4, (o + 1) * f);
      });
      break;
  }
  return tl;
}
window.__onqIcons = { ICONS, icLoad, icMount: (...a) => icMount(...a), icAct: (...a) => icAct(...a), icMask: (...a) => icMask(...a) };   // (controls / debugging)
const tlDone = (tl) => new Promise((res) => { if (!tl || !tl.duration()) res(); else tl.eventCallback("onComplete", res); });
const icWait = (s) => new Promise((res) => gsap.delayedCall(s, res));
// a slot that holds one icon: a box placed in px, slightly turned
function icSlot(layer, cls) {
  const box = document.createElement("div");
  box.className = `ic-slot ${cls || ""}`;
  layer.appendChild(box);
  return box;
}
function icPlace(box, p) {
  Object.assign(box.style, { left: `${p.x.toFixed(1)}px`, top: `${p.y.toFixed(1)}px`, width: `${p.w.toFixed(1)}px`, height: `${p.h.toFixed(1)}px`, transform: `rotate(${(p.r || 0).toFixed(2)}deg)` });
}
async function icShow(box, key, color) {
  const data = await icLoad(key);
  if (!data) return null;
  box.innerHTML = "";
  const I = icMount(box, data, key, color);
  box._svg = I.svg; box._g = I.g;
  return I;
}

// ---- colouring-in doodles beside the wall cards ----------------------------
// a brand icon (the alien by Authority, the speech bubble by Conversion) sits
// there as a barely-there grey mask. Over it the pencil turns to draw; just run
// the mouse over it and the marker colours it in (clipped to the icon). Once
// it's mostly covered it fills in properly, and a little marker "blink" pops
// next to it now and then. It stays there with its card.
const DOODLES = [
  { card: 1, side: 1, key: "c" },                       // the alien: blinks once it's coloured in
  { card: 2, side: -1, key: "b" },                      // the speech bubble: its heart beats
];
async function prepDoodles() {
  if (REDUCED || !window.matchMedia("(pointer: fine)").matches) return;
  const NSd = "http://www.w3.org/2000/svg";
  const layer = document.createElement("div");
  layer.className = "doodles"; layer.setAttribute("aria-hidden", "true");
  document.body.appendChild(layer);
  const mkEl = (tag, attrs, parent) => { const e = document.createElementNS(NSd, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); parent.appendChild(e); return e; };
  await Promise.all(DOODLES.map(async (D, di) => {
    const data = await icLoad(D.key);
    if (!data) return;
    const vw = data.w, vh = data.h;
    const ds = data.paths.map((p) => p.d).filter((d) => d && d.length > 40);
    const s = 150 / Math.max(vw, vh), tx = (200 - vw * s) / 2, ty = (200 - vh * s) / 2;
    const tf = `translate(${tx.toFixed(2)} ${ty.toFixed(2)}) scale(${s.toFixed(4)})`;
    const svg = mkEl("svg", { viewBox: "0 0 200 200", class: "doodle", "data-cursor": "draw" }, layer);
    const id = `dclip${di}`;
    const clip = mkEl("clipPath", { id }, mkEl("defs", {}, svg));
    ds.forEach((d) => mkEl("path", { d, transform: tf }, clip));
    const base = mkEl("g", { transform: tf, class: "doodle__mask" }, svg);
    const basePaths = ds.map((d) => mkEl("path", { d }, base));
    const paintG = mkEl("g", { "clip-path": `url(#${id})` }, svg);
    const brush = mkEl("path", { class: "doodle__paint", d: "" }, paintG);
    const fill = mkEl("rect", { class: "doodle__fill", x: 0, y: 0, width: 200, height: 200 }, paintG);
    // once it's coloured in, the same drawing in parts takes over, so it can do its bit (blink / beat)
    const actG = mkEl("g", { transform: tf, class: "doodle__act" }, svg);
    const act = { ...icBuild(actG, data, D.key, "#f24219"), w: vw, h: vh, key: D.key };
    // the blink: three little marker dashes (torn, tapered, scrawled) popping off the top corner
    const spark = mkEl("g", { class: "doodle__spark" }, svg);
    const sx = D.side > 0 ? 176 : 24, sd = D.side > 0 ? 1 : -1;
    const sparks = [[0, -1], [0.75, -0.65], [1, 0.05]].map(([ax, ay]) => [sx + sd * ax * 14, 30 + ay * 14, sx + sd * ax * 31, 30 + ay * 31]);
    // coverage: a grid of sample points inside the icon
    const pts = [];
    for (let gy = 4; gy < 200; gy += 7) for (let gx = 4; gx < 200; gx += 7) {
      const ix = (gx - tx) / s, iy = (gy - ty) / s;
      if (basePaths.some((bp) => { try { return bp.isPointInFill(new DOMPoint(ix, iy)); } catch (_) { return false; } })) pts.push({ x: gx, y: gy, hit: false });
    }
    Object.assign(D, { svg, brush, fill, paintG, actG, act, spark, sparks, pts, hits: 0, d: "", prev: null, done: false, t0: 0 });
  }));
  const toLocal = (D, x, y) => { const pt = D.svg.createSVGPoint(); pt.x = x; pt.y = y; const m = D.svg.getScreenCTM(); return m ? pt.matrixTransform(m.inverse()) : pt; };
  const BR = 13;                                         // brush radius (of the 200 box)
  const blink = (D) => {
    const tl = gsap.timeline();
    icDashes(tl, D.spark, "#f24219", D.sparks, 6.5, 0);
    tl.add(icAct(D.act), 0.05);
  };
  const finish = (D) => {
    if (D.done) return;
    D.done = true; D.t0 = performance.now() / 1000;
    D.svg.classList.add("is-done");
    D.svg.removeAttribute("data-cursor");
    // it fills in; the moment it's whole it swaps to the parted drawing and does its bit
    gsap.to(D.fill, { opacity: 1, duration: 0.5, ease: stepsFor(0.5), onComplete: () => { D.actG.style.display = "inline"; D.paintG.style.display = "none"; blink(D); } });
    gsap.fromTo(D.svg, { "--pop": 1.15 }, { "--pop": 1, duration: 0.9, ease: "elastic.out(1, 0.45)" });
    const again = () => { blink(D); gsap.delayedCall(2.4 + Math.random() * 2.6, again); };
    gsap.delayedCall(2.2, again);
  };
  const paint = (D, p) => {
    const a = D.prev;
    D.d += a && Math.hypot(p.x - a.x, p.y - a.y) < 45 ? `L${p.x.toFixed(1)} ${p.y.toFixed(1)}` : `M${p.x.toFixed(1)} ${p.y.toFixed(1)}l0.1 0`;
    D.brush.setAttribute("d", D.d);
    const q = a || p, dx = p.x - q.x, dy = p.y - q.y, L2 = dx * dx + dy * dy;
    D.pts.forEach((g) => {
      if (g.hit) return;
      const t = L2 ? Math.max(0, Math.min(1, ((g.x - q.x) * dx + (g.y - q.y) * dy) / L2)) : 0;
      if (Math.hypot(g.x - (q.x + t * dx), g.y - (q.y + t * dy)) < BR) { g.hit = true; D.hits++; }
    });
    D.prev = p;
    if (D.pts.length && D.hits / D.pts.length > 0.62) finish(D);
  };
  DOODLES.forEach((D) => {
    if (!D.svg) return;
    D.svg.addEventListener("pointermove", (e) => { if (!D.done && e.pointerType !== "touch") paint(D, toLocal(D, e.clientX, e.clientY)); });
    D.svg.addEventListener("pointerleave", () => { D.prev = null; });
  });
  gsap.ticker.add((time) => {
    const W = window.__onqWall;
    DOODLES.forEach((D) => {
      const el = D.svg;
      if (!el) return;
      const c = W && W.on && W.cards[D.card];
      const vis = c ? (D.done ? c.a : c.a * clamp01(1 - Math.abs(c.y - window.innerHeight / 2) / (window.innerHeight * 0.75))) : 0;
      if (!c || vis < 0.01) { el.style.opacity = "0"; el.style.pointerEvents = "none"; return; }
      const size = c.w * 0.6;
      // it lives beside its card and scrolls away with it; a finished one just bobs a little
      const t = time - D.t0;
      const bob = D.done ? Math.sin(t * 1.3 + D.card) * 4 : 0, rot = D.done ? Math.sin(t * 0.8 + D.card) * 2.5 : 0;
      // centred in its half of the screen (the half the card isn't in), level with the card
      const x = window.innerWidth * (D.side > 0 ? 0.75 : 0.25) - size / 2, y = c.y - size / 2 + bob;
      el.style.width = el.style.height = `${size}px`;
      el.style.opacity = vis.toFixed(3);
      el.style.pointerEvents = !D.done && vis > 0.6 ? "auto" : "none";
      el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${rot.toFixed(2)}deg) scale(var(--pop, 1))`;
    });
  });
}
function prepCursor() {
  if (REDUCED || !window.matchMedia("(pointer: fine)").matches) return;
  const el = document.createElement("div");
  el.className = "cur"; el.setAttribute("aria-hidden", "true");
  const mk = (cls, html) => { const d = document.createElement("div"); d.className = `cur__part ${cls}`; d.innerHTML = html || ""; el.appendChild(d);
    const svg = d.querySelector("svg"); if (svg) { d._svg = svg; d._g = svg.querySelector("g"); } gsap.set(d, { scale: 0, opacity: 0 }); return d; };
  CUR.parts = { pencil: mk("cur__pencil", CUR_SVG.pencil), eyes: mk("cur__eyes", CUR_SVG.eyes), camera: mk("cur__camera", CUR_SVG.camera), link: mk("cur__link", CUR_SVG.link), grab: mk("cur__grab", CUR_SVG.grab), dot: mk("cur__dot") };
  document.body.appendChild(el);
  document.documentElement.classList.add("has-cursor");
  CUR.el = el; CUR.st = "none";
  window.addEventListener("pointermove", (e) => {
    if (e.pointerType === "touch") return;
    CUR.tx = e.clientX; CUR.ty = e.clientY; CUR.over = e.target;
    if (!CUR.on) { CUR.on = true; CUR.x = CUR.tx; CUR.y = CUR.ty; el.classList.add("is-on"); }
  }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { CUR.on = false; el.classList.remove("is-on"); });
  window.addEventListener("pointerdown", () => gsap.fromTo(el, { "--press": 0.86 }, { "--press": 1, duration: 0.45, ease: "back.out(3)" }));
  // blink: the rubber-hose eyes squash shut now and then (stop-motion frames)
  const lids = CUR.parts.eyes.querySelector(".cur__lids");
  const blink = () => {
    if (CUR.st === "eyes") gsap.timeline().to(lids, { scaleY: 0.12, duration: 0.09, ease: stepsFor(0.09) }).to(lids, { scaleY: 1, duration: 0.16, ease: stepsFor(0.16) }, "+=0.06");
    gsap.delayedCall(1.6 + Math.random() * 3.2, blink);
  };
  gsap.delayedCall(2, blink);
  const pupils = CUR.parts.eyes.querySelector(".cur__pupils");
  gsap.ticker.add((t, dms) => {
    if (!CUR.on) return;
    const dt = Math.min(0.05, (dms || 16) / 1000);
    const k = 1 - Math.exp(-22 * dt);
    const nx = CUR.x + (CUR.tx - CUR.x) * k, ny = CUR.y + (CUR.ty - CUR.y) * k;
    CUR.vx += ((nx - CUR.x) / Math.max(dt, 1e-3) - CUR.vx) * 0.2; CUR.vy += ((ny - CUR.y) / Math.max(dt, 1e-3) - CUR.vy) * 0.2;
    CUR.x = nx; CUR.y = ny;
    el.style.transform = `translate(${CUR.x.toFixed(1)}px, ${CUR.y.toFixed(1)}px)`;
    // the pencil leans into the stroke; the eyes look where you're going
    CUR.rot += (Math.max(-18, Math.min(18, CUR.vx * 0.02)) - CUR.rot) * 0.15;
    CUR.parts.pencil.style.setProperty("--lean", `${CUR.rot.toFixed(2)}deg`);
    const lx = Math.max(-4.5, Math.min(4.5, CUR.vx * 0.012)), ly = Math.max(-4, Math.min(4, CUR.vy * 0.012));
    CUR.px += (lx - CUR.px) * 0.18; CUR.py += (ly - CUR.py) * 0.18;
    pupils.setAttribute("transform", `translate(${CUR.px.toFixed(2)} ${CUR.py.toFixed(2)})`);
    // theme: ink on the light sections, cream on dark
    const light = !!(CUR.over && CUR.over.closest && CUR.over.closest('[data-theme="light"]'));
    el.classList.toggle("is-light", light);
    curShow(curState());
    el.classList.toggle("is-grabbing", CUR.st === "grab" && !!document.querySelector(".work__track.is-drag"));
  });
}

// the marker line behind the carousel: it rides the wheel past the three cards,
// wobbling and looping a little like a pen leading you from one to the next
function buildCarPath() {
  const path = document.querySelector(".car__path path");
  if (!path) return;
  const k = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
  const R = 1900 * k, ch = 584 * k, dth = (16.7 * Math.PI) / 180;
  let d = "";
  const N = 260;
  for (let i = 0; i <= N; i++) {
    // from well off the left edge to well off the right edge, whatever the wheel's turn
    const t = i / N, u = -4.5 + 11 * t;                   // u = position in cards along the wheel
    const th = u * dth;
    // one calm wave: over card 1, under card 2, over card 3 — crossing in the gaps
    const r = R + 0.6 * ch * Math.cos(Math.PI * u);
    const x = r * Math.sin(th), y = R - r * Math.cos(th);
    d += `${i ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)} `;
  }
  path.setAttribute("d", d);
  const L = path.getTotalLength();
  path.style.strokeDasharray = `${L} ${L}`;
  path.style.strokeDashoffset = String(L);
}

// ---------------------------------------------------------------------------
// 06 · THE LOOP — a film reel (Figma Concept A1 → "01 Diagnose" full screen).
// One scroll timeline over the pinned stage:
//   0.00–0.14  the reel rises into the middle; the orange film line runs in
//              from the left and meets it at the bottom
//   0.14–0.30  the reel turns (winding the film on) and zooms ×3 until hole 01
//              fills the screen (Figma: hole at y 357, number 240)
//   0.30–0.88  01 → 05: each step turns the reel 72° (the next hole comes in
//              from the right), its copy swaps in under it
//   0.88–1.00  the reel leaves upward into the next section
// ---------------------------------------------------------------------------
function prepLoop() {
  const sec = document.getElementById("loop");
  if (!sec) return;
  const reel = sec.querySelector(".loop__reel"), spin = sec.querySelector(".loop__spin");
  const holes = [...sec.querySelectorAll(".loop__hole")];
  const band = sec.querySelector(".loop__band");
  const countN = sec.querySelector(".loop__count-n");
  sec.querySelectorAll(".loop__ic").forEach((el) => {
    // equal optical size: every icon gets the same AREA, whatever its proportions
    const svg = el.querySelector("svg");
    const vb = svg && svg.viewBox && svg.viewBox.baseVal;
    if (vb && vb.width && vb.height) {
      const S = 4.4, r = vb.width / vb.height;
      svg.style.width = `${(S * Math.sqrt(r)).toFixed(3)}rem`; svg.style.height = `${(S / Math.sqrt(r)).toFixed(3)}rem`;
    }
    boil(el, true);
  });   // hand-drawn icons twitch (8 fps)
  // the title: same liquid melt as every title on the site
  const lines = [...sec.querySelectorAll(".loop__line")];
  lines.forEach((line) => {
    const m = document.createElement("span");
    m.className = "line-mask"; m.style.display = "block";
    line.parentNode.insertBefore(m, line); m.appendChild(line);
  });
  const tg = titleGroup(lines);
  titleSet(tg, false);
  replayable(sec, "top 80%", () => titleIn(tg, { dur: 1.15, stagger: 0.12 }), () => titleSet(tg, false));
  // the reel turns WIND holes while it rises, so step 01 sits WIND places round
  // and arrives on top exactly when that turn ends
  const WIND = 0;                                           // it now arrives big and turns once: step 01 starts on top
  holes.forEach((hEl, i) => hEl.style.setProperty("--k", String((i + WIND) % 5)));
  sec.querySelectorAll(".loop__spoke").forEach((s, i) => s.style.setProperty("--k", String(i)));
  const S = { p: 0, cur: 0, active: -1, big: null };
  ScrollTrigger.create({ trigger: sec, start: "top top", end: "bottom bottom", onUpdate: (self) => { S.p = self.progress; } });
  const disc = sec.querySelector(".loop__disc");
  // the rim + hub rings as a player's time ruler (same as the orbit): one tall
  // tick, three short, one tall … standing on the circle; the hub pair face each other.
  // While the steps play they work as a progress bar: a sweep across the top of
  // the screen (left → right) turns the ticks brand black and makes them taller
  const RT = [];
  for (const [R, dir] of [[955, -1], [346.5, -1], [259.5, 1]]) {
    const n = Math.round((2 * Math.PI * R) / 11 / 4) * 4;
    for (let i = 0; i < n; i++) RT.push({ R, dir, a: (i / n) * 360, tall: i % 4 === 0, step: 360 / n });
  }
  const tkOff = document.createElementNS(NS, "path"), tkOn = document.createElementNS(NS, "path");
  tkOff.setAttribute("class", "loop__ticks"); tkOn.setAttribute("class", "loop__ticks loop__ticks--on");
  disc.appendChild(tkOff); disc.appendChild(tkOn);
  const TK = { prog: -1, rot: 1e9, br: 1 };
  // the fill front is a pulse: the tick under it stands tallest, the ones just
  // behind fall back step by step to the resting length (filled ticks keep the
  // resting length — only their colour changes), and it breathes a little
  const drawTicks = (prog, rot, tt = 0) => {
    const breath = prog > 0 && prog < 1 ? 1 + 0.12 * Math.sin(tt * 5) : 1;
    if (Math.abs(prog - TK.prog) < 0.0015 && Math.abs(rot - TK.rot) < 0.08 && Math.abs(breath - TK.br) < 0.02) return;
    TK.prog = prog; TK.rot = rot; TK.br = breath;
    const G = 90, front = -G + 2 * G * prog;                       // screen angle from the top, clockwise
    const live = prog > 0 && prog < 1, peak = opt("loopTickPulse");
    let dOff = "", dOn = "";
    for (const t of RT) {
      const sa = ((t.a + rot) % 360 + 540) % 360 - 180;
      const d = (front - sa) / t.step;                           // ticks behind the front (+) / ahead (−)
      const on = prog > 0 && d >= 0;
      const bump = !live ? 0 : d >= 0 ? Math.exp(-d / 2.2) : Math.exp(d * 1.6);
      const base = t.tall ? 8 : 3.5;
      const len = base + bump * peak * breath * (t.tall ? 1 : 0.75);
      const rad = t.a * Math.PI / 180, sx = Math.sin(rad), cy = Math.cos(rad), r1 = t.R + t.dir * len;
      const ln = `M${(956 + sx * t.R).toFixed(1)} ${(956 - cy * t.R).toFixed(1)}L${(956 + sx * r1).toFixed(1)} ${(956 - cy * r1).toFixed(1)}`;
      if (on) dOn += ln; else dOff += ln;
    }
    tkOff.setAttribute("d", dOff); tkOn.setAttribute("d", dOn);
    tkOn.style.stroke = opt("loopTickOn");
  };
  drawTicks(0, 0);
  {
    // the reel's own material: a fine grain that turns with it, and a faint brushed-metal sheen that
    // stays put while it turns (light doesn't spin) — both soft, it stays a flat graphic
    const grainEl = document.createElement("i"); grainEl.className = "loop__grain"; grainEl.setAttribute("aria-hidden", "true"); spin.appendChild(grainEl);
    const sheenEl = document.createElement("i"); sheenEl.className = "loop__sheen"; sheenEl.setAttribute("aria-hidden", "true"); reel.appendChild(sheenEl);
    const style = () => {
      sec.classList.toggle("is-ruler", opt("orbitStyle") !== "dashed"); sec.style.setProperty("--spoke-w", `${(opt("loopSpokeW") / 16).toFixed(4)}rem`);
      sec.style.setProperty("--reel-grain", String(opt("reelGrain"))); sec.style.setProperty("--reel-sheen", String(opt("reelSheen")));
    };
    style(); window.addEventListener("onq:param", style);
  }
  // step titles: liquid groups; step copy: lines in masks
  const holeG = holes.map((hEl) => {
    const h = hEl.querySelector(".loop__title");
    const line = document.createElement("span"); line.className = "loop__tl"; line.style.display = "block"; line.textContent = h.textContent;
    const m = document.createElement("span"); m.className = "line-mask"; m.style.display = "block";
    h.textContent = ""; m.appendChild(line); h.appendChild(m);
    const g = titleGroup([line]); titleSet(g, false); return g;
  });
  // split while nothing is rotated (SplitText reads on-screen boxes; a turned hole breaks every word onto its own line)
  const spinT0 = spin.style.transform; spin.style.transform = "none";
  holes.forEach((hEl) => { hEl.style.transform = "none"; });
  const holeLines = holes.map((hEl) => SplitText.create(hEl.querySelector(".loop__text"), { type: "lines", mask: "lines" }).lines);
  const opened = holes.map(() => false);
  const hT = sec.querySelector(".loop__h");
  holes.forEach((hEl) => { hEl.style.transform = ""; });
  spin.style.transform = spinT0;
  gsap.set(holeLines.flat(), { yPercent: 110 });
  // the counter: one line per number, each swaps with the same liquid melt as the titles
  countN.textContent = "";
  const cnt = [0, 1, 2, 3, 4].map((i) => {
    const m = document.createElement("span"); m.className = "line-mask";
    const l = document.createElement("span"); l.className = "loop__cl"; l.style.display = "block"; l.textContent = String(i + 1).padStart(2, "0");
    m.appendChild(l); countN.appendChild(m);
    const g = titleGroup([l]); titleSet(g, false); return g;
  });
  let cntOn = -1;
  const setCount = (i) => {
    if (i === cntOn) return;
    if (cntOn >= 0) titleOut(cnt[cntOn]);
    cntOn = i;
    if (i >= 0) titleIn(cnt[i], { dur: 0.9, stagger: 0 });
  };
  const seg = (x, a, b) => Math.min(1, Math.max(0, (x - a) / (b - a)));
  const io = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t);
  const countEl = sec.querySelector(".loop__count");
  // the film the reel pays out as it leaves: a black beam that slips out from UNDER the reel on its
  // right side and runs down off the screen, widening evenly to both sides like a projector beam
  // (thin at the reel, wide far away), and wider still as the reel climbs away. Then the black
  // marker (the house paint-over, orange tip first) lays the dark Works in over everything.
  const film = sec.querySelector(".loop__film");
  const UNW = document.createElementNS(NS, "path"); UNW.setAttribute("class", "loop__unwind"); film.appendChild(UNW);
  const UNC = document.createElementNS(NS, "rect"); UNC.setAttribute("class", "loop__unwind"); UNC.setAttribute("width", "100%"); UNC.setAttribute("height", "100%"); UNC.style.opacity = "0"; film.appendChild(UNC);
  // the scroll is counted in vh of pinned travel (the section is 1250vh: 1150 pinned) — the old
  // step timings were written for 1000, the extra 150 is the film
  const LV = 1115;                                           // the pin ends the moment the beam has laid the black — Works climbs straight in
  const beamD = (P, Hw) => {
    const n = P.length, L = [], Rr = [];
    for (let q = 0; q < n; q++) {
      // the direction over a span of about one half width, so a wide stretch can't fold its edges
      let qa = q, qb = q, ra = 0, rb = 0; const want = Math.max(6, Hw[q] * 0.8);
      while (qa > 0 && ra < want) { ra += Math.hypot(P[qa][0] - P[qa - 1][0], P[qa][1] - P[qa - 1][1]); qa--; }
      while (qb < n - 1 && rb < want) { rb += Math.hypot(P[qb + 1][0] - P[qb][0], P[qb + 1][1] - P[qb][1]); qb++; }
      let tx = P[qb][0] - P[qa][0], tyy = P[qb][1] - P[qa][1]; const l = Math.hypot(tx, tyy) || 1; tx /= l; tyy /= l;
      L.push([P[q][0] - tyy * Hw[q], P[q][1] + tx * Hw[q]]); Rr.push([P[q][0] + tyy * Hw[q], P[q][1] - tx * Hw[q]]);
    }
    const f = (q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
    return "M" + L.map(f).join(" L") + " L" + Rr.reverse().map(f).join(" L") + " Z";
  };
  gsap.ticker.add((t, dms) => {
    const r = sec.getBoundingClientRect();
    if (r.bottom < -50 || r.top > window.innerHeight + 50) return;
    const dt = Math.min(0.05, (dms || 16) / 1000);
    S.cur += (S.p - S.cur) * (1 - Math.exp(-9 * dt));
    const pv = S.cur * LV, p = pv / 1000, vw = window.innerWidth, vh = window.innerHeight;
    const k = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
    // ---- in: the reel is already big — its rim peeks up from the bottom edge, it turns once
    // while it rises and zooms the last bit in, and lands with step 01 (Diagnose) on top ----
    const ar = io(seg(p, 0, 0.13));
    const scIn = 0.8 + 0.2 * io(seg(p, 0.03, 0.14));
    const cyEnd = vh / 2 + 539 * k, cyStart = vh + 955 * k * 0.8 - 0.05 * vh;   // full screen: centre at y 989 of 900
    // ---- out: zoom back until the whole reel fits the screen, then it rolls up and away,
    // unwinding its film behind it ----
    const zo = io(seg(p, 0.815, 0.87)), up = seg(pv, 930, 1065);
    const scFit = Math.min(0.9 * vh, 0.9 * vw) / (1912 * k);
    const sc = lerp(scIn, scFit, zo);
    const Rfit = 955 * k * scFit;
    let cy = lerp(lerp(cyStart, cyEnd, ar), vh / 2, zo);
    cy -= Math.pow(up, 1.35) * (vh / 2 + Rfit + 80 * k);
    const ty = cy - vh / 2;
    hT.style.transform = `translateY(-50%) scale(${(1 - 0.32 * ar).toFixed(4)})`;
    // one flow: it never stops — the steps are only a gentle slow-down on each hole
    // (speed dips to ~65 %, never to zero)
    const sp = seg(p, 0.15, 0.8) * 4;
    const turn = sp - (0.35 / (2 * Math.PI)) * Math.sin(2 * Math.PI * sp);
    // counter-clockwise through the steps; then it turns back clockwise as the film pays out off its right side
    // one direction all the way: counter-clockwise through the steps and on as the film pays out
    const ang = -(360 * ar + turn * 72 + 30 * zo + 170 * Math.pow(seg(pv, 875, 1080), 1.3));
    reel.style.transform = `translateY(${ty.toFixed(1)}px) scale(${sc.toFixed(4)})`;
    spin.style.transform = `rotate(${ang.toFixed(3)}deg)`;
    disc.style.transform = `rotate(${(ang * 0.6).toFixed(3)}deg)`;     // the rim + hub rings run with it, like the orbit guides
    drawTicks(ar > 0.5 ? seg(p, 0.15, 0.8) : 0, ang * 0.6, t);              // the rulers fill as the steps play
    window.__loopC = cy;
    countEl.style.visibility = zo > 0.02 ? "hidden" : "";
    const big = ar > 0.72;
    if (big !== S.big) {
      S.big = big; sec.classList.toggle("is-big", big);
      if (!big) {                                            // back out of the reel: every hole is a surprise again
        opened.fill(false);
        holes.forEach((hEl) => hEl.classList.remove("is-open"));
        holeG.forEach((g) => titleSet(g, false));
        gsap.set(holeLines.flat(), { yPercent: 110, overwrite: true });
      }
    }
    const act = ar > 0.5 ? Math.min(4, Math.round(turn)) : -1;
    if (act !== S.active) {
      S.active = act;
      holes.forEach((hEl, i) => { hEl.classList.toggle("is-on", i === act); hEl.classList.toggle("is-past", act >= 0 && i < act); });
      setCount(act);
    }
    // each hole is just its big icon until it comes round: then the icon drops,
    // the title melts in and the copy rises line by line — and it stays open
    if (big && act >= 0 && !opened[act]) {
      opened[act] = true;
      holes[act].classList.add("is-open");
      const g = holeG[act];
      gsap.delayedCall(0.2, () => titleIn(g, { dur: 1.0, stagger: 0 }));
      gsap.to(holeLines[act], { yPercent: 0, duration: 1.0, ease: "expo.out", stagger: 0.06, delay: 0.4, overwrite: true });
    }
    // the orange line (same marker as the wall above): in from the lower left onto the rim where the
    // rim is on screen, then wound up round it as it turns
    const cx = vw / 2, rr = (904 * k * sc) + 6 * k;
    const reach = io(seg(p, 0.0, 0.05)), wrap = 110 * io(seg(p, 0.04, 0.12));
    const yA = Math.min(cy, vh * 0.78), dyA = Math.max(-rr, Math.min(rr, yA - cy));
    const th0 = Math.atan2(dyA, -Math.sqrt(Math.max(0, rr * rr - dyA * dyA)));       // the left side of the rim (y down)
    const ax = cx + rr * Math.cos(th0), ay = cy + rr * Math.sin(th0);
    const x0 = -60, y0 = vh * 0.96, qx = ax * 0.45, qy = ay + 0.08 * vh;
    const pts = [];
    for (let i = 0; i <= 28; i++) { const u = i / 28; pts.push([(1 - u) * (1 - u) * x0 + 2 * (1 - u) * u * qx + u * u * ax, (1 - u) * (1 - u) * y0 + 2 * (1 - u) * u * qy + u * u * ay]); }
    for (let i = 1; i <= 30; i++) { const a = th0 + ((wrap * i) / 30) * Math.PI / 180; pts.push([cx + rr * Math.cos(a), cy + rr * Math.sin(a)]); }
    const prog = reach < 1 ? reach * (28 / pts.length) : 1;
    const bandOp = (1 - seg(p, 0.1, 0.15)) * (reach > 0.001 ? 1 : 0);
    band.setAttribute("d", bandOp > 0 ? taperD(pts, (opt("loopLineW") || 34) * k, prog < 0.999 ? prog : 1) : "");
    band.style.opacity = String(bandOp);
    // ---- the unwound film: from under the reel down past the bottom edge, swaying and wobbling;
    // thin while the reel climbs, then it swells — three marker passes — into a solid black coat ----
    // ---- the beam (see above): it starts under the reel's body, comes out at its right-hand edge,
    // bends down and runs off the bottom; drawn first (thin), then it spreads as the reel climbs ----
    const fd = io(seg(pv, 872, 985));                                       // the narrow band takes its time
    UNC.style.opacity = opt("loopExit") === "marker" ? "0" : seg(pv, 1100, 1113).toFixed(3);   // a last solid coat, so no corner is left
    if (opt("loopExit") === "marker" || fd <= 0) UNW.setAttribute("d", "");
    else {
      const Rr0 = 955 * k * sc;
      // out at the right-hand edge, then round into the middle of the screen and down
      const S0 = [cx + 0.3 * Rr0, cy + 0.06 * Rr0], c1 = [cx + 1.35 * Rr0, cy + 0.25 * Rr0];
      const c2 = [vw * 0.6, vh * 0.72], E = [vw * 0.5, vh * 1.4];
      const N = 170, C = [], acc = [0];
      for (let i = 0; i <= N; i++) {
        const u = i / N, a = 1 - u;
        C.push([a * a * a * S0[0] + 3 * a * a * u * c1[0] + 3 * a * u * u * c2[0] + u * u * u * E[0],
                a * a * a * S0[1] + 3 * a * a * u * c1[1] + 3 * a * u * u * c2[1] + u * u * u * E[1]]);
        if (i) acc.push(acc[i - 1] + Math.hypot(C[i][0] - C[i - 1][0], C[i][1] - C[i - 1][1]));
      }
      const Lt = acc[N];
      // where it leaves the rim (first point outside the reel): the beam is measured from there
      let s0 = 0;
      for (let i = 0; i <= N; i++) if (Math.hypot(C[i][0] - cx, C[i][1] - cy) > Rr0) { s0 = acc[i]; break; }
      const sEnd = s0 + (Lt - s0) * fd;                                       // how far it has been drawn
      // ~150vh: the far end opens like a projector beam, then the whole length swells until the screen is black
      const spread = Math.pow(seg(pv, 985, 1110), 1.8);              // opens only once it has run its course (the reel is already leaving)
      const flat = io(seg(pv, 1040, 1110));
      const wEnd = lerp(16 * k, 3.4 * Math.max(vw, vh), spread), w0 = 7 * k, ex2 = 1.5 * (1 - flat);
      const P = [], Hw = [];
      for (let i = 0; i <= N && acc[i] <= sEnd; i++) {
        const v = Math.max(0, (acc[i] - s0) / Math.max(1, Lt - s0));        // 0 at the rim … 1 far away
        let hw = (w0 + (wEnd - w0) * Math.pow(v, ex2)) / 2;
        hw += (3 * k + 0.012 * hw) * (Math.sin(acc[i] * 0.011 + t * 1.3) + 0.5 * Math.sin(acc[i] * 0.029 - t * 2.2));   // a hand-held, slightly ragged edge (never a fold)
        P.push(C[i]); Hw.push(hw);
      }
      if (fd < 1 && P.length > 2) {                                            // a round nib while it is still being drawn
        const wT = Hw[Hw.length - 1] * 2;
        let back = 0;
        for (let j = P.length - 1; j > 0 && back < wT; j--) {
          const cap = Math.min(1, back / Math.max(1, 0.5 * wT));
          Hw[j] *= Math.sqrt(Math.max(0.02, 1 - (1 - cap) * (1 - cap)));
          back += Math.hypot(P[j][0] - P[j - 1][0], P[j][1] - P[j - 1][1]);
        }
      }
      UNW.setAttribute("d", P.length > 1 ? beamD(P, Hw) : "");
    }
    window.__onqLoopS = { cx, cy, sc, ang, disc: ang * 0.6, act, ar, zo, up, pv, opened: opened.slice() };   // (read by the Figma export script)
  });
  // ---- paint-over: the dark Works is laid on over the reel with a black marker
  // (the same rows as the film → gap transition, ink instead of cream) ----
  const paint = buildPaint(document.getElementById("loopPaint"), "#0a0a09");
  const work = document.getElementById("work");
  let paintOn = false, paintSide = 1;
  paint(2000, true);
  gsap.ticker.add(() => {
    if (!work) return;
    if (opt("loopExit") !== "marker") { if (paintOn || paintSide !== 9) { paintOn = false; paintSide = 9; paint(2000, true); } return; }   // the beam lays the black itself
    const lead = opt("paintLead");
    const vh = window.innerHeight, top = work.getBoundingClientRect().top;
    if (top > vh * (1.2 + lead) || top < -vh * 0.5) {
      const side = top > 0 ? 1 : -1;
      if (paintOn || paintSide !== side) { paintOn = false; paintSide = side; paint(side > 0 ? 2000 : -2000, true); }
      return;
    }
    paintOn = true; paintSide = 0;
    paint(((top - lead * vh) / vh) * 900);
  });
}

// ---------------------------------------------------------------------------
// 07 · WORK (Figma 395:1513). An endless slider, not scroll-driven: 6 cases in a
// loop (06 sits left of 01). Drag the row (it snaps to the nearest case, with a
// flick), click a side slide, the arrows, a ruler segment or a thumbnail
// (always the short way round). The playhead and the lit thumbnail follow; the
// active client's name melts in.
// ---------------------------------------------------------------------------
function prepWork() {
  const sec = document.getElementById("work");
  if (!sec) return;
  const track = sec.querySelector(".work__track"), head = sec.querySelector(".work__head");
  const slides = [...sec.querySelectorAll(".work__slide")];
  const segs = [...sec.querySelectorAll(".work__seg")], thumbs = [...sec.querySelectorAll(".work__thumb")];
  const N = slides.length;
  const mod = (a, n) => ((a % n) + n) % n;
  // each case is cut into thin vertical strips laid on a curved, twisting
  // surface — so the film really bends (not a rigid card turning)
  const NST = 22;
  const strips = slides.map((s) => {
    const img = s.querySelector("img"), src = img.getAttribute("src");
    const wrap = document.createElement("div"); wrap.className = "work__strips";
    const list = [];
    for (let j = 0; j < NST; j++) {
      const st = document.createElement("i"); st.className = "work__st";
      const dm = document.createElement("b"); dm.className = "work__dim"; st.appendChild(dm); st._dm = dm;
      wrap.appendChild(st); list.push(st);
    }
    s.insertBefore(wrap, s.firstChild);
    img.style.display = "none";
    const m = { img, src, list, iw: 0, ih: 0, big: s.querySelector(".work__big"), txt: s.querySelector(".work__txt") };
    const nat = () => { m.iw = img.naturalWidth; m.ih = img.naturalHeight; sizeStrips(); };
    if (img.complete && img.naturalWidth) setTimeout(nat, 0); else img.addEventListener("load", nat);
    return m;
  });
  const G = { sw: 0, SW: 0, SH: 0 };
  // each case is a frame of film: a black band with sprocket holes top and
  // bottom (part of every strip, so the holes bend with the surface), the shot between
  function sizeStrips() {
    G.SW = slides[0].offsetWidth; G.SH = slides[0].offsetHeight; G.sw = G.SW / NST;
    const film = opt("workFilm") !== false;
    const band = film ? Math.round(G.SH * 30 / 407) : 0, inner = G.SH - 2 * band;
    const pk = opt("perfSize") || 0.55;                                   // same hole size as the hero film
    const tile = band * 0.78, hw = band * 0.62 * pk, hh = band * 0.36 * pk;
    const holes = film ? `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='${tile.toFixed(2)}' height='${band}'><rect x='${((tile - hw) / 2).toFixed(2)}' y='${((band - hh) / 2).toFixed(2)}' width='${hw.toFixed(2)}' height='${hh.toFixed(2)}' rx='${(band * 0.07).toFixed(2)}' fill='#0a0a09'/></svg>`)}")` : null;
    track.style.setProperty("--film-band", `${band}px`);
    strips.forEach((m) => {
      if (!m.iw) return;
      const sc = Math.max(G.SW / m.iw, inner / m.ih), bw = m.iw * sc, bh = m.ih * sc, ox = (G.SW - bw) / 2, oy = band + (inner - bh) / 2;
      const shade = `linear-gradient(to top, rgba(10,10,9,0.78), rgba(10,10,9,0) 48%), linear-gradient(rgba(10,10,9,0.34), rgba(10,10,9,0.34)), url("${m.src}")`;
      m.list.forEach((st, j) => {
        const off = (-(j * G.sw) % tile).toFixed(2);
        st.style.left = `${(j * G.sw).toFixed(2)}px`; st.style.width = `${(G.sw + 1).toFixed(2)}px`;
        st.style.backgroundColor = film ? "#2b2b29" : "";
        const ink = "linear-gradient(#2b2b29, #2b2b29)", w1 = (G.sw + 1).toFixed(2);       // solid film black under the holes
        st.style.backgroundImage = film ? `${holes}, ${holes}, ${ink}, ${ink}, ${shade}` : shade;
        st.style.backgroundRepeat = film ? "repeat-x, repeat-x, no-repeat, no-repeat, no-repeat, no-repeat, no-repeat" : "no-repeat";
        st.style.backgroundSize = (film ? `${tile.toFixed(2)}px ${band}px, ${tile.toFixed(2)}px ${band}px, ${w1}px ${band}px, ${w1}px ${band}px, ` : "") + `${w1}px ${inner}px, ${w1}px ${inner}px, ${bw.toFixed(1)}px ${bh.toFixed(1)}px`;
        st.style.backgroundPosition = (film ? `${off}px 0, ${off}px ${G.SH - band}px, 0 0, 0 ${G.SH - band}px, ` : "") + `0 ${band}px, 0 ${band}px, ${(ox - j * G.sw).toFixed(1)}px ${oy.toFixed(1)}px`;
      });
    });
  }
  window.addEventListener("onq:param", (e) => { if (!e.detail || e.detail === "workFilm" || e.detail === "*") sizeStrips(); });
  window.addEventListener("resize", () => { clearTimeout(sizeStrips._t); sizeStrips._t = setTimeout(sizeStrips, 120); });
  const wrapLines = (lines) => { lines.forEach((line) => { const m = document.createElement("span"); m.className = "line-mask"; m.style.display = "block"; line.parentNode.insertBefore(m, line); m.appendChild(line); }); const g = titleGroup(lines); titleSet(g, false); return g; };
  const tg = wrapLines([...sec.querySelectorAll(".work__line")]);
  replayable(sec, "top 45%", () => titleIn(tg, { dur: 1.15, stagger: 0.12 }), () => titleSet(tg, false));
  const bigs = slides.map((s) => wrapLines([...s.querySelectorAll(".work__bl")]));
  const S = { pos: 0, active: -1, inView: false, tw: null };
  ScrollTrigger.create({ trigger: sec, start: "top 55%", end: "bottom top", onToggle: (self) => { S.inView = self.isActive; if (!self.isActive) { if (S.active >= 0) titleSet(bigs[S.active], false); S.active = -1; } } });
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const pitch = () => 45.75 * rem();                       // 724 + 8
  S.target = 0; S.hd = 0;
  const go = (to, dur = 0.95) => { S.target = to; S.tw && S.tw.kill(); S.tw = gsap.to(S, { pos: to, duration: dur, ease: "power3.out" }); };
  const goIdx = (i) => { const cur = Math.round(S.pos); go(cur + mod(i - mod(cur, N) + N / 2, N) - N / 2); };   // the short way round
  sec.querySelector(".work__arrow--prev").addEventListener("click", () => go(Math.round(S.pos) - 1));
  sec.querySelector(".work__arrow--next").addEventListener("click", () => go(Math.round(S.pos) + 1));
  segs.forEach((b, i) => b.addEventListener("click", () => goIdx(i)));
  thumbs.forEach((b, i) => b.addEventListener("click", () => goIdx(i)));
  // drag (mouse or touch); a press that hardly moves is a click on that slide
  const D = { on: false, x0: 0, p0: 0, x: 0, t: 0, v: 0, moved: 0 };
  track.addEventListener("pointerdown", (e) => {
    if (e.button !== 0) return;
    S.tw && S.tw.kill();
    Object.assign(D, { on: true, x0: e.clientX, p0: S.pos, x: e.clientX, t: performance.now(), v: 0, moved: 0 });
    try { track.setPointerCapture(e.pointerId); } catch (_) {}
    track.classList.add("is-drag");
  });
  track.addEventListener("pointermove", (e) => {
    if (!D.on) return;
    const now = performance.now(), dx = e.clientX - D.x;
    D.v = D.v * 0.6 + (dx / Math.max(1, now - D.t)) * 0.4;   // px / ms
    D.x = e.clientX; D.t = now;
    D.moved = Math.max(D.moved, Math.abs(e.clientX - D.x0));
    S.pos = D.p0 - (e.clientX - D.x0) / pitch();
  });
  const release = (e) => {
    if (!D.on) return;
    D.on = false; track.classList.remove("is-drag");
    if (D.moved < 6) {
      const sl = e.target.closest && e.target.closest(".work__slide");
      const d = sl ? Math.round(+sl.dataset.d || 0) : 0;
      go(Math.round(S.pos) + d);
      return;
    }
    const flick = -D.v * 260 / pitch();                     // a flick carries on a little
    go(Math.round(S.pos + Math.max(-1.6, Math.min(1.6, flick))), 0.8);
  };
  track.addEventListener("pointerup", release);
  // autoplay: the playhead runs along the timeline through the current case
  // and the slide swaps as it reaches the next one. Hover pauses the run (the
  // playhead waits where it is); a drag / click / key starts the count afresh
  const A = { t: 0, hover: false };
  const hold = () => { A.t = 0; };
  [track, sec.querySelector(".work__time")].forEach((el) => {
    if (!el) return;
    el.addEventListener("pointerenter", () => { A.hover = true; });
    el.addEventListener("pointerleave", () => { A.hover = false; });
    el.addEventListener("pointerdown", hold);
  });
  window.addEventListener("keydown", (e) => { if (S.inView && /Arrow(Left|Right)/.test(e.key)) hold(); });
  track.addEventListener("pointercancel", release);
  window.addEventListener("keydown", (e) => {
    if (!S.inView || e.target.closest?.("input, textarea")) return;
    if (e.key === "ArrowRight") go(Math.round(S.pos) + 1);
    if (e.key === "ArrowLeft") go(Math.round(S.pos) - 1);
  });
  const sepiaT = () => sec.classList.toggle("is-sepia", !!opt("thumbSepia"));
  sepiaT(); window.addEventListener("onq:param", sepiaT);
  gsap.ticker.add((tt, dms) => {
    const r = sec.getBoundingClientRect();
    if (r.bottom < -50 || r.top > window.innerHeight + 50) { A.t = 0; return; }
    const auto = opt("workAuto"), dt = Math.min(0.1, (dms || 16) / 1000);
    if (!(auto > 0) || !S.inView) A.t = 0;
    else if (!A.hover && !D.on && !document.hidden) {
      A.t += dt;
      if (A.t >= auto) { A.t = 0; go(S.target + 1, 1.1); }
    }
    const P = pitch(), R = rem();
    // speed of the row → the strip bends a little more while it moves
    S.vel = S.vel == null ? 0 : S.vel + ((S.pos - (S.last ?? S.pos)) * 60 - S.vel) * 0.15;
    S.last = S.pos;
    const flex = 1 + Math.min(0.45, Math.abs(S.vel) * 0.35);   // bends a bit more while it moves, never wraps round
    if (!G.SW) sizeStrips();
    // the surface: a cylinder (cases curl away behind the centre one) with an S
    // lift (left sinks, right rises); every strip sits on it and is sheared to
    // follow the slope, so the image stays continuous across the cuts
    const Rc = P / (0.5 * flex), lift = 2.3 * R * flex;
    const at = (xg) => {
      const u = xg / P, au = Math.abs(u), su = Math.sign(u);
      const th = xg / Rc;
      const uc = Math.min(au, 1.4);                            // flat in the middle, S-bend toward the sides
      return { X: Rc * Math.sin(th), Z: Rc * (Math.cos(th) - 1), Y: -su * uc * uc * lift,
        sk: Math.atan(au < 1.4 ? (-2 * uc * lift) / P : 0) * 180 / Math.PI, th, u };
    };
    const place = (el, xg, xl, lift3d = 0) => {
      const q = at(xg);
      el.style.transform = `translate3d(${(q.X - xg).toFixed(1)}px, ${q.Y.toFixed(1)}px, ${q.Z.toFixed(1)}px) rotateY(${(q.th * 180 / Math.PI).toFixed(2)}deg) skewY(${q.sk.toFixed(2)}deg) translateZ(${lift3d}px)`;
      return q;
    };
    slides.forEach((s, i) => {
      const d = mod(i - S.pos + N / 2, N) - N / 2;           // -3 … 3: where this case sits around the centre
      s.dataset.d = d.toFixed(2);
      const hide = Math.abs(d) > 2.6;                          // the one jumping round the back
      s.style.visibility = hide ? "hidden" : "visible";
      if (hide) return;
      s.style.transform = `translateX(${(d * P).toFixed(1)}px)`;
      const m = strips[i];
      // the selected case is in colour; the others fade to sepia as they leave the centre
      const sep = opt("workSepiaOn") ? Math.round(Math.min(1, Math.abs(d)) * opt("workSepia") * 100) / 100 : 0;
      if (sep !== m.sep) {
        m.sep = sep;
        const f = sep > 0 ? `sepia(${sep}) saturate(${(1 - 0.25 * sep).toFixed(2)}) brightness(${(1 - 0.08 * sep).toFixed(2)})` : "";
        m.list.forEach((st) => { st.style.filter = f; });
      }
      m.list.forEach((st, j) => {
        const xl = (j + 0.5) * G.sw - G.SW / 2;
        const q = place(st, d * P + xl, xl);
        const dv = (0.62 * Math.min(1, Math.abs(q.u))).toFixed(3);
        if (dv !== st._dv) { st._dv = dv; st._dm.style.opacity = dv; }
      });
      // the name + result ride the same surface
      [m.big, m.txt].forEach((el) => {
        if (!el) return;
        const xl = el.offsetLeft + el.offsetWidth / 2 - G.SW / 2;
        place(el, d * P + xl, xl, 3);           // a hair in front of the strips
        el.style.opacity = (1 - 0.7 * Math.min(1, Math.abs(d))).toFixed(3);
      });
    });
    const w = segs[0].offsetWidth, gap = segs[1] ? segs[1].offsetLeft - segs[0].offsetLeft - w : 4;
    // playhead: on autoplay it travels through the case over the interval;
    // under a drag it follows the row
    const want = D.on ? S.pos : S.target + (opt("workAuto") > 0 ? Math.min(1, A.t / opt("workAuto")) : 0);
    S.hd = D.on ? want : S.hd + (want - S.hd) * Math.min(1, dt * 9);
    // each case owns its segment: the head starts just past the number and runs to
    // the next one; the last case runs only to the timeline's right edge (it used to
    // overshoot past the 06 frame on the way round to 01)
    const f = mod(S.hd, N), fi = Math.min(N - 1, Math.floor(f)), fu = f - fi;
    const a0 = 1.25 * rem(), a1 = 0.1875 * rem();
    const span = fi < N - 1 ? w + gap : w - a0 - a1;
    head.style.transform = `translateX(${(fi * (w + gap) + a0 + fu * span).toFixed(1)}px)`;
    const act = S.inView ? mod(Math.round(S.pos), N) : -1;
    if (act !== S.active) {
      if (S.active >= 0) titleOut(bigs[S.active]);
      S.active = act;
      if (act >= 0) titleIn(bigs[act], { dur: 0.9, stagger: 0 });
      segs.forEach((s, i) => s.classList.toggle("is-on", i === Math.max(0, act)));
      thumbs.forEach((s, i) => s.classList.toggle("is-on", i === Math.max(0, act)));
    }
  });
}

// an orange marker fills a card on hover (dense hatch, heavier as it goes, then a
// flat coat so no gaps stay) and is wiped away in the same direction on leave
function attachMarkerFill(el, i) {
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "svc__mk"); svg.setAttribute("preserveAspectRatio", "none"); svg.setAttribute("aria-hidden", "true");
  el.prepend(svg);
  let parts = [], total = 0, coat = null;
  const build = () => {
    const h = 219, w = el.offsetWidth && el.offsetHeight ? (el.offsetWidth / el.offsetHeight) * h : 640;
    svg.setAttribute("viewBox", `0 0 ${w.toFixed(1)} ${h}`);
    svg.innerHTML = "";
    coat = document.createElementNS(NS, "rect");
    coat.setAttribute("x", "0"); coat.setAttribute("y", "0"); coat.setAttribute("width", w.toFixed(1)); coat.setAttribute("height", String(h));
    svg.appendChild(coat);
    const pen = document.createElementNS(NS, "g"); pen.setAttribute("class", "svc__mk-pen"); svg.appendChild(pen);
    const segs = scribbleSegments(w, h, i + 7, 0.075);
    const n = segs.length;
    total = 0;
    parts = segs.map(([a, b], k) => {
      const p = document.createElementNS(NS, "path");
      p.setAttribute("d", `M ${a[0].toFixed(1)} ${a[1].toFixed(1)} L ${b[0].toFixed(1)} ${b[1].toFixed(1)}`);
      p.setAttribute("stroke-linecap", "round");
      p.setAttribute("stroke-width", (h * (0.06 + 0.1 * Math.pow(n > 1 ? k / (n - 1) : 1, 0.7))).toFixed(1));
      pen.appendChild(p);
      const q = { p, len: Math.hypot(b[0] - a[0], b[1] - a[1]), start: total };
      total += q.len; return q;
    });
  };
  const pen = { head: 0, tail: 0, coat: 0 };
  const draw = () => {
    for (const q of parts) {
      const a = Math.max(0, Math.min(q.len, pen.tail - q.start)), b = Math.max(0, Math.min(q.len, pen.head - q.start));
      q.p.style.strokeDasharray = `0 ${a} ${Math.max(0, b - a)} ${q.len * 2}`;
      q.p.style.visibility = b - a > 0.01 ? "visible" : "hidden";
    }
    if (coat) coat.style.opacity = pen.coat.toFixed(3);
  };
  let tl = null;
  el.addEventListener("pointerenter", () => {
    if (!parts.length || Math.abs(+svg.dataset.w - el.offsetWidth) > 2) { build(); svg.dataset.w = el.offsetWidth; }
    tl && tl.kill();
    const from = pen.tail >= total - 1 ? 0 : pen.head;                 // pick up where a wipe left it
    Object.assign(pen, { head: from, tail: 0 });
    tl = gsap.timeline({ onUpdate: draw })
      .call(() => el.classList.add("is-hot"), null, REDUCED ? 0 : 0.2)   // the ink flips once the marker has most of the card
      .to(pen, { head: total, duration: REDUCED ? 0.01 : 0.55, ease: "power2.inOut" }, 0)
      .to(pen, { coat: 1, duration: 0.2, ease: "none" }, REDUCED ? 0 : 0.42);
  });
  el.addEventListener("pointerleave", () => {
    tl && tl.kill();
    el.classList.remove("is-hot");
    tl = gsap.timeline({ onUpdate: draw })
      .to(pen, { coat: 0, duration: 0.12, ease: "none" }, 0)
      .to(pen, { tail: total, duration: REDUCED ? 0.01 : 0.45, ease: "power2.inOut" }, 0);
  });
}

// ---------------------------------------------------------------------------
// 09 · SERVICES (Figma 422:7216). The section pins; the left half stays put
// while the five cards wind past on a cylinder (axis across the screen): the
// card at the middle of the column lies flat, the ones above and below curl
// away, like film wrapped round a drum. No stops — the scroll just flows, and
// each card passes through the centre in turn. The stepper's rail fills with
// orange like a progress bar. When the scroll rests, the nearest case glides
// into the middle (a clear stop per case); an orange playhead marks the middle.
// Hover: an orange marker scribbles the card full and its ink turns dark.
// ---------------------------------------------------------------------------
function prepServices() {
  const sec = document.getElementById("services");
  if (!sec) return;
  const cards = [...sec.querySelectorAll(".svc__card")], steps = [...sec.querySelectorAll(".svc__step")];
  const col = sec.querySelector(".svc__cards"), stage = sec.querySelector(".svc__stage");
  const dot = sec.querySelector(".svc__dot"), dn = sec.querySelector(".svc__dn"), fill = sec.querySelector(".svc__fill");
  const N = cards.length;
  const filmIc = sec.querySelector(".svc__film");
  boil(filmIc, true);
  const nums = [...sec.querySelectorAll(".svc__n")];
  const wrap = (lines) => { lines.forEach((line) => { const m = document.createElement("span"); m.className = "line-mask"; m.style.display = "block"; line.parentNode.insertBefore(m, line); m.appendChild(line); }); const g = titleGroup(lines); titleSet(g, false); return g; };
  const tg = wrap([...sec.querySelectorAll(".svc__line")]);
  // the film doodle pops in only once the title has melted in
  gsap.set(filmIc, { scale: 0, rotation: -30, opacity: 0, transformOrigin: "50% 60%" });
  // when "One team" sits on top of us (window.__onqSvcPre = the scroll its split takes), we are
  // already pinned underneath while the orange pulls apart — the reveals wait for the opening
  const pre = () => window.__onqSvcPre || 0;
  const at = (share, fallback) => () => (pre() > 0 ? `top+=${Math.round(pre() * share)} top` : fallback);
  replayable(sec, at(0.72, "top 70%"), () => {
    titleIn(tg, { dur: 1.15, stagger: 0.12 });
    gsap.to(filmIc, { scale: 1, rotation: 0, opacity: 1, duration: 0.8, ease: "back.out(2.4)", delay: 1.05, overwrite: true });
  }, () => { titleSet(tg, false); gsap.set(filmIc, { scale: 0, rotation: -30, opacity: 0, overwrite: true }); });
  const lead = sec.querySelector(".svc__lead"), nav = sec.querySelector(".svc__nav");
  gsap.set([lead, nav], { opacity: 0, y: 24 });
  replayable(sec, at(0.8, "top 60%"), () => gsap.to([lead, nav], { opacity: 1, y: 0, duration: 1, ease: "expo.out", stagger: 0.12, delay: 0.3, overwrite: true }),
    () => gsap.set([lead, nav], { opacity: 0, y: 24, overwrite: true }));
  const names = cards.map((c) => wrap([...c.querySelectorAll(".svc__nl")]));
  const shown = cards.map(() => false);
  const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  // ---- layout: section length, card centres along the strip ----
  const L = { pitch: [], total: 0 };
  // after the last card: one more screen, pinned, while the cream marker paints us over and
  // Guarantee rides up glued to the paint (it overlaps this tail with margin −100vh)
  const grt = document.getElementById("guarantee");
  const tail = () => (grt ? window.innerHeight : 0);
  const layout = () => {
    const vh = window.innerHeight, k = rem() / 16, gap = 10 * k;
    let y = 0;
    L.c = cards.map((c) => { const h = c.offsetHeight, m = y + h / 2; y += h + gap; c._h = h; return m; });
    L.span = N - 1 + opt("svcLead");
    sec.style.height = `${Math.round(vh + pre() + L.span * opt("svcStep") / 100 * vh + tail())}px`;
  };
  layout();
  let lt = 0;
  window.addEventListener("resize", () => { clearTimeout(lt); lt = setTimeout(() => { layout(); ScrollTrigger.refresh(); }, 150); });
  window.addEventListener("onq:param", (e) => { if (!e.detail || /^(svc|one)/.test(e.detail) || e.detail === "*") { layout(); ScrollTrigger.refresh(); } });
  const S = { hover: -1, on: -1, f: -9, ff: null };
  const ph = sec.querySelector(".svc__ph");
  const SN = { last: 0, busy: false, down: false };
  const mark = () => { if (!SN.busy) SN.last = performance.now(); };
  window.addEventListener("wheel", mark, { passive: true });
  window.addEventListener("touchmove", mark, { passive: true });
  window.addEventListener("keydown", mark);
  window.addEventListener("scroll", () => { if (!SN.busy) SN.last = performance.now(); }, { passive: true });
  window.addEventListener("pointerdown", () => { SN.down = true; });
  window.addEventListener("pointerup", () => { SN.down = false; SN.last = performance.now(); });
  cards.forEach((c, i) => attachMarkerFill(c, i));
  cards.forEach((c, i) => {
    c.addEventListener("pointerenter", () => { S.hover = i; });
    c.addEventListener("pointerleave", () => { if (S.hover === i) S.hover = -1; });
  });
  // the scroll at which step i sits in the middle
  const scrollFor = (i) => {
    const r = sec.getBoundingClientRect(), vh = window.innerHeight, len = r.height - vh - pre() - tail();
    return window.scrollY + r.top + pre() + ((i + opt("svcLead")) / L.span) * len;
  };
  steps.forEach((b, i) => b.addEventListener("click", () => {
    const y = scrollFor(i);
    if (window.__onqLenis) window.__onqLenis.scrollTo(y, { duration: 1.4 }); else window.scrollTo({ top: y, behavior: "smooth" });
  }));
  const setOn = (i) => {
    if (i === S.on) return;
    S.on = i;
    steps.forEach((b, k) => b.classList.toggle("is-on", k === i));
  };
  const sm = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
  const mix = (a, b, t) => a + (b - a) * t;
  gsap.ticker.add((t, dms) => {
    const r = sec.getBoundingClientRect(), vh = window.innerHeight;
    if (r.bottom < -50 || r.top > vh + 50) return;
    const k = rem() / 16, dt = Math.min(0.05, (dms || 16) / 1000);
    const p = Math.min(1, Math.max(0, (-r.top - pre()) / Math.max(1, r.height - vh - pre() - tail())));
    // while the orange drops pull off above us, the page rises in from a little below and the cards fade up
    if (pre() > 0) {
      const q = Math.min(1, Math.max(0, -r.top / pre())), rise = 1 - Math.pow(1 - q, 3);
      const yy = (1 - rise) * 0.16 * vh;
      if (Math.abs(yy - (S.yy ?? -1)) > 0.3) { S.yy = yy; stage.style.transform = yy > 0.3 ? `translate3d(0, ${yy.toFixed(1)}px, 0)` : ""; }
      col.style.opacity = (Math.min(1, Math.max(0, (q - 0.55) / 0.4))).toFixed(3);
    }
    // f: which card is in the middle (fractional): starts `svcLead` cards early, so
    // the first one still rides up into place after the section has pinned
    const fT = p * L.span - opt("svcLead");
    S.ff = S.ff == null ? fT : S.ff + (fT - S.ff) * (1 - Math.exp(-14 * dt));   // a hair of smoothing
    const f = S.ff;
    // ---- the cylinder ----
    const H = col.offsetHeight, R = opt("svcCurve") * H, cf = Math.max(0, Math.min(N - 1, f)), fi = Math.floor(cf), fu = cf - fi;
    const centre = fi < N - 1 ? mix(L.c[fi], L.c[fi + 1], fu) : L.c[N - 1];
    const extra = f < 0 ? -f * (L.c[1] - L.c[0]) : 0;                            // before step 01: the strip is still rising
    cards.forEach((c, i) => {
      const y = L.c[i] - centre + extra;                                          // arc length from the middle
      const th = y / R, a = Math.abs(th);
      const vis = a < 1.45;
      c.style.visibility = vis ? "visible" : "hidden";
      if (!vis) { if (shown[i] && opt("replay")) { shown[i] = false; titleSet(names[i], false); } return; }
      const Y = R * Math.sin(th), Z = R * (Math.cos(th) - 1);
      c.style.transform = `translate3d(0, ${(Y - c._h / 2).toFixed(1)}px, ${Z.toFixed(1)}px) rotateX(${(-th * 180 / Math.PI).toFixed(2)}deg)`;
      c.style.opacity = (1 - sm((a - 0.95) / 0.5)).toFixed(3);
      const dim = Math.round(sm(a / 1.15) * opt("svcDim") * 100) / 100;         // into the dark, like the orbit's back
      if (dim !== c._dim) { c._dim = dim; c.style.filter = dim > 0 ? `brightness(${(1 - dim).toFixed(2)})` : ""; }
      // only the case on the playhead keeps its grey; the rest go page-black
      const hl = Math.max(0, 1 - Math.abs(y / (L.c[1] - L.c[0])) * 1.6);
      const hk = Math.round(hl * 20);
      if (hk !== c._hk) { c._hk = hk; const m = (a0, b0) => Math.round(a0 + (b0 - a0) * hk / 20); c.style.backgroundColor = `rgb(${m(10, 47)},${m(10, 47)},${m(9, 46)})`; }
      if (!shown[i] && a < 0.75) { shown[i] = true; titleIn(names[i], { dur: 1.0, stagger: 0 }); }
    });
    // ---- stepper: rail fills to the current step, the number rides the head ----
    const head = 12 + 44 * cf;                                                     // px @1440 of the bulge centre
    fill.style.setProperty("--fill", `${((head + 12) * k).toFixed(1)}px`);
    nums.forEach((n, i) => n.classList.toggle("is-on", head + 12 >= 44 * i + 23.5));   // a number shows once its circle is fully filled
    setOn(S.hover >= 0 ? S.hover : Math.round(cf));
    // ---- stops: once the scroll rests, the nearest case glides into the middle ----
    ph.classList.toggle("is-lock", f >= -0.02 && Math.abs(f - Math.round(f)) < 0.04);
    const now = performance.now();
    if (opt("svcSnap") && p > 0 && p < 1 && now - SN.last > 170 && !SN.busy && !SN.down) {
      const fr = Math.round(Math.max(0, Math.min(N - 1, fT)));
      if (fT > -0.55 && Math.abs(fT - fr) > 0.01) {
        SN.busy = true;
        const y = scrollFor(fr), L2 = window.__onqLenis;
        const done = () => { SN.busy = false; SN.last = performance.now(); };
        if (L2) L2.scrollTo(y, { duration: 0.75, easing: (x) => 1 - Math.pow(1 - x, 3), onComplete: done });
        else { window.scrollTo({ top: y, behavior: "smooth" }); setTimeout(done, 700); }
        setTimeout(() => { SN.busy = false; }, 1200);          // never stuck
      }
    }
  });
  // ---- paint-over into the light Guarantee: the same cream marker rows (orange tip first)
  // as film → gap; Guarantee's top edge rides `paintLead` screens behind the paint front ----
  const paint = buildPaint(document.getElementById("svcPaint"));
  let paintOn = false, paintSide = 1;
  paint(2000, true);
  gsap.ticker.add(() => {
    if (!grt) return;
    const vh = window.innerHeight, top = grt.getBoundingClientRect().top, lead = opt("paintLead");
    if (top > vh * (1.2 + lead) || top < -vh * 0.5) {
      const side = top > 0 ? 1 : -1;                                  // a jump straight across also re-snaps
      if (paintOn || paintSide !== side) { paintOn = false; paintSide = side; paint(side > 0 ? 2000 : -2000, true); }
      return;
    }
    paintOn = true; paintSide = 0;
    paint(((top - lead * vh) / vh) * 900);
  });
}

// ---------------------------------------------------------------------------
// 10 · GUARANTEE (Figma 501:7744) — light, centred. It rides up over the pinned Services glued
// to the cream marker paint. The title melts in; then a pen sweeps the orange lasso
// (Figma "Marker / Circle 06 — Lasso") round "We hit it"; the line under it rises.
// ---------------------------------------------------------------------------
function prepGuarantee() {
  const sec = document.getElementById("guarantee");
  if (!sec) return;
  const body = sec.querySelector(".grt__body"), hit = sec.querySelector(".grt__hit");
  const lasso = sec.querySelector(".grt__lasso"), sub = sec.querySelector(".grt__sub");
  const lines = [...sec.querySelectorAll(".grt__line")];
  lines.forEach((line) => { const m = document.createElement("span"); m.className = "line-mask"; m.style.display = "block"; line.parentNode.insertBefore(m, line); m.appendChild(line); });
  const tg = titleGroup(lines);
  titleSet(tg, false);
  // the lasso hugs the words wherever the line breaks: Figma's offsets from "We hit it" (x) and
  // from its line box (y), in em of the title (at 1440: lasso 296 · 239 · 283 × 112)
  const hitLine = hit.closest(".grt__line");
  const place = () => {
    const fs = parseFloat(getComputedStyle(hit).fontSize) || 90;
    const b = body.getBoundingClientRect(), h = hit.getBoundingClientRect();
    const mk = hitLine.parentElement.getBoundingClientRect();            // the line's mask = where the line sits when shown
    const x0 = h.left - b.left + GRT_LASSO.l * fs, x1 = h.right - b.left + GRT_LASSO.r * fs;
    const y0 = mk.top - b.top + GRT_LASSO.t * fs, y1 = mk.top - b.top + GRT_LASSO.b * fs;
    Object.assign(lasso.style, { left: `${x0.toFixed(1)}px`, top: `${y0.toFixed(1)}px`, width: `${(x1 - x0).toFixed(1)}px`, height: `${(y1 - y0).toFixed(1)}px` });
  };
  place();
  let lt = 0;
  window.addEventListener("resize", () => { clearTimeout(lt); lt = setTimeout(place, 150); });
  gsap.set(lasso, { "--a": "0deg" });
  gsap.set(sub, { opacity: 0, y: 16 });
  replayable(sec, "top 55%", () => {
    place();
    titleIn(tg, { dur: 1.15, stagger: 0.12 });
    boil(lasso, true);
    gsap.to(lasso, { "--a": "366deg", duration: REDUCED ? 0 : 0.95, ease: "power2.inOut", delay: 1.0, overwrite: true });
    gsap.to(sub, { opacity: 1, y: 0, duration: 1, ease: "expo.out", delay: 0.6, overwrite: true });
  }, () => {
    titleSet(tg, false);
    boil(lasso, false);
    gsap.set(lasso, { "--a": "0deg", overwrite: true });
    gsap.set(sub, { opacity: 0, y: 16, overwrite: true });
  });
  prepGrtIcons(sec, body);
}
// lasso box round "We hit it" (em of the title): left / right from the words, top / bottom from the line's top
const GRT_LASSO = { l: -0.178, r: 0.4, t: -0.231, b: 1.013 };

// background doodles round the Guarantee (Figma 501:7647, three frames): two at a time on opposite
// corners of the text, the pair swapping corners each round (top-left + bottom-right → top-right +
// bottom-left → …). Each pair is drawn on (2 s, 8 fps, top → bottom), does its bit, stands, and is
// rubbed out top → bottom; then the next two. Only runs while the section is on screen.
// Slots = Figma boxes in the 1440 frame (title top at y 120); r = CSS turn (Figma's, negated).
const GRT_SLOTS = [
  [{ x: 94, y: 148, w: 151, h: 154, r: 0 }, { x: 1087, y: 361.7, w: 147.7, h: 151.1, r: -25.5 }],
  [{ x: 1213.1, y: 93, w: 103.2, h: 162.5, r: 15 }, { x: 124.1, y: 366, w: 155.1, h: 148, r: -16 }],
  [{ x: 1150.4, y: 275, w: 134.6, h: 159, r: 11.4 }, { x: 153.7, y: 110.3, w: 139, h: 155, r: 8.8 }],
];
const GRT_PAIRS = [["n", "o"], ["t", "a"], ["u", "p"], ["c", "r"], ["i", "b"], ["m", "e"], ["x", "k"]];
function prepGrtIcons(sec, body) {
  const layer = document.createElement("div");
  layer.className = "grt__icons"; layer.setAttribute("aria-hidden", "true");
  body.insertBefore(layer, body.firstChild);
  const slots = [icSlot(layer), icSlot(layer)];
  const h2 = sec.querySelector(".grt__h");
  const R = { gen: 0, i: 0, tl: null, first: true };
  const place = (i) => {
    const k = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
    const sl = GRT_SLOTS[i % GRT_SLOTS.length];
    if (window.innerWidth <= 760) {
      // phone: small, tucked into the corners above and below the text
      const bw = body.clientWidth, bh = body.clientHeight, s = 6.5 * 16 * k, m = 1.25 * 16 * k;
      const c = i % 2 ? [[bw - m - s, m * 1.6, 10], [m, bh - m - s, -12]] : [[m, m * 1.6, -8], [bw - m - s, bh - m - s, 12]];
      c.forEach(([x, y, r], j) => icPlace(slots[j], { x, y, w: s, h: s, r }));
      return;
    }
    const ty = h2.offsetTop, ox = (body.clientWidth - 1440 * k) / 2;
    sl.forEach((q, j) => icPlace(slots[j], { x: ox + q.x * k, y: ty + (q.y - 120) * k, w: q.w * k, h: q.h * k, r: q.r }));
  };
  const run = async (g) => {
    if (R.first) { R.first = false; await icWait(1.8); }                // after the title and the lasso
    while (g === R.gen) {
      const keys = GRT_PAIRS[R.i % GRT_PAIRS.length];
      const Is = await Promise.all(keys.map((k, j) => icShow(slots[j], k, "#F24219")));
      if (g !== R.gen) return;
      place(R.i);
      slots.forEach((b) => boil(b, true));
      const tl = gsap.timeline();
      R.tl = tl;
      Is.forEach((I, j) => { if (!I) return; tl.add(icDraw(I, 0.9), j * 0.3); tl.add(icAct(I), 1.05 + j * 0.5); tl.add(icErase(I, 0.75), 4.3 + j * 0.25); });
      await tlDone(tl);
      if (g !== R.gen) return;
      R.i++;
      await icWait(0.35);
    }
  };
  const stop = () => { R.gen++; R.tl && R.tl.kill(); R.tl = null; slots.forEach((b) => { boil(b, false); b.innerHTML = ""; }); };
  if (REDUCED) {                                                        // still: the first pair, just there
    Promise.all(GRT_PAIRS[0].map((k, j) => icShow(slots[j], k, "#F24219"))).then((Is) => { place(0); Is.forEach((I) => I && icDraw(I, 0)); });
    return;
  }
  ScrollTrigger.create({
    trigger: sec, start: "top 75%", end: "bottom top",
    onToggle: (st) => { stop(); if (st.isActive) run(R.gen); },
  });
  let rt = 0;
  window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => place(R.i), 150); });
}

// ---------------------------------------------------------------------------
// 12 · FOOTER (Figma 411:6565) — dark. The sheet rides in with a soft parallax under a fading
// veil (the Lynksen footer); the closing line melts in; links get the navbar's hover; the CTA
// is the navbar's liquid pill (wired in prepNav); the clapperboard twitches like every doodle.
// ---------------------------------------------------------------------------
function prepFooter() {
  const f = document.getElementById("footer");
  if (!f) return;
  f.querySelectorAll(".foot__links").forEach(prepLinkList);
  prepFootIcons(f);
  const lines = [...f.querySelectorAll(".foot__line")];
  lines.forEach((line) => { const m = document.createElement("span"); m.className = "line-mask"; m.style.display = "block"; line.parentNode.insertBefore(m, line); m.appendChild(line); });
  const tg = titleGroup(lines);
  titleSet(tg, false);
  replayable(f, "top 70%", () => titleIn(tg, { dur: 1.15, stagger: 0.12 }), () => titleSet(tg, false));
  if (REDUCED) return;
  const inner = f.querySelector(".foot__in");
  gsap.fromTo(inner, { yPercent: -30, "--veil": 0.6 }, {
    yPercent: 0, "--veil": 0, ease: "none",
    scrollTrigger: { trigger: f, start: "top bottom", end: "bottom bottom", scrub: true },
  });
}

// the doodle after "Make the film." runs through the whole pack: each one does its bit (the clapper
// claps, the alien blinks, the pizza loses a slice…), then melts into the next (blur + alpha
// threshold, the same liquid morph as ONE TEAM → SLACK CHANNEL), stepped at the icon rate.
const FOOT_SEQ = ["k", "c", "r", "n", "t", "p", "a", "u", "b", "i", "e", "m", "x", "o"];
async function prepFootIcons(f) {
  const host = f.querySelector(".foot__clap");
  if (!host) return;
  const wrap = document.createElement("div");
  wrap.className = "foot__ics";
  host.innerHTML = "";
  host.appendChild(wrap);
  const mk = async (i) => {
    const b = document.createElement("div");
    b.className = "foot__ic";
    wrap.appendChild(b);
    const I = await icShow(b, FOOT_SEQ[i], "#F24219");
    if (I) { I.st.d = 1; icMask(I, true); }
    return { b, I };
  };
  let cur = await mk(0), idx = 0;
  host._svg = wrap; host._g = cur.I && cur.I.g;
  boil(host, true);
  if (REDUCED) return;
  FOOT_SEQ.forEach(icLoad);                                             // warm the cache
  const look = (el, v) => {
    el.style.opacity = v <= 0.001 ? "0" : Math.pow(v, 0.4).toFixed(3);
    el.style.filter = v >= 0.999 ? "" : `blur(${Math.min(14, 4 / Math.max(v, 0.01) - 4).toFixed(1)}px)`;
    el.style.transform = `scale(${(0.8 + 0.2 * v).toFixed(3)})`;
  };
  const morph = (a, b) => {
    const m = { v: 0 };
    look(b.b, 0);
    wrap.style.filter = "url(#one-morph)";
    return gsap.to(m, { v: 1, duration: 0.55, ease: stepsFor(0.55), onUpdate: () => { look(a.b, 1 - m.v); look(b.b, m.v); }, onComplete: () => { wrap.style.filter = ""; } });
  };
  const R = { gen: 0 };
  const run = async (g) => {
    while (R.running) { await icWait(0.2); if (g !== R.gen) return; }   // let a run that's mid-morph finish first
    R.running = true;
    while (g === R.gen) {
      await tlDone(icAct(cur.I));
      await icWait(0.3);
      if (g !== R.gen) return;
      const ni = (idx + 1) % FOOT_SEQ.length, nx = await mk(ni);
      await tlDone(morph(cur, nx));
      cur.b.remove();
      cur = nx; idx = ni;
      host._g = cur.I && cur.I.g;
      await icWait(0.15);
    }
    R.running = false;
  };
  ScrollTrigger.create({ trigger: f, start: "top 85%", end: "bottom top", onToggle: (st) => { R.gen++; if (st.isActive) run(R.gen); } });
}

// ---------------------------------------------------------------------------
// 08 · WHY ON-Q — "One partner instead of five hires" (Figma 458:9169 → 458:9288 → 458:9262), moved
// like the user's reference clip (drops that fuse with a liquid neck, then split and slide off).
// Pinned; one scroll story:
//   title    "One partner instead of five hires" melts in alone, one line, in the middle
//   bud      a grey bar swells behind it; the five hires bud off it as drops — 3 up, 2 down — each
//            pulls a liquid neck that snaps, then stretches into its pill (Figma 458:9169 layout)
//   hit      one punch from the centre (a timed burst, not a scrub): orange blasts out of the title,
//            and the necks / connectors fuse the pills into one body the moment the wave passes them;
//            each pill pulses as the front runs through it; the labels turn ink exactly under the orange
//   swell    the body grows past the screen → all orange → ONE TEAM melts in (458:9262)
//   split    the orange becomes two drops that pull apart (neck stretches, snaps) and slide off
//            the sides, revealing Services, which waits pinned underneath
// Shapes are signed-distance rounded boxes in one fragment shader (smooth-min = the necks).
// ---------------------------------------------------------------------------
const ONE_VS = `#version 300 es
void main(){ vec2 p = vec2(float((gl_VertexID << 1) & 2), float(gl_VertexID & 2)); gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;
const ONE_FS = `#version 300 es
precision highp float;
uniform vec2 uRes; uniform float uDpr, uMode, uBarK, uWob, uTime;
uniform vec4 uB[6];          // 0 Marketing engineer · 1 Producer · 2 GTM engineer · 3 the bar · 4 Editor · 5 Social manager (centre x, y, half w, half h — css px)
uniform vec4 uK;             // necks: x = 0·2, y = 2·1, z = 4·5
uniform float uBud[6];       // budding: each pill still joined to the bar
uniform vec4 uBar0, uBar1;   // connectors: centre x, y0, y1, half width
uniform vec3 uO;             // orange: centre x, y, radius
uniform vec4 uX;             // split: left x, right x, radius, neck
uniform vec3 uBg, uGrey, uOr;
out vec4 o;
float smin(float a, float b, float k){ if (k <= 0.0) return min(a, b); float h = max(k - abs(a - b), 0.0) / k; return min(a, b) - h * h * k * 0.25; }
float sdRB(vec2 p, vec4 b){ if (b.z <= 0.0) return 1e5; float r = min(b.z, b.w); vec2 q = abs(p - b.xy) - b.zw + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
float sdBar(vec2 p, vec4 c){ return sdRB(p, vec4(c.x, (c.y + c.z) * 0.5, c.w, max(c.w, abs(c.z - c.y) * 0.5))); }
void main(){
  vec2 p = vec2(gl_FragCoord.x, uRes.y * uDpr - gl_FragCoord.y) / uDpr;
  if (uMode > 0.5) {
    float cy = uRes.y * 0.5;
    float e = smin(length(p - vec2(uX.x, cy)) - uX.z, length(p - vec2(uX.y, cy)) - uX.z, uX.w);
    float a = clamp(0.5 - e * uDpr, 0.0, 1.0);
    o = vec4(uOr * a, a); return;
  }
  float d[6]; float body = 1e5;
  for (int i = 0; i < 6; i++) { d[i] = sdRB(p, uB[i]); body = min(body, d[i]); }
  for (int i = 0; i < 6; i++) { if (i != 3 && uBud[i] > 0.0) body = min(body, smin(d[3], d[i], uBud[i])); }
  body = min(body, smin(d[0], d[2], uK.x));
  body = min(body, smin(d[2], d[1], uK.y));
  body = min(body, smin(d[4], d[5], uK.z));
  if (uBar0.w > 0.3) body = smin(body, sdBar(p, uBar0), min(uBarK, uBar0.w * 0.9));
  if (uBar1.w > 0.3) body = smin(body, sdBar(p, uBar1), min(uBarK, uBar1.w * 0.9));
  float aB = clamp(0.5 - body * uDpr, 0.0, 1.0);
  float aF = 0.0;
  if (uO.z > 0.0) {
    vec2 v = p - uO.xy;
    float th = atan(v.y, v.x);
    // a liquid front: three waves running round it at their own speeds (js oneWave() is the same)
    float wv = 0.55 * sin(3.0 * th + 1.4 * uTime) + 0.3 * sin(5.0 * th - 2.3 * uTime + 1.1) + 0.2 * sin(9.0 * th + 3.1 * uTime + 2.0);
    float R = uO.z + uWob * wv * min(1.0, uO.z / (uWob * 4.0 + 1.0));
    aF = clamp(0.5 + (R - length(v)) * uDpr, 0.0, 1.0);
  }
  o = vec4(mix(uBg, mix(uGrey, uOr, aF), aB), 1.0);
}`;
const ONE_IC = [["c", "a"], ["t", "p"], ["e", "x"]];     // team: alien + skull · Slack channel: phone + note · invoice: star + burst
const oneWave = (th, t) => 0.55 * Math.sin(3 * th + 1.4 * t) + 0.3 * Math.sin(5 * th - 2.3 * t + 1.1) + 0.2 * Math.sin(9 * th + 3.1 * t + 2.0);
function prepOne() {
  const sec = document.getElementById("one");
  if (!sec) return;
  const stage = sec.querySelector(".one__stage"), cv = sec.querySelector(".one__gl");
  const svc = document.getElementById("services");
  const lbs = [...sec.querySelectorAll(".one__lb")];
  const lbS = lbs.map((l) => +l.dataset.s);                                   // which pill each label rides
  const lbT = lbs.map((l) => l.querySelector(".one__t:not(.one__t--ink)")), lbK = lbs.map((l) => l.querySelector(".one__t--ink"));
  const h2 = sec.querySelector("h2.one__h"), hk = sec.querySelector(".one__hk"), team = sec.querySelector(".one__team");
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const seg = (v, a, b) => clamp((v - a) / (b - a));
  const lerp = (a, b, t) => a + (b - a) * t;
  const io = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);            // cubic in-out
  const oc = (t) => 1 - Math.pow(1 - t, 3);                                                   // cubic out
  const back = (t, c1 = 1.7) => { const c3 = c1 + 1, u = t - 1; return 1 + c3 * u * u * u + c1 * u * u; };

  // ---- titles: the house melt reveal ----
  const maskWrap = (lines) => lines.forEach((line) => { const m = document.createElement("span"); m.className = "line-mask"; m.style.display = "block"; line.parentNode.insertBefore(m, line); m.appendChild(line); });
  const h2Lines = [...h2.querySelectorAll(".one__line")];
  maskWrap(h2Lines); maskWrap([...hk.querySelectorAll(".one__line")]);
  const tg = titleGroup(h2Lines); titleSet(tg, false);
  const teamLines = [...team.querySelectorAll(".one__tl")];
  maskWrap(teamLines);
  const tt = titleGroup(teamLines); titleSet(tt, false);
  const tw = team.querySelector(".one__tw"), wds = [...team.querySelectorAll(".one__wd")];
  const morph = (m1, m2) => {
    // weight of each word: 0 team, 1 slack channel, 2 invoice
    const wt = [1 - m1, m1 * (1 - m2), m2];
    let mid = false;
    wds.forEach((w, i) => {
      const f = wt[i];
      if (f > 0.001 && f < 0.999) mid = true;
      const bl = f <= 0.001 ? 100 : Math.min(100, 8 / f - 8);
      w.style.opacity = f <= 0.001 ? "0" : Math.pow(f, 0.4).toFixed(3);
      w.style.filter = f >= 0.999 ? "" : `blur(${bl.toFixed(1)}px)`;
      w.style.transform = `translate(-50%, 0) scale(${(G.wfit[i] || 1).toFixed(4)})`;
    });
    tw.style.filter = mid ? "url(#one-morph)" : "";
  };
  replayable(sec, "top 40%", () => titleIn(tg, { dur: 1.15, stagger: 0.12 }), () => titleSet(tg, false));

  // ---- doodles beside ONE TEAM / SLACK CHANNEL / INVOICE: a pair per word, ink on the orange,
  // drawn on when the word settles, rubbed out while it morphs to the next ----
  const icLayer = document.createElement("div");
  icLayer.className = "one__ics"; icLayer.setAttribute("aria-hidden", "true");
  stage.appendChild(icLayer);
  const icSlots = [icSlot(icLayer), icSlot(icLayer)];
  const OI = { shown: -1, busy: false, Is: null, gen: 0 };
  const icPlaceOne = (w) => {
    const sr = stage.getBoundingClientRect(), a = teamLines[0].getBoundingClientRect(), b = wds[w].getBoundingClientRect();
    const s = Math.min(Math.max(0.105 * G.vw, 92 * G.k), 190 * G.k), m = G.m;
    const cx = (x) => Math.min(G.vw - m - s, Math.max(m, x)), cy = (y) => Math.min(G.vh - m - s, Math.max(m, y));
    // one beside "ONE" (up and to the left), one hanging off the word's lower right
    icPlace(icSlots[0], { x: cx(a.left - sr.left - s * 1.15), y: cy(a.top - sr.top + a.height * 0.5 - s * 0.62), w: s, h: s, r: -10 });
    icPlace(icSlots[1], { x: cx(b.right - sr.left - s * 0.3), y: cy(b.bottom - sr.top - s * 0.22), w: s, h: s, r: 9 });
  };
  // gone at once (no rub-out) — when the orange isn't there to draw on
  const icClear = () => {
    OI.gen++; OI.busy = false; OI.shown = -1;
    if (OI.Is) OI.Is.forEach((I) => I && gsap.killTweensOf(I.st));
    OI.Is = null;
    icSlots.forEach((b) => { boil(b, false); b.innerHTML = ""; });
  };
  const oneIcons = async (want) => {
    if (OI.busy || want === OI.shown) return;
    OI.busy = true;
    const g = ++OI.gen;
    if (OI.Is) {
      const tl = gsap.timeline();
      OI.Is.forEach((I, j) => I && tl.add(icErase(I, 0.5), j * 0.1));
      await tlDone(tl);
      if (g !== OI.gen) return;
      icSlots.forEach((b) => { boil(b, false); b.innerHTML = ""; });
      OI.Is = null;
    }
    OI.shown = -1;
    if (want >= 0) {
      const Is = await Promise.all(ONE_IC[want].map((k, j) => icShow(icSlots[j], k, "#0a0a09")));
      if (g !== OI.gen) { icSlots.forEach((b) => { b.innerHTML = ""; }); return; }
      icPlaceOne(want);
      icSlots.forEach((b) => boil(b, true));
      OI.Is = Is; OI.shown = want;
      const tl = gsap.timeline();
      Is.forEach((I, j) => { if (!I) return; tl.add(icDraw(I, 0.75), j * 0.2); tl.add(icAct(I, "#0a0a09"), 0.9 + j * 0.45); });
      await tlDone(tl);
      if (g !== OI.gen) return;
      // now and then they do it again while the word holds
      const again = () => {
        if (g !== OI.gen) return;
        Is.forEach((I, j) => I && gsap.delayedCall(j * 0.5, () => { if (g === OI.gen) icAct(I, "#0a0a09"); }));
        gsap.delayedCall(3 + Math.random() * 1.6, again);
      };
      gsap.delayedCall(2.2, again);
    }
    OI.busy = false;
  };

  // ---- WebGL ----
  const gl = cv.getContext("webgl2", { premultipliedAlpha: true, alpha: true, antialias: false });
  let prog = null;
  const U = {};
  if (gl) {
    const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.warn("[one] shader", gl.getShaderInfoLog(s)); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, ONE_VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, ONE_FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { console.warn("[one] link", gl.getProgramInfoLog(prog)); prog = null; }
    else {
      gl.useProgram(prog);
      ["uRes", "uDpr", "uMode", "uBarK", "uWob", "uTime", "uB", "uK", "uBud", "uBar0", "uBar1", "uO", "uX", "uBg", "uGrey", "uOr"].forEach((n) => { U[n] = gl.getUniformLocation(prog, n); });
      gl.uniform3f(U.uBg, 10 / 255, 10 / 255, 9 / 255);
      gl.uniform3f(U.uGrey, 47 / 255, 47 / 255, 46 / 255);
      gl.uniform3f(U.uOr, 242 / 255, 66 / 255, 25 / 255);
    }
  }
  if (!prog) sec.classList.add("no-gl");

  // ---- layout: Figma 458:9169 — a 1400 row inside 20px margins, three 280 rows, 10 gaps ----
  //   top:    Marketing engineer · GTM engineer · Producer (460 each)
  //   middle: the bar with the title (1400)
  //   bottom: Editor (460) · Social manager (930)
  const SLOT = [[0, 460, 0], [940, 460, 0], [470, 460, 0], [0, 1400, 1], [0, 460, 2], [470, 930, 2]];
  const ORDER = [0.16, 0.16, 0, 0, 0.2, 0.08];                                // bud delay: middle ones first
  const G = { vw: 0, vh: 0, m: 0, g: 0, W: 0, rh: 0, oy: 0, k: 1, ux: 1, lw: [], lh: [], fit: [] };
  const pill = (x, w, row) => ({ cx: G.m + (x + w / 2) * G.ux, cy: G.oy + row * (G.rh + G.g) + G.rh / 2, hw: w * G.ux / 2, hh: G.rh / 2 });
  const layout = () => {
    const vw = stage.clientWidth, vh = stage.clientHeight;
    G.vw = vw; G.vh = vh;
    G.k = (parseFloat(getComputedStyle(document.documentElement).fontSize) || 16) / 16;
    G.m = 20 * G.k; G.g = 10 * G.k;
    // rows keep the Figma proportion (280 of a 1400 row); the band sits in the middle of taller screens
    G.W = vw - 2 * G.m; G.rh = Math.min((vh - 2 * G.m - 2 * G.g) / 3, G.W * 0.2); G.ux = G.W / 1400;
    G.oy = Math.max(G.m, (vh - 3 * G.rh - 2 * G.g) / 2);
    G.SY = Math.max(1.45, (vh / 2 + 40 * G.k) / (1.65 * G.rh + G.g));          // how far the swell must reach to cover the height
    const Lp = Math.max(200, opt("oneLen")) / 100 * vh;
    sec.style.height = `${Math.round(vh + Lp)}px`;
    G.Dx = Math.round(opt("oneExit") * Lp);
    window.__onqSvcPre = G.Dx;
    if (svc) svc.style.marginTop = `${-(vh + G.Dx)}px`;
    lbs.forEach((l, i) => {
      l.style.transform = ""; G.lw[i] = l.offsetWidth; G.lh[i] = l.offsetHeight;
      const t = pill(...SLOT[lbS[i]]);
      G.fit[i] = Math.min(1, (2 * t.hw - 0.3 * G.rh) / Math.max(1, G.lw[i]));
    });
    h2.style.transform = hk.style.transform = "";
    G.tw = hk.offsetWidth; G.th = hk.offsetHeight;
    G.wfit = [...team.querySelectorAll(".one__wd")].map((w) => Math.min(1, 0.9 * vw / Math.max(1, w.scrollWidth)));
    G.tmw = team.offsetWidth; G.tmh = team.offsetHeight;
    if (gl && prog) {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
      gl.viewport(0, 0, cv.width, cv.height);
      gl.uniform2f(U.uRes, vw, vh); gl.uniform1f(U.uDpr, cv.width / vw);
    }
  };
  const S = { team: false, hit: 0, hitOn: false, tw: null };
  const SN = { last: 0, busy: false, down: false };
  const markSN = () => { if (!SN.busy) SN.last = performance.now(); };
  window.addEventListener("wheel", markSN, { passive: true });
  window.addEventListener("touchmove", markSN, { passive: true });
  window.addEventListener("keydown", markSN);
  window.addEventListener("scroll", markSN, { passive: true });
  window.addEventListener("pointerdown", () => { SN.down = true; });
  window.addEventListener("pointerup", () => { SN.down = false; SN.last = performance.now(); });

  // the hit is a timed burst, not a scrub: it fires once the scroll gets there and runs back if you return
  const hitTo = (on) => {
    if (on === S.hitOn) return;
    S.hitOn = on;
    S.tw && S.tw.kill();
    S.tw = on ? gsap.to(S, { hit: 1, duration: 1.9, ease: "none" })
              : gsap.to(S, { hit: 0, duration: 0.8, ease: "power2.inOut" });
  };

  const frame = (e, p, time) => {
    const oneExit = opt("oneExit"), neck = opt("oneNeck") * G.ux;
    const pv = p * opt("oneLen");                                             // in vh of pinned scroll
    const b = seg(pv, 15, 190), z = seg(p, 1 - oneExit, 1);
    if (pv >= 212) hitTo(true); else if (pv < 195) hitTo(false);
    const h = S.hit, x = seg(h, 0.06, 1);                                     // the swell rides the same hit as the orange
    const C0 = { x: G.vw / 2, y: G.vh / 2 };
    const T = SLOT.map((sl) => pill(...sl));
    // ---- bud: the bar swells behind the title, the drops pop out of it ----
    const bar = T[3], bb = seg(b, 0, 0.32);
    const P = T.map((t) => ({ ...t }));
    P[3].hw = bar.hw * back(bb, 0.9) * (bb > 0 ? 1 : 0); P[3].hh = bar.hh * oc(seg(b, 0, 0.24));
    const bud = [0, 0, 0, 0, 0, 0], grow = [1, 1, 1, 1, 1, 1], set = [0, 0, 0, 0, 0, 0];
    const r0 = 0.22 * G.rh;
    [0, 1, 2, 4, 5].forEach((i) => {
      const t = T[i], ri = seg(b, 0.2 + ORDER[i], 0.72 + ORDER[i]);
      const up = t.cy < bar.cy ? -1 : 1;
      // phase A (out): a round drop leaves the bar, overshoots its row by a quarter row — the neck stretches and snaps
      // phase B (settle): it drops back into its row and stretches into the pill
      const a = seg(ri, 0, 0.55), s2 = seg(ri, 0.55, 1);
      const over = 0.26 * G.rh * up;
      const cyA = lerp(bar.cy, t.cy + over, oc(a));
      const q = P[i];
      q.cy = lerp(cyA, t.cy, io(s2));
      const rr = lerp(r0, t.hh * 0.92, oc(a));
      q.hh = lerp(rr, t.hh, io(s2));
      q.hw = lerp(rr, t.hw, back(s2, 0.6));
      if (ri <= 0) { q.hw = q.hh = 0; }
      bud[i] = ri > 0 && a < 1 ? 0.62 * G.rh * (1 - seg(a, 0.55, 1)) : 0;
      grow[i] = ri;
      set[i] = seg(ri, 0.78, 1);                                              // landed: it grabs its neighbours
    });
    // ---- connect (still grey): as the drops land, necks pop between neighbours and the connectors drip ----
    const bx0 = G.m + 1176 * G.ux, bx1 = G.m + 210 * G.ux;
    const glue = 1 + 2.6 * io(seg(h, 0.04, 0.7));                              // during the hit the necks fatten — the body glues shut
    const kTop = (n) => neck * back(n, 2.2) * glue;
    const nAB = Math.min(set[0], set[2]), nBC = Math.min(set[2], set[1]), nEF = Math.min(set[4], set[5]);
    const bar0 = { cx: bx0, y0: P[1].cy, y1: P[3].cy, hw: 38 * G.ux * back(set[1], 2) * (1 + 0.8 * (glue - 1)) };
    const bar1 = { cx: bx1, y0: P[3].cy, y1: P[4].cy, hw: 38 * G.ux * back(set[4], 2) * (1 + 0.8 * (glue - 1)) };
    // ---- hit: orange bursts out of the centre over the connected body while it swells and glues into one ----
    const far = Math.hypot(G.vw / 2 + 40 * G.k, G.vh / 2 + 40 * G.k);
    const s = (1 - Math.pow(1 - seg(h, 0, 0.82), 2.4)) * far * 1.04;              // fills while it glues, not before
    // each pill pulses as the front runs through it
    if (h > 0 && h < 1) P.forEach((q) => {
      const dc = Math.hypot(q.cx - C0.x, q.cy - C0.y), w = Math.exp(-Math.pow((s - dc) / (0.18 * far), 2));
      q.hw += 9 * G.k * w; q.hh += 9 * G.k * w;
    });
    const K = { ab: kTop(nAB), bc: kTop(nBC), ef: kTop(nEF) };
    let R = s;
    // ---- swell (458:9262): the body grows past the screen ----
    const ex = io(x), sp = 1 + 0.45 * ex, sz = 1 + 0.9 * ex;
    const spy = 1 + (G.SY - 1) * ex, szy = 1 + (G.SY * 1.3 - 1) * ex;
    const mp = (pt) => ({ x: C0.x + (pt.x - C0.x) * sp, y: C0.y + (pt.y - C0.y) * spy });
    if (ex > 0) {
      P.forEach((q) => { const a = mp({ x: q.cx, y: q.cy }); q.cx = a.x; q.cy = a.y; q.hw = q.hw * sz + 40 * G.k * ex; q.hh = q.hh * szy + 40 * G.k * ex; });
      [bar0, bar1].forEach((bq) => { const a = mp({ x: bq.cx, y: bq.y0 }), d2 = mp({ x: bq.cx, y: bq.y1 }); bq.cx = a.x; bq.y0 = a.y; bq.y1 = d2.y; bq.hw *= sz; });
      R = R * sz + 2400 * G.k * ex;
    }
    // ---- split: two drops (left, right) that just cover the screen at z = 0; the gap between their
    // edges (g) opens the top and bottom first, a fat neck holds them (smooth union, k) until g = k/4 —
    // it snaps — then they shrink and slide off the sides ----
    const a0 = 0.45 * G.vw, rr0 = Math.hypot(a0, G.vh / 2) + 14 * G.k, rr1 = 0.55 * G.vh, kx = 0.4 * G.vh;
    const g0 = a0 - rr0, gs = kx / 4, gEnd = G.vw / 2 + 60 * G.k;
    const xr = lerp(rr0, rr1, 1 - (1 - z) * (1 - z));
    const gz = z < 0.5 ? lerp(g0, gs, z / 0.5) : gs + Math.pow((z - 0.5) / 0.5, 1.5) * (gEnd - gs);
    const xa = xr + gz;
    const X = { l: G.vw / 2 - xa, r: G.vw / 2 + xa, rad: xr, k: kx };
    // the front of the orange is liquid: its wobble grows with it (and calms once it has flooded)
    const wob = Math.min(46 * G.k, 0.11 * s + 6 * G.k) * (1 - seg(h, 0.75, 1));
    return { P, bar0, bar1, K, bud, grow, R, C0, b, x, ex, sp, z, X, p, pv, h, wob, mode: z > 0 ? 1 : 0, time };
  };

  const draw = (F) => {
    if (!gl || !prog) return;
    gl.useProgram(prog);
    gl.uniform1f(U.uMode, F.mode);
    gl.uniform1f(U.uTime, F.time);
    gl.uniform1f(U.uWob, F.wob);
    gl.uniform1f(U.uBarK, 16 * G.ux);
    const bf = new Float32Array(24);
    F.P.forEach((q, i) => { bf[i * 4] = q.cx; bf[i * 4 + 1] = q.cy; bf[i * 4 + 2] = q.hw; bf[i * 4 + 3] = q.hh; });
    gl.uniform4fv(U.uB, bf);
    gl.uniform1fv(U.uBud, new Float32Array(F.bud));
    gl.uniform4f(U.uK, F.K.ab, F.K.bc, F.K.ef, 0);
    gl.uniform4f(U.uBar0, F.bar0.cx, F.bar0.y0, F.bar0.y1, F.bar0.hw);
    gl.uniform4f(U.uBar1, F.bar1.cx, F.bar1.y0, F.bar1.y1, F.bar1.hw);
    gl.uniform3f(U.uO, F.C0.x, F.C0.y, F.R);
    gl.uniform4f(U.uX, F.X.l, F.X.r, F.X.rad, F.X.k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  // the ink copy shows inside the orange disc, the cream copy outside it (both in the element's own box)
  // …through the same liquid front as the shader draws (local px: the element's own scale divides out)
  let inkT = 0, inkWob = 0;
  const ink = (elK, elC, lx, ly, r, sc = 1) => {
    if (r <= 0) { elK.style.clipPath = "circle(0px at 0 0)"; elC.style.clipPath = ""; return; }
    if (r > 6000) { elK.style.clipPath = "none"; elC.style.clipPath = "circle(0px at 0 0)"; return; }
    const amp = (inkWob * Math.min(1, (r * sc) / (inkWob * 4 + 1))) / sc;
    let d = "";
    for (let i = 0; i < 72; i++) {
      const th = (i / 72) * Math.PI * 2, rr = r + amp * oneWave(th, inkT);
      d += `${i ? "L" : "M"}${(lx + rr * Math.cos(th)).toFixed(1)} ${(ly + rr * Math.sin(th)).toFixed(1)}`;
    }
    d += "Z";
    elK.style.clipPath = `path("${d}")`;
    elC.style.clipPath = `path(evenodd, "M-20000 -20000H20000V20000H-20000Z${d}")`;
  };
  const text = (F) => {
    inkT = F.time; inkWob = F.wob;
    const fade = 1 - seg(F.x, 0, 0.45);
    lbs.forEach((l, i) => {
      const si = lbS[i], q = F.P[si], g = F.grow[si];
      const lw = G.lw[i], lh = G.lh[i];
      const sc = Math.max(0.05, G.fit[i] * lerp(0.55, 1, oc(seg(g, 0.5, 1))) * F.sp);
      const tx = q.cx - (lw * sc) / 2, ty = q.cy - (lh * sc) / 2;
      l.style.transform = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${sc.toFixed(4)})`;
      const op = seg(g, 0.5, 0.85) * fade;
      l.style.opacity = op.toFixed(3);
      l.style.visibility = op <= 0.001 ? "hidden" : "visible";
      ink(lbK[i], lbT[i], (F.C0.x - tx) / sc, (F.C0.y - ty) / sc, F.R / sc, sc);
    });
    const tsc = F.sp, tx = G.vw / 2 - (G.tw * tsc) / 2, ty = G.vh / 2 - (G.th * tsc) / 2;
    const ttr = `translate3d(${tx.toFixed(1)}px, ${ty.toFixed(1)}px, 0) scale(${tsc.toFixed(4)})`;
    h2.style.transform = hk.style.transform = ttr;
    const top = 1 - seg(F.x, 0.05, 0.5);
    h2.style.opacity = hk.style.opacity = top.toFixed(3);
    ink(hk, h2, (F.C0.x - tx) / tsc, (F.C0.y - ty) / tsc, F.R / tsc, tsc);
    // ONE TEAM
    team.style.transform = `translate3d(${(G.vw / 2 - G.tmw / 2).toFixed(1)}px, ${(G.vh / 2 - G.tmh / 2).toFixed(1)}px, 0)`;
    // the second word morphs (blur + alpha threshold): TEAM → SLACK CHANNEL → INVOICE; ONE stays
    morph(seg(F.pv, 370, 410), seg(F.pv, 530, 570));                         // TEAM ~155vh · SLACK CHANNEL ~120vh · INVOICE ~110vh
    const want = F.h > 0.86 && F.z < 0.16;                                     // melts out just before the drops open
    if (want !== S.team) { S.team = want; if (want) titleIn(tt, { dur: 1.1, stagger: 0.1 }); else if (F.z >= 0.16) titleOut(tt); else titleSet(tt, false); }
    // which word has settled (none while it morphs) → its doodles
    const m1 = seg(F.pv, 370, 410), m2 = seg(F.pv, 530, 570);
    if ((F.h < 0.86 || F.z >= 0.16) && (OI.Is || OI.busy)) icClear();      // no orange behind them: gone, not rubbed out
    oneIcons(!S.team ? -1 : m1 < 0.02 ? 0 : m1 > 0.98 && m2 < 0.02 ? 1 : m2 > 0.98 ? 2 : -1);
  };

  layout();
  let lt = 0;
  window.addEventListener("resize", () => { clearTimeout(lt); lt = setTimeout(() => { layout(); ScrollTrigger.refresh(); }, 120); });
  window.addEventListener("onq:param", (e) => { if (!e.detail || /^one/.test(e.detail) || e.detail === "*") { layout(); ScrollTrigger.refresh(); } });
  gsap.ticker.add((time) => {
    const r = sec.getBoundingClientRect(), vh = window.innerHeight;
    if (r.bottom < -20 || r.top > vh + 20) { if (OI.Is || OI.busy) icClear(); return; }
    const e = clamp(1 - r.top / vh), p = clamp(-r.top / Math.max(1, r.height - vh));
    const F = frame(e, p, time);
    draw(F);
    text(F);
    window.__onqOneF = F;                                                     // (read by the Figma export script)
    // a soft hold on each word: once the scroll rests between them, it glides to the nearest one
    const now = performance.now();
    if (opt("oneSnap") && F.pv > 225 && F.pv < 655 && now - SN.last > 220 && !SN.busy && !SN.down) {
      const holds = [290, 470, 615];
      const tgt = holds.reduce((a, c) => (Math.abs(c - F.pv) < Math.abs(a - F.pv) ? c : a), holds[0]);
      if (Math.abs(tgt - F.pv) > 3 && Math.abs(tgt - F.pv) < 95) {
        SN.busy = true;
        const y = window.scrollY + r.top + (tgt / 100) * vh, L2 = window.__onqLenis;
        const done = () => { SN.busy = false; SN.last = performance.now(); };
        if (L2) L2.scrollTo(y, { duration: 0.9, easing: (q) => 1 - Math.pow(1 - q, 3), onComplete: done });
        else { window.scrollTo({ top: y, behavior: "smooth" }); setTimeout(done, 800); }
        setTimeout(() => { SN.busy = false; }, 1400);
      }
    }
  });
  window.__onqOne = { layout, G, S };
}

// guide hairlines (style.css .guides = sides, .guides-mid = centre): the
// controls switch them all / sides / centre / off, and per section
function prepGuides() {
  const map = { hero: "guidesHero", proof: "guidesProof", film: "guidesFilm", gap: "guidesGap", loop: "guidesLoop", work: "guidesWork", one: "guidesOne", services: "guidesServices" };
  const secs = Object.keys(map).map((id) => document.getElementById(id)).filter(Boolean);
  const body = document.body;
  gsap.ticker.add(() => {
    const mid = window.innerHeight / 2;
    let on = true;
    for (const el of secs) { const r = el.getBoundingClientRect(); if (r.top <= mid && r.bottom > mid) { on = opt(map[el.id]) !== false; break; } }
    const m = opt("guides");
    body.classList.toggle("g-no-sides", !(on && (m === "all" || m === "sides")));
    body.classList.toggle("g-no-mid", !(on && (m === "all" || m === "centre")));
  });
}

// inner pages: any [data-title] gets the house liquid reveal on its lines; marked doodles twitch
function prepPage() {
  document.querySelectorAll("[data-title]").forEach((title) => {
    const lines = [...title.querySelectorAll(":scope > .hiw-line")];
    if (!lines.length) return;
    lines.forEach((line) => {
      const mask = document.createElement("span");
      mask.className = "line-mask";
      mask.style.display = "block";
      line.parentNode.insertBefore(mask, line);
      mask.appendChild(line);
    });
    const g = titleGroup(lines);
    titleSet(g, false);
    // once only: a title inside a pinned section would otherwise be reset while still on screen
    ScrollTrigger.create({ trigger: title, start: "top 85%", once: true, onEnter: () => titleIn(g) });
  });
  document.querySelectorAll('[data-boil="always"]').forEach((el) => boil(el, true));
}

// ---------------------------------------------------------------------------
async function init() {
  hero && hero.classList.remove("is-in");
  try {
    await Promise.all([
      document.fonts.load('800 5rem "Thunder"'),
      document.fonts.load('500 1rem "Switzer"'),
      document.fonts.load('400 1rem "JetBrains Mono"'),
    ]);
  } catch (_) {}
  await inlineSvgs();
  buildDry();
  applyIconWarp();
  // a section that is missing or renamed in Webflow must not take the others down
  [prepHero, prepStatement, prepStats, prepScribbles, buildLogos, prepLogosEntry, prepFilm, prepBlinks, prepGap, prepLoop, prepWork, prepOne, prepServices, prepGuarantee, prepFooter, prepPage, prepGuides, prepNav, prepCursor, prepDoodles, buildCarPath].forEach((fn) => { try { fn(); } catch (e) { console.debug("ON-Q " + fn.name + " skipped:", e.message); } });
  window.addEventListener("resize", () => { clearTimeout(buildCarPath._t); buildCarPath._t = setTimeout(buildCarPath, 200); });
  const setLine = () => document.documentElement.style.setProperty("--car-line", `${opt("carLine")}px`);
  setLine(); window.addEventListener("onq:carline", setLine); window.addEventListener("onq:param", setLine);
  ScrollTrigger.refresh();

  // controls panel → live updates
  window.addEventListener("onq:param", (e) => {
    const k = e.detail || "*";
    if (k === "*" || k === "titleReveal") TG.forEach((g) => titleSet(g, g.shown));
    if (k === "*" || k === "stSize") { applyStSize(); ScrollTrigger.refresh(); }
    if (k === "stScroll") ScrollTrigger.refresh();
    if (k === "*" || String(k).startsWith("dry")) applyDry();
    if (k === "*" || k === "iconWarp") applyIconWarp();
  });
  window.addEventListener("onq:replay-titles", () => {
    TG.forEach((g) => {
      const r = g.lines[0].wrap.getBoundingClientRect();
      if (!g.shown || r.bottom < 0 || r.top > window.innerHeight) return;
      titleSet(g, false);
      titleIn(g);
    });
  });
  window.addEventListener("onq:test-markers", () => {
    document.querySelectorAll("[data-scribble]").forEach((el, i) => gsap.delayedCall(i * 0.12, () => el.dispatchEvent(new Event("mouseenter"))));
    if (FILM.sweep) { FILM.swept = false; FILM.sweep(); }
  });
  window.addEventListener("onq:intro", () => heroOut(true));
  window.addEventListener("onq:ready", () => { ScrollTrigger.refresh(); heroIn(); });
  window.addEventListener("onq:transition", (e) => (e.detail.target ? heroOut() : heroIn()));
  // the scene may already be past the preloader when we get here
  if (document.body.classList.contains("is-ready") && window.scrollY < window.innerHeight * 0.5) heroIn();
}
init();
