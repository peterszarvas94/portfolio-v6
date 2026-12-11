// Build renders the site into public/ as plain files for Caddy to serve.
//
//	go run ./cmd/build          build public/
//	go run ./cmd/build -serve   build, then serve public/ on $PORT (default 8080) for local preview
package main

import (
	"context"
	"crypto/rand"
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
		// Serve one complete build. The dev watcher reruns this command on source changes.
		files := http.FileServer(http.Dir(outDir))
		ln, err := net.Listen("tcp", ":"+port)
		if err != nil {
			log.Fatal(err)
		}
		log.Fatal(http.Serve(ln, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			switch r.URL.Path {
			case "/archive", "/archive/":
				dest := *r.URL
				dest.Path = "/library"
				http.Redirect(w, r, dest.RequestURI(), http.StatusMovedPermanently)
				return
			case "/projects", "/projects/", "/opensource", "/opensource/", "/experience", "/experience/", "/lab", "/lab/", "/library", "/library/":
				r.URL.Path = strings.TrimSuffix(r.URL.Path, "/") + ".html"
			case "/cv", "/cv/", "/cv/index.html", "/static/Szarvas_Peter_resume.pdf":
				http.Redirect(w, r, "/resume.pdf", http.StatusMovedPermanently)
				return
			case "/resume", "/resume/", "/resume/index.html":
				http.Redirect(w, r, "/resume.pdf", http.StatusFound)
				return
			case "/resume.pdf":
				w.Header().Set("Content-Disposition", `inline; filename="Peter-Szarvas-resume.pdf"`)
			}
			// A second-resolution modification date can match two rapid saves.
			r.Header.Del("If-Modified-Since")
			w.Header().Set("Cache-Control", "no-cache")
			files.ServeHTTP(w, r)
		})))
	}
}

func build() error {
	pages, err := content.Load()
	if err != nil {
		return err
	}
	document, err := resume.Document(pages.Resume)
	if err != nil {
		return err
	}
	pdf, err := resume.Print(context.Background(), document)
	if err != nil {
		return err
	}
	if err := os.RemoveAll(outDir); err != nil {
		return err
	}
	if err := os.MkdirAll(outDir, 0o755); err != nil {
		return err
	}

	// The résumé PDF and the icons clients look for by name live at the site root;
	// everything else under /static/.
	if err := os.WriteFile(filepath.Join(outDir, "resume.pdf"), pdf, 0644); err != nil {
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

	assets := assetURLs{buildID: rand.Text(), files: make(map[string]string)}
	if err := os.MkdirAll(filepath.Join(outDir, "studies"), 0o755); err != nil {
		return err
	}
	for _, section := range []struct{ slug, title, description string }{
		{"", "Peter Szarvas — Full-stack developer", "Peter Szarvas, full-stack developer in Martonvásár, Hungary. Independent projects, open source tools, experience and experiments in self-hosting."},
		{"projects", "Projects — Peter Szarvas", "Explore Peter Szarvas’s independent software projects and web applications."},
		{"opensource", "Open Source — Peter Szarvas", "Discover the open source tools and projects Peter Szarvas builds and shares."},
		{"experience", "Experience — Peter Szarvas", "Explore Peter Szarvas’s work experience as a full-stack developer."},
		{"lab", "Lab — Peter Szarvas", "Inside Peter Szarvas’s homelab: self-hosted services and infrastructure experiments."},
		{"library", "Library — Peter Szarvas", "Books, articles and a link to Peter Szarvas’s blog, collected in his personal library."},
	} {
		data := pageData{pages.Site, section.title, section.description, "https://peterszarvas.hu/" + section.slug}
		destinations := []string{section.slug + ".html"}
		if section.slug == "" {
			destinations = []string{"index.html", "studies/index.html", "static/studies/index.html"}
		}
		if err := assets.page("static/studies/index.html", &data, destinations...); err != nil {
			return err
		}
	}
	return assets.page("static/studies/marks/index.html", nil, "static/studies/marks/index.html")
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
