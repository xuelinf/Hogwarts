package main

import (
	"context"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"
)

// Every fixture is private to the test. No test opens a production installation.
func put(t *testing.T, dir, name, data string) {
	t.Helper()
	p := filepath.Join(dir, filepath.FromSlash(name))
	if err := os.MkdirAll(filepath.Dir(p), 0700); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(p, []byte(data), 0600); err != nil {
		t.Fatal(err)
	}
}

func newFolder(t *testing.T) string {
	dir := filepath.Join(t.TempDir(), "校园 Walk")
	put(t, dir, "index.html", "campus")
	return dir
}

func startTestSite(t *testing.T, dir string) *site {
	t.Helper()
	s, err := openSite(dir)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(s.close)
	return s
}

func request(t *testing.T, s *site, method, uri, ranges string, code int) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(method, "http://127.0.0.1:12345"+uri, nil)
	req.Host = "127.0.0.1:12345"
	if ranges != "" {
		req.Header.Set("Range", ranges)
	}
	w := httptest.NewRecorder()
	s.ServeHTTP(w, req)
	if w.Code != code {
		t.Errorf("%s %s got %d, want %d", method, uri, w.Code, code)
	}
	if w.Header().Get("Access-Control-Allow-Origin") != "" {
		t.Error("unexpected CORS grant")
	}
	return w
}

func TestPortableFolder(t *testing.T) {
	dir := newFolder(t)
	for _, file := range []string{"game/main.js", "game/walls.wasm", "vendor/lib.mjs", "zones/C01.glb", "campus.json", "craft/rooms/x.hall", "audio/ambient.mp3", "ui/crest.svg", "textures/灯.png"} {
		put(t, dir, file, "0123456789")
	}
	for _, loc := range []string{"Hogwarts.exe", "bin/Hogwarts"} {
		root, err := webRoot(filepath.Join(dir, loc), "")
		if err != nil || root != dir {
			t.Fatalf("auto root = %s %v", root, err)
		}
	}
	root, err := webRoot("ignored", dir)
	if err != nil || root != dir {
		t.Fatalf("explicit root = %s %v", root, err)
	}
	s := startTestSite(t, dir)
	for uri, mime := range map[string]string{"/": "text/html", "/game/main.js?v=2": "text/javascript", "/game/walls.wasm": "application/wasm", "/vendor/lib.mjs": "text/javascript", "/zones/C01.glb": "model/gltf-binary", "/campus.json": "application/json", "/craft/rooms/x.hall": "application/octet-stream", "/audio/ambient.mp3": "audio/mpeg", "/ui/crest.svg": "image/svg+xml", "/textures/%E7%81%AF.png": "image/png"} {
		w := request(t, s, "GET", uri, "", 200)
		if !strings.HasPrefix(w.Header().Get("Content-Type"), mime) {
			t.Errorf("%s has %s", uri, w.Header().Get("Content-Type"))
		}
	}
	w := request(t, s, "GET", "/zones/C01.glb", "bytes=1-4", 206)
	if w.Body.String() != "1234" || w.Header().Get("Content-Range") != "bytes 1-4/10" {
		t.Error("incorrect range")
	}
	w = request(t, s, "HEAD", "/zones/C01.glb", "", 200)
	if w.Body.Len() != 0 || w.Header().Get("Content-Length") != "10" {
		t.Error("incorrect HEAD")
	}
	request(t, s, "GET", "/zones/C01.glb", "bytes=15-", 416)
}

func TestWebFilesIgnoreOtherBuildDates(t *testing.T) {
	dir := newFolder(t)
	s := startTestSite(t, dir)
	for _, file := range []string{"index.html", "ui/album.html", "site.config.js", "game/Edition.js", "src/Campus.js", "vendor/module.mjs", "game/walls.wasm", "campus.json", "zones/C01.glb"} {
		put(t, dir, file, "older build")
		uri := "/" + file
		if file == "index.html" {
			uri = "/"
		}
		req := httptest.NewRequest("GET", "http://127.0.0.1:59749"+uri, nil)
		req.Header.Set("If-Modified-Since", time.Now().Add(time.Hour).UTC().Format(http.TimeFormat))
		w := httptest.NewRecorder()
		s.ServeHTTP(w, req)
		if w.Code != http.StatusOK || w.Body.String() != "older build" || w.Header().Get("Cache-Control") != "no-store" {
			t.Fatalf("stale application response for %s: %d %v", uri, w.Code, w.Header())
		}
	}
}

func TestReadOnlyBoundary(t *testing.T) {
	dir := newFolder(t)
	for _, p := range []string{"tools/internal.js", ".git/config", "game/.env.js", "launcher/open.js", "tests/case.js", "packs/core.zip", "game/dir/index.html", "game/secret.py", "game/.private/a.js", "serve.mjs", "package.json", "docs/help.js"} {
		put(t, dir, p, "private")
	}
	s := startTestSite(t, dir)
	for _, uri := range []string{"/tools/internal.js", "/.git/config", "/game/.env.js", "/launcher/open.js", "/tests/case.js", "/packs/core.zip", "/game/dir/", "/game/dir", "/game/secret.py", "/game/.private/a.js", "/serve.mjs", "/package.json", "/docs/help.js", "//game/main.js", "/../index.html", "/%2e%2e/index.html", "/game/../index.html", "/game/%2e%2e/index.html", "/game%2Fdir/index.html", "/game%5c..%5cindex.html", "/game/dir%00/a.js", "/game/main.js:stream.js", "/game/%252e%252e/index.html", "/C:/users/file.js", "/game/X./a.js"} {
		request(t, s, "GET", uri, "", 404)
	}
	for _, method := range []string{"POST", "PUT", "DELETE", "OPTIONS", "CONNECT"} {
		request(t, s, method, "/", "", 405)
	}
	for _, host := range []string{"example.com", "localhost.evil", "localhost:0", "localhost:abc", "127.0.0.1:99999", "127.0.0.1.evil:90", "localhost@evil.test", "0.0.0.0", "[::1]", ""} {
		r := httptest.NewRequest("GET", "/", nil)
		r.Host = host
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		if w.Code != 403 {
			t.Errorf("host %q returned %d", host, w.Code)
		}
	}
	for _, host := range []string{"127.0.0.1", "localhost", "localhost:32451"} {
		r := httptest.NewRequest("GET", "/", nil)
		r.Host = host
		w := httptest.NewRecorder()
		s.ServeHTTP(w, r)
		if w.Code != 200 {
			t.Errorf("host %q returned %d", host, w.Code)
		}
		r.Header.Set("Origin", "https://example.com")
		w = httptest.NewRecorder()
		s.ServeHTTP(w, r)
		if w.Code != 403 {
			t.Fatal("accepted cross-origin request")
		}
	}
}

func TestSymlinkBoundary(t *testing.T) {
	dir := newFolder(t)
	outside := t.TempDir()
	put(t, dir, "tools/demo.js", "private")
	put(t, dir, "game/main.js", "public")
	put(t, outside, "a.js", "private")
	for target, alias := range map[string]string{filepath.Join(outside, "a.js"): "game/out.js", "../tools/demo.js": "game/in.js", outside: "game/sub"} {
		if err := os.Symlink(target, filepath.Join(dir, alias)); err != nil {
			t.Skipf("no symlink privilege: %v", err)
		}
	}
	s := startTestSite(t, dir)
	for _, u := range []string{"/game/out.js", "/game/in.js", "/game/sub/a.js"} {
		request(t, s, "GET", u, "", 404)
	}
}

func TestPreferredPort(t *testing.T) {
	first, err := launchListener(preferredPort, false)
	if err != nil {
		t.Fatal(err)
	}
	defer first.Close()
	if first.Addr().(*net.TCPAddr).Port != preferredPort {
		t.Log("preferred port was already busy before the test")
	}
	second, err := launchListener(preferredPort, false)
	if err != nil {
		t.Fatal(err)
	}
	defer second.Close()
	if second.Addr().(*net.TCPAddr).Port == preferredPort {
		t.Fatal("occupied default port did not trigger a fallback")
	}
	if dup, err := launchListener(preferredPort, true); err == nil {
		dup.Close()
		t.Fatal("explicit port unexpectedly fell back")
	}
	random, err := launchListener(0, true)
	if err != nil {
		t.Fatal(err)
	}
	random.Close()
}

func TestLoopbackPortAndExit(t *testing.T) {
	for _, p := range []int{-1, 65536} {
		if ln, err := listen(p); err == nil {
			ln.Close()
			t.Fatalf("invalid port %d accepted", p)
		}
	}
	ln, err := listen(0)
	if err != nil {
		t.Fatal(err)
	}
	defer ln.Close()
	addr := ln.Addr().(*net.TCPAddr)
	if addr.Port == 0 || addr.IP.String() != "127.0.0.1" {
		t.Fatal(addr)
	}
	if dup, err := listen(addr.Port); err == nil {
		dup.Close()
		t.Error("busy port accepted")
	}
	s := startTestSite(t, newFolder(t))
	ctx, cancel := context.WithCancel(context.Background())
	defer cancel()
	done := make(chan error, 1)
	go func() { done <- serve(ctx, ln, s) }()
	client := http.Client{Timeout: 3 * time.Second}
	res, err := client.Get("http://" + addr.String() + "/")
	if err != nil {
		t.Fatal(err)
	}
	data, err := io.ReadAll(res.Body)
	res.Body.Close()
	if err != nil || string(data) != "campus" {
		t.Fatalf("%s %v", data, err)
	}
	cancel()
	select {
	case err := <-done:
		if err != nil {
			t.Fatal(err)
		}
	case <-time.After(4 * time.Second):
		t.Fatal("shutdown timed out")
	}
	again, err := listen(addr.Port)
	if err != nil {
		t.Fatal(err)
	}
	again.Close()
}

func TestAtlasFrameBoundary(t *testing.T) {
	dir := newFolder(t)
	s := startTestSite(t, dir)
	for _, file := range []string{"index.html", "ui/album.html", "ui/other.html"} {
		put(t, dir, file, "<html></html>")
	}
	for _, method := range []string{"GET", "HEAD"} {
		for _, uri := range []string{"/", "/index.html", "/ui/album.html", "/ui/album.html?building=library", "/ui/other.html"} {
			w := request(t, s, method, uri, "", 200)
			expected := "DENY"
			if strings.HasPrefix(uri, "/ui/album.html") {
				expected = "SAMEORIGIN"
				if got := w.Header().Get("Content-Security-Policy"); got != "frame-ancestors 'self'" {
					t.Errorf("unexpected album policy %q", got)
				}
			}
			if got := w.Header().Get("X-Frame-Options"); got != expected {
				t.Errorf("%s %s: got %q, want %q", method, uri, got, expected)
			}
		}
	}
}
