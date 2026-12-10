// Package resume prints the page to the résumé PDF with headless Chromium, using the print stylesheet.
package resume

import (
	"bytes"
	"context"
	"fmt"
	"html/template"
	"net/url"
	"os"
	"os/exec"
	"path/filepath"
	"time"

	"portfolio/content"
)

// Document renders the private print layout with the same sections as the site.
func Document(sections content.Sections) (string, error) {
	t, err := template.New("page.html").Option("missingkey=error").ParseFiles("resume/page.html")
	if err != nil {
		return "", err
	}
	var html bytes.Buffer
	err = t.Execute(&html, sections)
	return html.String(), err
}

// Browser is the Chromium binary: $CHROMIUM_BIN, or chromium on PATH.
func Browser() string {
	if b := os.Getenv("CHROMIUM_BIN"); b != "" {
		return b
	}
	return "chromium"
}

// Print returns a PDF without exposing the print layout as a public route.
func Print(ctx context.Context, html string) ([]byte, error) {
	profile, err := os.MkdirTemp("", "portfolio-pdf-")
	if err != nil {
		return nil, err
	}
	defer os.RemoveAll(profile)
	page := filepath.Join(profile, "resume.html")
	if err := os.WriteFile(page, []byte(html), 0600); err != nil {
		return nil, err
	}
	address := url.URL{Scheme: "file", Path: page}
	output := filepath.Join(profile, "resume.pdf")
	ctx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	cmd := exec.CommandContext(ctx, Browser(), "--headless", "--no-sandbox", "--disable-gpu", "--no-pdf-header-footer", "--user-data-dir="+profile, "--print-to-pdf="+output, address.String())
	if data, err := cmd.CombinedOutput(); err != nil {
		return nil, fmt.Errorf("print resume: %w\n%s", err, data)
	}
	return os.ReadFile(output)
}
