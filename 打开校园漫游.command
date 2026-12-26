#!/bin/sh
cd "$(dirname "$0")" || exit 1
export PYTHONDONTWRITEBYTECODE=1
if [ -x "./bin/Hogwarts-macOS" ]; then
  exec "./bin/Hogwarts-macOS" "$@"
fi
port=59749
url="http://127.0.0.1:$port/"
if /usr/bin/curl --noproxy '*' --silent --fail --max-time 2 "$url" | cmp -s - ./index.html; then
  /usr/bin/open -a 'Google Chrome' "$url" 2>/dev/null || /usr/bin/open "$url"
  exit $?
fi
printf '%s\n' '已启动校园漫游，请在漫游期间保留这个窗口。按 Ctrl+C 可停止本机服务。'
for candidate in /opt/homebrew/bin/node /usr/local/bin/node "$HOME/.local/bin/node" node; do
  if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -e 'process.exit(Number(process.versions.node.split(".")[0])<18?1:0)' >/dev/null 2>&1; then
    exec "$candidate" ./serve.mjs --port "$port"
  fi
done
for candidate in /opt/homebrew/bin/python3 /usr/local/bin/python3 python3; do
  if command -v "$candidate" >/dev/null 2>&1 && "$candidate" -c 'import sys;sys.exit(sys.version_info<(3,8))' >/dev/null 2>&1; then
    exec "$candidate" ./serve.py --port "$port"
  fi
done
printf '%s\n' '在本机安装 Python 3.8+ 或 Node.js 18+ 后，请再次打开校园。'
read -r answer
