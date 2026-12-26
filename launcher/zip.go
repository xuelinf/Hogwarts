package main

import (
	"archive/zip"
	"errors"
	"io"
	"net/http"
	"time"
)

func (a resource) serveZip(w http.ResponseWriter, r *http.Request) {
	// A stored GLB can be ranged directly on the pack's shared file handle.
	// Each request owns a cursor and never changes another request's position.
	if a.member.Method == zip.Store {
		http.ServeContent(w, r, a.record.Name, time.Time{}, io.NewSectionReader(a.archive, a.offset, a.record.Size))
		return
	}
	reader := &deflated{member: a.member, size: a.record.Size}
	defer reader.close()
	http.ServeContent(w, r, a.record.Name, time.Time{}, reader)
}

// ServeContent probes the end and rewinds before reading. Seek only moves
// the logical cursor. A ranged read of a DEFLATE entry skips its prefix on
// demand, without unpacking a potentially large file into RAM or onto disk.
type deflated struct {
	member    *zip.File
	size, pos int64
	stream    io.ReadCloser
}

func (d *deflated) close() {
	if d.stream != nil {
		_ = d.stream.Close()
		d.stream = nil
	}
}

func (d *deflated) Seek(off int64, whence int) (int64, error) {
	switch whence {
	case io.SeekStart:
	case io.SeekCurrent:
		off += d.pos
	case io.SeekEnd:
		off += d.size
	default:
		return 0, errors.New("invalid seek mode")
	}
	if off < 0 || off > d.size {
		return 0, errors.New("offset outside compressed member")
	}
	if off != d.pos {
		d.close()
		d.pos = off
	}
	return off, nil
}

func (d *deflated) Read(p []byte) (int, error) {
	if d.pos == d.size {
		return 0, io.EOF
	}
	if d.stream == nil {
		stream, err := d.member.Open()
		if err != nil {
			return 0, err
		}
		d.stream = stream
		if _, err = io.CopyN(io.Discard, stream, d.pos); err != nil {
			d.close()
			return 0, err
		}
	}
	n, err := d.stream.Read(p)
	d.pos += int64(n)
	return n, err
}
