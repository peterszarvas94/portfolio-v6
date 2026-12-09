# Péter Szarvas

A particle portfolio with five sections and a printable résumé, built as a static site. `static/studies/index.html` supplies the homepage and `/studies/` alias; the résumé template renders to `/cv/`. Caddy serves the files. OpenMono is self-hosted; its license is in `static/fonts/OFL.txt`.

## Develop

Install the tools in `mise.toml`, then:

- `mise run dev` is the live-reload dev server on http://localhost:8080. templ watches templates, Go and `static/`, rebuilds `public/` on every change and reloads the browser. Set `DEV_PORT` to change the port and `DEV_BIND=0.0.0.0` to reach it from other machines. It is a plain file server, so Caddy's redirects are not applied. It also keeps `static/resume.pdf` up to date (see below).
- `scripts/dev-server.sh start` runs the same dev server in the background, bound to all addresses so it is reachable across the tailnet, waits until it answers and prints its URL (`http://<tailnet host>:<port>/`). `stop` ends it; `restart`, `status` and `logs` do what they say. Each worktree gets the first free port from 8080, so several can run at once; the process ID, ports and log are kept in `.dev/`.
- `mise run build` renders `public/` only.
- `mise run docker` builds and runs the production image on http://localhost:8080, with the real Caddy config.
- `mise run check` checks template formatting and runs Go vet.

Career content lives in `templates/page.templ`. Employer year ranges come from the previous résumé; IBM/Kyndryl is grouped because separate dates were not available. Bandcash is explicitly shown as independent work alongside employment.

## Typography and styles

`static/style.css` uses native CSS nesting and shared `:root` variables. OpenMono has four text roles: title (24px, bold), section heading (20px, bold), body (16px, regular; company and project headings bold, "Tech stack:" labels italic), and secondary text (13px, regular). Screen sizes use rem units. Dates, notes and project descriptions share the same muted style. Print overrides the four size tokens to 18/12/10/9pt. Change the role tokens rather than adding one-off sizes.

## Logo and icons

The portfolio uses the framed Copperline logo in `static/studies/marks/afterglow-copperline.svg` for its header and the corner-free version for favicons. Its raster companions in `static/studies/` are published as `/favicon.ico` and `/apple-touch-icon.png`.

The résumé retains its OpenMono P, black on an amber square with an inked border. `templates/logo.go` reads the bold font file and converts the glyph outline to a path, then draws every format from it. The résumé inlines the SVG as a data URI for its favicon.

`mise run brand` writes the files below to `static/brand/`; they are committed. Regenerate them after changing the logo, the name or the intro.

| File | Use |
| --- | --- |
| `logo.svg` | The logo, scalable |
| `logo.png` | The logo, 1024×1024 |
| `apple-touch-icon.png` | Résumé icon, 180×180 |
| `favicon.ico` | Résumé icon, 16, 32 and 48 px |
| `og.png` | 1200×630 link preview (`og:image`): logo, name, intro and domain |

## Résumé PDF

`static/resume.pdf` is generated from the same page and print stylesheet with headless Chromium, and committed. While `mise run dev` runs, the dev server reprints it whenever the built page changes (templates, styles or script) and serves that file at `/resume.pdf`, so the committed PDF always matches the page; commit it with the change. The SHA-256 of the page it was printed from is kept in `.cache/` (ignored), so restarts do not rewrite an unchanged PDF, and the watcher ignores the PDF itself. Without the dev server, regenerate it with `mise run resume-pdf`. Both need `chromium` on PATH, or set `CHROMIUM_BIN`. The build fails if the PDF is missing, so the deploy never needs Chromium. The résumé must fit on one A4 page: check `pdfinfo static/resume.pdf` after content changes.

**Save resume** downloads the PDF. **Print resume** opens the browser print dialog with the same layout. Homepage extras and controls are excluded from print. The print stylesheet requests A4 portrait with a zero page margin (12mm/18mm spacing comes from the content), so browsers have no room for their date/URL headers and footers. Margins and Scale in the print dialog should stay on Default.

## Deploy

Coolify builds the `Dockerfile` (build pack: Dockerfile, exposed port 8080). The build stage generates the templ code and runs `go run ./cmd/build`; the final image is `caddy` serving `public/` with the `Caddyfile`.

Routes handled by Caddy:

| Path | Result |
| --- | --- |
| `/`, `/studies/` | Interactive portfolio |
| `/cv/` | Printable résumé |
| `/resume`, `/resume/`, `/resume/index.html` | 302 to `/resume.pdf`, which downloads |
| `/resume.pdf` | The PDF, downloaded as `Peter-Szarvas-resume.pdf` |
| `/static/Szarvas_Peter_resume.pdf` | 301 to `/resume.pdf` (the old PDF link) |
| `/demo/datastar-tiptap/*` | 301 to `https://tiptap.peterszarvas.hu/*` |

The build fingerprints the stylesheet and the script: `static/style.css` and `static/sheet.js` (the spec sheet toggle, an ES module) are published as `/static/style.<hash>.css` and `/static/sheet.<hash>.js` (first 10 hex characters of their SHA-256), and the page links those names. The hashed files and the fonts are cached for a year as immutable; any change gets a new URL. HTML and the PDF are served with `Cache-Control: no-cache` (revalidated by ETag), so a deploy shows up immediately. The local preview server (`-serve`, used by `mise run dev`) also sends `no-cache`.
