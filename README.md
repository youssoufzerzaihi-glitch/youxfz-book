# Book a call at book.youxfz.com

An interactive, single-page booking experience for **Youssouf Zerzaihi**, electrical engineer and full-stack developer. A WebGL cloudscape and G650 fly behind a three-step request form that hands off to email or WhatsApp.

**Live site:** [book.youxfz.com](https://book.youxfz.com/)  
**Mirror domain:** [book.youxfz.site](https://book.youxfz.site/) redirects to the `.com` address above  
**Source:** [github.com/youssoufzerzaihi-glitch/youxfz-book](https://github.com/youssoufzerzaihi-glitch/youxfz-book)

## Stack

- [Vite](https://vite.dev/) 8, vanilla JavaScript, semantic HTML
- [Three.js](https://threejs.org/) for procedural clouds and the aircraft
- Self-hosted Geist, Geist Mono, and Instrument Serif via Fontsource
- No framework, no backend, no tracking

## Run locally

Requires Node `^20.19.0` or `>=22.12.0`.

```bash
npm install
npm run dev
```

Vite prints the local URL (usually `http://localhost:5173`).

```bash
npm run build     # writes dist/
npm run preview   # serves the production build
```

## Booking behaviour

The form validates three steps:

1. **Who:** name, email, optional phone, company, and website/LinkedIn.
2. **Project:** project types, brief, budget, and timeline.
3. **Time:** the next 10 business days, with slots at 10:00, 11:30, 13:00, 14:30, and 16:00 in `Africa/Algiers`.

Slots are converted to the visitor's timezone. When a slot falls on the next or previous local day, the label shows `+1d` or `−1d`.

On submit, the page does **not** post anywhere. It builds a request summary and offers:

- a prefilled `mailto:` message to `youssoufzerzaihi@gmail.com`
- a prefilled WhatsApp message to `+213 558 07 06 09`
- a "copy request" fallback

The success panel and "back to edit" are entirely client-side. Nothing is stored or sent automatically; the visitor still has to press send in their email app or WhatsApp.

## Deploying

The site is deployed on Vercel at `https://book.youxfz.com/`. The Vercel project is connected to the GitHub repository, so every push to `main` triggers a production deployment. Vercel builds with `npm run build` and serves `dist/`. The `book.youxfz.site` domain redirects permanently to `book.youxfz.com`, so both addresses reach the same build and only one canonical URL exists.

`vite.config.js` sets `base: "./"`, so the same `dist/` build also works from a subpath. If you serve it manually:

- `https://book.youxfz.com/`: upload the contents of `dist/` to the subdomain root.
- `https://youxfz.site/book/`: upload the contents of `dist/` into a `book/` directory.

Serve the directory with a trailing slash. No SPA rewrite rules are required; the page has no client-side routing.

The host should return these MIME types:

| Extension | Type |
| --- | --- |
| `.glb` | `model/gltf-binary` |
| `.webp` | `image/webp` |
| `.woff2` | `font/woff2` |

Canonical, Open Graph, and Twitter URLs are hard-coded to `https://book.youxfz.com/`. If you move the site, update those tags in `index.html` and the absolute `og:image` / `twitter:image` URLs together.

## Customising

| What | Where |
| --- | --- |
| Copy, contact links, meta tags | `index.html` |
| Host timezone, days, time slots, phone/email handoff | `src/booking.js` |
| Cloud density, aircraft path, camera, fallback | `src/flight.js` |
| Palette, typography, layout and breakpoints | `src/styles.css` |
| Scroll reveals, HUD rail, altitude readout | `src/main.js` |

The aircraft model lives at `public/assets/g650.glb`; replace it with another `.glb` (and adjust the centring bounds in `flight.js`) if needed.

## Accessibility and fallbacks

- Works with keyboard navigation, visible focus states, and `prefers-reduced-motion`.
- If WebGL is unavailable, a CSS cloudscape replaces the 3D scene.
- If the aircraft model fails to load, the clouds and page continue normally.
- A `<noscript>` note provides the email address.

## Credits

- Aircraft: [G650ER by Luca Martina](https://sketchfab.com/3d-models/gulfstream-g650er-b88fa0194c2b49ef8560337ab96d7579), adapted for the web, licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Fonts: Geist and Geist Mono (SIL Open Font License), Instrument Serif (SIL Open Font License).
