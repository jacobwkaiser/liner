# orbit brand kit

Open **`brand-guide.html`** in a browser to see the brand: what it feels like, the logo, colors, type, buttons and voice.

There is **one logo**, see-through, with white letters for dark backgrounds and dark letters for light ones (Brady, December 21, 2026). Each comes with or without the reflection and tagline. Do not add outlines or glows, and do not use flat, one-color or redrawn versions.

| File | Where the site uses it (copies in `public/brand/`) |
| --- | --- |
| `orbit-logo-worn-white-no-reflection-no-tagline.png` | Headers and footers (`components/Logo.tsx`), home screen intro |
| `orbit-logo-worn-white-reflection-tagline.png` | Welcome screen |
| `orbit-logo-worn-reflection-no-tagline.png` | Sticker on Discover (light background) |
| The other five `orbit-logo-worn-*.png` | Not on the site. For posters, posts and so on |
| `orbit-ball.png`, cut from the logo | Loading, `app/icon.png`, `app/favicon.ico` |
| `orbit-app-icon.png`, the ball on light grey | `app/apple-icon.png`, `public/brand/orbit-app-icon-*.png` |

`textures/` has the button faces: worn grey, worn orange (`hot-a.png`) and the blue play ball (`ball.svg`). The site uses the copies in `public/ui/`.

If the header logo changes, update the dot position in `app/styles/onboarding.css` (`--dot-x`, `--dot-y`). The launch animation zooms into that dot.
