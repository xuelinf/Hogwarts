package main

import (
	"archive/zip"
	"crypto/sha256"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"io/fs"
	"net/url"
	"os"
	"regexp"
	"sort"
	"strings"
)

// The lock format and release digest match tools/assets.py.
type manifest struct {
	Schema int
	ID     string
	Files  int
	Digest string
	Packs  []pack
}

type pack struct {
	Key, Archive, SHA256 string
	Bytes                int64
	Optional             *bool
	Files                []record
}

type record struct {
	Name string
	Size int64
	Hash string
}

func (r *record) UnmarshalJSON(raw []byte) error {
	var row []json.RawMessage
	if json.Unmarshal(raw, &row) != nil || len(row) != 3 || json.Unmarshal(row[0], &r.Name) != nil ||
		string(row[1]) == "null" || json.Unmarshal(row[1], &r.Size) != nil || json.Unmarshal(row[2], &r.Hash) != nil {
		return errors.New("无效的资源条目")
	}
	return nil
}

var tag = regexp.MustCompile("^[a-z0-9][a-z0-9_-]{0,72}$")
var digest = regexp.MustCompile("^[a-f0-9]{64}$")

func parseLock(data []byte) (manifest, error) {
	var lock manifest
	if err := json.Unmarshal(data, &lock); err != nil {
		return lock, err
	}
	if lock.Schema != 1 || !tag.MatchString(lock.ID) || !digest.MatchString(lock.Digest) {
		return lock, errors.New("版本信息无效")
	}
	keys := map[string]bool{}
	seen := map[string]bool{}
	var lines []string
	for _, p := range lock.Packs {
		if !tag.MatchString(p.Key) || keys[p.Key] || p.Optional == nil || p.Bytes <= 0 || len(p.Files) == 0 ||
			!digest.MatchString(p.SHA256) || p.Archive != p.Key+"-"+p.SHA256[:12]+".zip" {
			return lock, errors.New("分包信息无效")
		}
		keys[p.Key] = true
		for _, f := range p.Files {
			key := strings.ToLower(f.Name)
			if len(f.Name) >= 320 || !assetName(f.Name) || !safePath(f.Name) || seen[key] || f.Size < 0 || !digest.MatchString(f.Hash) ||
				(f.Name == "campus.json" && *p.Optional) {
				return lock, fmt.Errorf("资源路径或摘要无效 %q", f.Name)
			}
			seen[key] = true
			lines = append(lines, fmt.Sprintf("%s\t%s\t%d\t%s\n", p.Key, f.Name, f.Size, f.Hash))
		}
	}
	sort.Strings(lines)
	if !seen["campus.json"] || len(lines) != lock.Files || fmt.Sprintf("%x", sha256.Sum256([]byte(strings.Join(lines, "")))) != lock.Digest {
		return lock, errors.New("清单与资源版本不一致")
	}
	return lock, nil
}

type resource struct {
	record  record
	archive *os.File
	member  *zip.File
	offset  int64
}

func verify(f *os.File, size int64, sum string) error {
	info, err := f.Stat()
	if err != nil {
		return err
	}
	if info.Size() != size {
		return errors.New("文件大小不符")
	}
	h := sha256.New()
	if _, err := io.Copy(h, f); err != nil {
		return err
	}
	if fmt.Sprintf("%x", h.Sum(nil)) != sum {
		return errors.New("SHA-256 校验未通过")
	}
	return nil
}

// A release can mix extracted assets and archives. An unexpected local file is
// reported, never overwritten, and never silently shadowed by an archive.
func (s *site) loadPack(p pack, base string) (map[string]resource, error) {
	files := make(map[string]resource, len(p.Files))
	missing := make(map[string]bool)
	for _, r := range p.Files {
		path := base + r.Name
		files[path] = resource{record: r}
		file, err := s.open(path)
		if errors.Is(err, fs.ErrNotExist) {
			missing[path] = true
			continue
		}
		if err != nil {
			return nil, fmt.Errorf("无法读取 %s。%w", path, err)
		}
		err = verify(file, r.Size, r.Hash)
		file.Close()
		if err != nil {
			return nil, fmt.Errorf("%s %w", path, err)
		}
	}
	if len(missing) == 0 {
		return files, nil
	}
	file, err := s.open("packs/" + p.Archive)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, fmt.Errorf("缺少 %s", p.Archive)
	}
	if err != nil {
		return nil, err
	}
	s.archives = append(s.archives, file)
	if err := verify(file, p.Bytes, p.SHA256); err != nil {
		return nil, fmt.Errorf("%s %w", p.Archive, err)
	}
	zr, err := zip.NewReader(file, p.Bytes)
	if err != nil {
		return nil, err
	}
	if len(zr.File) != len(files) {
		return nil, errors.New("分包中的文件数不符")
	}
	seen := map[string]bool{}
	for _, member := range zr.File {
		path := base + member.Name
		entry, ok := files[path]
		if !ok || seen[path] || !member.Mode().IsRegular() || member.Flags&1 != 0 ||
			member.UncompressedSize64 != uint64(entry.record.Size) ||
			(member.Method != zip.Store && member.Method != zip.Deflate) {
			return nil, fmt.Errorf("分包内容与资源清单不符 %q", member.Name)
		}
		seen[path] = true
		off, err := member.DataOffset()
		if err != nil || off < 0 || off > p.Bytes || member.CompressedSize64 > uint64(p.Bytes-off) ||
			(member.Method == zip.Store && member.CompressedSize64 != member.UncompressedSize64) {
			return nil, errors.New("分包数据范围错误")
		}
		if missing[path] {
			entry.archive, entry.member, entry.offset = file, member, off
			files[path] = entry
		}
	}
	return files, nil
}

// Explicit remote deployments are handled by the website. The launcher never
// fetches the configured URL or acts as an HTTP proxy.
var remoteBase = regexp.MustCompile(`(?m)^[ \t]*export\s+const\s+assetBase\s*=\s*['"](https?://[^'"\s]+)['"]\s*;?[ \t]*(?://[^\r\n]*)?\r?$`)

func (s *site) remote() bool {
	data, err := s.readSmall("site.config.js", 64<<10)
	if err != nil {
		return false
	}
	match := remoteBase.FindSubmatch(data)
	if match == nil {
		return false
	}
	base, err := url.Parse(string(match[1]))
	return err == nil && base.Hostname() != "" && base.User == nil && base.RawQuery == "" && base.Fragment == ""
}

func (s *site) marker(key string, record any) {
	data, _ := json.Marshal(record)
	s.markers[key] = data
}

func (s *site) mount() error {
	data, err := s.readSmall("assets.lock.json", 16<<20)
	if errors.Is(err, fs.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("无法读取 assets.lock.json。%w", err)
	}
	lock, err := parseLock(data)
	if err != nil {
		return fmt.Errorf("资源清单 assets.lock.json 无效。%w", err)
	}
	s.release = lock.ID
	if s.remote() {
		s.mode = "网页将使用已配置的在线资源"
		return nil
	}
	base := "assets/" + lock.ID + "/"
	s.assets = make(map[string]resource)
	s.markers = make(map[string][]byte)
	gpu := false
	for _, optional := range []bool{false, true} {
		var issues []string
		layer := map[string]resource{}
		var keys []string
		first := len(s.archives)
		for _, p := range lock.Packs {
			if *p.Optional != optional {
				continue
			}
			files, err := s.loadPack(p, base)
			if err != nil {
				issues = append(issues, p.Key+"  "+err.Error())
				if optional {
					break
				}
				continue
			}
			keys = append(keys, p.Key)
			for name, f := range files {
				layer[name] = f
			}
		}
		if len(issues) > 0 {
			if !optional {
				return fmt.Errorf("必需的校园资源不完整。请将配套 ZIP 放入 packs 文件夹，或将解压内容放入 %s 后重新启动。\n%s", base, strings.Join(issues, "\n"))
			}
			// A partial optional set must never advertise GPU readiness.
			for _, file := range s.archives[first:] {
				file.Close()
			}
			s.archives = s.archives[:first]
			continue
		}
		for name, f := range layer {
			s.assets[name] = f
		}
		for _, k := range keys {
			s.marker(base+"packs/"+k+".json", map[string]string{"id": lock.ID, "key": k})
		}
		if optional && len(keys) > 0 {
			gpu = true
			s.marker(base+"gpu.json", map[string]string{"id": lock.ID, "format": "bc7"})
		}
	}
	s.marker(base+"ready.json", map[string]any{"id": lock.ID, "files": lock.Files, "digest": lock.Digest, "gpu": gpu})
	s.mode = "已校验本机资源，使用普通纹理"
	if gpu {
		s.mode = "已校验本机资源，BC7 纹理包可用"
	}
	return nil
}
