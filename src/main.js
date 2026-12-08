/* ON-Q — "Orbit arc → Film spiral" transition
 * three.js (WebGL) + GSAP + Lenis + lil-gui (press H for controls)
 *
 * World units = Figma px (1440 × 900 frame).
 * The film is an endless strip: card slots j ∈ ℤ, photos and labels repeat.
 * Every card sits on one continuous family of curves, anchored at the FOCUS point
 * (the card at strip position c = 0):
 *   k = 0  → flat wheel facing the camera (Step 1, orbit arc) — focus = 12 o'clock
 *   k = 1  → vertical helix (Step 2, film spiral)            — focus = front-centre
 * The focus card therefore glides straight from the top of the arc to the front of
 * the spiral, and its neighbours follow it in a wave (no jumps, no extra tilt).
 */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";
import * as RB from "./ribbon.js";

const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// ---------- fixed design constants (Figma node 202:7554) ----------
const LABELS = 37;         // frames 01A … 37A, then they repeat
const REF_LABEL = 18;      // slot 0 shows "19A"
const CW = 170;            // card width
const CH = 214;            // card height (film incl. perforations)
const LH = 34;             // label strip above the card
const RA = 1156;           // wheel radius at card centres (orbit arc)
const WHEEL_BELOW = 842;   // wheel centre sits 842px below the frame bottom
const RING_OUT = 1308;     // dashed guide rings
const RING_IN = 988;
const SPACING_A = 184;     // px between card centres on the arc
const SPACING_H = 204;     // … once coiled
const W = 36;              // cards rendered each side of the focus (pool = 2W+1)
const WAVE_SPAN = 12;      // cards over which the transition wave spreads
const FOV = 24;

// ---------- tweakable parameters (lil-gui) ----------
const DEFAULTS = {
  // ↓ values tuned by the designer in the controls panel (2026-11-20)
  // motion
  spinOrbit: 0.12,     // cards / s while on the arc
  spinSpiral: 0.3,     // cards / s while coiled
  scrollBoost: 1,      // extra cards per 600px of scroll
  maxBoost: 7.5,       // cap on scroll-driven speed (cards / s)
  // transition
  mode: "auto",        // auto = once started it always finishes · scrub = follows scroll
  transLen: 115,       // auto: how long the spiral holds (vh) · scrub: transition length
  smoothing: 4,        // how quickly the morph catches up with scroll (scrub)
  duration: 2.6,       // seconds (auto mode)
  wave: 0.12,          // lag between neighbours — small, so the strip morphs as one piece
  // spiral shape / camera
  zoomOrbit: 1.29,     // bigger orbit (Figma 295:9242)
  orbitLift: 60,       // raise the orbit arc (px @ zoom 1)
  mirror: false,       // film runs right → left and the coil winds down to the left (the tail drops straight out of it)
  zoomSpiral: 0.91,
  exitZoom: 2.28,       // zoom-IN into the spiral after it has formed
  exitLen: 55,        // scroll length of the zoom-in + fade (vh)
  imgParallax: 0.43,   // photo parallax inside the film window
  dotSpeed: 1,         // dashed orbit contour speed (× film speed, opposite way)
  maxScroll: 1400,     // scroll speed limit (px/s)
  // background grain
  grain: 0.12,         // opacity (neutral light + dark specks — keeps the base colour)
  grainSize: 152,      // px tile
  grainFps: 8,         // 0 = static
  grainBlend: "normal",
  // background marker (follows the cursor behind the cards)
  marker: true,
  markerColor: "#2e2e2e",
  markerColorLight: "#b8b3a9",  // on light sections: the border / bar tone
  markerNib: 34,       // nib length (px) — flat pen
  markerAngle: 22,      // nib angle (°)
  markerLife: 0.65,     // seconds before a point disappears
  markerLen: 57,       // max points in the trail
  markerStep: 21,      // px between points (bigger = sharper corners)
  markerOpacity: 0.67,
  markerEase: 11.5,       // how fast the pen catches the cursor (lower = more lag)
  // variant
  variant: "helix",    // helix = V1 3D spiral · vortex = V2 spiral into the void
  vRadius: 246,        // V2: radius of the front ring
  vTurn: 0.39,          // V2: each turn is this × the previous one
  vDepth: 38,          // V2: recede into depth per radian
  vCenterY: -89,       // V2: centre of the vortex
  vZoom: 0.77,            // V2: camera zoom on the vortex
  vOuter: 1.3,        // V2: outer cards fade beyond this × front size
  radius: 520,
  pitch: 415,          // px per turn
  tilt: 90,            // wheel tips back by this many degrees
  focusY: -28,          // vertical position of the front card in the spiral
  backDim: 0.86,
  // fx
  curl: 1.69,          // plastic bend while morphing
  scrollBend: 0.32,    // plastic bend from scroll speed
  lift: 83,            // pop toward camera mid-morph
  parallax: 1.01,
  labelsSpiral: false,
  // ↓ typography + markers (js/sections.js reads these live through window.__onqP)
  replay: true,       // replay reveals when a block leaves the screen and comes back (testing)
  titleReveal: "melt", // melt = the statement's liquid (letters condense + melt at a running front) · liquid = gooey line sweep · mask = classic slide
  meltSpeed: 26,       // melt: letters per second
  meltAmt: 1.5,        // melt: strength × the statement's melt
  meltGrow: 7,         // melt: how much each letter "grows" out of nothing (blur while forming, px @1440)
  meltSpread: 3,       // melt: letters on each side of the front that melt with it
  titleDir: "down",    // line order + flow direction: down = top line first, flowing top → bottom
  liqDur: 1.4,        // s per line
  liqStagger: 0.25,    // s between lines
  liqBlur: 4,          // how far the letters melt into each other at the start (px @1440)
  liqGoo: 30,          // stickiness: higher = sharper, gluier edges
  liqNoise: 22,        // liquid wobble / drips (px @1440)
  liqSoft: 40,         // softness of the flowing front (% of the line)
  stScroll: 200,       // statement: pinned scroll length while it fills (vh)
  stSize: 1.2,         // statement: size × the Figma H2
  stSmooth: 0.07,      // statement: how quickly the fill catches the scroll
  stFx: "liquid",      // statement letter fx at the fill front: liquid · stretch · both · none
  stBlur: 3.2,         // statement: melt of the word at the fill front (px @1440)
  stNoise: 11,         // statement: liquid wobble at the fill front (px @1440)
  dryOn: true,         // hover markers: dry, torn marker texture
  dryRough: 2.6,       // ragged edges (px)
  dryWobble: 0.045,    // edge wobble frequency
  dryGaps: 0.13,       // how much the dry nib skips (0 = solid ink)
  dryGrain: 0.89,       // size of the skips (higher = finer)
  dryStreak: 0.4,     // streakiness of the skips (1 = blotchy, low = long streaks)
  // hand-drawn icons (boil, blink, stepped reveals) — sections.js
  iconFps: 8,          // frame rate of the stop-motion twitch
  iconJitter: 0.6,       // how far each frame jumps (× default)
  iconWarp: 1.4,       // wobble of the drawn line (px)
  blinkEvery: 14,       // average seconds between blinks
  // hero shape (start pose before the spiral)
  heroShape: "arc",    // arc = orbit wheel · wrap = round a cylinder · curl = ribbon curling away
  shapeScale: 1.4,     // card size on wrap / curl
  shapeY: -110,        // vertical position of the front card (wrap / curl)
  wrapRadius: 650,     // wrap: cylinder radius
  wrapPitch: 460,      // wrap: rise per turn
  wrapTilt: 4,         // wrap: look down onto the cylinder (°)
  curlStart: 1,      // curl: cards right of the front card where the U-turn starts
  curlRadius: 280,     // curl: radius of the U-turn (px)
  curlHeading: 20,     // curl: the front run heads this far into depth (°)
  curlTilt: 6,         // curl: look down onto it (°)
  curlRise: 0.3,       // curl: the front run climbs (dy/ds)
  curlDrop: 0.12,      // curl: after the U-turn it drops away (dy/ds)
  curlY: -271,         // curl: vertical position of the front card
  // spiral → pipeline
  funnel: 0.2,         // the coil narrows by this share of its radius per turn, going down
  // card hover: perforations merge into long slots
  hoverOn: true,       // perforations merge into long slots under the pointer
  hoverDur: 0.35,      // s to merge / split
  mergeGoo: 4,         // how liquid the merge is (px of gooey neck)
  wrapWave: 0.03,      // wrap: lag along the strip while it winds (low = the whole cylinder tightens as one)
  morphSpin: 2.5,      // wrap / curl: cards run along the strip while it winds (cards)
  // 3rd transition: the spiral unwinds into a straight line and a frame is scanned into the card
  endMode: "scan",     // scan = unwind + scan into the card · fade = old zoom-in into darkness
  unwindLen: 65,      // scroll length of the unspool (vh) — as unhurried as orbit → spiral
  scanLen: 145,         // scroll length of the frame passing through the slit (vh)
  carLen: 240,         // scroll length of the three-card carousel (vh)
  feedCards: 3.8,      // frames fed down the centre while it unspools (+ rounding to a whole frame)
  lineWave: 0.6,       // unwinding runs out from the centre (0 = all at once)
  cardGap: 90,         // gap between frames on the strip (px @1440)
  stripLag: 1.2,       // frames trail one another on the strip (0 = rigid)
  carLine: 14,         // thickness of the marker line behind the cards (px)
  // brand film
  filmLens: 0.25,       // fisheye on the film while the mask is small (share of the picture)
  filmChroma: 0,        // chromatic aberration of that lens (colour split) — off since v83
  filmReveal: "line",   // line = a thin line opens from the centre to full screen · arch = the logo arch (v29–v82)
  filmLensHold: 0.07,  // the lens that stays on once the film is open (gentle barrel at the rim)
  filmParallax: 0.08,  // the shot drifts inside its frame while you scroll (× screen height)
  paintLead: 0.34,     // the cream paint runs this far ahead of the light section (× screen height)
  paintHot: true,      // an orange marker runs just ahead of the cream paint (the titles' hot-then-white reveal)
  paintTip: 0.05,      // how far the orange tip sticks out ahead (× screen height)
  paintLag: 0.3,       // how far behind (s) the cream follows the orange
  gapParallax: false,  // old footer-style parallax into the light section (off: the film is painted over instead)
  // lens (fisheye) over the whole WebGL scene
  lensOn: true,
  lensK: -0.16,         // barrel (+) / pincushion (−)
  lensK2: -0.04,        // extra bend at the edges
  lensBendX: 0.94,        // horizontal share of the bend
  lensBendY: 0,      // vertical share of the bend
  lensZoom: 0.92,      // zoom to fill the frame
  lensRound: 0.21,        // rounded frame: corner radius (share of the short side)
  lensSoft: 0.13,      // rounded frame: edge softness
  lensHeroOnly: true,  // ease the lens out as the spiral forms
  // ↓ v26: the film as ONE continuous ribbon (js/ribbon.js, from proto/ v3)
  engine: "ribbon",    // ribbon = one continuous strip · cards = 73 separate cards (v25)
  ribbonDir: "rtl",    // rtl = the film runs right → left everywhere · ltr = left → right
  pullAuto: true,      // once started, the last turn always finishes by itself (scroll locked meanwhile)
  pullDur: 2.6,        // s for the last turn (auto)
  riseLen: 85,        // scroll over which the endless coil rises until its end shows (vh)
  riseShare: 0.42,     // how much of the pull that scroll covers; the rest finishes by itself
  pullLen: 80,         // scroll the automatic last turn takes up (vh)
  cardsLen: 260,       // scroll for pulling cards 02 + 03 in and pinning them (vh)
  cardsHold: 60,       // the three cards hold before they scroll away (vh)
  depart: 2,         // the strip leaves the coil this many turns below the front frame (deep = endless-looking coil)
  ramp: 2.2,           // frames over which it eases out of the coil into the straight run
  endBack: 0.3,        // in the spiral the film ends this many turns before the front point (0.5 = at the back)
  rowLead: 0.4,        // frames between the departure curve and card 03
  gapGrow: 0.85,       // share of the pull by which the gaps have opened
  trackEnd: 0.85,      // share of the pull by which the film's end is drawn to the centre
  ribbonZoomEnd: 1,  // share of the pull by which the camera reaches card size
  ribbonAlignEnd: 1, // share of the pull by which the run is level + facing you
  spiralTop: 1.45,        // turns shown above the front frame (4 = all of them: endless)
  spiralCentre: true, // false = the front frame sits centred and the coil runs off both edges (a pipeline)
  spiralRun: 8,        // on scroll the frames run on along the coil (frames over the spiral hold) — it winds more
  flushOn: false,      // v28 "flush" (the rest of the coil swirls off into the dark) — off: the v27 take read more seamless
  flushStart: 0.12,    // share of the pull when the rest of the coil starts to swirl off
  flushSpin: 2.4,      // how far it swirls round its axis (rad)
  flushSpread: 0.9,    // its turns spread apart
  flushWiden: 0.35,    // and open out
  flushDepth: 1400,    // how far back it sinks (px), centred behind the card
  flushFade: 0.96,     // how far it fades into the dark
  flushBlend: 3,       // frames over which the swirl takes hold past the departure point
  wallScale: 0.9,      // wall: the cards settle at this size once card 01 has turned over
  wallRise: 0.35,      // wall: 02 / 03 rise into place from this far below (× vh)
  wallTilt: 3,         // wall: 02 / 03 rest at this angle (°)
  wallTiltIn: 7,       // wall: extra angle while they rise (°)
  showLine: true,      // the orange marker line from card to card
  showStLine: false,   // its continuation round the statement — off for now
  lineW: 17,           // its thickness (px @ 1440) — halved 2026-11-30
  loopLineW: 34,       // the reel line in The Loop keeps the old thickness
  reelGrain: 0.45,     // the reel's own grain (on top of the page grain), 0 = off
  reelSheen: 0.3,      // a faint brushed-metal sheen on the reel, 0 = off
  loopExit: "film",    // The Loop → Works: "film" = the reel leaves trailing a black marker film · "marker" = old paint-over
  loopTickOn: "#6f6b64", // Loop reel rulers: colour once filled by the steps
  loopTickPulse: 14,   // how much taller the tick at the fill front stands (px @1440)
  loopSpokeW: 12,      // the cream bars between the reel holes (px @ 1440) — was 40
  wallStep: 0.91,      // wall: card 02 / 03 sit this far below the previous one (× screen height)
  wallX: 0.19,         // wall: 02 left / 03 right of the centre (× screen width)
  wallSlide: 0.1,      // wall: they slide in this far from their side (× screen width)
  wallPar1: -0.11,      // wall: own scroll speed of each card (parallax, + faster / − slower)
  wallPar2: -0.31,
  wallPar3: -0.09,
  wallAfter: 0.5,      // wall: room under card 03 before the statement (× screen height)
  loop: 1,             // the line's loop between the cards (0 = straight-ish)
  hideNext: 0.25,      // the next card waits this share of a card beyond the screen edge
  flipStart: 0.6,      // share of the pull when card 01 starts its 180° turn
  flipEnd: 0.97,
  flipDir: 1,          // 1 / −1: which way the cards turn over
  flipPop: 60,         // the turning card lifts toward you (px)
  finalW: 330,         // card width in the final three-card layout (px @ 1440)
  finalGap: 110,       // gap between the three cards (px @ 1440)
  pinAt: "corner",     // star pin: corner = top-left · top = top centre
  pinSize: 0.15,       // star size (share of the card width)
  lineSag: 0.22,       // how much the line hangs between the pins (− = arches up)
  ribbonSpine: false,  // debug: draw the spine
  workAuto: 3.5,       // Works slider: autoplay step (s), 0 = off — the playhead runs through it
  // Services: the cards wind past on a cylinder while the section is pinned
  svcStep: 60,         // scroll per card (× screen height %)
  svcLead: 0.9,        // the strip starts this many cards early (the first one rides up into place)
  svcCurve: 0.62,      // cylinder radius (× column height) — smaller = stronger curl
  svcDim: 0.7,         // cards darken as they curl away (0 = off)
  svcSnap: true,       // the nearest case glides to the middle when the scroll rests
  // One partner instead of five hires: pills fuse into one body, turn orange, swell, split off the sides
  oneLen: 820,         // pinned scroll length (% vh)
  oneNeck: 40,         // liquid neck between neighbours (px @ 1440 — 40 ≈ the Figma 76px connector)
  oneSnap: true,       // the words (TEAM / SLACK CHANNEL / INVOICE) hold softly: a resting scroll glides to the nearest
  oneExit: 0.17,       // share of the scroll the final split takes (Services is revealed under it)
  workFilm: true,      // Works: each case is a frame of film (sprocket bands top + bottom)
  workSepiaOn: false, thumbSepia: true,   // Works slider: the cases that are not selected go sepia
  workSepia: 1,        // … how strongly (0–1)
  paintRows: 16,       // marker paint transitions: number of passes
  paintWMin: 34,       // … thinnest pass (px @ 900 high)
  paintWMax: 120,      // … heaviest pass
  paintWobble: 9,      // … how much each line wobbles (px)
  perfSize: 0.55,      // film sprocket holes: size (1 = the old chunky ones)
  guides: "all",       // guide hairlines: all · sides · centre · off
  guidesHero: true, guidesProof: true, guidesFilm: true, guidesGap: true, guidesLoop: true, guidesWork: true, guidesOne: true, guidesServices: true,
  orbitStyle: "ruler", // orbit contours: ruler (timeline ticks) · dashed (old)
};
const P = { ...DEFAULTS };
window.__onqP = P;

const PHOTOS = [
  "01-selfie", "02-waving", "03-camguy", "04-orange", "05-office",
  "06-cinema", "07-peace", "08-twoguys", "09-red", "10-clapper", "11-logo",
].map((n) => new URL(`../assets/img/${n}.jpg`, import.meta.url).href);

const mod = (a, n) => ((a % n) + n) % n;
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = (v) => Math.min(1, Math.max(0, v));
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);
const smoother = (t) => t * t * t * (t * (t * 6 - 15) + 10);
const sineInOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * t); // softest in-out
// slot 0 → 19A cinema; 16A camguy, 17A orange, 18A office, 20A peace … as in the design
const photoFor = (j) => mod(j + 5, PHOTOS.length);
const labelFor = (j) => `${mod(j + REF_LABEL, LABELS) + 1}A`;

// ---------- renderer / scene ----------
// ---------- background marker ----------
// A flat-nib pen: every point is offset by a fixed nib vector, so the ribbon is
// thick across the nib and thin along it, with sharp polygonal corners. It lives
// on a 2D canvas UNDER the transparent WebGL canvas, so cards always cover it.
const mCanvas = document.createElement("canvas");
mCanvas.className = "marker";
mCanvas.setAttribute("aria-hidden", "true");
document.body.insertBefore(mCanvas, document.getElementById("gl"));
const mctx = mCanvas.getContext("2d");
const mPts = [];
// light sections get their own marker layer (under their content), drawn in a
// tone from their palette — the main canvas sits under the opaque light sheets
const mZones = [...document.querySelectorAll("canvas.marker-zone")].map((c) => ({ c, ctx: c.getContext("2d"), host: c.parentElement, dark: !!c.closest('[data-theme="dark"]') }));
function sizeMarker() {
  const dpr = Math.min(window.devicePixelRatio, 2);
  for (const z of [{ c: mCanvas, ctx: mctx }, ...mZones]) {
    z.c.width = Math.round(window.innerWidth * dpr);
    z.c.height = Math.round(window.innerHeight * dpr);
    z.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
}
sizeMarker();
window.addEventListener("resize", sizeMarker);
// the pen doesn't sit ON the cursor: it chases it with a soft lag (like a
// floating cursor follower), and the trail is sampled from the pen, not the mouse
const mPen = { x: 0, y: 0, tx: 0, ty: 0, on: false };
window.addEventListener("pointermove", (e) => {
  if (e.pointerType === "touch") return;
  mPen.tx = e.clientX; mPen.ty = e.clientY;
  if (!mPen.on) { mPen.on = true; mPen.x = e.clientX; mPen.y = e.clientY; }
});
function followPen(now, dt) {
  if (!mPen.on || !P.marker) return;
  const k = 1 - Math.exp(-P.markerEase * dt);           // frame-rate independent ease
  mPen.x += (mPen.tx - mPen.x) * k;
  mPen.y += (mPen.ty - mPen.y) * k;
  const last = mPts[mPts.length - 1];
  if (!last || Math.hypot(mPen.x - last.x, mPen.y - last.y) >= P.markerStep) {
    mPts.push({ x: mPen.x, y: mPen.y, t: now });
    while (mPts.length > P.markerLen) mPts.shift();
  } else {
    last.hx = mPen.x; last.hy = mPen.y;                  // head glued to the pen between samples
  }
}
function drawMarker(now, dt = 1 / 60) {
  followPen(now, dt);
  mctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
  const life = P.markerLife * 1000;
  while (mPts.length && now - mPts[0].t > life) mPts.shift();
  if (!P.marker || mPts.length < 2) { traceZones(null); return; }
  const a = THREE.MathUtils.degToRad(P.markerAngle);
  const nx = Math.cos(a) * P.markerNib * 0.5, ny = -Math.sin(a) * P.markerNib * 0.5;
  const n = mPts.length;
  const w = (i) => {
    const age = clamp01((now - mPts[i].t) / life);
    const tail = Math.min(1, (i + 1) / 5);      // pointed tail
    return Math.pow(1 - age, 0.7) * tail;
  };
  const px = (i) => (i === n - 1 && mPts[i].hx != null ? mPts[i].hx : mPts[i].x);
  const py = (i) => (i === n - 1 && mPts[i].hy != null ? mPts[i].hy : mPts[i].y);
  const trace = (ctx, color) => {
    ctx.beginPath();
    for (let i = 0; i < n - 1; i++) {
      const wa = w(i), wb = w(i + 1);
      const ax = px(i), ay = py(i), bx = px(i + 1), by = py(i + 1);
      // keep every quad wound the same way so overlaps add up instead of cancelling
      const flip = (bx - ax) * ny - (by - ay) * nx < 0 ? -1 : 1;
      ctx.moveTo(ax + nx * wa * flip, ay + ny * wa * flip);
      ctx.lineTo(bx + nx * wb * flip, by + ny * wb * flip);
      ctx.lineTo(bx - nx * wb * flip, by - ny * wb * flip);
      ctx.lineTo(ax - nx * wa * flip, ay - ny * wa * flip);
      ctx.closePath();
    }
    ctx.globalAlpha = P.markerOpacity;
    ctx.fillStyle = color;
    ctx.fill("nonzero");
    ctx.globalAlpha = 1;
  };
  trace(mctx, P.markerColor);
  traceZones(trace);
}
// each light zone's canvas is kept pinned to the viewport inside its section
// (so viewport coordinates draw 1:1) and clipped by the section itself
function traceZones(trace) {
  for (const z of mZones) {
    const r = z.host.getBoundingClientRect();
    z.ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    if (r.bottom < 0 || r.top > window.innerHeight || !trace) continue;
    z.c.style.transform = `translate(${-r.left}px, ${-r.top}px)`;
    trace(z.ctx, z.dark ? P.markerColor : P.markerColorLight);
  }
}

const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, premultipliedAlpha: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setClearColor(0x000000, 0); // transparent — the page background shows through

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(FOV, 1, 10, 60000);
const world = { h: 900, d: 1400 };
const WHEEL_C = new THREE.Vector3();
const F_A = new THREE.Vector3(); // focus on the arc (12 o'clock)
const F_H = new THREE.Vector3(); // focus in the spiral (front-centre)
const F_AE = new THREE.Vector3(); // arc focus during the preloader (centre → arc)
// preloader state: s = strip offset (cards), flat = straight row, drop = centre → arc, mask = hide cards before the head
const intro = { s: 18, flat: 1, drop: 0, mask: 1, spin: 0, ui: 0 };
const HEAD = -10; // first card of the incoming row

// ---------- card canvas (film frame + photo + label) ----------
function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

const TS = 2; // texture scale
// film window (canvas px, from the top-left of the label strip)
const PM = 7, PERF_H = 7, PERF_MID = 10;
const WIN = { x: PM, y: LH + 2 * PM + PERF_H, w: CW - 2 * PM, h: CH - 2 * (2 * PM + PERF_H), r: 7 };
function drawCard(g, label) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.clearRect(0, 0, g.canvas.width, g.canvas.height);
  g.setTransform(TS, 0, 0, TS, 0, 0);

  // label: text in pure green, arrow in pure red → the shader colours them
  // (grey / orange) so the highlight can move without redrawing.
  g.font = '500 9.5px "JetBrains Mono", monospace';
  g.textBaseline = "middle";
  g.textAlign = "center";
  g.fillStyle = "#00ff00";
  g.fillText(label, CW / 2 + 5, LH / 2 - 3);
  const tw = g.measureText(label).width;
  g.textAlign = "right";
  g.fillStyle = "#ff0000";
  g.fillText("▸", CW / 2 + 5 - tw / 2 - 4, LH / 2 - 3);

  const y0 = LH;
  roundRect(g, 0, y0, CW, CH, 5);
  g.fillStyle = "#2b2b29";
  g.fill();
  g.strokeStyle = "rgba(255,255,255,0.07)";
  g.lineWidth = 1;
  g.stroke();

  // two long perforation slots per edge: from the photo's corner to the centre,
  // 10px gap in the middle; card edge → slot = slot → photo = side margin (M)
  // (holes are cut in the shader: 9 sprockets per edge that merge on hover)

  // the photo itself is a separate texture composed in the shader (parallax)
  roundRect(g, WIN.x, WIN.y, WIN.w, WIN.h, WIN.r);
  g.fillStyle = "#121211";
  g.fill();
}

// ---------- shaders ----------
const vert = /* glsl */ `
  uniform float uK;
  uniform float uVel;
  uniform float uTime;
  uniform float uCurl;
  uniform float uScrollBend;
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    vUv = uv;
    vec3 p = position;
    float fl = sin(3.14159265 * uK);                 // 0 at rest, 1 mid-morph
    float bow = 1.0 - pow(2.0 * uv.x - 1.0, 2.0);
    // stiff plastic film: one even, convex bend (no ripple), small amplitude
    float bend = fl * 22.0 * uCurl + min(abs(uVel), 1.0) * 18.0 * uScrollBend;
    p.z += bow * bend;
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uMap;
  uniform sampler2D uPhoto;
  uniform float uPhotoAspect;
  uniform vec2 uPar;
  uniform float uPZoom;
  uniform vec4 uWin;
  uniform vec2 uCardPx;
  uniform float uK;
  uniform float uVel;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uBackDim;
  uniform float uG;
  uniform float uAlpha;
  uniform float uEdge;
  uniform float uActive;
  uniform float uFadeOut;
  uniform float uLabelsSpiral;
  uniform float uLabelEdge;
  uniform vec2 uRes;
  uniform float uExitP;
  uniform float uRadial;
  uniform float uBottomPx;
  uniform float uMerge;
  uniform float uScanX;    // ≥ 0: drawing-buffer y of the slit — below it the frame is already the card (DOM)
  uniform float uVert;     // 0 spiral film (sprockets top/bottom) → 1 vertical film (sprockets on the sides)
  uniform vec4 uPerf;      // x: side margin, y: hole height, z: slot width, w: gap between slots
  uniform vec2 uPerf2;     // x: gooey merge radius
  varying vec2 vUv;
  varying float vDepth;
  void main() {
    if (uScanX >= 0.0 && gl_FragCoord.x > uScanX) discard;
    float fl = sin(3.14159265 * uK);
    vec4 c = texture2D(uMap, vUv);
    float a = c.a;
    if (a < 0.01) discard;
    vec3 col;

    if (vUv.y > uLabelEdge) {
      // label strip: green = number, red = ▸ arrow
      vec3 grey = vec3(0.36, 0.35, 0.33);
      vec3 orange = vec3(1.0, 0.294, 0.149);
      float isArrow = step(c.g + 0.02, c.r);
      col = mix(mix(grey, orange, uActive), orange, isArrow);
      a *= mix(1.0, uActive, isArrow);
      a *= mix(1.0, uLabelsSpiral, smoothstep(0.0, 0.35, uK));
      a *= 1.0 - uVert;                                  // no frame numbers on the vertical strip
    } else {
      // film frame: the canvas texture in the spiral; on the vertical strip the
      // body is plain (its window moves, so the texture's window mark must not show)
      col = mix(c.rgb, vec3(0.169, 0.169, 0.161), uVert);
      // perforations: 9 rectangular sprocket holes per edge (3 per slot);
      // under the pointer (uMerge → 1) each trio closes up into one long slot
      {
        vec2 qp = vec2(vUv.x * uCardPx.x, (1.0 - vUv.y) * uCardPx.y);
        float M = uPerf.x, ph = uPerf.y, pw = uPerf.z, mid = uPerf.w;
        float pk = uPerf2.y > 0.0 ? uPerf2.y : 1.0;         // hole size (controls): smaller, finer sprockets
        float g = 6.0 * (1.0 - uMerge);
        float kk = max(0.001, uPerf2.x * uMerge);          // smooth-union radius: the holes run into each other
        float hw = (pw - 2.0 * g) / 3.0;
        float rad = mix(1.2, ph * 0.5, uMerge) * pk;
        float y0 = ${LH.toFixed(1)};
        float rows[2];
        rows[0] = y0 + M + ph * 0.5;
        rows[1] = y0 + ${CH.toFixed(1)} - M - ph * 0.5;
        float sd = 1e5;
        for (int r = 0; r < 2; r++) {
          for (int k = 0; k < 3; k++) {
            float x0 = M + float(k) * (pw + mid);
            for (int i = 0; i < 3; i++) {
              vec2 ctr = vec2(x0 + float(i) * (hw + g) + hw * 0.5, rows[r]);
              vec2 hb = vec2(hw * 0.5 * mix(pk, 1.0, uMerge), ph * 0.5 * pk);
              vec2 dd = abs(qp - ctr) - (hb - rad);
              float di = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - rad;
              float hh = clamp(0.5 + 0.5 * (di - sd) / kk, 0.0, 1.0);
              sd = mix(di, sd, hh) - kk * hh * (1.0 - hh);
            }
          }
        }
        // vertical strip: the same sprockets run down the left and right edges
        float pwY = (${CH.toFixed(1)} - 2.0 * M - 2.0 * mid) / 3.0;
        float hwY = (pwY - 2.0 * g) / 3.0;
        float sdV = 1e5;
        for (int r = 0; r < 2; r++) {
          float cx = r == 0 ? M + ph * 0.5 : ${CW.toFixed(1)} - M - ph * 0.5;
          for (int k = 0; k < 3; k++) {
            float yk = y0 + M + float(k) * (pwY + mid);
            for (int i = 0; i < 3; i++) {
              vec2 ctr = vec2(cx, yk + float(i) * (hwY + g) + hwY * 0.5);
              vec2 dd = abs(qp - ctr) - (vec2(ph * 0.5 * pk, hwY * 0.5 * mix(pk, 1.0, uMerge)) - rad);
              sdV = min(sdV, length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - rad);
            }
          }
        }
        float hole = mix(1.0 - smoothstep(-0.5, 0.5, sd), 1.0 - smoothstep(-0.5, 0.5, sdV), uVert);
        col = mix(col, vec3(0.051, 0.051, 0.047), hole);
      }
      // photo window: rounded-rect mask, cover-fit, parallax inside the frame
      vec2 q = vec2(vUv.x * uCardPx.x, (1.0 - vUv.y) * uCardPx.y);
      // window: inset from top/bottom on the spiral, from the sides on the vertical strip
      vec4 win = mix(uWin, vec4(3.0 * uPerf.x, ${LH.toFixed(1)} + uPerf.x, ${CW.toFixed(1)} - 6.0 * uPerf.x, ${CH.toFixed(1)} - 2.0 * uPerf.x), uVert);
      vec2 hw = win.zw * 0.5;
      vec2 dd = abs(q - (win.xy + hw)) - (hw - 7.0);
      float sd = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - 7.0;
      float inWin = 1.0 - smoothstep(-0.6, 0.6, sd);
      if (inWin > 0.0) {
        vec2 t = (q - win.xy) / win.zw;
        t.y = 1.0 - t.y;
        float wa = win.z / win.w;
        vec2 sc = uPhotoAspect > wa ? vec2(wa / uPhotoAspect, 1.0) : vec2(1.0, uPhotoAspect / wa);
        sc /= uPZoom;
        vec2 puv = 0.5 + (t - 0.5) * sc + clamp(uPar, -1.0, 1.0) * 0.5 * (1.0 - sc);
        vec3 ph = texture2D(uPhoto, puv).rgb;
        ph *= 1.0 - 0.12 * smoothstep(0.5, 1.0, t.y) - 0.18 * smoothstep(0.5, 0.0, t.y);
        col = mix(col, ph, inWin);
      }
    }

    // depth / back-face / screen-edge fades go to TRANSPARENT (not black),
    // so they dissolve into whatever the page background is
    float fog = smoothstep(uFogNear, uFogFar, vDepth);
    a *= 1.0 - fog * uBackDim;
    if (!gl_FrontFacing) a *= 0.45;

    float sy = gl_FragCoord.y / uRes.y;
    float edge = smoothstep(0.0, 0.34, sy) * smoothstep(1.0, 0.84, sy);
    a *= mix(1.0, edge, uG);

    // The page's gradients live HERE, as transparency of the film, not as CSS
    // overlays — so the background, the guide lines and the marker underneath
    // stay continuous while the film dissolves into them.
    // 1) exit: a band of solid background rising from the bottom (V2: from the centre)
    float ex;
    if (uRadial > 0.5) {
      float d = length(gl_FragCoord.xy - 0.5 * uRes) / (0.5 * length(uRes));
      ex = 1.0 - smoothstep(uExitP, uExitP + 0.45, d);
    } else {
      ex = 1.0 - smoothstep(uExitP, uExitP + 0.5, sy);
    }
    a *= 1.0 - ex;
    // 2) Figma "fade bottom" (280px): keeps the copy at the bottom readable, on every dark step
    float bt = clamp(1.0 - gl_FragCoord.y / uBottomPx, 0.0, 1.0);
    a *= 1.0 - (0.85 * smoothstep(0.0, 0.62, bt) + 0.15 * smoothstep(0.62, 1.0, bt));

    float fa = a * uAlpha * uEdge * uFadeOut;
    if (fa < 0.01) discard; // invisible pixels must not write depth (it punches holes in cards behind)
    gl_FragColor = vec4(col, fa);
  }
`;

// ---------- card pool ----------
const shared = {
  uVel: { value: 0 },
  uScrollBend: { value: 0.6 },
  uTime: { value: 0 },
  uPerf: { value: new THREE.Vector4(PM, PERF_H, (CW - 2 * PM - 2 * PERF_MID) / 3, PERF_MID) },
  uPerf2: { value: new THREE.Vector2(4, 0) },
  uCurl: { value: 1 },
  uFogNear: { value: 1400 },
  uFogFar: { value: 2100 },
  uBackDim: { value: 0.8 },
  uG: { value: 0 },
  uAlpha: { value: 0 },
  uLabelsSpiral: { value: 1 },
  uRes: { value: new THREE.Vector2(1, 1) },
  uExitP: { value: -0.5 },
  uRadial: { value: 0 },
  uBottomPx: { value: 280 },
  uPZoom: { value: 1.15 },
  uWin: { value: new THREE.Vector4(WIN.x, WIN.y, WIN.w, WIN.h) },
  uCardPx: { value: new THREE.Vector2(CW, CH + LH) },
};

const geo = new THREE.PlaneGeometry(CW, CH + LH, 24, 8);
geo.translate(0, LH / 2, 0); // card centre at origin, label above

const pool = [];
let images = [];
let photoTex = [];

function makeCard() {
  const cv = document.createElement("canvas");
  cv.width = CW * TS;
  cv.height = (CH + LH) * TS;
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    transparent: true,
    side: THREE.DoubleSide,
    uniforms: {
      ...shared,
      uMap: { value: tex },
      uK: { value: 0 },
      uEdge: { value: 1 },
      uActive: { value: 0 },
      uFadeOut: { value: 1 },
      uPhoto: { value: null },
      uPhotoAspect: { value: 1 },
      uPar: { value: new THREE.Vector2() },
      uLabelEdge: { value: CH / (CH + LH) },
      uMerge: { value: 0 },
      uScanX: { value: -1 },
      uVert: { value: 0 },
    },
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false; // vertex bend goes beyond the bounding sphere → would pop at screen edges
  scene.add(mesh);
  return { mesh, mat, tex, g: cv.getContext("2d"), slot: null, merge: 0 };
}

function assign(card, j) {
  if (card.slot === j) return;
  card.slot = j;
  card.lyS = null;
  drawCard(card.g, labelFor(j));
  const pi = photoFor(j);
  card.mat.uniforms.uPhoto.value = photoTex[pi];
  card.mat.uniforms.uPhotoAspect.value = images[pi].width / images[pi].height;
  card.tex.needsUpdate = true;
}

// dashed orbit contours (Figma style) — drift AGAINST the film, faster with scroll
// They live in their own scene and are drawn straight onto the canvas BEFORE
// the film, bent by the same lens maths in the vertex shader — so they stay
// crisp 1px UI lines even when the lens resamples the rest of the scene.
const rings = [];
const ringScene = new THREE.Scene();
const ringU = {
  // colour in sRGB as-is (raw shader: no colour management)
  uColor: { value: new THREE.Vector3(0x3b / 255, 0x3a / 255, 0x36 / 255) }, uOpacity: { value: 0 }, uDash: { value: 4 }, uGap: { value: 6 },
  uLensOn: { value: 0 }, uK: { value: 0 }, uK2: { value: 0 }, uZoom: { value: 1 }, uAsp: { value: 1 },
  uBend: { value: new THREE.Vector2(1, 1) }, uRound: { value: 0 }, uSoft: { value: 0.1 }, uRes: shared.uRes,
};
const ringMat = new THREE.ShaderMaterial({
  uniforms: ringU, transparent: true, depthTest: false, depthWrite: false,
  vertexShader: `
    attribute float lineDistance;
    uniform float uLensOn, uK, uK2, uZoom, uAsp; uniform vec2 uBend;
    varying float vDist;
    void main() {
      vDist = lineDistance;
      vec4 c = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      if (uLensOn > 0.5) {
        // the lens maps screen p → scene p·f(|p|)/zoom; invert it (fixed point)
        vec2 ps = c.xy / c.w, p = ps * uZoom;
        for (int i = 0; i < 6; i++) {
          vec2 q = vec2(p.x * uAsp, p.y) / uAsp * uBend;
          float r2 = min(dot(q, q), 2.2);              // far off-screen points: hold the edge bend
          p = ps * uZoom / max(0.35, 1.0 + uK * r2 + uK2 * r2 * r2);
        }
        c.xy = p * c.w;
      }
      gl_Position = c;
    }`,
  fragmentShader: `
    uniform vec3 uColor; uniform float uOpacity, uDash, uGap, uAsp, uRound, uSoft; uniform vec2 uRes;
    varying float vDist;
    void main() {
      if (mod(vDist, uDash + uGap) > uDash) discard;
      float a = uOpacity;
      if (uRound > 0.0001) {                         // same rounded frame as the lens pass
        vec2 p = gl_FragCoord.xy / uRes * 2.0 - 1.0;
        vec2 dd = abs(vec2(p.x * uAsp, p.y)) - (vec2(uAsp, 1.0) - uRound);
        float d = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - uRound;
        a *= 1.0 - smoothstep(-uSoft, 0.0, d);
      }
      gl_FragColor = vec4(uColor, a);
    }`,
});
function buildRings() {
  // each contour exists twice: the old dashed line, and a timeline ruler — ticks
  // like an editor's time bar (one tall, three short, one tall …) standing on
  // the circle and pointing in toward the film. P.orbitStyle picks one.
  const STEP = 11, TALL = 15, SHORT = 6;
  for (const [R, dir] of [[RING_OUT, -1], [RING_IN, 1]]) {
    const grp = new THREE.Group();
    const pts = [];
    for (let a = 0; a < 1024; a++) {
      const t = (a / 1024) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.sin(t) * R, Math.cos(t) * R, 0));
    }
    const g = new THREE.BufferGeometry().setFromPoints(pts);
    const line = new THREE.LineLoop(g, ringMat);
    line.computeLineDistances();
    grp.add(line);
    const n = Math.round((2 * Math.PI * R) / STEP / 4) * 4;          // a whole number of bars round the loop
    const pos = new Float32Array(n * 6), dist = new Float32Array(n * 2);   // lineDistance 0 → never dashed
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2, sx = Math.sin(t), cy = Math.cos(t);
      const len = i % 4 === 0 ? TALL : SHORT;
      const r1 = R + dir * len;
      pos.set([sx * R, cy * R, 0, sx * r1, cy * r1, 0], i * 6);
    }
    const tg = new THREE.BufferGeometry();
    tg.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    tg.setAttribute("lineDistance", new THREE.BufferAttribute(dist, 1));
    grp.add(new THREE.LineSegments(tg, ringMat));
    ringScene.add(grp);
    rings.push(grp);
  }
}

// ---------- pose on the arc ↔ helix family (anchored at the focus) ----------
const _R = new THREE.Vector3(), _T = new THREE.Vector3(), _A = new THREE.Vector3(0, 0, 1);
const _C = new THREE.Vector3(), _U = new THREE.Vector3(), _N = new THREE.Vector3(), _Tv = new THREE.Vector3();
const _F = new THREE.Vector3();
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qx = new THREE.Quaternion();
const X = new THREE.Vector3(1, 0, 0);

function place(card, c, e) {
  // preloader: intro.flat = 1 → straight row (infinite radius), 0 → wheel
  const ra = RA / Math.max(1e-4, 1 - intro.flat);
  // Every part of the morph is timed to READ as simultaneous:
  // · curvature (1/r), not radius, is interpolated → the strip starts coiling at once
  //   (a linear radius keeps the arc almost flat until the very end)
  // · the coil separates (pitch) a touch early, the wheel tips back a touch late,
  //   so the arc doesn't first "lift" and only then start layering
  const r = 1 / lerp(1 / ra, 1 / P.radius, e);
  const p = (P.pitch / (Math.PI * 2)) * Math.pow(e, 0.7);
  const eTip = Math.pow(e, 1.1);
  const al = THREE.MathUtils.degToRad(P.tilt) * eTip;
  const be = (Math.PI / 2) * eTip;
  const s = c * lerp(SPACING_A, SPACING_H, e);
  // pipeline funnel: the coil narrows turn by turn as it runs down —
  // radius r·e^(−kφ), so cards stay edge to edge (arc length inverted exactly)
  const kf = P.funnel > 0 ? (-Math.log(1 - Math.min(0.9, P.funnel)) / (Math.PI * 2)) * eTip : 0;
  let phi = s / r, rr = r;
  if (kf > 1e-5) {
    const arg = Math.max(0.03, 1 - (kf * s) / r);
    phi = -Math.log(arg) / kf;
    rr = r * arg;
  }
  const sn = Math.sin(phi), cs = Math.cos(phi);

  _R.set(sn, cs, 0);
  _T.set(cs - kf * sn, -sn - kf * cs, 0);
  // offset from the focus point (φ = 0): r·(R̂(φ) − R̂(0)) + rise along the axis
  _C.set(rr * sn, rr * cs - r, 0).addScaledVector(_A, p * phi);
  _Tv.copy(_T).multiplyScalar(rr).addScaledVector(_A, p).normalize();
  _U.copy(_R).multiplyScalar(Math.cos(be)).addScaledVector(_A, -Math.sin(be));
  _U.addScaledVector(_Tv, -_U.dot(_Tv)).normalize();
  _N.crossVectors(_Tv, _U);

  _m.makeBasis(_Tv, _U, _N);
  _q.setFromRotationMatrix(_m);
  _qx.setFromAxisAngle(X, al); // the wheel tips back into a coil
  _C.applyQuaternion(_qx);
  _N.applyQuaternion(_qx);
  _q.premultiply(_qx);

  const fl = Math.sin(Math.PI * e);
  _F.copy(F_AE).lerp(F_H, eTip);
  card.mesh.position.copy(_F).add(_C).addScaledVector(_N, fl * P.lift);
  card.mesh.quaternion.copy(_q);
  card.mesh.scale.setScalar(lerp(1, 1.12, e));
  card.mat.uniforms.uK.value = e;
  // further turns of the coil fade in as it stands up, so mid-morph reads as one
  // ring curling up instead of several turns stacked into a tunnel
  const far = smooth(clamp01((Math.abs(phi) - Math.PI * 0.85) / (Math.PI * 0.6)));
  card.mat.uniforms.uFadeOut.value = 1 - far * (1 - smooth(clamp01((e - 0.35) / 0.55)));
}

// ---------- hero shapes as film RIBBONS ----------
// wrap and curl are the same object as the spiral: an upright strip of film
// (its width stays vertical) running along a path. A path is just
//   curvature κ(s) (turning away from the camera) + climb dy/ds + start heading.
// The spiral is one such path (κ = 1/r, steady drop, funnel = r shrinking).
// Morphing interpolates κ / climb / heading per card with the same wave as the
// arc, then integrates the path from the front card outwards — so the strip
// stays ONE continuous ribbon while it winds into the coil (no flying cards).
const _bx = new THREE.Vector3(), _by = new THREE.Vector3(), _bz = new THREE.Vector3(), _bm = new THREE.Matrix4();
const _qt = new THREE.Quaternion(), _tg = new THREE.Vector3(), _FR = new THREE.Vector3(), _RP = new THREE.Vector3(), _RQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0), ZN = new THREE.Vector3(0, 0, 1);
function basisQuat(tangent, width, out) {   // x along the strip, y across it, z = face
  _bx.copy(tangent).normalize();
  _by.copy(width).addScaledVector(_bx, -width.dot(_bx)).normalize();
  _bz.crossVectors(_bx, _by);
  _bm.makeBasis(_bx, _by, _bz);
  return out.setFromRotationMatrix(_bm);
}
const RIB = { pos: [], quat: [], scale: [], sy: [], fade: [], e: [] };
for (let i = 0; i < 2 * W + 1; i++) { RIB.pos.push(new THREE.Vector3()); RIB.quat.push(new THREE.Quaternion()); RIB.scale.push(1); RIB.sy.push(1); RIB.fade.push(1); RIB.e.push(0); }
// the straight line the spiral unwinds into: frames sized exactly like the
// proof card (Figma 341:597 — 455 × 584 at 1440), filled in by tick()
const LINE = { sx: 1, sy: 1, sp: SPACING_H, wPx: 455, hPx: 584 };
const bump = (c, a, b, soft) => smooth(clamp01((c - a) / soft + 0.5)) * (1 - smooth(clamp01((c - b) / soft + 0.5)));
const curlTurnCards = () => (Math.PI * P.curlRadius) / (SPACING_A * P.shapeScale);
function shapeCurv(c) {
  if (P.heroShape === "wrap") return 1 / P.wrapRadius;
  // curl: a long gentle run → a tight U-turn away from the camera → a softer
  // turn the other way, so the tail runs off into the distance (an S in depth)
  const a = P.curlStart, n = curlTurnCards();
  return 1 / 7000 + bump(c, a, a + n, 0.9) / P.curlRadius - bump(c, a + n + 0.5, a + 1.8 * n + 0.5, 0.9) / (P.curlRadius * 1.5);
}
function shapeClimb(c) {
  if (P.heroShape === "wrap") return -P.wrapPitch / (2 * Math.PI * P.wrapRadius);
  return lerp(P.curlRise, -P.curlDrop, smooth(clamp01((c - P.curlStart) / (curlTurnCards() + 1))));   // rises, then drops away
}
function shapeFade(c, turn) {
  if (P.heroShape === "wrap") return 1 - smooth(clamp01((Math.abs(turn) - Math.PI * 1.15) / (Math.PI * 0.7)));
  const end = P.curlStart + 1.8 * curlTurnCards() + 5;
  return (1 - smooth(clamp01((c - end) / 4))) * (1 - smooth(clamp01((-c - 9) / 3)));
}
const funnelK = () => (P.funnel > 0 ? -Math.log(1 - Math.min(0.9, P.funnel)) / (Math.PI * 2) : 0);
const helixR = (c) => Math.max(P.radius * 0.12, P.radius - funnelK() * c * SPACING_H);
function buildRibbon(T, f, U = 0) {
  const L = P.heroShape === "wrap" ? P.wrapWave : P.wave;
  const eAt = (c) => sineInOut(clamp01(T * (1 + L) - L * Math.min(Math.abs(c) / WAVE_SPAN, 1)));
  // 3rd transition: the coil straightens from the centre outwards
  const LU = P.lineWave;
  const uAt = (c) => (U <= 0 ? 0 : smoother(clamp01(U * (1 + LU) - LU * Math.min(Math.abs(c) / WAVE_SPAN, 1))));
  const u0 = uAt(0);
  const curl = P.heroShape === "curl";
  const spS = SPACING_A * P.shapeScale;
  const e0 = eAt(0);
  const psi0 = lerp(curl ? THREE.MathUtils.degToRad(P.curlHeading) : 0, 0, e0);
  _qt.setFromAxisAngle(X, THREE.MathUtils.degToRad(lerp(lerp(curl ? P.curlTilt : P.wrapTilt, -(90 - P.tilt), e0), 0, u0)));
  _FR.set(0, lerp(lerp(curl ? P.curlY : P.shapeY, P.focusY, e0), 0, u0), 0);
  const nStart = Math.ceil(-f - 1e-9);
  for (const dir of [1, -1]) {
    let c = 0, x = 0, y = 0, z = 0, psi = psi0, turn = 0;
    for (let n = dir > 0 ? nStart : nStart - 1; dir > 0 ? n <= W : n >= -W; n += dir) {
      const ct = n + f;
      while (Math.abs(ct - c) > 1e-6) {
        const h = Math.sign(ct - c) * Math.min(0.25, Math.abs(ct - c));
        const cm = c + h / 2, e = eAt(cm), uu = uAt(cm);
        const ds = h * lerp(lerp(spS, SPACING_H, e), LINE.sp, uu);
        const k = lerp(lerp(shapeCurv(cm), 1 / helixR(cm), e), 0, uu);
        const cl = lerp(lerp(shapeClimb(cm), -(P.pitch / (2 * Math.PI)) / helixR(cm), e), 0, uu);
        const pm = psi + (k * ds) / 2;
        x += Math.cos(pm) * ds; z -= Math.sin(pm) * ds; y += cl * ds;
        psi += k * ds; turn += k * ds; c += h;
      }
      const i = n + W, e = eAt(ct), uu = uAt(ct);
      const cl = lerp(lerp(shapeClimb(ct), -(P.pitch / (2 * Math.PI)) / helixR(ct), e), 0, uu);
      basisQuat(_tg.set(Math.cos(psi), cl, -Math.sin(psi)), UP, RIB.quat[i]);
      RIB.quat[i].premultiply(_qt);
      RIB.pos[i].set(x, y, z).applyQuaternion(_qt).add(_FR);
      RIB.pos[i].addScaledVector(_tg.copy(ZN).applyQuaternion(RIB.quat[i]), Math.sin(Math.PI * e) * P.lift * (1 - uu));
      const sc = lerp(P.shapeScale, 1.12, e);
      RIB.scale[i] = lerp(sc, LINE.sx, uu);
      RIB.sy[i] = lerp(sc, LINE.sy, uu);
      RIB.fade[i] = lerp(shapeFade(ct, turn), 1, e);
      RIB.e[i] = e;
    }
  }
}
function placeRibbon(card, n, c) {
  const i = n + W;
  if (intro.flat > 0.001) {
    // preloader: the straight row (arc pose at e = 0) settles into the shape
    place(card, c, 0);
    _RP.copy(card.mesh.position); _RQ.copy(card.mesh.quaternion);
    const m = smooth(1 - intro.flat);
    card.mesh.position.lerpVectors(_RP, RIB.pos[i], m);
    card.mesh.quaternion.slerpQuaternions(_RQ, RIB.quat[i], m);
    card.mesh.scale.set(lerp(1, RIB.scale[i], m), lerp(1, RIB.sy[i], m), 1);
    card.mat.uniforms.uFadeOut.value = lerp(1, RIB.fade[i], m);
  } else {
    card.mesh.position.copy(RIB.pos[i]);
    card.mesh.quaternion.copy(RIB.quat[i]);
    card.mesh.scale.set(RIB.scale[i], RIB.sy[i], 1);
    card.mat.uniforms.uFadeOut.value = RIB.fade[i];
  }
  card.mat.uniforms.uK.value = RIB.e[i];
}

// V2 — flat logarithmic spiral facing the camera that winds into the void.
// Equal angular steps × radius shrinking per turn = self-similar: cards stay
// edge to edge while they shrink and recede toward the centre.
const _PV = new THREE.Vector3(), _QV = new THREE.Quaternion(), Zax = new THREE.Vector3(0, 0, 1);
function placeVortex(card, c, e) {
  place(card, c, 0); // the orbit-arc pose (also handles the preloader)
  if (e <= 0) return;
  const R0 = P.vRadius;
  const b = -Math.log(Math.max(0.05, Math.min(0.98, P.vTurn))) / (Math.PI * 2);
  const th = (c * SPACING_A) / R0;
  const R = R0 * Math.exp(-b * th);
  const k = R / R0;
  _PV.set(Math.sin(th) * R, P.vCenterY + Math.cos(th) * R, -Math.max(0, th) * P.vDepth);
  _QV.setFromAxisAngle(Zax, -th);
  card.mesh.position.lerp(_PV, e);
  card.mesh.quaternion.slerp(_QV, e);
  card.mesh.scale.setScalar(lerp(1, k, e));
  card.mat.uniforms.uK.value = e;
  // the deep centre dissolves into the background
  const fadeIn = smooth(clamp01((k - 0.05) / 0.25));               // deep centre dissolves
  const fadeOut = 1 - smooth(clamp01((k - P.vOuter) / 0.5));        // oversized outer turns vanish
  card.mat.uniforms.uFadeOut.value = lerp(1, fadeIn * fadeOut, e);
}

// ---------- layout ----------
const track = document.getElementById("track");
const layout = { hold: 0, len: 1, vh: 900 };

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  const aspect = w / h;
  world.h = aspect >= 1.6 ? 900 : Math.max(900, 1000 / aspect);
  world.d = world.h / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
  camera.aspect = aspect;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  renderer.getDrawingBufferSize(shared.uRes.value);
  // bottom fade = 17.5rem (280px of the 1440 frame), in drawing-buffer pixels
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  shared.uBottomPx.value = 17.5 * rem * renderer.getPixelRatio();
  layout.bottomPx = shared.uBottomPx.value;
  WHEEL_C.set(0, -world.h / 2 - WHEEL_BELOW, 0);
  WHEEL_C.y += P.orbitLift || 0;
  F_A.set(0, WHEEL_C.y + RA, 0);
  rings.forEach((l) => l.position.copy(WHEEL_C));
  layoutTrack();
}

function layoutTrack() {
  layout.vh = window.innerHeight;
  layout.hold = layout.vh * 0.6;                       // orbit section
  layout.len = Math.max(1, layout.vh * P.transLen / 100); // spiral hold (auto) / transition (scrub)
  layout.exit = Math.max(1, layout.vh * P.exitLen / 100); // zoom-out + fade to solid
  layout.exitStart = layout.hold + layout.len;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  layout.rem = rem;
  layout.ribbon = P.engine === "ribbon" && P.variant !== "vortex";
  if (layout.ribbon) {
    // orbit → spiral (hold) → pull (auto, the last turn) → cards 02 / 03 pinned → hold → scroll away
    layout.scanMode = false;
    layout.u0 = layout.exitStart;
    layout.uRise = layout.u0 + Math.max(1, layout.vh * P.riseLen / 100);
    layout.u1 = layout.uRise + Math.max(1, layout.vh * P.pullLen / 100);
    layout.s1 = layout.u1;
    // the wall is part of the page: card 01 is centred at u1, 02 / 03 below it;
    // the statement starts right under card 03
    const cardH = 584 * (rem / 16);
    track.style.height = `${layout.u1 + layout.vh / 2 + 2 * P.wallStep * layout.vh + cardH / 2 + P.wallAfter * layout.vh}px`;
    const proofEl = document.getElementById("proof");
    if (proofEl) proofEl.style.marginTop = "0px";
    return;
  }
  layout.scanMode = P.endMode === "scan" && P.variant !== "vortex";
  if (layout.scanMode) {
    // orbit → spiral → unwind → scan; the track ends one screen after the scan,
    // and the next section follows the card up from just below it
    layout.unwind = Math.max(1, layout.vh * P.unwindLen / 100);
    layout.scan = Math.max(1, layout.vh * P.scanLen / 100);
    layout.scanStart = layout.exitStart + layout.unwind;
    layout.carStart = layout.scanStart + layout.scan;
    layout.car = Math.max(1, layout.vh * P.carLen / 100);
    layout.scanEnd = layout.carStart + layout.car;          // the cards release after the carousel
    track.style.height = `${layout.scanEnd + layout.vh}px`;
    const proofEl = document.getElementById("proof");
    // the cards leave the screen first, then pull the statement in after them
    if (proofEl) proofEl.style.marginTop = `${36.5 * rem / 2 + layout.vh * 0.45 - layout.vh / 2}px`;
    return;
  }
  const tail = layout.vh * 0.3;
  track.style.height = `${layout.vh + layout.hold + layout.len + layout.exit + tail}px`;
  // the next section rides up over the closing gradient: its top enters the
  // screen at ~40% of the fade, so the statement lands while ~20% of the spiral
  // is still showing — no empty dark gap
  const proof = document.getElementById("proof");
  if (proof) proof.style.marginTop = `${-(layout.exit * 0.6 + tail + 6.25 * rem)}px`; // +100px (1440 frame) earlier
}

// ---------- state ----------
const state = {
  S: 0,          // strip offset in cards (focus slot = −S)
  T: 0,          // displayed transition 0 → 1
  u: 0,          // auto-mode linear progress
  target: 0,     // auto-mode direction
  lastY: window.scrollY,
  vel: 0,        // scroll velocity px/s (smoothed)
  mx: 0, my: 0, cmx: 0, cmy: 0,
};

const ui = {
  bar: document.getElementById("bar"),
  num: document.createElement("b"),
  name: document.createElement("span"),
  hint: document.getElementById("hint"),
  play: document.createElement("button"),
  ctrl: document.createElement("button"),
  fade: document.getElementById("fade"),
};

let lenis = null;
let ringAngle = 0;
function initScroll() {
  if (window.Lenis && !REDUCED) {
    const LERP = 0.085;
    lenis = new window.Lenis({
      lerp: LERP,
      smoothWheel: true,
      // speed limit: the target may only run a bounded distance ahead of the
      // animated scroll, so a hard trackpad flick can't outrun the animation
      virtualScroll: (d) => {
        if (!lenis) return true;
        const maxLead = P.maxScroll / (60 * LERP);
        const lead = lenis.targetScroll - lenis.animatedScroll;
        const next = clamp(lead + d.deltaY, -maxLead, maxLead);
        d.deltaY = next - lead;
        return true;
      },
    });
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    window.__onqLenis = lenis;
    lenis.on("scroll", () => window.ScrollTrigger && window.ScrollTrigger.update());
    gsap.ticker.lagSmoothing(0);
  }
  ui.play.addEventListener("click", () => {
    const max = document.documentElement.scrollHeight - window.innerHeight;
    const atEnd = window.scrollY > max * 0.98;
    const to = atEnd ? 0 : max;
    if (lenis) {
      state.autoplay = true;
      lenis.scrollTo(to, { force: true, duration: atEnd ? 3.2 : 8, easing: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2), onComplete: () => { state.autoplay = false; } });
    }
    else window.scrollTo({ top: to, behavior: "smooth" });
  });
  window.addEventListener("pointermove", (e) => {
    state.mx = e.clientX / window.innerWidth - 0.5;
    state.my = e.clientY / window.innerHeight - 0.5;
  });
}

// ---------- background grain ----------
const grainEl = document.querySelector(".grain");
function applyGrain() {
  if (!grainEl) return;
  grainEl.style.opacity = P.grain;
  grainEl.style.backgroundSize = `${P.grainSize}px ${P.grainSize}px`;
  grainEl.style.mixBlendMode = P.grainBlend;
  const still = REDUCED || P.grainFps <= 0;
  grainEl.style.animation = still ? "none" : `grain ${6 / P.grainFps}s steps(6) infinite`;
}

// ---------- loop ----------
// ---------- lens (fisheye) post pass ----------
// The scene renders into a multisampled target; a full-screen quad bends it
// (radial k1/k2 with separate horizontal/vertical share), zooms to fill and can
// round the frame's corners. Skipped entirely while it would do nothing.
const lens = {
  rt: new THREE.WebGLRenderTarget(2, 2, { samples: 4 }),
  scene: new THREE.Scene(),
  cam: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1),
};
lens.mat = new THREE.ShaderMaterial({
  depthTest: false, depthWrite: false, transparent: true,
  blending: THREE.CustomBlending, blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
  blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
  uniforms: {
    tMap: { value: lens.rt.texture }, uAsp: { value: 1 }, uK: { value: 0 }, uK2: { value: 0 },
    uBend: { value: new THREE.Vector2(1, 1) }, uZoom: { value: 1 }, uRound: { value: 0 }, uSoft: { value: 0.1 },
  },
  vertexShader: `varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
  fragmentShader: `
    uniform sampler2D tMap; uniform float uAsp, uK, uK2, uZoom, uRound, uSoft; uniform vec2 uBend;
    varying vec2 vUv;
    void main() {
      vec2 p = vUv * 2.0 - 1.0;                       // −1…1
      vec2 q = vec2(p.x * uAsp, p.y) / uAsp;          // aspect-true, ±1 across the width
      vec2 b = q * uBend;
      float r2 = dot(b, b);
      float f = 1.0 + uK * r2 + uK2 * r2 * r2;
      vec2 uv = (p * f) / uZoom * 0.5 + 0.5;
      vec4 c = texture2D(tMap, uv);
      c *= step(0.0, uv.x) * step(uv.x, 1.0) * step(0.0, uv.y) * step(uv.y, 1.0);
      if (uRound > 0.0001) {                           // rounded frame, soft edge → transparent
        vec2 hb = vec2(uAsp, 1.0);
        vec2 sp = abs(vec2(p.x * uAsp, p.y));
        vec2 dd = sp - (hb - uRound);
        float d = length(max(dd, 0.0)) + min(max(dd.x, dd.y), 0.0) - uRound;
        c *= 1.0 - smoothstep(-uSoft, 0.0, d);
      }
      gl_FragColor = c;                                // premultiplied, like the canvas
    }`,
});
lens.scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), lens.mat));
function renderScene(TE) {
  shared.uPerf2.value.y = P.perfSize;                     // sprocket hole size (controls)
  const ruler = P.orbitStyle !== "dashed";
  rings.forEach((g) => { g.children[0].visible = !ruler; g.children[1].visible = ruler; });
  const amt = P.lensOn ? (P.lensHeroOnly ? 1 - TE : 1) : 0;
  const round = P.lensOn ? P.lensRound * (P.lensHeroOnly ? 1 - TE : 1) : 0;
  const lensed = amt > 0.001 || round > 0.001;
  const w = shared.uRes.value.x, h = shared.uRes.value.y;
  // 1) dashed orbit contours straight onto the canvas (bent like the lens)
  Object.assign(ringU.uLensOn, { value: lensed ? 1 : 0 });
  ringU.uK.value = P.lensK * amt; ringU.uK2.value = P.lensK2 * amt;
  ringU.uZoom.value = lerp(1, P.lensZoom, amt); ringU.uAsp.value = w / h;
  ringU.uBend.value.set(P.lensBendX, P.lensBendY); ringU.uRound.value = round; ringU.uSoft.value = P.lensSoft;
  renderer.setRenderTarget(null);
  renderer.autoClear = true;
  renderer.render(ringScene, camera);
  renderer.autoClear = false;
  // 2) the film on top
  if (!lensed) { renderer.clearDepth(); renderer.render(scene, camera); renderer.autoClear = true; return; }
  if (lens.rt.width !== w || lens.rt.height !== h) lens.rt.setSize(w, h);
  renderer.setRenderTarget(lens.rt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  renderer.render(scene, camera);
  renderer.setRenderTarget(null);
  const u = lens.mat.uniforms;
  u.uAsp.value = w / h;
  u.uK.value = P.lensK * amt;
  u.uK2.value = P.lensK2 * amt;
  u.uBend.value.set(P.lensBendX, P.lensBendY);
  u.uZoom.value = lerp(1, P.lensZoom, amt);
  u.uRound.value = round;
  u.uSoft.value = P.lensSoft;
  renderer.render(lens.scene, lens.cam);                 // premultiplied "over" the contours
  renderer.autoClear = true;
}

// DOM side: the doodle slit, the card that comes out under it, and the
// orbit-style carousel of the three cards with a marker path behind them.
// Everything is driven from the same scroll numbers as the WebGL strip.
const _LP = new THREE.Vector3(), _LQ = new THREE.Quaternion();
const scanEls = { stage: document.getElementById("scanStage") };
function scanUI(on, U, SC, CR, y, slitDraw, spVpx, cStar) {
  const st = scanEls.stage;
  if (!st) return;
  const show = on && (slitDraw > 0 || cStar > -1.6 || CR > 0);
  if (show !== scanEls.shown) { scanEls.shown = show; st.classList.toggle("is-on", show); }
  if (!show) return;
  if (!scanEls.slit) {
    scanEls.slit = st.querySelector(".slit__draw");
    scanEls.wheel = st.querySelector(".car__wheel");
    scanEls.cards = [...st.querySelectorAll(".scan-card")];
    scanEls.path = st.querySelector(".car__path path");
  }
  if (scanEls.path && scanEls.pathD !== scanEls.path.getAttribute("d")) { scanEls.pathD = scanEls.path.getAttribute("d"); scanEls.pathLen = scanEls.path.getTotalLength() || 1; }
  st.style.setProperty("--slit", slitDraw.toFixed(4));
  // card 01 comes down through the slit with the strip
  const off = Math.max(0, -cStar) * spVpx;
  st.style.setProperty("--emerge", off.toFixed(1) + "px");
  // carousel: hold · 1 → 2 · hold · 2 → 3 · hold
  const seg = (a, b) => smooth(clamp01((CR - a) / (b - a)));
  const q = seg(0.12, 0.44) + seg(0.56, 0.88);
  st.style.setProperty("--q", q.toFixed(4));
  st.style.setProperty("--others", smooth(clamp01((CR - 0.04) / 0.12)).toFixed(3));
  // the pen enters at the left edge and leads card to card to the right edge
  // (path runs u = −4.5 … 6.5 cards along the wheel; the screen shows ≈ ±1.3)
  if (scanEls.path) {
    const uHead = lerp(-1.6, 3.6, clamp01((CR - 0.02) / 0.9));
    scanEls.path.style.strokeDashoffset = (scanEls.pathLen * (1 - (uHead + 4.5) / 11)).toFixed(1);
  }
  scanEls.cards.forEach((c, i) => c.classList.toggle("is-current", Math.round(q) === i));
  st.style.transform = `translateY(${-Math.max(0, y - layout.scanEnd).toFixed(1)}px)`;
}

function applyLine() {
  document.documentElement.classList.toggle("no-line", !P.showLine);
  document.documentElement.classList.toggle("no-st-line", !P.showStLine);
}
applyLine();
// ---------- v26: the ribbon engine (orbit → spiral → pull → three pinned cards) ----------
const rb = { ready: false, on: false, pu: 0, pullT: 0 };
function ribbonTick(now, dt, y, T, TE, base, boost) {
  if (!rb.on) { rb.on = true; RB.setVisible(true); pool.forEach((c) => (c.mesh.visible = false)); if (scanEls.stage) scanEls.stage.classList.remove("is-on"); }
  // the pull: first the endless coil rises with the scroll until its end shows
  // (riseLen), then the last turn finishes by itself (scroll locked meanwhile)
  const Ua = P.riseShare, a0 = layout.uRise, a1 = layout.u1;
  const ua = Ua * clamp01((y - layout.u0) / (layout.uRise - layout.u0));
  let ub = clamp01((y - a0) / (a1 - a0));
  if (P.pullAuto && !REDUCED) {
    if (y > a1 + 2) { rb.pu = 1; rb.pullT = 1; }                      // jumped past (reload / autoplay)
    if (y < a0 - 2) { rb.pu = 0; rb.pullT = 0; }
    let tgt = rb.pullT;
    if (!tgt && rb.pu <= 0 && y > a0 + 12) tgt = 1;                  // scrolled into it → play forward
    if (tgt && rb.pu >= 1 && y < a1 - 12) tgt = 0;                   // scrolled back up → rewind
    if (tgt !== rb.pullT) {
      rb.pullT = tgt;
      const inside = y > a0 - 2 && y < a1 + 2;
      if (lenis && inside && !state.autoplay) lenis.scrollTo(tgt ? a1 : a0, { lock: true, force: true, duration: P.pullDur * (tgt ? 1 - rb.pu : rb.pu), easing: (x) => x });
    }
    const step = dt / Math.max(0.2, P.pullDur);
    rb.pu = tgt > rb.pu ? Math.min(1, rb.pu + step) : Math.max(0, rb.pu - step);
    if (state.autoplay) rb.pu = ub;
    ub = rb.pu;
  }
  const Ur = ua + (1 - Ua) * ub;
  const SC = y > layout.u1 ? 1 : 0;
  const spd = (base + Math.max(0, boost)) * intro.spin * (1 - smooth(clamp01(Ur * 3)));
  if (!REDUCED) state.S += spd * dt;
  ringAngle += spd * dt * (SPACING_A / RA) * P.dotSpeed;
  const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const parX = clamp(0.85 - 1.7 * clamp01(y / maxY) - state.vel / 2600, -1, 1);
  const run = P.spiralRun * sineInOut(clamp01((y - layout.hold) / Math.max(1, layout.u0 - layout.hold)));
  const o = RB.update({ T, St: state.S + run, Ur, sy: y - layout.u1, rem: layout.rem || 16, par: parX });

  // camera stays put: on the wall the cards themselves move with the page
  const camY = 0;
  const camD = world.d / o.zoom;
  state.cmx += (state.mx - state.cmx) * 0.05;
  state.cmy += (state.my - state.cmy) * 0.05;
  const par = P.parallax * (1 - Ur);
  camera.position.set(state.cmx * 40 * par, camY - state.cmy * 26 * par, camD);
  camera.lookAt(0, camY, 0);
  camera.updateMatrixWorld();
  // the Figma bottom fade only matters under the hero copy (orbit); the finite,
  // centred spiral needs no edge fades of its own
  // soft top / bottom edges keep the coil endless (gone once its end comes up)
  RB.post(camD, { res: shared.uRes.value, g: TE * (1 - smooth(clamp01(Ur / 0.35))), bottomPx: Math.max(0.01, (layout.bottomPx || 280) * (1 - TE)) });

  const gone = !!o.allAbove;
  if (gone !== state.gone) { state.gone = gone; canvas.style.visibility = gone ? "hidden" : "visible"; }

  // hover: the frame under the pointer (cursor shows the eyes)
  if (!hover.inside || state.gone) hover.card = null;
  if (hover.inside && !state.gone && !REDUCED && (hover.frame = (hover.frame + 1) % 2) === 0) {
    hover.ndc.set(state.mx * 2, -state.my * 2);
    hover.ray.setFromCamera(hover.ndc, camera);
    hover.card = RB.frameAt(hover.ray);
  }

  const ringA = (1 - smooth(clamp01(T * 3.2))) * intro.ui;
  ringU.uOpacity.value = ringA * 0.9;
  rings.forEach((l) => { l.visible = ringA > 0.01; l.rotation.z = P.ribbonDir !== "ltr" ? -ringAngle : ringAngle; });

  ui.num.textContent = SC > 0 ? "04" : Ur > 0 ? "03" : T > 0.5 ? "02" : "01";
  ui.name.textContent = SC > 0 ? "The wall" : Ur > 0 ? "Pull + last turn" : T > 0.5 ? "Film spiral" : "Orbit arc";
  ui.play.textContent = y > maxY * 0.98 ? "Replay ◂" : "Autoplay ▸";

  drawMarker(now, dt);
  if (!gone) renderScene(TE);
}

let last = performance.now();
const hover = { ray: new THREE.Raycaster(), ndc: new THREE.Vector2(), card: null, inside: false, frame: 0 };
window.__onqHover = hover; window.__onqStep = (ms = 16) => tick(last + ms, true);   // debug: one frame by hand (tab in the background)
window.__onqDbg = () => ({ pool, camera, THREE, layout, rb, state, RB, intro, P });   // debug
window.addEventListener("pointermove", (e) => { hover.inside = e.pointerType !== "touch"; });
document.documentElement.addEventListener("pointerleave", () => { hover.inside = false; hover.card = null; });

function tick(now, manual) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;

  // scroll velocity (px/s)
  const y = window.scrollY;
  const vRaw = (y - state.lastY) / Math.max(dt, 1e-3);
  state.lastY = y;
  state.vel += (vRaw - state.vel) * (1 - Math.exp(-10 * dt));

  // transition target from scroll
  const raw = clamp01((y - layout.hold) / layout.len);
  if (P.mode === "auto") {
    const target = y > layout.hold + 8 && intro.spin > 0.5 ? 1 : 0;
    if (target !== state.target) {
      state.target = target;
      window.dispatchEvent(new CustomEvent("onq:transition", { detail: { target } }));
      // glide into the spiral (or back to the orbit) with input locked
      // until the morph has finished — no half states, no overshoot
      if (lenis && intro.spin > 0.5 && !state.autoplay) {
        const dest = target ? layout.hold + layout.vh * 0.35 : Math.max(0, layout.hold - layout.vh * 0.3);
        lenis.scrollTo(dest, { lock: true, force: true, duration: Math.max(0.6, P.duration), easing: sineInOut });
      }
    }
    const step = dt / Math.max(0.1, P.duration);
    state.u = target > state.u ? Math.min(target, state.u + step) : Math.max(target, state.u - step);
    state.T = state.u; // linear clock; each card eases itself (sine in-out)
  } else {
    state.T += (raw - state.T) * (1 - Math.exp(-P.smoothing * dt));
    state.u = state.T;
  }
  if (REDUCED) state.T = P.mode === "auto" ? (y > layout.hold + 8 ? 1 : 0) : raw;
  const T = state.T;

  // spin: base speed + scroll boost (signed: scrolling up rewinds)
  const TE = sineInOut(T);
  const base = lerp(P.spinOrbit, P.spinSpiral, TE);
  let boost = (state.vel / 600) * P.scrollBoost;
  boost = Math.max(-P.maxBoost, Math.min(P.maxBoost, boost));
  boost *= 1 - 0.85 * Math.sin(Math.PI * clamp01(T)); // keep the morph readable
  if (layout.ribbon && rb.ready) { ribbonTick(now, dt, y, T, TE, base, boost); if (!manual) requestAnimationFrame(tick); return; }
  if (rb.on) { rb.on = false; RB.setVisible(false); }
  // 3rd transition (scan mode): U = unwind into a line, SC = scan into the card
  const SCAN = !!layout.scanMode;
  const Ur = SCAN ? clamp01((y - layout.exitStart) / layout.unwind) : 0;   // unspool (linear)
  const U = smoother(Ur);
  const SC = SCAN ? clamp01((y - layout.scanStart) / layout.scan) : 0;     // one frame through the slit
  const CR = SCAN ? clamp01((y - layout.carStart) / layout.car) : 0;       // carousel
  const spd = (base + boost) * intro.spin * (1 - smooth(clamp01(Ur * 5)));  // the spin hands over to the scroll-driven feed
  if (!REDUCED) state.S += spd * dt;
  ringAngle += spd * dt * (SPACING_A / RA) * P.dotSpeed; // film runs clockwise → contours counter-clockwise

  // uniforms
  F_H.set(0, P.focusY, 0);
  shared.uTime.value = now / 1000;
  const V2 = P.variant === "vortex";
  shared.uG.value = V2 ? 0 : TE * (1 - U);
  shared.uBottomPx.value = Math.max(0.01, (layout.bottomPx || shared.uBottomPx.value) * (1 - U));
  shared.uCurl.value = P.curl;
  shared.uScrollBend.value = P.scrollBend;
  // wrap / curl show their back runs clearly (like the refs); the spiral keeps its dim back row
  shared.uBackDim.value = !V2 && P.heroShape !== "arc" ? lerp(P.backDim * 0.35, P.backDim, TE) : P.backDim;
  shared.uLabelsSpiral.value = P.labelsSpiral ? 1 : 0;
  const v = THREE.MathUtils.clamp(state.vel / 2500, -1, 1);
  shared.uVel.value += (v - shared.uVel.value) * 0.15;

  // camera: zoom (distance) blends from orbit to spiral; follows the focus height
  // exit: after the spiral holds, zoom out and fade into a solid background
  const X = SCAN ? 0 : sineInOut(clamp01((y - layout.exitStart) / layout.exit));
  const zoomBase = lerp(P.zoomOrbit, V2 ? P.vZoom : P.zoomSpiral, TE);
  const zoom = SCAN ? lerp(zoomBase, 1, U) : lerp(zoomBase, P.exitZoom, X);
  shared.uExitP.value = X * 1.5 - 0.5;
  shared.uRadial.value = V2 ? 1 : 0;
  // fully faded: hide scene + overlay so the page background (and the marker
  // drawn on it) carries on seamlessly under the next sections
  const gone = SCAN ? CR >= 0.2 : X >= 0.999;
  if (gone !== state.gone) {
    state.gone = gone;
    canvas.style.visibility = gone ? "hidden" : "visible";
  }
  const camD = world.d / zoom;
  shared.uFogNear.value = camD + 40;
  shared.uFogFar.value = camD + 760;
  state.cmx += (state.mx - state.cmx) * 0.05;
  state.cmy += (state.my - state.cmy) * 0.05;
  // V2 exit dives toward the vortex centre
  const lookY = V2 ? P.vCenterY * X : 0;
  const par = P.parallax * (1 - U);                      // the line must sit exactly on the card
  camera.position.set(state.cmx * 40 * par, lookY - state.cmy * 26 * par, camD);
  camera.lookAt(0, lookY, 0);

  // endless strip: slots around the focus
  F_AE.set(0, lerp(0, F_A.y, intro.drop), 0);
  const ribbonShape = P.variant !== "vortex" && P.heroShape !== "arc";
  // wrap / curl: the strip also runs along itself while it winds up (spring being wound)
  const Sraw = state.S + intro.s + (ribbonShape ? P.morphSpin * sineInOut(T) : 0);
  // unspool + slit as ONE eased move: the strip is fed down the centre and comes
  // to rest exactly on a whole frame (the one that becomes the card)
  const tFeed = SCAN ? clamp01((y - layout.exitStart) / (layout.unwind + layout.scan)) : 0;
  const endS = Math.ceil(Sraw + P.feedCards);
  const S = tFeed > 0 ? lerp(Sraw, endS, sineInOut(tFeed)) : Sraw;
  const cStar = S - endS;                                   // the card frame's place on the strip (→ 0)
  const fracBase = Math.round(-S);
  const L = P.wave;
  shared.uPZoom.value = 1 + 0.22 * P.imgParallax;
  // image parallax: horizontal only, always against the scroll direction
  const maxY = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const parX = clamp(0.85 - 1.7 * clamp01(y / maxY) - state.vel / 2600, -1, 1);
  const ribbon = !V2 && (P.heroShape !== "arc" || Ur > 0);
  // the vertical strip: frames sized exactly like the card (Figma 455 × 584, scales with rem)
  const wpp = world.h / window.innerHeight, kr = (layout.rem || 16) / 16;
  LINE.wPx = 455 * kr; LINE.hPx = 584 * kr;
  LINE.sx = (LINE.wPx * wpp) / CW; LINE.sy = (LINE.hPx * wpp) / CH;
  const spV = (LINE.wPx + P.cardGap * kr) * wpp;          // pitch along the (horizontal) strip
  // the strip leaves the coil at a junction that climbs to the upper third;
  // frames past the cut hang below it and slide down; the coil itself rises away
  // the coil rises and drags its strip out flat through the centre, left → right;
  // at the end the junction is off the left edge
  const cEnd = -2.2, xJ = lerp(-0.08 * world.h, cEnd * spV, U), cCut = lerp(6, cEnd, U);
  const liftH = Math.pow(U, 1.5) * world.h * 0.95;
  const slitDraw = SCAN ? Math.max(smooth(clamp01((Ur - 0.78) / 0.22)), SC > 0 ? 1 : 0) * (1 - smooth(clamp01(CR / 0.12))) : 0;
  const slitGL = (window.innerWidth / 2 - LINE.wPx / 2) * renderer.getPixelRatio();    // slit on the card's left edge
  if (ribbon) buildRibbon(T, fracBase + S, 0);
  for (let n = -W; n <= W; n++) {
    const j = fracBase + n;
    const card = pool[mod(j, pool.length)];
    assign(card, j);
    const c = j + S; // strip position relative to the focus, in cards
    const w = Math.min(Math.abs(c) / WAVE_SPAN, 1);
    const e = sineInOut(clamp01(T * (1 + L) - L * w));
    if (ribbon) placeRibbon(card, n, c);
    else (V2 ? placeVortex : place)(card, c, e);
    if (P.mirror) {                                       // mirror the pose, keep the frame readable
      const q = card.mesh.quaternion;
      card.mesh.position.x = -card.mesh.position.x;
      q.set(q.x, -q.y, -q.z, q.w);
    }
    // perforations merge on the hovered card, split again after
    const mt = P.hoverOn && card === hover.card ? 1 : 0;
    card.merge += (mt - card.merge) * (1 - Math.exp((-4.6 * dt) / Math.max(0.05, P.hoverDur)));
    card.mat.uniforms.uMerge.value = card.merge;
    card.mat.uniforms.uPar.value.set(parX, 0);
    card.mat.uniforms.uEdge.value = smooth(clamp01((W - Math.abs(c)) / 4)) * (intro.mask && (P.mirror ? j > -HEAD : j < HEAD) ? 0 : 1);
    // fully faded cards (e.g. strip ends that wrap round the orbit wheel onto the
    // visible arc) are skipped entirely so they can't z-fight the real card there
    card.mesh.visible = card.mat.uniforms.uEdge.value * card.mat.uniforms.uFadeOut.value > 0.002;
    // orange label: lit while this card is the front/centre one (|c| < ½ card)
    card.mat.uniforms.uActive.value = 1 - smooth(clamp01((Math.abs(c) - 0.4) / 0.1));
    // unspool → vertical strip → through the slit
    let b = 0;
    if (Ur > 0) {
      card.mesh.position.y += liftH;                                    // the coil rises away
      b = smooth(clamp01((c - cCut) / 1.6 + 0.5)) * smooth(clamp01(Ur * 8));
      if (b > 0) {
        // frames trail one another: the card frame leads exactly, each one above it
        // catches up a little later (elastic pull)
        const tgt = xJ + (c - cCut) * spV;
        const rank = Math.max(0, Math.round(cStar - c));
        if (card.lyS == null || !isFinite(card.lyS)) card.lyS = tgt;
        const kk = rank === 0 || P.stripLag <= 0 ? 1 : 1 - Math.exp((-16 * dt) / (1 + P.stripLag * rank));
        card.lyS += (tgt - card.lyS) * kk;
        const ly = card.lyS;
        card.mesh.position.lerp(_LP.set(ly, 0, 0), b);
        card.mesh.quaternion.slerp(_LQ, b);
        card.mesh.scale.set(lerp(card.mesh.scale.x, LINE.sx, b), lerp(card.mesh.scale.y, LINE.sy, b), 1);
        // below the slit there is only the card: frames under it bow out as the slit is drawn
        if (b > 0.5 && c > cStar + 0.5) card.mat.uniforms.uFadeOut.value *= 1 - slitDraw;   // ahead of the card frame: gone into the dark
      }
      else card.lyS = null;
      card.mat.uniforms.uFadeOut.value *= 1 - smooth(clamp01(CR / 0.12));   // the strip leaves once the card is out
      card.mesh.visible = card.mat.uniforms.uFadeOut.value * card.mat.uniforms.uEdge.value > 0.002;
    }
    card.mat.uniforms.uVert.value = 0;                     // horizontal film keeps its top/bottom sprockets
    card.mat.uniforms.uScanX.value = b > 0.5 && (SC > 0 || slitDraw > 0.999) ? slitGL : -1;
  }
  scanUI(SCAN, U, SC, CR, y, slitDraw, spV / wpp, cStar);

  shared.uPerf2.value.x = P.mergeGoo;
  // hover: which card is under the pointer (its perforations merge)
  if (!hover.inside || state.gone) hover.card = null;
  if (P.hoverOn && hover.inside && !state.gone && !REDUCED && (hover.frame = (hover.frame + 1) % 2) === 0) {
    hover.ndc.set(state.mx * 2, -state.my * 2);
    hover.ray.setFromCamera(hover.ndc, camera);
    const hit = hover.ray.intersectObjects(pool.filter((k) => k.mesh.visible).map((k) => k.mesh), false)[0];
    const card = hit ? pool.find((k) => k.mesh === hit.object) : null;
    hover.card = card;
  }

  const ringA = (1 - smooth(clamp01(T * 3.2))) * intro.ui * (P.heroShape === "arc" || V2 ? 1 : 0);
  ringU.uOpacity.value = ringA * 0.9;
  rings.forEach((l) => { l.visible = ringA > 0.01; l.rotation.z = P.mirror ? -ringAngle : ringAngle; });

  // HUD
  const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const two = T > 0.5;
  ui.num.textContent = U > 0.5 ? "03" : two ? "02" : "01";
  ui.name.textContent = U > 0.5 ? "Unwind + scan" : two ? (V2 ? "Film vortex" : "Film spiral") : "Orbit arc";
  ui.play.textContent = y > max * 0.98 ? "Replay ◂" : "Autoplay ▸";

  drawMarker(now, dt);
  // once the proof section covers the screen, stop drawing the scene
  if (SCAN ? !gone : y < layout.exitStart + layout.exit + layout.vh * 0.3) renderScene(TE);
  if (!manual) requestAnimationFrame(tick);
}

// ---------- boot ----------
function loadImage(src) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = "anonymous";
    im.onload = () => res(im);
    im.onerror = rej;
    im.src = src;
  });
}

(async function boot() {
  buildRings();
  resize();
  window.addEventListener("resize", resize);

  try { await document.fonts.load('500 10px "JetBrains Mono"'); } catch (_) {}
  images = await Promise.all(PHOTOS.map(loadImage));
  photoTex = images.map((im) => {
    const t = new THREE.Texture(im);
    t.colorSpace = THREE.NoColorSpace;
    t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    t.needsUpdate = true;
    return t;
  });
  for (let i = 0; i < 2 * W + 1; i++) pool.push(makeCard());
  await RB.init({ P, intro, world, F_A, camera, renderer, scene, images });
  rb.ready = true;
  initScroll();
  applyGrain();
  requestAnimationFrame(tick);

  document.getElementById("loader").classList.add("is-done");
  playIntro();
})();

// ---------- preloader ----------
// 1. the film arrives as a straight row, right → left, through the centre
// 2. it sinks to the orbit position and bends into the arc
// 3. HUD + dotted contours appear, scroll unlocks
let introTl = null;
function playIntro() {
  if (introTl) introTl.kill();
  window.scrollTo(0, 0);
  if (lenis) { lenis.scrollTo(0, { immediate: true }); lenis.stop(); }
  document.body.classList.remove("is-ready");
  window.dispatchEvent(new Event("onq:intro"));
  Object.assign(intro, { s: layout.ribbon || P.mirror ? -18 : 18, flat: 1, drop: 0, mask: 1, spin: 0, ui: 0 });
  rb.pu = 0; rb.pullT = 0;
  state.S = 0;
  state.u = state.T = 0;
  state.target = 0;
  shared.uAlpha.value = 1;

  const done = () => {
    intro.mask = 0;
    if (lenis) lenis.start();
  };
  if (REDUCED) {
    Object.assign(intro, { s: 0, flat: 0, drop: 1, spin: 1, ui: 1 });
    document.body.classList.add("is-ready");
    window.dispatchEvent(new Event("onq:ready"));
    done();
    return;
  }
  introTl = gsap.timeline({ onComplete: done })
    .to(intro, { s: 0, duration: 2.4, ease: "power3.out" }, 0)
    .to(intro, { drop: 1, duration: 1.5, ease: "power2.inOut" }, 1.7)
    .to(intro, { flat: 0, duration: 1.5, ease: "power2.inOut" }, 1.7)
    .add(() => document.body.classList.add("is-ready"), 2.9)
    .add(() => window.dispatchEvent(new Event("onq:ready")), 2.4)
    .to(intro, { ui: 1, duration: 1.0, ease: "power2.out" }, 2.9)
    .to(intro, { spin: 1, duration: 1.2, ease: "power1.in" }, 2.9);
}
