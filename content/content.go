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

func Load() (Sections, error) {
	md := goldmark.New()
	sections := Sections{}
	for _, name := range []string{"about", "experience", "projects", "tools", "lab", "bookshelf"} {
		path := filepath.Join("content", name+".md")
		source, err := os.ReadFile(path)
		if err != nil {
			return nil, err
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
			return nil, fmt.Errorf("%s: %w", path, err)
		}
		// Goldmark omits raw HTML and unsafe link targets by default.
		sections[name] = template.HTML(html.String())
	}
	return sections, nil
}
