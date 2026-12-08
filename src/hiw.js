// How it works: step tabs, growth chart, price calculator, sideways step cards, loop line, reel.
const { gsap, ScrollTrigger } = window;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const asset = (name) => new URL(`../assets/figma/${name}.svg`, import.meta.url).href;
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
const scrollToY = (y) => (window.__onqLenis ? window.__onqLenis.scrollTo(y, { duration: 1 }) : window.scrollTo({ top: y, behavior: "smooth" }));
async function inline(holder, name) {
  try { holder.innerHTML = await (await fetch(asset(name))).text(); } catch (_) {}
  return holder.querySelector("path");
}
const draw = (path, vars) => {
  const len = path.getTotalLength();
  gsap.fromTo(path, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, ...vars });
};

// ---------- hero reel: the ruler turns as you scroll away ----------
const ruler = document.querySelector(".hiw-reel__ruler");
if (ruler && !REDUCED) gsap.to(ruler, { rotation: 24, ease: "none", scrollTrigger: { trigger: "#hiw-hero", start: "top top", end: "bottom top", scrub: true } });

// ---------- five steps: pinned, one panel per scroll stretch ----------
const steps = document.getElementById("hiw-steps");
if (steps) {
  const tabs = [...steps.querySelectorAll(".hiw-tab")];
  const panels = [...steps.querySelectorAll(".hiw-panel")];
  steps.classList.add("is-js");
  let current = -1;
  const show = (i, p) => {
    tabs.forEach((t, k) => {
      t.classList.toggle("is-on", k === i);
      t.setAttribute("aria-pressed", k === i);
      t.style.setProperty("--p", k === i ? p.toFixed(3) : 0);
    });
    if (i === current) return;
    current = i;
    panels.forEach((el, k) => el.classList.toggle("is-on", k === i));
    const vis = panels[i].querySelector(".hiw-vis__in");
    if (vis && !REDUCED) gsap.fromTo(vis, { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.7, ease: "expo.out", overwrite: true });
  };
  // the 640 × 480 drawings shrink to fit shorter or narrower screens
  const fit = () => panels.forEach((panel) => {
    const box = panel.querySelector(".hiw-visual");
    if (box && box.clientWidth) box.style.setProperty("--fit", Math.min(1, box.clientHeight / (28 * rem()), box.clientWidth / (47 * rem())));
  });
  const st = ScrollTrigger.create({
    trigger: steps, start: "top top", end: () => "+=" + innerHeight * 3.5, pin: true, invalidateOnRefresh: true,
    onUpdate: (self) => {
      const x = self.progress * panels.length;
      const i = Math.min(panels.length - 1, Math.floor(x));
      show(i, Math.min(1, x - i));
    },
    onRefresh: fit,
  });
  show(0, 0.45);
  fit();
  tabs.forEach((t, i) => t.addEventListener("click", () => scrollToY(st.start + ((st.end - st.start) * (i + 0.45)) / panels.length)));
}

// ---------- growth chart: sprint spikes (grey) against the compounding loop (red) ----------
const chart = document.getElementById("hiw-chart");
if (chart) {
  const SPRINT = [110, 440, 320, 190, 120, 85, 65, 55, 50, 45, 45, 40];
  const LOOP = [60, 90, 120, 155, 195, 235, 275, 315, 355, 395, 440, 485];
  const DOTS = [418, 388, 358, 323, 283, 243, 203, 163, 123, 83, 38, -7];
  const at = (x, y, w, h) => `left:${x / 16}rem;top:${y / 16}rem;width:${w / 16}rem;height:${h / 16}rem`;
  let html = "";
  [100, 80, 60, 40, 20, 0].forEach((v, k) => {
    html += `<i class="hiw-c-grid" style="${at(44, k * 100, 956, 0)}"></i>`;
    if (v) html += `<span class="hiw-c-y" style="top:${(k * 100 - 8) / 16}rem">${v}</span>`;
  });
  LOOP.forEach((total, i) => {
    const x = 47 + i * 79.667, w = 73.667;
    html += `<i class="hiw-c-sprint" style="${at(x, 500 - SPRINT[i], w, SPRINT[i])}"></i><span class="hiw-c-stack" style="${at(x, 500 - total, w, total)}">`;
    [[0.22, 3], [0.33, 2], [0.45, 1]].forEach(([share, tier]) => (html += `<i class="hiw-c-tier hiw-c-tier--${tier}" style="height:${share * 100}%"></i>`));
    html += `</span><span class="hiw-c-m" style="left:${(x + w / 2) / 16}rem">M${i + 1}</span>`;
  });
  html += `<span class="hiw-c-trend" style="${at(83.83, -1, 876.4, 425)}"></span>`;
  DOTS.forEach((y, i) => (html += `<img class="hiw-c-dot" src="${asset("hiw-dot")}" alt="" style="${at(77.83 + i * 79.667, y, 12, 12)}">`));
  html += `<span class="hiw-c-tag" style="left:6.625rem;top:1.25rem">Sprint peak</span><span class="hiw-c-tag hiw-c-tag--on" style="left:51.8125rem;top:-3.0625rem">Still compounding</span>`;
  chart.innerHTML = html;
  chart.setAttribute("role", "img");
  chart.setAttribute("aria-label", "Twelve month chart: sprint activity peaks early and fades, while the Loop keeps compounding.");
  const path = await inline(chart.querySelector(".hiw-c-trend"), "hiw-trend");
  if (!REDUCED) {
    const scrollTrigger = { trigger: chart, start: "top 75%", once: true };
    gsap.from(chart.querySelectorAll(".hiw-c-sprint, .hiw-c-stack"), { scaleY: 0, transformOrigin: "50% 100%", duration: 1.1, ease: "expo.out", stagger: 0.03, scrollTrigger });
    gsap.from(chart.querySelectorAll(".hiw-c-dot"), { scale: 0, duration: 0.3, stagger: 0.08, delay: 0.5, scrollTrigger });
    gsap.from(chart.querySelectorAll(".hiw-c-tag"), { autoAlpha: 0, y: 12, duration: 0.5, delay: 1.3, stagger: 0.15, scrollTrigger });
    if (path) draw(path, { duration: 1.4, delay: 0.4, ease: "power2.inOut", scrollTrigger });
  }
}

// ---------- price calculator: £8,500 includes 2 profiles, each extra one £1,250 ----------
const price = document.getElementById("hiw-price");
if (price) {
  const options = [...price.querySelectorAll(".hiw-opt")];
  const month = price.querySelector("[data-price-month]");
  const year = price.querySelector("[data-price-year]");
  const gbp = (v) => "£" + Math.round(v).toLocaleString("en-GB");
  const state = { value: 8500 };
  options.forEach((button) => button.addEventListener("click", () => {
    const profiles = parseInt(button.textContent, 10);
    const monthly = 8500 + (profiles - 2) * 1250;
    options.forEach((o) => { o.classList.toggle("is-on", o === button); o.setAttribute("aria-pressed", o === button); });
    gsap.to(state, { value: monthly, duration: REDUCED ? 0 : 0.5, ease: "power2.out", overwrite: true, onUpdate: () => (month.textContent = gbp(state.value)) });
    year.textContent = `${gbp(monthly * 12)} a year · 12 months, billed monthly in advance`;
  }));
  month.setAttribute("aria-live", "polite");
}

// ---------- results: the orange loop draws itself as the section passes ----------
const loopLine = document.querySelector(".hiw-loopline__in");
if (loopLine) {
  const path = await inline(loopLine, "hiw-loop-line");
  if (path && !REDUCED) draw(path, { ease: "none", scrollTrigger: { trigger: "#hiw-results", start: "top 70%", end: "bottom 90%", scrub: true } });
}

// ---------- what you bring: the cards travel sideways while the page holds ----------
const need = document.getElementById("hiw-need");
if (need && !REDUCED) {
  const view = need.querySelector(".hiw-need__view");
  const row = need.querySelector(".hiw-need__row");
  const distance = () => Math.max(0, row.scrollWidth - view.clientWidth);
  gsap.to(row, { x: () => -distance(), ease: "none", scrollTrigger: { trigger: need, start: () => (need.offsetHeight > innerHeight ? "center center" : "top top"), end: () => "+=" + distance(), pin: true, scrub: true, invalidateOnRefresh: true } });
} else if (need) need.querySelector(".hiw-need__view").style.overflowX = "auto";
