#!/usr/bin/env bash
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
NODE="${NODE:-}"
if [[ -z "$NODE" ]]; then
  if command -v node >/dev/null 2>&1; then
    NODE="$(command -v node)"
  else
    NODE="$(find "${DSH_HOME:-$HOME/.dsh}/dsh-runtimes" -path '*/dependencies/node/bin/node' -type f 2>/dev/null | head -n 1)"
  fi
fi
if [[ -z "$NODE" || ! -x "$NODE" ]]; then
  echo "未找到 Node.js。请安装 Node.js 20+，或设置 NODE=/path/to/node。" >&2
  exit 1
fi
exec "$NODE" "$HERE/mother-setup.mjs" "$@"