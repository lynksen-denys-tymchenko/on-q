// ON-Q hero + film spiral. One tag in Webflow loads everything:
//   <script type="module" src=".../src/boot.js"></script>
// The page supplies the hero text (#hero); the decorative layers are created here.
const url = (p) => new URL(p, import.meta.url).href;
const add = (tag, props, parent = document.head) => parent.appendChild(Object.assign(document.createElement(tag), props));
const load = (tag, props) => new Promise((ok, fail) => add(tag, { ...props, onload: ok, onerror: fail }));

// 1rem = 1/90 of the layout width (1/40 on phones): the 3D scene and the text share this grid
const root = document.documentElement;
const setRem = () => { const w = root.clientWidth; root.style.fontSize = w / (w <= 760 ? 40 : 90) + "px"; };
setRem();
addEventListener("resize", setRem);

const css = Promise.all([
  load("link", { rel: "stylesheet", href: url("scene.css") }),
  load("link", { rel: "stylesheet", href: url("sections.css") }),
  load("link", { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap" }),
]);

const GSAP = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.13.0/";
const script = (src) => load("script", { src });
if (!window.gsap) await script(GSAP + "gsap.min.js");
await Promise.all([
  window.ScrollTrigger || script(GSAP + "ScrollTrigger.min.js"),
  window.SplitText || script(GSAP + "SplitText.min.js"),
  window.Lenis || script("https://unpkg.com/lenis@1.1.13/dist/lenis.min.js"),
  css,
]);

document.body.insertAdjacentHTML("afterbegin", `
<svg class="sr-defs" width="0" height="0" aria-hidden="true" focusable="false">
    <defs>
      <filter id="boil-0" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="2" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4"/></filter>
      <filter id="boil-1" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="9" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4"/></filter>
      <filter id="boil-2" x="-10%" y="-10%" width="120%" height="120%"><feTurbulence type="fractalNoise" baseFrequency="0.04" numOctaves="2" seed="17" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="2.4"/></filter>
      <!-- gooey CTA: blur the two blobs together, crush alpha back to a hard edge -->
      <filter id="one-morph"><feColorMatrix in="SourceGraphic" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 255 -140"/></filter>
      <filter id="goo-cta" x="-10%" y="-30%" width="120%" height="160%" color-interpolation-filters="sRGB"><feGaussianBlur in="SourceGraphic" stdDeviation="5" result="b"/><feColorMatrix in="b" type="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 24 -11"/></filter>
    </defs>
  </svg>
<svg class="rb-ropes" id="ropes" aria-hidden="true"><path id="rope12" class="rb-rope" d=""/><path id="rope23" class="rb-rope" d=""/><path id="rope3d" class="rb-rope" d=""/></svg>
<canvas id="gl" aria-hidden="true"></canvas>
<svg class="rb-board" id="board" aria-hidden="true">${`<image class="pin" href="${url("../assets/svg/icon-paperclip.svg")}" width="44" height="59"/>`.repeat(3)}</svg>
<div class="guides" aria-hidden="true"><span></span><span></span><span></span></div>
<div class="guides-mid" aria-hidden="true"><span></span></div>
<div class="fade" id="fade" aria-hidden="true"></div>
<div class="grain" aria-hidden="true"></div>
<div class="loader" id="loader"><span>Loading film…</span></div>`);
if (!document.getElementById("track")) add("div", { id: "track", className: "track" }, document.body);

// decorative pieces go in before the scripts that measure them
const { default: decor } = await import(url("decor.js"));
document.querySelectorAll("[data-decor]").forEach((el) => {
  el.outerHTML = decor[el.dataset.decor].replaceAll("{{base}}", url("../"));
});
// Webflow does not allow style attributes, so per-element CSS variables arrive as data-vars
document.querySelectorAll("[data-vars]").forEach((el) => (el.style.cssText += el.dataset.vars));
// Webflow turns <button> into a link; restore real buttons so a click never jumps to the top
document.querySelectorAll('a[type="button"]').forEach((a) => {
  const b = document.createElement("button");
  for (const { name, value } of a.attributes) if (name !== "href") b.setAttribute(name, value);
  b.append(...a.childNodes);
  a.replaceWith(b);
});
// a picture not yet chosen in Webflow falls back to the original; a chosen asset wins
document.querySelectorAll("img[data-fallback]").forEach((img) => {
  const src = img.getAttribute("src");
  if (src && !src.includes("placeholder") && !/^[\w-]+\.(jpg|svg)$/.test(src)) return;
  img.removeAttribute("srcset");
  img.loading = "eager";
  img.src = url("../" + img.dataset.fallback);
});
// slider thumbnails follow the slide images set in Webflow
const slides = document.querySelectorAll(".work__slide img");
document.querySelectorAll(".work__thumb img").forEach((img, i) => slides[i] && (img.src = slides[i].currentSrc || slides[i].src));

await import(url("main.js"));
await import(url("sections.js"));
