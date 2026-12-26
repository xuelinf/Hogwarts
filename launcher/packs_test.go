package main

import (
	"archive/zip"
	"bytes"
	"crypto/sha256"
	"encoding/json"
	"fmt"
	"net/http/httptest"
	"os"
	"path/filepath"
	"sort"
	"strings"
	"sync"
	"testing"
)

const prefix = "assets/hc-test/"
const start = "campus.json"
const model = "zones/C01.glb"
const room = "craft/rooms/room-甲.hall"
const gpu = "craft/bptc/test.bin"

type fixtureFile struct {
	name, body string
	method     uint16
}
type fixturePack struct {
	key, archive, body string
	files              []fixtureFile
	optional           bool
}

func checksum(data string) string { return fmt.Sprintf("%x", sha256.Sum256([]byte(data))) }

func makePack(t *testing.T, key string, optional bool, files ...fixtureFile) fixturePack {
	t.Helper()
	buf := new(bytes.Buffer)
	z := zip.NewWriter(buf)
	for _, entry := range files {
		wr, err := z.CreateHeader(&zip.FileHeader{Name: entry.name, Method: entry.method})
		if err != nil {
			t.Fatal(err)
		}
		if _, err := wr.Write([]byte(entry.body)); err != nil {
			t.Fatal(err)
		}
	}
	if err := z.Close(); err != nil {
		t.Fatal(err)
	}
	data := buf.String()
	return fixturePack{key, key + "-" + checksum(data)[:12] + ".zip", data, files, optional}
}

func basePack(t *testing.T) fixturePack {
	return makePack(t, "land-01", false, fixtureFile{start, "{}", zip.Deflate}, fixtureFile{model, "0123456789", zip.Store}, fixtureFile{room, "abcdefghij", zip.Deflate})
}

func writeLock(t *testing.T, dir string, packs ...fixturePack) {
	t.Helper()
	var releases []any
	var lines []string
	for _, p := range packs {
		var files []any
		for _, f := range p.files {
			sha := checksum(f.body)
			files = append(files, []any{f.name, len(f.body), sha})
			lines = append(lines, fmt.Sprintf("%s\t%s\t%d\t%s\n", p.key, f.name, len(f.body), sha))
		}
		releases = append(releases, map[string]any{"key": p.key, "archive": p.archive, "bytes": len(p.body), "sha256": checksum(p.body), "optional": p.optional, "files": files})
	}
	sort.Strings(lines)
	lock, err := json.Marshal(map[string]any{"id": "hc-test", "schema": 1, "files": len(lines), "digest": checksum(strings.Join(lines, "")), "packs": releases})
	if err != nil {
		t.Fatal(err)
	}
	put(t, dir, "assets.lock.json", string(lock))
}

func zipPack(t *testing.T, dir string, p fixturePack) { put(t, dir, "packs/"+p.archive, p.body) }

func TestMountedZIP(t *testing.T) {
	dir := newFolder(t)
	p := basePack(t)
	q := makePack(t, "bc7-01", true, fixtureFile{gpu, "bc7", zip.Store})
	writeLock(t, dir, p, q)
	zipPack(t, dir, p)
	zipPack(t, dir, q)
	put(t, dir, prefix+"zones/unlisted.glb", "hidden")
	put(t, dir, "zones/C01.glb", "wrong version")
	s := startTestSite(t, dir)
	for name, body := range map[string]string{start: "{}", room: "abcdefghij", model: "0123456789", gpu: "bc7", "packs/land-01.json": "{\"id\":\"hc-test\",\"key\":\"land-01\"}", "gpu.json": "{\"format\":\"bc7\",\"id\":\"hc-test\"}"} {
		w := request(t, s, "GET", "/"+prefix+name, "", 200)
		if w.Body.String() != body {
			t.Errorf("%s returned %q", name, w.Body.String())
		}
	}
	w := request(t, s, "GET", "/"+prefix+"ready.json", "", 200)
	var ready struct {
		ID, Digest string
		GPU        bool
		Files      int
	}
	if json.Unmarshal(w.Body.Bytes(), &ready) != nil || !ready.GPU || ready.ID != "hc-test" || ready.Files != 4 || !digest.MatchString(ready.Digest) {
		t.Fatal(w.Body)
	}
	for _, name := range []string{"/packs/" + p.archive, "/zones/C01.glb", "/assets/other/" + model, "/" + prefix + "zones/unlisted.glb", "/" + prefix + "packs/other.json"} {
		request(t, s, "GET", name, "", 404)
	}
	for _, file := range []string{model, room} {
		w := request(t, s, "HEAD", "/"+prefix+file, "", 200)
		if w.Body.Len() != 0 || w.Header().Get("Content-Length") != "10" {
			t.Fatal("bad HEAD")
		}
		request(t, s, "GET", "/"+prefix+file, "bytes=10-", 416)
	}
	w = request(t, s, "GET", "/"+prefix+room, "bytes=1-2,5-6", 206)
	if !strings.Contains(w.Body.String(), "\r\nbc\r\n") || !strings.Contains(w.Body.String(), "\r\nfg\r\n") {
		t.Fatal("bad multiple range")
	}
	var group sync.WaitGroup
	for i := 0; i < 32; i++ {
		group.Add(1)
		go func(i int) {
			defer group.Done()
			name, expected := model, "2345"
			if i%2 != 0 {
				name, expected = room, "cdef"
			}
			w := request(t, s, "GET", "/"+prefix+name, "bytes=2-5", 206)
			if w.Body.String() != expected {
				t.Errorf("concurrent range %s", name)
			}
		}(i)
	}
	group.Wait()
	if _, err := os.Stat(filepath.Join(dir, prefix, model)); !os.IsNotExist(err) {
		t.Error("archive was unpacked")
	}
}

func TestLooseAndMixed(t *testing.T) {
	for _, mixed := range []bool{false, true} {
		dir := newFolder(t)
		p := basePack(t)
		writeLock(t, dir, p)
		for _, entry := range p.files {
			if mixed && entry.name != model {
				continue
			}
			put(t, dir, prefix+entry.name, entry.body)
		}
		if mixed {
			zipPack(t, dir, p)
		}
		s := startTestSite(t, dir)
		if s.assets[prefix+model].member != nil {
			t.Error("local file ignored")
		}
		if w := request(t, s, "GET", "/"+prefix+model, "bytes=-2", 206); w.Body.String() != "89" {
			t.Fatal(w.Body)
		}
		request(t, s, "GET", "/"+prefix+room, "", 200)
		req := httptest.NewRequest("GET", "http://localhost/"+prefix+model, nil)
		req.Header.Set("If-None-Match", "\""+checksum("0123456789")+"\"")
		w := httptest.NewRecorder()
		s.ServeHTTP(w, req)
		if w.Code != 304 {
			t.Errorf("expected conditional response, got %d", w.Code)
		}
	}
}

func TestMissingOptionalGroup(t *testing.T) {
	dir := newFolder(t)
	p := basePack(t)
	q := makePack(t, "bc7-01", true, fixtureFile{gpu, "abc", zip.Store})
	r := makePack(t, "bc7-02", true, fixtureFile{"craft/bptc/other.bin", "def", zip.Store})
	writeLock(t, dir, p, q, r)
	zipPack(t, dir, p)
	zipPack(t, dir, q)
	put(t, dir, prefix+"gpu.json", "stale")
	put(t, dir, prefix+"ready.json", "stale")
	s := startTestSite(t, dir)
	request(t, s, "GET", "/"+prefix+start, "", 200)
	for _, name := range []string{gpu, "packs/bc7-01.json", "gpu.json"} {
		request(t, s, "GET", "/"+prefix+name, "", 404)
	}
	w := request(t, s, "GET", "/"+prefix+"ready.json", "", 200)
	if !strings.Contains(w.Body.String(), "\"gpu\":false") {
		t.Fatal(w.Body)
	}
}

func TestMissingPacksAndRemoteConfig(t *testing.T) {
	dir := newFolder(t)
	p := basePack(t)
	writeLock(t, dir, p)
	if s, err := openSite(dir); err == nil {
		s.close()
		t.Fatal("accepted missing resource pack")
	} else if !strings.Contains(err.Error(), p.archive) {
		t.Fatal("missing archive name")
	}
	put(t, dir, "site.config.js", "export const assetBase = 'https://assets.invalid/archive/';\n")
	s := startTestSite(t, dir)
	if len(s.archives) != 0 || !strings.Contains(s.mode, "在线") {
		t.Fatal(s.mode)
	}
	request(t, s, "GET", "/", "", 200)
	request(t, s, "GET", "/"+prefix+"ready.json", "", 404)
}

func TestCorruptionAndUnsafeArchives(t *testing.T) {
	for _, issue := range []string{"bad-hash", "bad-lock", "bad-file", "missing-entry", "unlisted-entry", "duplicate", "unsafe", "foreign", "archive-path"} {
		t.Run(issue, func(t *testing.T) {
			dir := newFolder(t)
			p := basePack(t)
			switch issue {
			case "duplicate":
				p.files[2].name = "zones/c01.glb"
			case "unsafe":
				p.files[2].name = "craft/../launcher/main.go"
			case "foreign":
				p.files[2].name = "game/main.js"
			case "archive-path":
				p.archive = "../" + p.archive
			case "missing-entry":
				p.files = append(p.files, fixtureFile{"zones/X.glb", "x", zip.Store})
			case "unlisted-entry":
				p.files = p.files[:2]
			}
			writeLock(t, dir, p)
			if issue == "bad-hash" {
				p.body = "X" + p.body[1:]
			}
			if issue == "bad-file" {
				put(t, dir, prefix+model, "012345678X")
			}
			if issue == "bad-lock" {
				put(t, dir, "assets.lock.json", "{}")
			}
			if issue != "archive-path" {
				zipPack(t, dir, p)
			}
			if s, err := openSite(dir); err == nil {
				s.close()
				t.Fatal("unexpected mount")
			}
		})
	}
}
