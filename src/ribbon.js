/* ON-Q — the film as ONE continuous ribbon (ported from proto/ribbon.js, v3)
 *
 * One mesh laid along a "spine" computed on the CPU every frame (16 samples per
 * frame). The pictures are painted in the fragment shader from the MATERIAL
 * coordinate m = c − S, so the shape is a conveyor the film runs through.
 *   c — place along the strip (frames, 0 = front / focus) · S — how far the film has run
 * Canonical space runs the film to +x; dir "rtl" mirrors everything so the film
 * runs right → left on screen: intro row, orbit, coil front, the pull, the cards.
 *
 * Ending (v3): the spiral is finite and ends at the back of a turn. The "pull"
 * (auto-finished, driven from main.js) runs the film on: the END comes round the
 * right side to the front while the coil rises out; the last frame lands alone
 * and turns over 180° — its UI is printed on the back of the film frame. Scroll
 * then pulls cards 02 / 03 in one by one (each turns over), star pins + an
 * orange line are drawn card to card (screen overlay: #ropes under the canvas,
 * #board over it).
 */
import * as THREE from "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js";

// ---------- design constants (same as the site) ----------
const CW = 170, CH = 214, LH = 34;
const RA = 1156, WHEEL_BELOW = 842;
const SPACING_A = 184, SPACING_H = 204;
const W = 44;              // frames each side of the focus (long enough for an endless-looking coil)
const SEG = 16;            // spine samples per frame
const WAVE_SPAN = 12;
const LABELS = 37, REF_LABEL = 18;
const CARD_W = 455, CARD_H = 584; // Figma card 341:597 (@ 16px rem)
const PHOTOS = ["01-selfie", "02-waving", "03-camguy", "04-orange", "05-office", "06-cinema", "07-peace", "08-twoguys", "09-red", "10-clapper", "11-logo"];
const HEAD = 10;           // intro: the leading frame of the incoming row (material index)

const TAU = Math.PI * 2;
const clamp01 = (x) => Math.min(1, Math.max(0, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const sineInOut = (t) => 0.5 - 0.5 * Math.cos(Math.PI * clamp01(t));
const mod = (a, n) => ((a % n) + n) % n;
const deg = (d) => (d * Math.PI) / 180;

// ---------- set by init() ----------
let P = null, intro = null, world = null, F_A = null, camera = null, renderer = null, REM = 16;
const F_H = new THREE.Vector3(), F_AE = new THREE.Vector3();
const BG = new THREE.Color(0x0d0d0c);

// ---------- spine buffers ----------
const NS = 2 * W * SEG + 1;
const cOf = (k) => -W + k / SEG;
const SP = Array.from({ length: NS }, () => new THREE.Vector3());   // body centre line
const SQ = Array.from({ length: NS }, () => new THREE.Quaternion()); // x along, y across (label side), z face
const SIG = new Float32Array(NS);   // card scale
const SPC = new Float32Array(NS);   // world px per frame along the strip
const ALP = new Float32Array(NS);   // alpha (edges, far turns)
const EK = new Float32Array(NS);    // morph state per sample (labels)

// ---------- the ribbon mesh ----------
const geo = new THREE.BufferGeometry();
const posArr = new Float32Array(NS * 2 * 3);
const cArr = new Float32Array(NS * 2);
const vArr = new Float32Array(NS * 2);
const infoArr = new Float32Array(NS * 2 * 3);
for (let k = 0; k < NS; k++) {
  cArr[2 * k] = cArr[2 * k + 1] = cOf(k);
  vArr[2 * k] = 0;              // top edge (label strip)
  vArr[2 * k + 1] = CH + LH;    // bottom edge of the film
}
const idx = [];
for (let k = 0; k < NS - 1; k++) {
  const a = 2 * k, b = 2 * k + 1, c = 2 * k + 2, d = 2 * k + 3;
  idx.push(a, b, c, c, b, d);    // CCW seen from the face (+z of the spine frame)
}
geo.setIndex(idx);
const posAttr = new THREE.BufferAttribute(posArr, 3).setUsage(THREE.DynamicDrawUsage);
const infoAttr = new THREE.BufferAttribute(infoArr, 3).setUsage(THREE.DynamicDrawUsage);
geo.setAttribute("position", posAttr);
geo.setAttribute("aC", new THREE.BufferAttribute(cArr, 1));
geo.setAttribute("aV", new THREE.BufferAttribute(vArr, 1));
geo.setAttribute("aInfo", infoAttr);

const WIN = { x: 7, y: LH + 21, w: 156, h: CH - 42 };     // photo window (card px)
const CARD_FW = (CH * CARD_W) / CARD_H;                    // the card face inside a frame (px)

const vert = /* glsl */ `
  attribute float aC;
  attribute float aV;
  attribute vec3 aInfo;     // x: card px per frame · y: alpha · z: morph e
  varying float vC;
  varying float vV;
  varying float vSp;
  varying float vA;
  varying float vE;
  varying float vDepth;
  void main() {
    vC = aC; vV = aV; vSp = aInfo.x; vA = aInfo.y; vE = aInfo.z;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

const frag = /* glsl */ `
  uniform sampler2D uPhotos;   // 4 × 3 atlas, tiles cropped to the window
  uniform sampler2D uLabels;   // 4 × 10 atlas
  uniform sampler2D uCard;     // the Awareness card face
  uniform vec3 uBg;
  uniform float uPerfK;     // sprocket hole size (controls)
  uniform float uMirror;
  uniform float uS;
  uniform float uHead;
  uniform float uFogNear;
  uniform float uFogFar;
  uniform float uBackDim;
  uniform float uNear;
  uniform float uPZoom;
  uniform vec2 uPar;
  uniform float uSlitC;       // strip position of the slit
  uniform float uSlitDraw;    // frames past the slit go into the dark
  uniform float uStar;        // material index of the frame that becomes the card
  uniform float uCardOn;
  uniform float uTailC;
  uniform float uTailA;
  uniform float uEndA;
  uniform float uDevOn;
  uniform float uDevC;
  uniform float uDevSoft;
  uniform float uCardJ0;
  uniform float uGlow;
  uniform sampler2D uUI;      // the UI on the back of the three card frames
  uniform vec3 uFlipOn;
  uniform vec2 uRes;
  uniform float uG;
  uniform float uBottomPx;
  varying float vC;
  varying float vV;
  varying float vSp;
  varying float vA;
  varying float vE;
  varying float vDepth;

  const float CW = ${CW.toFixed(1)};
  const float CH = ${CH.toFixed(1)};
  const float LH = ${LH.toFixed(1)};

  float sdBox(vec2 p, vec2 b, float r) {
    vec2 d = abs(p) - (b - r);
    return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r;
  }

  // the card face: atlas of the 3 cards side by side, laid on the film body
  vec4 cardFace(vec2 q, float tile, float aa) {
    float fw = ${CARD_FW.toFixed(3)};
    float x0 = 0.5 * (CW - fw);
    vec2 cu = vec2((q.x - x0) / fw, (q.y - LH) / CH);
    float sd = sdBox(q - vec2(0.5 * CW, LH + 0.5 * CH), vec2(0.5 * fw, 0.5 * CH), 5.0);
    vec4 tc = texture2D(uCard, vec2((tile + clamp(cu.x, 0.001, 0.999)) / 3.0, 1.0 - cu.y));
    tc.a *= clamp(0.5 - sd / aa, 0.0, 1.0);
    return tc;
  }

  // one film frame: label strip + body with sprockets + photo
  vec4 filmFrame(vec2 q, float px, float j, float aa, float ui) {
    vec3 col;
    float a = 1.0;
    if (q.y < LH) {
      if (ui >= 0.0) return vec4(0.0);
      // label strip: "19A" — grey, orange on the front frame; gone in the spiral
      float li = mod(j + ${REF_LABEL.toFixed(1)}, ${LABELS.toFixed(1)});
      vec2 tile = vec2(mod(li, 4.0), floor(li / 4.0));
      vec2 luv = vec2((tile.x + clamp(px / CW, 0.0, 1.0)) / 4.0, 1.0 - (tile.y + q.y / LH) / 10.0);
      vec4 lc = texture2D(uLabels, luv);
      float cj = j + uS;
      float act = 1.0 - smoothstep(0.4, 0.5, abs(cj));
      float isArrow = step(lc.g + 0.02, lc.r);
      col = mix(mix(vec3(0.36, 0.35, 0.33), vec3(1.0, 0.294, 0.149), act), vec3(1.0, 0.294, 0.149), isArrow);
      a = max(lc.r, lc.g) * mix(1.0, act, isArrow);
      a *= 1.0 - smoothstep(0.0, 0.35, vE);
      a *= step(0.0, px) * step(px, CW);
      return vec4(col, a);
    }
    vec2 bc = vec2(0.5 * CW, LH + 0.5 * CH);
    float sdb = sdBox(q - bc, vec2(0.5 * CW, 0.5 * CH), 5.0);
    a = clamp(0.5 - sdb / aa, 0.0, 1.0);
    col = vec3(0.169, 0.169, 0.161);
    col = mix(col, vec3(1.0), 0.07 * clamp(1.0 - abs(sdb + 0.5) / aa, 0.0, 1.0));   // hairline edge
    // sprockets: 3 slots × 3 holes along the top and the bottom edge
    float M = 7.0, ph = 7.0, mid = 10.0, g = 6.0;
    float pw = (CW - 2.0 * M - 2.0 * mid) / 3.0;
    float hw = (pw - 2.0 * g) / 3.0;
    float sdh = 1e5;
    for (int r = 0; r < 2; r++) {
      float ry = r == 0 ? LH + M + 0.5 * ph : LH + CH - M - 0.5 * ph;
      for (int k = 0; k < 3; k++) {
        float x0 = M + float(k) * (pw + mid);
        for (int i = 0; i < 3; i++) {
          vec2 ctr = vec2(x0 + float(i) * (hw + g) + 0.5 * hw, ry);
          sdh = min(sdh, sdBox(q - ctr, vec2(0.5 * hw, 0.5 * ph) * uPerfK, 1.2 * uPerfK));
        }
      }
    }
    col = mix(col, uBg, clamp(0.5 - sdh / aa, 0.0, 1.0));
    // photo window
    vec2 wc = vec2(${WIN.x.toFixed(1)} + 0.5 * ${WIN.w.toFixed(1)}, ${WIN.y.toFixed(1)} + 0.5 * ${WIN.h.toFixed(1)});
    float sdw = sdBox(q - wc, vec2(0.5 * ${WIN.w.toFixed(1)}, 0.5 * ${WIN.h.toFixed(1)}), 7.0);
    float inWin = clamp(0.5 - sdw / aa, 0.0, 1.0);
    if (inWin > 0.0 && ui >= 0.0) {
      vec2 t = clamp((q - vec2(${WIN.x.toFixed(1)}, ${WIN.y.toFixed(1)})) / vec2(${WIN.w.toFixed(1)}, ${WIN.h.toFixed(1)}), 0.001, 0.999);
      col = mix(col, texture2D(uUI, vec2((ui + t.x) / 3.0, 1.0 - t.y)).rgb, inWin);
    } else if (inWin > 0.0) {
      vec2 t = (q - vec2(${WIN.x.toFixed(1)}, ${WIN.y.toFixed(1)})) / vec2(${WIN.w.toFixed(1)}, ${WIN.h.toFixed(1)});
      vec2 puv = 0.5 + (t - 0.5) / uPZoom + clamp(uPar, -1.0, 1.0) * 0.5 * (1.0 - 1.0 / uPZoom);
      puv = clamp(puv, 0.002, 0.998);
      float pi = mod(j + 5.0, ${PHOTOS.length.toFixed(1)});
      vec2 tile = vec2(mod(pi, 4.0), floor(pi / 4.0));
      vec3 ph3 = texture2D(uPhotos, vec2((tile.x + puv.x) / 4.0, 1.0 - (tile.y + puv.y) / 3.0)).rgb;
      float ty = 1.0 - t.y;
      ph3 *= 1.0 - 0.12 * smoothstep(0.5, 1.0, ty) - 0.18 * smoothstep(0.5, 0.0, ty);
      col = mix(col, ph3, inWin);
    }
    return vec4(col, a);
  }

  // the back of a turned frame: a developed 4:5 print with its UI, light grey edge
  vec4 cardBack(vec2 q, float tile, float aa) {
    float pw = CH * 0.8;
    vec2 c = vec2(0.5 * CW, LH + 0.5 * CH);
    float sd = sdBox(q - c, vec2(0.5 * pw, 0.5 * CH), 6.0);
    vec2 t = clamp((q - c) / vec2(pw, CH) + 0.5, 0.001, 0.999);
    vec3 col = texture2D(uUI, vec2((tile + t.x) / 3.0, 1.0 - t.y)).rgb;
    col = mix(col, vec3(0.42, 0.41, 0.39), clamp(1.0 - abs(sd + 0.75) / max(aa, 0.6), 0.0, 1.0));
    return vec4(col, clamp(0.5 - sd / aa, 0.0, 1.0));
  }

  void main() {
    float m = vC - uS;                       // material coordinate
    if (m > uHead + 0.5) discard;            // nothing past the end of the film
    float j = floor(m + 0.5);                // frame index
    float du = (m - j) * vSp;                // px from the frame centre, downstream +
    float px = (uMirror > 0.5 ? -du : du) + 0.5 * CW;   // keeps the pictures readable when mirrored
    vec2 q = vec2(px, vV);
    float aa = max(max(fwidth(m) * vSp, fwidth(vV)), 1e-3);

    float a = vA;
    // how far this pixel has turned into a card (0 = film, 1 = card)
    float dev = 0.0, tile = 0.0;
    if (uDevOn > 0.5) {
      float ci = uCardJ0 - j;                // 0, 1, 2 = the last three frames of the film
      if (ci > -0.5 && ci < 2.5) { tile = ci; dev = smoothstep(uDevC - uDevSoft, uDevC + uDevSoft, vC); }
    } else if (vC > uSlitC) {
      if (abs(j - uStar) < 0.5 && uCardOn > 0.5) dev = 1.0;
      else a *= 1.0 - uSlitDraw;             // v1: frames ahead of the card are gone into the slit
    }

    vec4 film = vec4(0.0);
    if (dev < 0.999) {
      bool front = gl_FrontFacing != (uMirror > 0.5);
      float ui = -1.0;
      float fi = uCardJ0 - j;
      if (!front && fi > -0.5 && fi < 2.5) {
        float on = fi < 0.5 ? uFlipOn.x : (fi < 1.5 ? uFlipOn.y : uFlipOn.z);
        if (on > 0.5) ui = floor(fi + 0.5);
      }
      if (ui >= 0.0) {
        film = cardBack(vec2(CW - px, vV), ui, aa);                 // the back of a turned frame: the developed print
      } else {
        film = filmFrame(q, px, j, aa, -1.0);
        float fog = smoothstep(uFogNear, uFogFar, vDepth);
        film.rgb = mix(film.rgb, uBg, fog * uBackDim);
        if (!front) film.rgb = mix(film.rgb, uBg, 0.55);
      }
      film.a *= 1.0 - uTailA * smoothstep(0.0, 1.5, vC - uTailC);
    }
    vec4 card = dev > 0.001 ? cardFace(q, tile, aa) : vec4(0.0);
    vec3 col = mix(film.rgb, card.rgb, dev);
    a *= mix(film.a, card.a, dev);
    // develop: a warm line of light runs along the front
    if (uDevOn > 0.5 && uGlow > 0.0 && tile + dev > 0.0 && q.y > LH) {
      float ci = uCardJ0 - j;
      if (ci > -0.5 && ci < 2.5) {
        float gl = exp(-pow((vC - uDevC) / max(0.02, 0.3 * uDevSoft), 2.0));
        col += vec3(1.0, 0.78, 0.6) * gl * uGlow;
      }
    }
    if (abs(j - uHead) < 0.5) a *= uEndA;    // the very last frame fades as the end takes it back (spin)
    a *= smoothstep(0.35 * uNear, uNear, vDepth);   // never fills the lens
    // the page's gradients live here as transparency (same as the card shader):
    // soft top/bottom edges while coiled, the Figma bottom fade under the hero copy
    float sy = gl_FragCoord.y / uRes.y;
    a *= mix(1.0, smoothstep(0.0, 0.34, sy) * smoothstep(1.0, 0.84, sy), uG);
    float bt = clamp(1.0 - gl_FragCoord.y / max(0.01, uBottomPx), 0.0, 1.0);
    a *= 1.0 - (0.85 * smoothstep(0.0, 0.62, bt) + 0.15 * smoothstep(0.62, 1.0, bt));
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }
`;

const PERFK = { value: 0.55 };   // shared by the ribbon + the wall cards; set each frame from P.perfSize
const U = {
  uPhotos: { value: null }, uLabels: { value: null }, uCard: { value: null },
  uBg: { value: new THREE.Vector3(0x0d / 255, 0x0d / 255, 0x0c / 255) },   // raw sRGB in, raw out
  uMirror: { value: 1 }, uS: { value: 0 }, uHead: { value: HEAD }, uPerfK: PERFK,
  uFogNear: { value: 1400 }, uFogFar: { value: 2100 }, uBackDim: { value: 0.8 }, uNear: { value: 300 },
  uPZoom: { value: 1.095 }, uPar: { value: new THREE.Vector2(0.4, 0) },
  uSlitC: { value: 1e5 }, uSlitDraw: { value: 0 }, uStar: { value: -1e5 }, uCardOn: { value: 0 },
  uTailC: { value: 1e5 }, uTailA: { value: 0 },
  uEndA: { value: 1 }, uDevOn: { value: 0 }, uDevC: { value: 1e5 }, uDevSoft: { value: 0.35 }, uCardJ0: { value: -1e5 }, uGlow: { value: 0 },
  uUI: { value: null }, uFlipOn: { value: new THREE.Vector3() },
  uRes: { value: new THREE.Vector2(1, 1) }, uG: { value: 0 }, uBottomPx: { value: 280 },
};
const mat = new THREE.ShaderMaterial({
  vertexShader: vert, fragmentShader: frag, uniforms: U,
  transparent: true, side: THREE.DoubleSide, depthWrite: true, depthTest: true,
});
export const mesh = new THREE.Mesh(geo, mat);
mesh.frustumCulled = false;

// debug: the spine itself
const spineGeo = new THREE.BufferGeometry();
const spineArr = new Float32Array(NS * 3);
spineGeo.setAttribute("position", new THREE.BufferAttribute(spineArr, 3).setUsage(THREE.DynamicDrawUsage));
const spineLine = new THREE.Line(spineGeo, new THREE.LineBasicMaterial({ color: 0xf24219, depthTest: false, transparent: true }));
spineLine.frustumCulled = false;
spineLine.renderOrder = 2;
spineLine.visible = false;

// ---------- textures ----------
function loadImage(src) {
  return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = src; });
}
function roundRect(g, x, y, w, h, r) {
  g.beginPath(); g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
function canvasTex(cv) {
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.NoColorSpace;
  t.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  t.needsUpdate = true;
  return t;
}
function buildPhotoAtlas(images) {
  const tw = 312, th = Math.round((312 * WIN.h) / WIN.w);
  const cv = document.createElement("canvas");
  cv.width = tw * 4; cv.height = th * 3;
  const g = cv.getContext("2d");
  g.fillStyle = "#121211"; g.fillRect(0, 0, cv.width, cv.height);
  images.forEach((im, i) => {
    const x = (i % 4) * tw, y = Math.floor(i / 4) * th;
    const s = Math.max(tw / im.width, th / im.height);
    const w = im.width * s, h = im.height * s;
    g.save(); g.beginPath(); g.rect(x, y, tw, th); g.clip();
    g.drawImage(im, x + (tw - w) / 2, y + (th - h) / 2, w, h);
    g.restore();
  });
  return canvasTex(cv);
}
function buildLabelAtlas() {
  const S = 2, cv = document.createElement("canvas");
  cv.width = CW * S * 4; cv.height = LH * S * 10;
  const g = cv.getContext("2d");
  g.scale(S, S);
  g.font = '500 9.5px "JetBrains Mono", monospace';
  g.textBaseline = "middle";
  for (let i = 0; i < LABELS; i++) {
    const x = (i % 4) * CW, y = Math.floor(i / 4) * LH;
    const label = `${i + 1}A`;
    g.textAlign = "center"; g.fillStyle = "#00ff00";
    g.fillText(label, x + CW / 2 + 5, y + LH / 2 - 3);
    const tw = g.measureText(label).width;
    g.textAlign = "right"; g.fillStyle = "#ff0000";
    g.fillText("▸", x + CW / 2 + 5 - tw / 2 - 4, y + LH / 2 - 3);
  }
  return canvasTex(cv);
}
function wrap(g, text, maxW) {
  const words = text.split(" "), lines = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (g.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t;
  }
  if (line) lines.push(line);
  return lines;
}
// the three scan cards (Figma 341:597, same as .scan-card in the site) — 455 × 584 each, side by side
const CARDS = [
  ["STEP 01 / 03 · CONTENT FOR EVERY STAGE", "AWARENESS", "Story-led hooks and points of view that stop the scroll.", "The right buyers start to recognise you."],
  ["STEP 02 / 03 · CONTENT FOR EVERY STAGE", "AUTHORITY", "Breakdowns, behind the scenes and deep dives that prove you know the problem.", "Interest turns into trust, and signals warm up."],
  ["STEP 03 / 03 · CONTENT FOR EVERY STAGE", "CONVERSION", "Case studies, demos and client wins your sales team can send.", "Signals route to sales as real conversations."],
];
function buildCardFace() {
  const S = 2, cv = document.createElement("canvas");
  cv.width = CARD_W * S * 3; cv.height = CARD_H * S;
  const g = cv.getContext("2d");
  CARDS.forEach(([step, title, text, foot], n) => {
    g.setTransform(S, 0, 0, S, CARD_W * S * n, 0);
    drawCardFace(g, step, title, text, foot);
  });
  return canvasTex(cv);
}
function drawCardFace(g, step, title, text, foot) {
  const sx = CARD_W / 170, sy = CARD_H / 214;
  roundRect(g, 0, 0, CARD_W, CARD_H, 5 * sx); g.fillStyle = "#2b2b29"; g.fill();
  g.fillStyle = "#0d0d0c";
  const ys = [7, 29, 51, 77, 99, 121, 147, 169, 191];
  for (const x of [7, 156]) for (const y of ys) { roundRect(g, x * sx, y * sy, 7 * sx, 16 * sy, 1.2 * sx); g.fill(); }
  roundRect(g, 21 * sx, 7 * sy, 128 * sx, 200 * sy, 7 * sx); g.fillStyle = "#0f0f0e"; g.fill();
  // window content (padding 1.75rem 1.5rem; flex column, gap .75rem)
  const wx = 0.12353 * CARD_W, wy = 0.03271 * CARD_H, ww = 0.75294 * CARD_W, wh = 0.93458 * CARD_H;
  const x0 = wx + 24, x1 = wx + ww - 24, y0 = wy + 28, y1 = wy + wh - 28, cw = x1 - x0;
  g.textAlign = "left"; g.textBaseline = "top";
  g.fillStyle = "#b8b3a9";
  g.font = '400 11px "JetBrains Mono", monospace';
  try { g.letterSpacing = "0.66px"; } catch (_) {}
  const [num, label] = step.split(" · ");
  g.fillText(num, x0, y0 + 3);                                       // top row: step left, label right
  g.textAlign = "right"; g.fillStyle = "#98938b"; g.fillText(label || "", x1, y0 + 3); g.textAlign = "left";
  try { g.letterSpacing = "0px"; } catch (_) {}
  g.fillStyle = "#faf6ee";
  g.font = '800 60px "Thunder", Impact, sans-serif';
  g.fillText(title, x0, y0 + 17.6 + 12 + 1);
  // no footer row any more (Figma 395:5285) — the text sits at the bottom
  const fy = y1 + 12;
  // body text sits right above the foot
  g.fillStyle = "#b8b3a9";
  g.font = '400 17px "Switzer", "Helvetica Neue", Arial, sans-serif';
  const tl = wrap(g, text, cw);
  const ty = fy - 12 - tl.length * 22.95;
  tl.forEach((l, i) => g.fillText(l, x0, ty + i * 22.95 + 2));
}

// the back of each card frame: same body + sprockets as the film, the window holds the UI
// the back of each card: a developed 4:5 print with the UI — no film any more
const PRINT_W = CH * 0.8;                                            // 171.2 × 214 card px = 4:5
function buildUIAtlas() {
  // Figma 395:5285 (460 × 575 print): STEP 01 / 03 and CONTENT FOR EVERY STAGE across the top
  // (space-between), the title under it, the line of text sat at the bottom; no footer row
  const k = CARD_H / CH, S = 2;
  const tw = PRINT_W * k, th = CH * k;                               // ≈ 467 × 584 css px
  const f = th / 575;                                                // Figma px → atlas px
  const cv = document.createElement("canvas");
  cv.width = Math.round(tw * S * 3); cv.height = Math.round(th * S);
  const g = cv.getContext("2d");
  const ls = (v) => { try { g.letterSpacing = `${v}px`; } catch (_) {} };
  CARDS.forEach(([step, title, text], n) => {
    g.setTransform(S, 0, 0, S, tw * S * n, 0);
    g.fillStyle = "#0a0a09"; g.fillRect(0, 0, tw, th);
    const pad = 32 * f, x0 = pad, x1 = tw - pad;
    const [num, label] = step.split(" · ");
    // top row: mono label 12 / 500, +0.24 tracking
    g.textBaseline = "top";
    g.font = `500 ${12 * f}px "JetBrains Mono", monospace`; ls(0.24 * f);
    g.textAlign = "left"; g.fillStyle = "#b8b3a9"; g.fillText(num, x0, pad);
    g.textAlign = "right"; g.fillStyle = "#98938b"; g.fillText(label || "", x1, pad);
    ls(0);
    // title: Thunder 90, cap top at y 77
    g.textAlign = "left"; g.textBaseline = "alphabetic"; g.fillStyle = "#faf6ee";
    g.font = `800 ${90 * f}px "Thunder", Impact, sans-serif`;
    const cap = g.measureText("H").actualBoundingBoxAscent || 63 * f;
    g.fillText(title, x0, 77 * f + cap);
    // text: Switzer 20 / 1.35, −0.2 tracking, its last line ending 40 above the bottom
    g.font = `400 ${20 * f}px "Switzer", "Helvetica Neue", Arial, sans-serif`; ls(-0.2 * f);
    g.fillStyle = "#b8b3a9"; g.textBaseline = "middle";
    const lh = 20 * 1.35 * f, lines = wrap(g, text, 330 * f);
    const yb = th - 40 * f;
    lines.forEach((l, i) => g.fillText(l, x0, yb - (lines.length - i) * lh + lh / 2 + 1 * f));
    ls(0);
  });
  return canvasTex(cv);
}

// ---------- the wall: three cards hung on a line, like prints in a studio ----------
// Once card 01 has landed (end of the pull) the ribbon hands over to three
// separate cards at exactly the same size. They sit on the page in a zig-zag
// (01 centre · 02 lower left · 03 lower right) and scroll with it, each at its
// own speed (parallax). 02 / 03 slide in a touch from their side as they come
// up and turn over from film to print. Star pins + one orange line run card to
// card and on into the statement (#ropes under the canvas, #board over it).
const wallVert = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
`;
const wallFrag = /* glsl */ `
  uniform sampler2D uPhotos;
  uniform sampler2D uUI;
  uniform vec3 uBg;
  uniform float uPerfK;     // sprocket hole size (controls)
  uniform float uPhoto;
  uniform float uTile;
  uniform float uPZoom;
  uniform vec2 uPar;
  uniform float uAlpha;
  varying vec2 vUv;
  const float CW = ${CW.toFixed(1)};
  const float CH = ${CH.toFixed(1)};
  const float PW = ${PRINT_W.toFixed(3)};
  float sdBox(vec2 p, vec2 b, float r) { vec2 d = abs(p) - (b - r); return length(max(d, 0.0)) + min(max(d.x, d.y), 0.0) - r; }
  void main() {
    vec2 q = vec2(vUv.x * PW, (1.0 - vUv.y) * CH);                  // card px, y down
    float aa = max(max(fwidth(q.x), fwidth(q.y)), 1e-3);
    vec3 col; float a;
    if (gl_FrontFacing) {
      // the film frame it was (same sprockets / window as the ribbon)
      vec2 f = q - vec2(0.5 * (PW - CW), 0.0);
      float sdb = sdBox(f - vec2(0.5 * CW, 0.5 * CH), vec2(0.5 * CW, 0.5 * CH), 5.0);
      a = clamp(0.5 - sdb / aa, 0.0, 1.0);
      col = vec3(0.169, 0.169, 0.161);
      col = mix(col, vec3(1.0), 0.07 * clamp(1.0 - abs(sdb + 0.5) / aa, 0.0, 1.0));
      float M = 7.0, ph = 7.0, mid = 10.0, g = 6.0;
      float pw = (CW - 2.0 * M - 2.0 * mid) / 3.0, hw = (pw - 2.0 * g) / 3.0, sdh = 1e5;
      for (int r = 0; r < 2; r++) {
        float ry = r == 0 ? M + 0.5 * ph : CH - M - 0.5 * ph;
        for (int k = 0; k < 3; k++) for (int i = 0; i < 3; i++) {
          vec2 ctr = vec2(M + float(k) * (pw + mid) + float(i) * (hw + g) + 0.5 * hw, ry);
          sdh = min(sdh, sdBox(f - ctr, vec2(0.5 * hw, 0.5 * ph) * uPerfK, 1.2 * uPerfK));
        }
      }
      col = mix(col, uBg, clamp(0.5 - sdh / aa, 0.0, 1.0));
      vec2 w0 = vec2(${WIN.x.toFixed(1)}, ${(WIN.y - LH).toFixed(1)}), ws = vec2(${WIN.w.toFixed(1)}, ${WIN.h.toFixed(1)});
      float inWin = clamp(0.5 - sdBox(f - (w0 + 0.5 * ws), 0.5 * ws, 7.0) / aa, 0.0, 1.0);
      vec2 t = (f - w0) / ws;
      vec2 puv = clamp(0.5 + (t - 0.5) / uPZoom + clamp(uPar, -1.0, 1.0) * 0.5 * (1.0 - 1.0 / uPZoom), 0.002, 0.998);
      vec2 tile = vec2(mod(uPhoto, 4.0), floor(uPhoto / 4.0));
      vec3 ph3 = texture2D(uPhotos, vec2((tile.x + puv.x) / 4.0, 1.0 - (tile.y + puv.y) / 3.0)).rgb;
      col = mix(col, ph3, inWin);
    } else {
      // seen from behind after the turn: the developed print with its UI
      vec2 b = vec2(PW - q.x, q.y);
      float sd = sdBox(b - vec2(0.5 * PW, 0.5 * CH), vec2(0.5 * PW, 0.5 * CH), ${(12 * CH / 575).toFixed(2)});   // radius 12 (Figma)
      a = clamp(0.5 - sd / aa, 0.0, 1.0);
      vec2 t = clamp(b / vec2(PW, CH), 0.001, 0.999);
      col = texture2D(uUI, vec2((uTile + t.x) / 3.0, 1.0 - t.y)).rgb;
      col = mix(col, vec3(0.184, 0.184, 0.180), clamp(1.0 - abs(sd + 0.75) / max(aa, 0.6), 0.0, 1.0));   // 1px #2f2f2e border
    }
    a *= uAlpha;
    if (a < 0.01) discard;
    gl_FragColor = vec4(col, a);
  }
`;
const wallGeo = new THREE.PlaneGeometry(PRINT_W * 1.12, CH * 1.12);
const WALL = [0, 1, 2].map((i) => {
  const m = new THREE.Mesh(wallGeo, new THREE.ShaderMaterial({
    vertexShader: wallVert, fragmentShader: wallFrag, transparent: true, side: THREE.DoubleSide,
    uniforms: {
      uPhotos: { value: null }, uUI: { value: null }, uBg: { value: new THREE.Vector3(0x0d / 255, 0x0d / 255, 0x0c / 255) },
      uPerfK: PERFK, uPhoto: { value: 0 }, uTile: { value: i }, uPZoom: { value: 1.095 }, uPar: { value: new THREE.Vector2() }, uAlpha: { value: 1 },
    },
  }));
  m.frustumCulled = false;
  m.visible = false;
  return { m, sx: 0, sy: 0, th: 0, a: 0 };
});

// page layout of the wall, in css px from the screen centre at the end of the pull
function wallLayout(sy) {
  const vw = window.innerWidth, vh = window.innerHeight, kr = REM / 16;
  const step = P.wallStep * vh, X = P.wallX * vw;
  const base = [[0, 0], [-X, step], [X, 2 * step]];
  const par = [P.wallPar1, P.wallPar2, P.wallPar3];
  const sc = lerp(1, P.wallScale, smooth(clamp01(sy / (vh * 0.14))));   // 01 lands full size, then all sit at 90%
  const cardH = CARD_H * kr * sc;
  for (let i = 0; i < 3; i++) {
    const w = WALL[i];
    w.sc = sc;
    const dy = base[i][1] - sy;
    w.sy = dy * (1 + par[i]);                                        // its own speed: layered scroll
    // 02 / 03 are prints already: they rise into place from below (a touch
    // faster than the page, easing in) and settle at a slight angle
    w.a = i === 0 ? 1 : smooth(clamp01(1 - w.sy / (vh * 0.75)));
    const side = i === 1 ? -1 : 1;
    w.sy += (1 - w.a) * (1 - w.a) * P.wallRise * vh;
    w.sx = base[i][0];
    w.th = Math.PI;
    w.rz = i === 0 ? 0 : side * deg(P.wallTilt + (1 - w.a) * P.wallTiltIn);
  }
  return { cardH, cardW: cardH * 0.8 };
}

let boardEl = null, ropesEl = null, ropes = [], pins = [];
const pinXY = [[0, 0], [0, 0], [0, 0]];
let boilT = 0, boilSeed = 0;
// Catmull-Rom through screen points → smooth polyline (with a faint hand wobble)
function ropeD(pts, seed) {
  let d = "";
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s <= 16; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / 16, t2 = t * t, t3 = t2 * t;
      const x = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
      const y = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
      const wob = 0;
      d += `${d ? "L" : "M"}${(x + wob).toFixed(1)} ${(y - wob * 0.6).toFixed(1)}`;
    }
  }
  return d;
}
// a marker stroke as a filled ribbon: thin start → full → thin end, with a
// pointed head while it is being drawn (prog < 1)
function taperD(pts, lw, prog) {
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
  const Lt = [], Rt = [];
  for (let i = 0; i < m; i++) {
    const a = P2[Math.max(0, i - 1)], b = P2[Math.min(m - 1, i + 1)];
    let tx = b[0] - a[0], ty = b[1] - a[1]; const l = Math.hypot(tx, ty) || 1; tx /= l; ty /= l;
    const s = S2[i];
    const hw = (lw / 2) * Math.pow(Math.min(1, s / (0.14 * Lf), (Lf - s) / (0.14 * Lf)), 0.6)
      * (prog < 1 ? Math.min(1, 0.12 + (Ld - s) / (0.05 * Lf)) : 1);
    Lt.push([P2[i][0] - ty * hw, P2[i][1] + tx * hw]); Rt.push([P2[i][0] + ty * hw, P2[i][1] - tx * hw]);
  }
  const pt = (q) => `${q[0].toFixed(1)} ${q[1].toFixed(1)}`;
  return "M" + Lt.map(pt).join(" L") + " L" + Rt.reverse().map(pt).join(" L") + " Z";
}
function ropePts(pts) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(n - 1, i + 2)];
    for (let s = 0; s <= 16; s++) {
      if (i > 0 && s === 0) continue;
      const t = s / 16, t2 = t * t, t3 = t2 * t;
      out.push([0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
        0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)]);
    }
  }
  return out;
}
function board(show, sy, L) {
  if (!boardEl) return;
  boardEl.style.visibility = show ? "visible" : "hidden";
  ropesEl.style.visibility = show ? "visible" : "hidden";
  if (!show) { if (window.__onqWall) window.__onqWall.on = false; return; }
  const vw = window.innerWidth, vh = window.innerHeight, kr = REM / 16;
  const cx = vw / 2, cy = vh / 2;
  // the wall cards' screen boxes, for the doodle corners in sections.js
  window.__onqWall = { on: true, cards: WALL.map((w) => ({ x: cx + w.sx, y: cy + w.sy, w: L.cardW, h: L.cardH, a: w.a })) };
  for (let i = 0; i < 3; i++) {
    const w = WALL[i];
    pinXY[i] = P.pinAt === "top" ? [cx + w.sx, cy + w.sy - L.cardH / 2] : [cx + w.sx - L.cardW / 2 + 6 * kr, cy + w.sy - L.cardH / 2 + 6 * kr];
  }
  boilT += 1 / 60;
  if (boilT > 1 / 8) { boilT = 0; boilSeed = (boilSeed + 1) % 997; }
  const jit = (i) => Math.sin(boilSeed * 12.9898 + i * 78.233) * 2.2;
  // pins: 01 as soon as you scroll on, 02 / 03 once they have turned over
  const pp = [smooth(clamp01(sy / (vh * 0.08))), smooth(clamp01((WALL[1].a - 0.85) / 0.15)), smooth(clamp01((WALL[2].a - 0.85) / 0.15))];
  const size = L.cardW * P.pinSize;
  pins.forEach((el, i) => {
    const t = pp[i];
    const s = t <= 0 ? 0 : 1 + 0.35 * Math.sin(Math.PI * t) * (1 - t) * 2 - (1 - t);
    el.style.opacity = t > 0 ? "1" : "0";
    // a paperclip (Figma 365:599) clipped over the card's top edge
    const ch = size * 59 / 44;
    el.setAttribute("width", size.toFixed(1));
    el.setAttribute("height", ch.toFixed(1));
    el.setAttribute("transform", `translate(${pinXY[i][0].toFixed(1)} ${pinXY[i][1].toFixed(1)}) rotate(${((1 - t) * -40 + jit(i) - 8).toFixed(2)}) scale(${Math.max(0, s).toFixed(3)}) translate(${(-size / 2).toFixed(1)} ${(-ch * 0.42).toFixed(1)})`);
  });
  // the line runs behind the cards (not hooked to the pins): out of 01 to the
  // right, one easy loop, all the way left to 02, across to 03, then off to the right
  const show2 = !!P.showLine;
  ropesEl.style.visibility = show2 ? "visible" : "hidden";
  if (!show2) return;
  // it hangs on the clips: the line runs through each card's clip (behind the
  // card, under the clip), loops between them and leaves to the right after 03
  const [A, B, C] = pinXY;
  const lw = P.lineW * kr, lp = P.loop;
  const ab = [A, [A[0] + lp * 0.3 * vw, A[1] - 0.04 * vh], [A[0] + lp * 0.36 * vw, A[1] + 0.26 * vh], [lerp(A[0], B[0], 0.55), lerp(A[1], B[1], 0.7)], B];
  const bc = [B, [B[0] - lp * 0.1 * vw, B[1] + 0.16 * vh], [lerp(B[0], C[0], 0.45), lerp(B[1], C[1], 0.8)], C];
  const co = [C, [C[0] + 0.22 * vw, C[1] - 0.02 * vh], [vw + 0.25 * vw, C[1] + 0.22 * vh]];
  const prog = [
    smooth(clamp01((WALL[1].a - 0.05) / 0.9)),
    smooth(clamp01((WALL[2].a - 0.05) / 0.9)),
    smooth(clamp01((-WALL[2].sy + vh * 0.05) / (vh * 0.45))),
  ];
  [ab, bc, co].forEach((pts, i) => {
    const el = ropes[i];
    if (!el) return;
    el.setAttribute("d", taperD(ropePts(pts), lw, prog[i]));
    el.style.opacity = prog[i] > 0 ? "1" : "0";
  });
}

// ---------- the base shapes (orbit arc ↔ coil), same maths as the site ----------
const _R = new THREE.Vector3(), _T = new THREE.Vector3(), _C = new THREE.Vector3(), _Tv = new THREE.Vector3();
const _U = new THREE.Vector3(), _N = new THREE.Vector3(), _F = new THREE.Vector3(), _A = new THREE.Vector3(0, 0, 1);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qx = new THREE.Quaternion();
const XA = new THREE.Vector3(1, 0, 0);
function placePose(c, e, outP, outQ) {
  const ra = RA / Math.max(1e-4, 1 - intro.flat);
  const r = 1 / lerp(1 / ra, 1 / P.radius, e);
  const p = (P.pitch / TAU) * Math.pow(e, 0.7);
  const eTip = Math.pow(e, 1.1);
  const al = deg(P.tilt) * eTip;
  const be = (Math.PI / 2) * eTip;
  const s = c * lerp(SPACING_A, SPACING_H, e);
  const kf = P.funnel > 0 ? (-Math.log(1 - Math.min(0.9, P.funnel)) / TAU) * eTip : 0;
  let phi = s / r, rr = r;
  if (kf > 1e-5) {
    const arg = Math.max(0.03, 1 - (kf * s) / r);
    phi = -Math.log(arg) / kf;
    rr = r * arg;
  }
  const sn = Math.sin(phi), cs = Math.cos(phi);
  _R.set(sn, cs, 0);
  _T.set(cs - kf * sn, -sn - kf * cs, 0);
  _C.set(rr * sn, rr * cs - r, 0).addScaledVector(_A, p * phi);
  _Tv.copy(_T).multiplyScalar(rr).addScaledVector(_A, p).normalize();
  _U.copy(_R).multiplyScalar(Math.cos(be)).addScaledVector(_A, -Math.sin(be));
  _U.addScaledVector(_Tv, -_U.dot(_Tv)).normalize();
  _N.crossVectors(_Tv, _U);
  _m.makeBasis(_Tv, _U, _N);
  _q.setFromRotationMatrix(_m);
  _qx.setFromAxisAngle(XA, al);
  _C.applyQuaternion(_qx);
  _N.applyQuaternion(_qx);
  _q.premultiply(_qx);
  const fl = Math.sin(Math.PI * e);
  _F.copy(F_AE).lerp(F_H, eTip);
  outP.copy(_F).add(_C).addScaledVector(_N, fl * P.lift);
  outQ.copy(_q);
  return phi;
}
// strip position (frames) of the coil's front point `turns` turns below the focus
function cAtTurns(turns) {
  const r = P.radius, kf = P.funnel > 0 ? -Math.log(1 - Math.min(0.9, P.funnel)) / TAU : 0;
  const phi = TAU * turns;
  const s = kf > 1e-5 ? (r * (1 - Math.exp(-kf * phi))) / kf : r * phi;
  return s / SPACING_H;
}

// ---------- unspool: relax the coil past D, then level the line ----------
const _oP = new THREE.Vector3(), _oQ = new THREE.Quaternion(), _oQi = new THREE.Quaternion();
const _rel = new THREE.Quaternion(), _relS = new THREE.Quaternion(), _d = new THREE.Vector3();
const _nP = new THREE.Vector3(), _nQ = new THREE.Quaternion(), _tmp = new THREE.Vector3();
const QI = new THREE.Quaternion();
// per-frame spacing on the straight run (pull mode): frames J0, J0−1, J0−2 are the cards
const FF = { on: false, S: 0, J0: 0, f: [1, 1, 1, 1] };
function frameFactor(cm, grow) {
  if (!FF.on) return 1 + grow;
  const i = FF.J0 - Math.floor(cm - FF.S + 0.5);
  return FF.f[Math.max(0, Math.min(3, i))];
}
function relaxFrom(kD, cD, ramp, amt, grow = 0) {
  _oP.copy(SP[kD]); _oQ.copy(SQ[kD]);
  _nP.copy(SP[kD]); _nQ.copy(SQ[kD]);
  for (let k = kD; k < NS - 1; k++) {
    // the original step k → k+1, in the frame of k
    _oQi.copy(_oQ).invert();
    _rel.copy(_oQi).multiply(SQ[k + 1]);
    _d.copy(SP[k + 1]).sub(_oP).applyQuaternion(_oQi);
    // remember the original k+1 before it is overwritten
    _oP.copy(SP[k + 1]); _oQ.copy(SQ[k + 1]);
    const cm = cOf(k + 0.5);
    const lam = amt * smooth(clamp01((cm - cD) / Math.max(0.05, ramp)));
    _relS.copy(QI).slerp(_rel, 1 - lam);
    const len = _d.length();
    _d.lerp(_tmp.set(len, 0, 0), lam);
    // the straight run can open its gaps: longer steps, same frame width (gaps are empty)
    const gw = 1 + (frameFactor(cm, grow) - 1) * smooth(clamp01((cm - cD) / Math.max(0.05, ramp)));
    _d.multiplyScalar(gw);
    SPC[k + 1] *= gw;
    // integrate: same step length, less turning
    _nP.add(_d.applyQuaternion(_nQ));
    _nQ.multiply(_relS);
    SP[k + 1].copy(_nP); SQ[k + 1].copy(_nQ);
  }
}
function sampleSpine(c, out, outQ) {
  const f = clamp01((c + W) / (2 * W)) * (NS - 1);
  const k = Math.min(NS - 2, Math.floor(f)), t = f - k;
  out.copy(SP[k]).lerp(SP[k + 1], t);
  if (outQ) outQ.copy(SQ[k]).slerp(SQ[k + 1], t);
  return out;
}


// ---------- per-frame ----------
const FLIP = [0, 1, 2].map(() => ({ on: false, c: new THREE.Vector3(), q: new THREE.Quaternion(), pop: new THREE.Vector3() }));
const _G = new THREE.Vector3(), _Qr = new THREE.Quaternion(), _Rc = new THREE.Quaternion(), _t = new THREE.Vector3();
const _qF = new THREE.Quaternion(), _qS = new THREE.Quaternion(), _fc = new THREE.Vector3(), _fa = new THREE.Vector3(), _ft = new THREE.Vector3(), _fr = new THREE.Vector3();
const _ax = new THREE.Vector3(), _ay = new THREE.Vector3(), _v0 = new THREE.Vector3(), _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3();
export const out = { zoom: 1, Zc: 1, Zf: 1, S: 0, J0: 0, mEnd: 0, finalCardHpx: 584, thFlip: [0, 0, 0] };
let last = null;

export async function init(ctx) {
  ({ P, intro, world, F_A, camera, renderer } = ctx);
  ctx.scene.add(mesh);
  ctx.scene.add(spineLine);
  boardEl = document.getElementById("board");
  ropesEl = document.getElementById("ropes");
  ropes = [document.getElementById("rope12"), document.getElementById("rope23"), document.getElementById("rope3d")];
  WALL.forEach((w) => ctx.scene.add(w.m));
  pins = [...document.querySelectorAll("#board .pin")];
  try {
    await Promise.all([
      document.fonts.load('500 10px "JetBrains Mono"'), document.fonts.load('400 11px "JetBrains Mono"'),
      document.fonts.load('800 60px "Thunder"'), document.fonts.load('400 17px "Switzer"'),
    ]);
  } catch (_) {}
  U.uPhotos.value = buildPhotoAtlas(ctx.images);
  U.uLabels.value = buildLabelAtlas();
  U.uCard.value = buildCardFace();
  U.uUI.value = buildUIAtlas();
  WALL.forEach((w) => { w.m.material.uniforms.uPhotos.value = U.uPhotos.value; w.m.material.uniforms.uUI.value = U.uUI.value; });
}
export function setVisible(v) {
  mesh.visible = v;
  spineLine.visible = v && !!P.ribbonSpine;
  if (!v) WALL.forEach((w) => (w.m.visible = false));
  if (!v && boardEl) { boardEl.style.visibility = "hidden"; ropesEl.style.visibility = "hidden"; }
}

/* fr: { T, St, Ur, SC, rem, par } — T morph 0..1 · St time spin (frames) · Ur pull 0..1 · SC cards 0..1 */
export function update(fr) {
  PERFK.value = P.perfSize ?? 0.55;
  const { T, St, Ur } = fr;
  const SC = 0;                                // (v26 zoom-out layout retired: the wall takes over)
  const sy = Math.max(0, fr.sy || 0);          // scroll past the end of the pull (px)
  const WALLON = sy > 0.5;
  REM = fr.rem;
  const TE = sineInOut(T);
  const cD = cAtTurns(P.depart);
  const cRef = cD + P.ramp;
  // the film has an END: in the spiral it sits at the back of the turn (cRest);
  // the pull runs the film on until that end has come round the right side,
  // past the front point D and out along the straight run to cTarget
  const cTarget = cRef + P.rowLead + 3;
  const cRest = cAtTurns(P.depart - P.endBack);
  const F = cTarget - cRest;
  const a = mod(cTarget - St - F - 0.5, 1);                          // keeps the end on a frame edge
  const S = intro.s + St + F * sineInOut(Ur) + a * smooth(clamp01((Ur - 0.35) / 0.5));
  const mEnd = cTarget - St - F - a;                                  // material position of the end (≡ ½)
  const endA = lerp(clamp01(a * 4), 1, smooth(clamp01(Ur * 3)));      // while it spins the end takes frames back

  // ---- spine: orbit ↔ coil ----
  if (P.spiralCentre) {
    // the finished spiral (top turns … the film's end) sits centred on screen
    F_H.set(0, 0, 0);
    const sg = (CH * 1.12) / 2;
    placePose(cAtTurns(-P.spiralTop), 1, _v0, _Qr);
    const yTop = _v0.y + sg + LH * 1.12;
    placePose(cAtTurns(P.depart - P.endBack), 1, _v1, _Qr);
    F_H.set(0, -(yTop + _v1.y - sg) / 2, 0);
  } else F_H.set(0, P.focusY, 0);
  F_AE.set(0, lerp(0, F_A.y, intro.drop), 0);
  const cTop = cAtTurns(-P.spiralTop);
  const L = P.wave;
  for (let k = 0; k < NS; k++) {
    const c = cOf(k);
    const w = Math.min(Math.abs(c) / WAVE_SPAN, 1);
    const e = sineInOut(clamp01(T * (1 + L) - L * w));
    const phi = placePose(c, e, SP[k], SQ[k]);
    SIG[k] = lerp(1, 1.12, e);
    SPC[k] = lerp(SPACING_A, SPACING_H, e);
    EK[k] = e;
    const far = smooth(clamp01((Math.abs(phi) - Math.PI * 0.85) / (Math.PI * 0.6)));
    ALP[k] = smooth(clamp01((W - Math.abs(c)) / 4)) * (1 - far * (1 - smooth(clamp01((e - 0.35) / 0.55))));
    ALP[k] *= 1 - e * (1 - smooth(clamp01((c - (cTop - 1.5)) / 1.5)));   // finite spiral: top turns fade
  }

  // ---- zoom, spacing of the cards, the 3-card layout, the turns ----
  const mirror = P.ribbonDir !== "ltr";
  const kr = REM / 16;
  const wpp = world.h / window.innerHeight;
  const Zc = (CARD_H * kr * wpp) / (CH * 1.12);                        // frames as big as the card
  const zoomS = lerp(P.zoomOrbit, P.zoomSpiral, TE);
  const ez = sineInOut(clamp01(Ur / P.ribbonZoomEnd));
  let zoom = Math.exp(lerp(Math.log(zoomS), Math.log(Zc), ez));
  const seg = (x, a0, b0) => smooth(clamp01((x - a0) / (b0 - a0)));
  const sp = SPACING_H, Wpx = window.innerWidth;
  const cwC = (CW / CH) * CARD_H * kr;                                // card width on screen at Zc (px)
  const Zf = Zc * (P.finalW * kr) / cwC;                              // zoom of the final layout
  const e1 = seg(SC, 0.05, 0.48), e2 = seg(SC, 0.52, 0.88);           // card 02 / card 03 pulled in
  const zoomB = Math.exp(lerp(Math.log(Zc), Math.log(Zf), e1));
  const cwB = cwC * zoomB / Zc;
  const pitchF = (P.finalW + P.finalGap) * kr;                         // px between card centres at the end
  const x1s = -pitchF * e1;                                            // card 01 on screen (px from centre)
  if (SC > 0) zoom = zoomB;
  // while card 01 lands, the next one waits just beyond the right edge
  const dA = Math.max(sp, ((Wpx / 2 + cwC * (0.5 + P.hideNext)) * wpp) / Zc);
  const dT = lerp(sp, dA, smooth(clamp01(Ur / Math.max(0.05, P.gapGrow))));
  const dF = (pitchF * wpp) / Zf;
  const d12 = lerp(dT, dF, e1);
  const x2s = x1s + (d12 * zoomB) / wpp;
  const d23h = Math.max(dT, ((Wpx / 2 + cwB * (0.5 + P.hideNext) - x2s) * wpp) / zoomB);
  const d23 = lerp(d23h, dF, e2);
  const d34 = lerp(d23, Math.max(d23, (2 * Wpx * wpp) / zoomB), seg(SC, 0, 0.3));
  const f1 = d12 / sp, f2 = Math.max(0.95, (2 * d23) / sp - f1), f3 = Math.max(0.95, (2 * d34) / sp - f2);
  FF.on = true; FF.S = S; FF.J0 = mEnd - 0.5; FF.f[0] = f1; FF.f[1] = f1; FF.f[2] = f2; FF.f[3] = f3;
  const thFlip = [
    Math.PI * sineInOut(clamp01((Ur - P.flipStart) / Math.max(0.01, P.flipEnd - P.flipStart))),
    Math.PI * sineInOut(clamp01((SC - 0.3) / 0.2)),
    Math.PI * sineInOut(clamp01((SC - 0.68) / 0.2)),
  ];
  if (T > 0.5 || Ur > 0) {
    const kD = Math.max(0, Math.min(NS - 2, Math.round((cD + W) * SEG)));
    // the run past D is straight from the start (there is no film there yet)
    relaxFrom(kD, cD, P.ramp, 1, 0);
    // level the line; the END of the film is drawn to its place on screen —
    // the coil moves (up) around it while it comes round the side to the front
    const wA = sineInOut(clamp01(Ur / P.ribbonAlignEnd));
    sampleSpine(cRef, _v0, _Qr);
    _Rc.copy(_Qr).invert();
    _G.set((mirror ? -1 : 1) * (x1s * wpp) / zoom, 0, 0);
    _Qr.identity().slerp(_Rc, wA);
    sampleSpine(Math.min(cTarget, mEnd + S) - 0.5, _v1);
    _t.copy(_v1).applyQuaternion(_Qr);
    _t.subVectors(_G, _t).multiplyScalar(sineInOut(clamp01(Ur / P.trackEnd)));
    for (let k = 0; k < NS; k++) {
      SP[k].applyQuaternion(_Qr).add(_t);
      SQ[k].premultiply(_Qr);
    }
    // ---- flush: while card 01 comes forward, the rest of the coil swirls
    // round its own axis, its turns spread apart and it sinks back into the
    // dark, staying centred behind the card (like water down a drain) ----
    const fl = P.flushOn ? smooth(clamp01((Ur - P.flushStart) / Math.max(0.05, 1 - P.flushStart))) : 0;
    if (fl > 0) {
      const al = deg(P.tilt);
      _qF.setFromAxisAngle(XA, al);
      _fc.set(0, -P.radius, 0).applyQuaternion(_qF).add(F_H).applyQuaternion(_Qr).add(_t);   // the coil's axis …
      _fa.set(0, 0, 1).applyQuaternion(_qF).applyQuaternion(_Qr).normalize();               // … and its direction
      _ft.set(0, 0, -P.flushDepth);                                                         // where it sinks to
      for (let k = 0; k < NS; k++) {
        const c = cOf(k);
        if (c >= cD) break;
        const w = fl * smooth(clamp01((cD - c) / Math.max(0.2, P.flushBlend)));
        if (w <= 0) continue;
        _fr.copy(SP[k]).sub(_fc);
        const along = _fr.dot(_fa);
        _fr.addScaledVector(_fa, -along);                          // radial part
        _qS.setFromAxisAngle(_fa, w * P.flushSpin * (1 + Math.abs(along) / 900));
        _fr.applyQuaternion(_qS).multiplyScalar(1 + w * P.flushWiden);
        SP[k].copy(_fc).lerp(_ft, w).addScaledVector(_fa, along * (1 + w * P.flushSpread)).add(_fr);
        SQ[k].premultiply(_qS);
        ALP[k] *= 1 - w * P.flushFade;
      }
    }
  }

  // ---- write the mesh (the cards turn over about their own vertical centre line) ----
  const sgn = mirror ? -1 : 1;
  const J0 = mEnd - 0.5;
  for (let i = 0; i < 3; i++) {
    const fc = FLIP[i];
    fc.on = thFlip[i] > 0;
    if (!fc.on) continue;
    sampleSpine(J0 - i + S, fc.c, _Qr);
    _ax.set(0, 1, 0).applyQuaternion(_Qr);
    fc.q.setFromAxisAngle(_ax, thFlip[i] * P.flipDir);
    fc.pop.set(0, 0, 1).applyQuaternion(_Qr).multiplyScalar(Math.sin(thFlip[i]) * P.flipPop * wpp / zoom);
  }
  const fadeRest = 1 - smooth(clamp01(SC / 0.2));
  for (let k = 0; k < NS; k++) {
    const p = SP[k], q = SQ[k], sg = SIG[k];
    _ay.set(0, 1, 0).applyQuaternion(q);
    const up = sg * (CH / 2 + LH), dn = sg * (CH / 2);
    _v1.copy(p).addScaledVector(_ay, up);
    _v2.copy(p).addScaledVector(_ay, -dn);
    const ci = J0 - Math.floor(cOf(k) - S + 0.5);
    if (ci >= 0 && ci <= 2 && FLIP[ci].on) {
      const fc = FLIP[ci];
      _v1.sub(fc.c).applyQuaternion(fc.q).add(fc.c).add(fc.pop);
      _v2.sub(fc.c).applyQuaternion(fc.q).add(fc.c).add(fc.pop);
    }
    const i0 = 6 * k;
    posArr[i0] = sgn * _v1.x; posArr[i0 + 1] = _v1.y; posArr[i0 + 2] = _v1.z;
    posArr[i0 + 3] = sgn * _v2.x; posArr[i0 + 4] = _v2.y; posArr[i0 + 5] = _v2.z;
    infoArr[i0] = infoArr[i0 + 3] = SPC[k] / sg;
    infoArr[i0 + 1] = infoArr[i0 + 4] = ALP[k] * (ci >= 3 ? fadeRest : 1);
    infoArr[i0 + 2] = infoArr[i0 + 5] = EK[k];
    spineArr[3 * k] = sgn * p.x; spineArr[3 * k + 1] = p.y; spineArr[3 * k + 2] = p.z;
  }
  posAttr.needsUpdate = true;
  infoAttr.needsUpdate = true;
  spineGeo.attributes.position.needsUpdate = true;
  spineLine.visible = !!P.ribbonSpine;

  U.uMirror.value = mirror ? 1 : 0;
  U.uS.value = S;
  U.uHead.value = mEnd - 0.5;
  U.uEndA.value = endA;
  U.uDevOn.value = 0;
  U.uFlipOn.value.set(FLIP[0].on ? 1 : 0, FLIP[1].on ? 1 : 0, FLIP[2].on ? 1 : 0);
  U.uCardJ0.value = mEnd - 0.5;
  U.uBackDim.value = P.backDim * (1 - ez);
  U.uSlitC.value = 1e5; U.uSlitDraw.value = 0; U.uCardOn.value = 0; U.uTailA.value = 0;
  if (fr.par != null) U.uPar.value.set(fr.par, 0);
  U.uPZoom.value = 1 + 0.22 * (P.imgParallax ?? 0.43);
  // ---- the wall (after the pull): three separate cards at the landing size ----
  const Lw = wallLayout(sy);
  if (WALLON) { mesh.visible = false; spineLine.visible = false; zoom = Zc; }
  else mesh.visible = true;
  const wz = wpp / Zc;
  for (let i = 0; i < 3; i++) {
    const w = WALL[i], m = w.m;
    m.visible = WALLON;
    if (!WALLON) continue;
    m.position.set(w.sx * wz, -w.sy * wz, Math.sin(w.th) * P.flipPop * wz);
    m.rotation.set(0, w.th * P.flipDir, -(w.rz || 0));
    m.scale.setScalar(w.sc || 1);
    const u = m.material.uniforms;
    u.uPhoto.value = mod(J0 - i + 5, PHOTOS.length);
    u.uPar.value.copy(U.uPar.value);
    u.uPZoom.value = U.uPZoom.value;
  }
  const allAbove = WALLON && WALL.every((w) => w.sy + Lw.cardH / 2 < -window.innerHeight / 2 - 40);
  Object.assign(out, { zoom, Zc, Zf, S, J0, mEnd, thFlip, SC, sgn, wpp, wall: WALLON, sy, L: Lw, allAbove, finalCardHpx: Lw.cardH });
  return out;
}

/* after main.js has placed the camera: depth fades + the pins / line overlay */
export function post(camD, gradients) {
  U.uFogNear.value = camD + 40;
  U.uFogFar.value = camD + 760;
  U.uNear.value = camD * 0.3;
  if (gradients) {
    U.uRes.value.copy(gradients.res);
    U.uG.value = gradients.g;
    U.uBottomPx.value = gradients.bottomPx;
  }
  board(!!out.wall, out.sy, out.L);
}

/* hover: which frame is under the pointer (null in the gaps / past the end) */
export function frameAt(ray) {
  if (out.wall) {
    const hit = ray.intersectObjects(WALL.map((w) => w.m), false)[0];
    return hit ? { j: WALL.findIndex((w) => w.m === hit.object) } : null;
  }
  if (!mesh.visible) return null;
  const hit = ray.intersectObject(mesh, false)[0];
  if (!hit) return null;
  const k = Math.floor(hit.faceIndex / 2);
  const m = cOf(k + 0.5) - out.S;
  const j = Math.floor(m + 0.5);
  if (m > out.mEnd) return null;
  const du = Math.abs(m - j) * (SPC[k] / SIG[k]);
  return du < CW / 2 ? { j } : null;
}
