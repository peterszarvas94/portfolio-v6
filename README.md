# Peter Szarvas

A particle portfolio with five sections and a prebuilt résumé PDF. `static/studies/index.html` supplies the homepage and `/studies/` alias. Caddy serves the files. OpenMono is self-hosted; its license is in `static/fonts/OFL.txt`.

## Develop

Install the tools in `mise.toml`, then:

- `mise run dev` is the live-reload dev server on http://localhost:8080. templ watches templates, Go and `static/`, rebuilds `public/` on every change and reloads the browser. Set `DEV_PORT` to change the port and `DEV_BIND=0.0.0.0` to reach it from other machines.
- `scripts/dev-server.sh start` runs the same dev server in the background, bound to all addresses so it is reachable across the tailnet, waits until it answers and prints its URL (`http://<tailnet host>:<port>/`). `stop` ends it; `restart`, `status` and `logs` do what they say. Each worktree gets the first free port from 8080, so several can run at once; the process ID, ports and log are kept in `.dev/`.
- `mise run build` renders `public/` only.
- `mise run docker` builds and runs the production image on http://localhost:8080, with the real Caddy config.
- `mise run check` checks template formatting and runs Go vet.

Career content lives in `templates/page.templ`. Employer year ranges come from the previous résumé; IBM/Kyndryl is grouped because separate dates were not available. Bandcash is explicitly shown as independent work alongside employment.

## Typography and styles

`static/style.css` uses native CSS nesting and shared `:root` variables. OpenMono has four text roles: title (24px, bold), section heading (20px, bold), body (16px, regular; company and project headings bold, "Tech stack:" labels italic), and secondary text (13px, regular). Screen sizes use rem units. Dates, notes and project descriptions share the same muted style. Print overrides the four size tokens to 18/12/10/9pt. Change the role tokens rather than adding one-off sizes.

## Logo and icons

The portfolio uses the framed Copperline logo in `static/studies/marks/afterglow-copperline.svg` for its header and the corner-free version for favicons. Its raster companions in `static/studies/` are published as `/favicon.ico` and `/apple-touch-icon.png`.

The résumé page and print layout also use Copperline. The older OpenMono P is still used in the legacy brand assets. `templates/logo.go` reads the bold font file and converts the glyph outline to a path, then draws every format from it.

`mise run brand` writes the files below to `static/brand/`; they are committed. Regenerate them after changing the logo, the name or the intro.

| File | Use |
| --- | --- |
| `logo.svg` | The logo, scalable |
| `logo.png` | The logo, 1024×1024 |
| `apple-touch-icon.png` | Résumé icon, 180×180 |
| `favicon.ico` | Résumé icon, 16, 32 and 48 px |
| `og.png` | 1200×630 link preview (`og:image`): logo, name, intro and domain |

## Résumé PDF

After editing `templates/page.templ` or its print styles, run `mise run resume-pdf` and commit `static/resume.pdf`. The generator serves the template privately to headless Chromium (`chromium` on PATH, or set `CHROMIUM_BIN`). Check `pdfinfo static/resume.pdf`: the résumé must fit on one A4 page. Preview and deployment serve the committed PDF without running Chromium or publishing the HTML template.

**Résumé** opens the PDF in the browser's viewer for reading or printing. **Download résumé** saves the same file.

## Deploy

Coolify builds the `Dockerfile` (build pack: Dockerfile, exposed port 8080). The build stage runs `go run ./cmd/build`; the final image is `caddy` serving `public/` with the `Caddyfile`.

Routes handled by Caddy:

| Path | Result |
| --- | --- |
| `/`, `/studies/` | Interactive portfolio |
| `/cv`, `/cv/`, `/cv/index.html` | 301 to `/resume.pdf` |
| `/resume`, `/resume/`, `/resume/index.html` | 302 to `/resume.pdf` |
| `/resume.pdf` | Inline PDF, filename `Peter-Szarvas-resume.pdf` |
| `/static/Szarvas_Peter_resume.pdf` | 301 to `/resume.pdf` (the old PDF link) |
| `/demo/datastar-tiptap/*` | 301 to `https://tiptap.peterszarvas.hu/*` |

The build fingerprints the portfolio’s linked assets, including module imports and CSS font URLs, before hashing the files that refer to them. Published filenames include the first 10 hex characters of their SHA-256. Caddy caches those URLs for a year as immutable; HTML, the PDF, and other stable URLs revalidate. The local preview server (`-serve`) sends `no-cache`.
