// The portable launcher only serves the web application on IPv4 loopback.
package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"net"
	"net/http"
	"os"
	"os/exec"
	"os/signal"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"syscall"
	"time"
)

func webRoot(executable, override string) (string, error) {
	if override != "" {
		return filepath.Abs(override)
	}
	dir := filepath.Dir(executable)
	if strings.EqualFold(filepath.Base(dir), "bin") {
		if _, err := os.Stat(filepath.Join(dir, "index.html")); errors.Is(err, os.ErrNotExist) {
			dir = filepath.Dir(dir)
		}
	}
	return dir, nil
}

const preferredPort = 59749

// The browser scopes settings and walking history to the origin, including
// its port. Only an implicit preference may fall back to an ephemeral port.
func launchListener(port int, explicit bool) (net.Listener, error) {
	ln, err := listen(port)
	if err != nil && !explicit && port == preferredPort {
		return listen(0)
	}
	return ln, err
}

func listen(port int) (net.Listener, error) {
	if port < 0 || port > 65535 {
		return nil, errors.New("端口需在 0 至 65535 之间，0 表示自动分配")
	}
	ln, err := net.Listen("tcp4", "127.0.0.1:"+strconv.Itoa(port))
	if err != nil {
		return nil, fmt.Errorf("无法打开本机端口 %d，请关闭占用端口的程序或改用 --port 0。%w", port, err)
	}
	return ln, nil
}

// Use the system URL association. The only argument is a generated loopback URL.
func openBrowser(address string) error {
	var cmd *exec.Cmd
	switch runtime.GOOS {
	case "windows":
		cmd = exec.Command(filepath.Join(os.Getenv("SystemRoot"), "System32", "rundll32.exe"), "url.dll,FileProtocolHandler", address)
	case "darwin":
		cmd = exec.Command("/usr/bin/open", address)
	default:
		cmd = exec.Command("xdg-open", address)
	}
	return cmd.Run()
}

func serve(ctx context.Context, ln net.Listener, handler http.Handler) error {
	server := &http.Server{Handler: handler, ReadHeaderTimeout: 8 * time.Second, IdleTimeout: 90 * time.Second, MaxHeaderBytes: 32768}
	done := make(chan error, 1)
	go func() { done <- server.Serve(ln) }()
	select {
	case err := <-done:
		return err
	case <-ctx.Done():
		timeout, cancel := context.WithTimeout(context.Background(), 2*time.Second)
		defer cancel()
		if err := server.Shutdown(timeout); err != nil {
			_ = server.Close()
		}
		err := <-done
		if errors.Is(err, http.ErrServerClosed) {
			return nil
		}
		return err
	}
}

func interactive() bool {
	fi, err := os.Stdin.Stat()
	return err == nil && fi.Mode()&os.ModeCharDevice != 0
}

func run() error {
	port := flag.Int("port", preferredPort, "本机端口，默认优先使用 59749。指定 0 可自动分配")
	root := flag.String("root", "", "含 index.html 的校园目录")
	noOpen := flag.Bool("no-open", false, "仅启动本机服务，不打开浏览器")
	flag.Usage = func() { fmt.Fprintln(os.Stderr, "校园漫游启动器\n可选参数"); flag.PrintDefaults() }
	flag.Parse()
	if flag.NArg() != 0 {
		return errors.New("请用 --root 指定校园目录，或用 --help 查看参数")
	}
	exe, err := os.Executable()
	if err != nil {
		return err
	}
	dir, err := webRoot(exe, *root)
	if err != nil {
		return err
	}
	explicitPort := false
	flag.Visit(func(f *flag.Flag) {
		if f.Name == "port" {
			explicitPort = true
		}
	})
	ln, err := launchListener(*port, explicitPort)
	if err != nil {
		return err
	}
	defer ln.Close()
	if !explicitPort && ln.Addr().(*net.TCPAddr).Port != preferredPort {
		fmt.Println("默认端口暂不可用，本次改用临时地址。原有设置和足迹保留在默认地址。")
	}
	fmt.Println("正在检查校园目录和配套资源，请稍候。")
	site, err := openSite(dir)
	if err != nil {
		return err
	}
	defer site.close()

	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	address := "http://" + ln.Addr().String() + "/"
	fmt.Printf("\n校园漫游已启动，%s。\n本机地址  %s\n", site.mode, address)
	if !*noOpen && interactive() {
		fmt.Println("请保留此窗口。按回车键或 Ctrl+C 结束漫游。")
		go func() {
			if _, err := bufio.NewReader(os.Stdin).ReadString('\n'); err == nil {
				cancel()
			}
		}()
	} else {
		fmt.Println("请保留此窗口。按 Ctrl+C 结束漫游。")
	}
	if !*noOpen {
		go func() {
			if err := openBrowser(address); err != nil {
				fmt.Printf("未能自动打开浏览器，请在浏览器中打开 %s\n", address)
			}
		}()
	}
	return serve(ctx, ln, site)
}

func main() {
	if err := run(); err != nil {
		fmt.Fprintln(os.Stderr, "启动失败。", err)
		if len(os.Args) == 1 && interactive() {
			fmt.Println("按回车键关闭此窗口。")
			_, _ = bufio.NewReader(os.Stdin).ReadString('\n')
		}
		os.Exit(1)
	}
}
