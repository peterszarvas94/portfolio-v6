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

	"portfolio/content"
	"portfolio/resume"
)

const outDir = "public"

func main() {
	serve := flag.Bool("serve", false, "serve public/ after building (local preview)")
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
		log.Fatal(http.Serve(ln, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/cv", "/cv/", "/cv/index.html", "/static/Szarvas_Peter_resume.pdf":
				http.Redirect(w, r, "/resume.pdf", http.StatusMovedPermanently)
				return
			case "/resume", "/resume/", "/resume/index.html":
				http.Redirect(w, r, "/resume.pdf", http.StatusFound)
				return
			case "/resume.pdf":
				w.Header().Set("Content-Disposition", `inline; filename="Peter-Szarvas-resume.pdf"`)
			}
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
			buildMu.RLock()
			defer buildMu.RUnlock()
			w.Header().Set("Cache-Control", "no-cache")
			files.ServeHTTP(w, r)
		})))
	}
}

func build() error {
	sections, err := content.Load()
	if err != nil {
		return err
	}
	document, err := resume.Document(sections)
	if err != nil {
		return err
	}
	// Dev page requests rebuild frequently. Reprint only when the PDF input changes.
	if document != lastDocument {
		pdf, err := resume.Print(context.Background(), document)
		if err != nil {
			return err
		}
		lastPDF, lastDocument = pdf, document
	}
	if err := os.RemoveAll(outDir); err != nil {
		return err
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return err
	}

	// The résumé PDF and the icons clients look for by name live at the site root;
	// everything else under /static/.
	if err := os.WriteFile(filepath.Join(outDir, "resume.pdf"), lastPDF, 0644); err != nil {
		return err
	}
	for _, name := range []string{"favicon.ico", "apple-touch-icon.png"} {
		if err := copyFile(filepath.Join("static/studies", name), filepath.Join(outDir, name)); err != nil {
			return fmt.Errorf("portfolio icon %s: %w", name, err)
		}
	}
	err = filepath.WalkDir("static", func(path string, d fs.DirEntry, err error) error {
		if err != nil {
			return err
		}
		if path == "static/resume.pdf" || path == "static/style.css" || path == "static/sheet.js" {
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
	if err := os.MkdirAll(filepath.Join(outDir, "studies"), 0o755); err != nil {
		return err
	}
	if err := assets.page("static/studies/index.html", sections, "index.html", "studies/index.html", "static/studies/index.html"); err != nil {
		return err
	}
	return assets.page("static/studies/marks/index.html", nil, "static/studies/marks/index.html")
}

// buildMu guards public/: build() replaces it, requests read it.
var buildMu sync.RWMutex
var lastDocument string
var lastPDF []byte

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
