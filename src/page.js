// Loader for inner pages (no 3D film). One tag in Webflow:
//   <script type="module" src=".../src/page.js"></script>
const url = (p) => new URL(p, import.meta.url).href;
const add = (tag, props, parent = document.head) => parent.appendChild(Object.assign(document.createElement(tag), props));
const load = (tag, props) => new Promise((ok, fail) => add(tag, { ...props, onload: ok, onerror: fail }));

// same fluid grid as the home page: 1rem = 1/90 of the layout width
const root = document.documentElement;
const setRem = () => { const w = root.clientWidth; root.style.fontSize = w / (w <= 760 ? 40 : 90) + "px"; };
setRem();
addEventListener("resize", setRem);

const css = Promise.all(["scene.css", "sections.css", "hiw.css"].map((f) => load("link", { rel: "stylesheet", href: url(f) }))
  .concat(load("link", { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;500&display=swap" })));

const GSAP = "https://cdnjs.cloudflare.com/ajax/libs/gsap/3.13.0/";
const script = (src) => load("script", { src });
if (!window.gsap) await script(GSAP + "gsap.min.js");
await Promise.all([
  window.ScrollTrigger || script(GSAP + "ScrollTrigger.min.js"),
  window.SplitText || script(GSAP + "SplitText.min.js"),
  window.Lenis || script("https://unpkg.com/lenis@1.1.13/dist/lenis.min.js"),
  css,
]);
const { gsap, ScrollTrigger, Lenis } = window;
gsap.registerPlugin(ScrollTrigger);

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
<div class="guides" aria-hidden="true"><span></span><span></span><span></span></div>
<div class="grain" aria-hidden="true"></div>`);

const { default: shared } = await import(url("decor.js"));
const { default: page } = await import(url("hiw-decor.js"));
const decor = { ...shared, ...page };
document.querySelectorAll("[data-decor]").forEach((el) => {
  const html = decor[el.dataset.decor];
  if (html) el.outerHTML = html.replaceAll("{{base}}", url("../"));
});
document.querySelectorAll("[data-vars]").forEach((el) => (el.style.cssText += el.dataset.vars));
document.querySelectorAll('a[type="button"]').forEach((a) => {
  const b = document.createElement("button");
  for (const { name, value } of a.attributes) if (name !== "href") b.setAttribute(name, value);
  b.append(...a.childNodes);
  a.replaceWith(b);
});

if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
  const lenis = (window.__onqLenis = new Lenis({ lerp: 0.085, smoothWheel: true }));
  gsap.ticker.add((t) => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
  lenis.on("scroll", () => ScrollTrigger.update());
}
document.body.classList.add("is-ready");

// page scenes first (they pin and add height), then the shared effects measure around them
await import(url("hiw.js"));
await import(url("sections.js"));
await document.fonts.ready;
ScrollTrigger.sort();
ScrollTrigger.refresh();
