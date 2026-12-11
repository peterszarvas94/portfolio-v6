package main

import (
	"bytes"
	"crypto/sha256"
	"fmt"
	"html/template"
	"os"
	"path"
	"regexp"
	"strings"

	"portfolio/content"
)

// Portfolio HTML attributes, CSS url()s and module imports use literal local
// paths. Match the whole path so external URLs and inline data remain intact.
var assetRef = regexp.MustCompile(`(["'(])((?:/static/)?[a-zA-Z0-9_./-]+\.(?:css|js|woff2|svg|ico|png))(["')])`)

type assetURLs struct {
	buildID string
	files   map[string]string
}

type pageData struct {
	Sections                content.Sections
	Title, Description, URL string
}

func (urls assetURLs) page(source string, pageData *pageData, destinations ...string) error {
	data, err := urls.rewrite(source)
	if err != nil {
		return err
	}
	if pageData != nil {
		page, err := template.New(source).Option("missingkey=error").Parse(string(data))
		if err != nil {
			return err
		}
		var rendered bytes.Buffer
		if err := page.Execute(&rendered, pageData); err != nil {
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
	if url, ok := urls.files[file]; ok {
		if url == "" {
			return "", fmt.Errorf("cyclic asset reference: %s", file)
		}
		return url, nil
	}
	urls.files[file] = ""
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
	hash := sha256.New()
	hash.Write([]byte(urls.buildID))
	hash.Write(data)
	ext := path.Ext(name)
	hashed := fmt.Sprintf("%s.%x%s", strings.TrimSuffix(name, ext), hash.Sum(nil)[:5], ext)
	if err := os.WriteFile(path.Join(outDir, "static", hashed), data, 0o644); err != nil {
		return "", err
	}
	urls.files[file] = "/static/" + hashed
	return urls.files[file], nil
}
