package main

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net"
	"net/http"
	"os"
	"path"
	"strconv"
	"strings"
	"time"
)

type site struct {
	root     *os.Root
	mode     string
	release  string
	assets   map[string]resource
	markers  map[string][]byte
	archives []*os.File
}

func openSite(dir string) (*site, error) {
	root, err := os.OpenRoot(dir)
	if err != nil {
		return nil, fmt.Errorf("无法打开校园目录 %s。%w", dir, err)
	}
	s := &site{root: root, mode: "从本机目录读取资源"}
	if _, err := s.regular("index.html"); err != nil {
		s.close()
		return nil, fmt.Errorf("请将启动器放进含 index.html 的校园目录或其 bin 子目录。当前目录为 %s", dir)
	}
	if err := s.mount(); err != nil {
		s.close()
		return nil, err
	}
	return s, nil
}

func (s *site) close() {
	for _, file := range s.archives {
		_ = file.Close()
	}
	_ = s.root.Close()
}

func safePath(name string) bool {
	if !fs.ValidPath(name) || len(name) > 1024 || strings.ContainsAny(name, "\\:%~") {
		return false
	}
	for _, v := range name {
		if v < 32 || v == 127 {
			return false
		}
	}
	for _, part := range strings.Split(name, "/") {
		if strings.Trim(part, ". ") != part {
			return false
		}
		switch strings.ToLower(part) {
		case "tools", "tests", "launcher", "bin", "node_modules", "__pycache__", "docs", "public", "packs":
			return false
		}
	}
	return true
}

// Root prevents escape during filesystem races. Reject internal symlinks as
// well, so a web directory cannot alias a development or private directory.
func (s *site) regular(name string) (fs.FileInfo, error) {
	if !fs.ValidPath(name) || name == "." {
		return nil, fs.ErrInvalid
	}
	for i := 0; i < len(name); i++ {
		if name[i] != '/' {
			continue
		}
		info, err := s.root.Lstat(name[:i])
		if err != nil {
			return nil, err
		}
		if !info.IsDir() || info.Mode()&os.ModeSymlink != 0 {
			return nil, fs.ErrInvalid
		}
	}
	info, err := s.root.Lstat(name)
	if err != nil {
		return nil, err
	}
	if !info.Mode().IsRegular() {
		return nil, fs.ErrInvalid
	}
	return info, nil
}

func (s *site) open(name string) (*os.File, error) {
	if _, err := s.regular(name); err != nil {
		return nil, err
	}
	return s.root.Open(name)
}

func (s *site) readSmall(name string, limit int64) ([]byte, error) {
	f, err := s.open(name)
	if err != nil {
		return nil, err
	}
	defer f.Close()
	data, err := io.ReadAll(io.LimitReader(f, limit+1))
	if int64(len(data)) > limit {
		return nil, errors.New("文件超出预期大小")
	}
	return data, err
}

func localHost(value string) bool {
	host := value
	if strings.Contains(value, ":") {
		h, p, err := net.SplitHostPort(value)
		port, e := strconv.ParseUint(p, 10, 16)
		if err != nil || e != nil || port == 0 || value != h+":"+p {
			return false
		}
		host = h
	}
	return host == "127.0.0.1" || strings.EqualFold(host, "localhost")
}

func assetName(name string) bool {
	if name == "campus.json" {
		return true
	}
	category, _, ok := strings.Cut(name, "/")
	if !ok {
		return false
	}
	switch category {
	case "audio", "craft", "data", "distant", "levels", "lighting", "navigation", "sky", "stream", "textures", "zones":
		return true
	}
	return false
}

var types = map[string]string{
	".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
	".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8",
	".json": "application/json", ".wasm": "application/wasm", ".glb": "model/gltf-binary",
	".gltf": "model/gltf+json", ".svg": "image/svg+xml", ".webp": "image/webp",
	".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".ico": "image/x-icon",
	".hdr": "image/vnd.radiance", ".avif": "image/avif", ".ktx2": "image/ktx2",
	".mp3": "audio/mpeg", ".ogg": "audio/ogg", ".wav": "audio/wav", ".mp4": "video/mp4",
	".woff": "font/woff", ".woff2": "font/woff2", ".md": "text/markdown; charset=utf-8",
	".txt": "text/plain; charset=utf-8",
}

func webFile(name string, split bool) bool {
	switch name {
	case "index.html", "site.config.js", "favicon.ico", "BC7-LICENSE.txt", "CREDITS.md":
		return true
	}
	dir, _, ok := strings.Cut(name, "/")
	if !ok {
		switch strings.ToLower(path.Ext(name)) {
		case ".js", ".wasm", ".css", ".svg", ".glb", ".png", ".jpg", ".webp":
			return true
		}
	}
	if ok && (dir == "game" || dir == "src" || dir == "ui" || dir == "vendor") {
		return types[strings.ToLower(path.Ext(name))] != ""
	}
	if split || !assetName(name) {
		return false
	}
	switch strings.ToLower(path.Ext(name)) {
	case ".hall", ".lod", ".bin", ".meshopt", ".ray", ".deflate", ".rg", ".z", ".f32":
		return true
	}
	return types[strings.ToLower(path.Ext(name))] != ""
}

func (s *site) ServeHTTP(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("Referrer-Policy", "no-referrer")
	w.Header().Set("Cross-Origin-Resource-Policy", "same-origin")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Cache-Control", "no-cache")
	origin := r.Header.Get("Origin")
	if !localHost(r.Host) || (origin != "" && !strings.EqualFold(origin, "http://"+r.Host)) {
		http.Error(w, "仅允许本机访问", http.StatusForbidden)
		return
	}
	if r.Method != http.MethodGet && r.Method != http.MethodHead {
		w.Header().Set("Allow", "GET, HEAD")
		http.Error(w, "只读服务", http.StatusMethodNotAllowed)
		return
	}
	name, ok := strings.CutPrefix(r.URL.Path, "/")
	if !ok || strings.Contains(strings.ToLower(r.URL.EscapedPath()), "%2f") {
		http.NotFound(w, r)
		return
	}
	if name == "" {
		name = "index.html"
	}
	// Markers are generated from the mounted set, never copied from stale files.
	if marker, ok := s.markers[name]; ok {
		w.Header().Set("Content-Type", "application/json")
		http.ServeContent(w, r, name, time.Time{}, bytes.NewReader(marker))
		return
	}
	if !safePath(name) {
		http.NotFound(w, r)
		return
	}
	mime := types[strings.ToLower(path.Ext(name))]
	if mime == "" {
		mime = "application/octet-stream"
	}
	w.Header().Set("Content-Type", mime)
	if asset, ok := s.assets[name]; ok {
		w.Header().Set("ETag", strconv.Quote(asset.record.Hash))
		if asset.member != nil {
			asset.serveZip(w, r)
			return
		}
	} else if !webFile(name, s.release != "") {
		http.NotFound(w, r)
		return
	}
	f, err := s.open(name)
	if err != nil {
		http.NotFound(w, r)
		return
	}
	defer f.Close()
	// The campus opens its own atlas in an embedded navigation pane.
	if name == "ui/album.html" {
		w.Header().Set("X-Frame-Options", "SAMEORIGIN")
		w.Header().Set("Content-Security-Policy", "frame-ancestors 'self'")
	}
	fi, err := f.Stat()
	if err != nil || !fi.Mode().IsRegular() {
		http.NotFound(w, r)
		return
	}
	modified := fi.ModTime()
	if asset, ok := s.assets[name]; ok {
		if fi.Size() != asset.record.Size {
			http.Error(w, "资源已变化，请重启并校验资源包", http.StatusServiceUnavailable)
			return
		}
	} else {
		// A second unpacked build can reuse the origin with older file dates.
		// Omit date validators on all unversioned files, including a portable
		// folder's campus.json. Mounted payloads retain their cache validators.
		modified = time.Time{}
		w.Header().Set("Cache-Control", "no-store")
	}
	http.ServeContent(w, r, name, modified, f)
}
