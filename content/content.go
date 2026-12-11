// Package content reads the Markdown sections shared by the portfolio and résumé.
package content

import (
	"bytes"
	"fmt"
	"html/template"
	"os"
	"path/filepath"

	"github.com/yuin/goldmark"
	"github.com/yuin/goldmark/ast"
	"github.com/yuin/goldmark/text"
)

type Sections map[string]template.HTML

type Pages struct {
	Site   Sections
	Resume Sections
}

func Load() (Pages, error) {
	md := goldmark.New()
	pages := Pages{Site: Sections{}, Resume: Sections{}}
	for _, name := range []string{"about", "experience", "projects", "opensource", "lab", "library"} {
		path := filepath.Join("content", name+".md")
		source, err := os.ReadFile(path)
		if err != nil {
			return Pages{}, err
		}
		var html bytes.Buffer
		doc := md.Parser().Parse(text.NewReader(source))
		// Each standalone Markdown document sits below the page's main heading.
		ast.Walk(doc, func(node ast.Node, entering bool) (ast.WalkStatus, error) {
			if h, ok := node.(*ast.Heading); entering && ok && h.Level < 6 {
				h.Level++
			}
			return ast.WalkContinue, nil
		})
		if err := md.Renderer().Render(&html, source, doc); err != nil {
			return Pages{}, fmt.Errorf("%s: %w", path, err)
		}
		// Goldmark omits raw HTML and unsafe link targets by default.
		pages.Site[name] = template.HTML(html.String())
		trimmed, err := omitWebOnly(doc, source)
		if err != nil {
			return Pages{}, fmt.Errorf("%s: %w", path, err)
		}
		if !trimmed {
			pages.Resume[name] = pages.Site[name]
			continue
		}
		html.Reset()
		if err := md.Renderer().Render(&html, source, doc); err != nil {
			return Pages{}, fmt.Errorf("%s: %w", path, err)
		}
		pages.Resume[name] = template.HTML(html.String())
	}
	return pages, nil
}

// Only standalone Markdown comments delimit blocks. Examples inside code
// fences and inline code remain ordinary content.
func omitWebOnly(doc ast.Node, source []byte) (bool, error) {
	depth := 0
	trimmed := false
	for node := doc.FirstChild(); node != nil; {
		next := node.NextSibling()
		remove := depth > 0
		if block, ok := node.(*ast.HTMLBlock); ok && block.Lines().Len() == 1 && !block.HasClosure() {
			line := block.Lines().At(0)
			switch string(bytes.TrimSpace(line.Value(source))) {
			case "<!-- web-only -->":
				depth++
				remove = true
			case "<!-- /web-only -->":
				if depth == 0 {
					return false, fmt.Errorf("unexpected <!-- /web-only -->")
				}
				depth--
			}
		}
		if remove {
			doc.RemoveChild(doc, node)
			trimmed = true
		}
		node = next
	}
	if depth != 0 {
		return false, fmt.Errorf("missing <!-- /web-only -->")
	}
	return trimmed, nil
}
