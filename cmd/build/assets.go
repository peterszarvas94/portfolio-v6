package main

import (
	"bytes"
	"fmt"
	"os"
	"path"
	"regexp"
	"strings"
	"text/template"

	"portfolio/content"
)

// Portfolio HTML attributes, CSS url()s and module imports use literal local
// paths. Match the whole path so external URLs and inline data remain intact.
var assetRef = regexp.MustCompile(`(["'(])((?:/static/)?[a-zA-Z0-9_./-]+\.(?:css|js|woff2|svg|ico|png))(["')])`)

type assetURLs map[string]string

func (urls assetURLs) page(source string, sections content.Sections, destinations ...string) error {
	data, err := urls.rewrite(source)
	if err != nil {
		return err
	}
	if sections != nil {
		page, err := template.New(source).Option("missingkey=error").Parse(string(data))
		if err != nil {
			return err
		}
		var rendered bytes.Buffer
		if err := page.Execute(&rendered, sections); err != nil {
			return err
		}
		data = rendered.Bytes()
	}
	for _, dest := range destinations {
		if err := os.WriteFile(path.Join(outDir, dest), data, 0o644); err != nil {
			return err
		}
	}
	return nil
}

func (urls assetURLs) rewrite(source string) ([]byte, error) {
	data, err := os.ReadFile(source)
	if err != nil {
		return nil, err
	}
	result := assetRef.ReplaceAllStringFunc(string(data), func(match string) string {
		if err != nil {
			return match
		}
		ref := match[1 : len(match)-1]
		file := path.Join(path.Dir(source), ref)
		if ref[0] == '/' {
			file = path.Clean(ref[1:])
		}
		var url string
		url, err = urls.asset(file)
		return match[:1] + url + match[len(match)-1:]
	})
	return []byte(result), err
}

func (urls assetURLs) asset(file string) (string, error) {
	name, ok := strings.CutPrefix(file, "static/")
	if !ok {
		return "", fmt.Errorf("asset outside static directory: %s", file)
	}
	if url, ok := urls[file]; ok {
		if url == "" {
			return "", fmt.Errorf("cyclic asset reference: %s", file)
		}
		return url, nil
	}
	urls[file] = ""
	var data []byte
	var err error
	switch path.Ext(file) {
	case ".css", ".js":
		data, err = urls.rewrite(file)
	default:
		data, err = os.ReadFile(file)
	}
	if err != nil {
		return "", err
	}
	url, err := publishHashed(name, data)
	urls[file] = url
	return url, err
}
