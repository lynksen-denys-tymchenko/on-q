# ON-Q landing page code

Webflow holds the content (text, links, images, class names). This repo holds the animations, section styles and graphics.

## Releasing a code change

1. Commit and push.
2. In Webflow, replace the commit id in **both** places, then publish:
   - Home page settings, footer code: `.../on-q@COMMIT/src/boot.js`
   - The HTML embed at the top of `page-wrapper`: `scene.css` and `sections.css`

## Inner pages

- `src/page.js` loads shared effects; `hiw.js`, `hiw.css`, `hiw-decor.js` belong to `/how-it-works`.
- That page has its own commit id in its footer code and stylesheet embed.
- Its calculator figures (£8,500 base, £1,250 per extra profile) and chart data are in `hiw.js`.

## Files

- `src/boot.js` loads everything and injects decorative markup (`decor.js`).
- `src/main.js`, `src/ribbon.js`: the 3D film. `src/sections.js`: all section animations.
- `preview.html`: local stand-in for the Webflow page. Fonts are not stored here; they are uploaded to Webflow.

## Editing in Webflow

- Keep class names and IDs: the animations find elements by them.
- `data-svg`, `data-decor`, `data-vars` and `data-fallback` attributes are read by the code.
- An image with no asset chosen shows the file named in `data-fallback`. Choose an asset to replace it.
