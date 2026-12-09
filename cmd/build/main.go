// Build renders the site into public/ as plain files for Caddy to serve.
//
//	go run ./cmd/build          build public/
//	go run ./cmd/build -serve   build, then serve public/ on $PORT (default 8080) for local preview
package main

import (
	"context"
	"crypto/sha256"
	"flag"
	"fmt"
	"io"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"sync"

	"portfolio/resume"
	"portfolio/templates"
)

const outDir = "public"

func main() {
	serve := flag.Bool("serve", false, "serve public/ after building (local preview only; no redirects)")
	flag.Parse()

	if err := build(); err != nil {
		log.Fatal(err)
	}
	log.Printf("Built %s/", outDir)

	if *serve {
		port := os.Getenv("PORT")
		if port == "" {
			port = "8080"
		}
		log.Printf("Preview: http://localhost:%s", port)
		// Revalidate every request, as Caddy does in production, so edits never show stale CSS.
		// Page requests rebuild first: templ's watch mode hot-reloads text-only template edits
		// without re-running this command, so the static output would otherwise go stale.
		files := http.FileServer(http.Dir(outDir))
		ln, err := net.Listen("tcp", ":"+port)
		if err != nil {
			log.Fatal(err)
		}
		pdf := &resumeSync{page: "http://localhost:" + port + "/cv/"}
		go pdf.refreshLogged() // the page may have changed since static/resume.pdf was printed
		log.Fatal(http.Serve(ln, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			page := strings.HasSuffix(r.URL.Path, "/") || strings.HasSuffix(r.URL.Path, ".html")
			if page || r.URL.Path == "/resume.pdf" {
				buildMu.Lock()
				err := build()
				buildMu.Unlock()
				if err != nil {
					http.Error(w, err.Error(), http.StatusInternalServerError)
					return
				}
			}
			switch {
			case r.URL.Path == "/resume.pdf":
				// Reprint first if the page changed. No lock held: Chromium loads the page from here.
				if err := pdf.refresh(); err != nil {
					http.Error(w, err.Error(), http.StatusInternalServerError)
					return
				}
			case page:
				go pdf.refreshLogged()
			}
			buildMu.RLock()
			defer buildMu.RUnlock()
			w.Header().Set("Cache-Control", "no-cache")
			files.ServeHTTP(w, r)
		})))
	}
}

func build() error {
	if err := os.RemoveAll(outDir); err != nil {
		return err
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return err
	}

	// The résumé PDF and the icons clients look for by name live at the site root;
	// everything else under /static/. The SVG favicon is inlined in the page (templates/assets.go).
	if err := copyFile("static/resume.pdf", filepath.Join(outDir, "resume.pdf")); err != nil {
		return fmt.Errorf("resume.pdf missing; run `mise run resume-pdf`: %w", err)
	}
	for _, name := range []string{"favicon.ico", "apple-touch-icon.png"} {
		if err := copyFile(filepath.Join("static/studies", name), filepath.Join(outDir, name)); err != nil {
			return fmt.Errorf("portfolio icon %s: %w", name, err)
		}
	}
	err := filepath.WalkDir("static", func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if path == "static/resume.pdf" || fingerprinted[path] {
			return nil
		}
		target := filepath.Join(outDir, path)
		if d.IsDir() {
			return os.MkdirAll(target, 0o755)
		}
		return copyFile(path, target)
	})
	if err != nil {
		return err
	}

	// Fingerprint the stylesheet and script: content-hashed names let Caddy cache them
	// forever, and every change gets a new URL, so a deploy can never serve stale assets.
	assets := make(assetURLs)
	if templates.ResumeIcon, err = assets.asset("static/studies/marks/afterglow-copperline-favicon.svg"); err != nil {
		return err
	}
	if templates.Stylesheet, err = assets.asset("static/style.css"); err != nil {
		return err
	}
	if templates.Script, err = fingerprint("sheet.js"); err != nil {
		return err
	}

	for _, dir := range []string{"cv", "studies"} {
		if err := os.MkdirAll(filepath.Join(outDir, dir), 0o755); err != nil {
			return err
		}
	}
	if err := assets.page("static/studies/index.html", "index.html", "studies/index.html", "static/studies/index.html"); err != nil {
		return err
	}
	if err := assets.page("static/studies/marks/index.html", "static/studies/marks/index.html"); err != nil {
		return err
	}
	page, err := os.Create(filepath.Join(outDir, "cv", "index.html"))
	if err != nil {
		return err
	}
	if err := templates.Page().Render(context.Background(), page); err != nil {
		page.Close()
		return fmt.Errorf("render page: %w", err)
	}
	return page.Close()
}

// buildMu guards public/: build() replaces it, requests read it.
var buildMu sync.RWMutex

// resumeSync keeps static/resume.pdf printed from the current page while the preview runs,
// so the committed PDF (what deploys) never lags behind the templates and print styles.
// It reprints when the built page changes; the page's SHA-256 at the last print is kept in
// .cache/, so restarts don't rewrite an unchanged PDF. The dev watcher ignores the PDF.
type resumeSync struct {
	page string // the preview's page URL, for Chromium
	mu   sync.Mutex
}

const (
	resumePDF = "static/resume.pdf"
	resumeKey = ".cache/resume-pdf.sha256"
)

func (s *resumeSync) refreshLogged() {
	if err := s.refresh(); err != nil {
		log.Printf("resume.pdf: %v", err)
	}
}

func (s *resumeSync) refresh() error {
	s.mu.Lock()
	defer s.mu.Unlock()
	buildMu.RLock()
	page, err := os.ReadFile(filepath.Join(outDir, "cv", "index.html"))
	buildMu.RUnlock()
	if err != nil {
		return err
	}
	// The page links the fingerprinted stylesheet, so style edits change it too.
	key := fmt.Sprintf("%x", sha256.Sum256(page))
	if old, err := os.ReadFile(resumeKey); err == nil && string(old) == key {
		return nil
	}
	tmp := resumePDF + ".tmp"
	if err := resume.Print(context.Background(), s.page, tmp); err != nil {
		os.Remove(tmp)
		return fmt.Errorf("%w(prints with %s; set CHROMIUM_BIN)", err, resume.Browser())
	}
	if err := os.Rename(tmp, resumePDF); err != nil {
		return err
	}
	buildMu.Lock()
	err = copyFile(resumePDF, filepath.Join(outDir, "resume.pdf"))
	buildMu.Unlock()
	if err != nil {
		return err
	}
	if err := os.MkdirAll(filepath.Dir(resumeKey), 0o755); err != nil {
		return err
	}
	log.Printf("Printed %s from the current page", resumePDF)
	return os.WriteFile(resumeKey, []byte(key), 0o644)
}

// fingerprinted are the static files published only under a content-hashed name.
var fingerprinted = map[string]bool{"static/style.css": true, "static/sheet.js": true}

// fingerprint publishes static/<name> as /static/<base>.<hash><ext> (first 10 hex
// characters of its SHA-256) and returns that URL.
func fingerprint(name string) (string, error) {
	data, err := os.ReadFile(filepath.Join("static", name))
	if err != nil {
		return "", err
	}
	return publishHashed(name, data)
}

func publishHashed(name string, data []byte) (string, error) {
	sum := sha256.Sum256(data)
	ext := filepath.Ext(name)
	hashed := fmt.Sprintf("%s.%x%s", strings.TrimSuffix(name, ext), sum[:5], ext)
	if err := os.WriteFile(filepath.Join(outDir, "static", hashed), data, 0o644); err != nil {
		return "", err
	}
	return "/static/" + hashed, nil
}

func copyFile(src, dst string) error {
	in, err := os.Open(src)
	if err != nil {
		return err
	}
	defer in.Close()
	out, err := os.Create(dst)
	if err != nil {
		return err
	}
	if _, err := io.Copy(out, in); err != nil {
		out.Close()
		return err
	}
	return out.Close()
}
