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
  if (heroShown) return;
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
async function init() {
  try {
    await Promise.all([
      document.fonts.load('800 5rem "Thunder"'),
      document.fonts.load('500 1rem "Switzer"'),
      document.fonts.load('400 1rem "JetBrains Mono"'),
    ]);
  } catch (_) {}
  await inlineSvgs();
  applyIconWarp();
  prepHero();
  window.addEventListener("onq:intro", () => heroOut(true));
  window.addEventListener("onq:ready", heroIn);
  window.addEventListener("onq:transition", (e) => (e.detail.target ? heroOut() : heroIn()));
  if (document.body.classList.contains("is-ready") && window.scrollY < window.innerHeight * 0.5) heroIn();
}
await init();
