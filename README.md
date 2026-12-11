# Peter Szarvas

A particle portfolio with six sections and a résumé PDF generated at build time.
`static/studies/index.html` supplies the homepage and `/studies/` alias. Caddy
serves the files. OpenMono is self-hosted; its license is in
`static/fonts/OFL.txt`.

## Develop

Install the tools in `mise.toml` and Chromium (`chromium` on PATH, or set
`CHROMIUM_BIN`), then:

- `mise run dev` is the live-reload dev server on http://localhost:8080. templ
  watches `content/*.md`, the print layout, Go and static assets, rebuilds
  `public/` on every change and reloads the browser. Set `DEV_PORT` to change
  the port and `DEV_BIND=0.0.0.0` to reach it from other machines.
- `scripts/dev-server.sh start` runs the same dev server in the background,
  bound to all addresses so it is reachable across the tailnet, waits until it
  answers and prints its URL (`http://<tailnet host>:<port>/`). `stop` ends it;
  `restart`, `status` and `logs` do what they say. Each worktree gets the first
  free port from 8080, so several can run at once; the process ID, ports and log
  are kept in `.dev/`.
- `mise run build` renders `public/` only.
- `mise run docker` builds and runs the production image on
  http://localhost:8080, with the real Caddy config.
- `mise run fmt` formats web files, Markdown and TOML with oxfmt, Go with gofmt,
  templ files with `templ fmt`, and shell scripts with shfmt.
- `mise run check` checks formatting and runs Go vet.

Edit the files in `content/` using ordinary Markdown: `#` for the section title,
`##` for each job or project, an optional italic date, and plain text for the
description. Edit `content/library.md` to share books, articles, and podcasts.

Experience, Projects, and Open Source appear in both the portfolio and the
résumé. To keep a passage on the website only, wrap it in these comments. Put
each marker on its own unindented line, outside the Markdown blocks it
surrounds:

```md
<!-- web-only -->

This paragraph appears on the website but not in the CV.

<!-- /web-only -->
```

## Typography and styles

The particle portfolio uses `static/studies/studies.css`; the private résumé
print layout and typography live in `resume/page.html`.

## Logo and icons

The portfolio uses the framed Copperline logo in
`static/studies/marks/afterglow-copperline.svg` for its header and the
corner-free version for favicons. Its raster companions in `static/studies/` are
published as `/favicon.ico` and `/apple-touch-icon.png`.

The older OpenMono P is still used in the legacy brand assets.
`templates/logo.go` reads the bold font file and converts the glyph outline to a
path, then draws every format from it.

`mise run brand` writes the files below to `static/brand/`; they are committed.
Regenerate them after changing the logo, the name or the intro.

| File                   | Use                                                                          |
| ---------------------- | ---------------------------------------------------------------------------- |
| `logo.svg`             | The logo, scalable                                                           |
| `logo.png`             | The logo, 1024×1024                                                          |
| `apple-touch-icon.png` | Résumé icon, 180×180                                                         |
| `favicon.ico`          | Résumé icon, 16, 32 and 48 px                                                |
| `event-horizon.png`    | 1200×630 link preview (`og:image`): v6 black hole, name, subtitle and domain |

## Résumé PDF

`mise run build` (or `mise run resume-pdf`) renders the experience, projects and
Open Source Markdown into a private print layout and prints `public/resume.pdf`.
About (`content/about.md`), lab notes, and the Library appear only on the site.
No generated PDF is committed. Check `pdfinfo public/resume.pdf` after content
changes: the résumé should fit on one A4 page. Chromium is only needed at build
time.

**Resume / CV** in the header opens the PDF in a new tab.

## Deploy

Coolify builds the `Dockerfile` (build pack: Dockerfile, exposed port 8080). The
build stage runs `go run ./cmd/build`; the final image is `caddy` serving
`public/` with the `Caddyfile`.

Routes handled by Caddy:

| Path                                                               | Result                                          |
| ------------------------------------------------------------------ | ----------------------------------------------- |
| `/`, `/projects`, `/opensource`, `/experience`, `/lab`, `/library` | Client-side portfolio sections                  |
| `/cv`, `/cv/`, `/cv/index.html`                                    | 301 to `/resume.pdf`                            |
| `/resume`, `/resume/`, `/resume/index.html`                        | 302 to `/resume.pdf`                            |
| `/resume.pdf`                                                      | Inline PDF, filename `Peter-Szarvas-resume.pdf` |
| `/static/Szarvas_Peter_resume.pdf`                                 | 301 to `/resume.pdf` (the old PDF link)         |
| `/demo/datastar-tiptap/*`                                          | 301 to `https://tiptap.peterszarvas.hu/*`       |

The build fingerprints the portfolio’s linked assets, including module imports
and CSS font URLs, before hashing the files that refer to them. Published
filenames include a SHA-256 fingerprint of the build ID and file bytes. Every
build gets fresh asset URLs, including after a watched source edit. Caddy caches
those URLs for a year as immutable; HTML, the PDF, and other stable URLs
revalidate. The local preview server (`-serve`) sends `no-cache`.
