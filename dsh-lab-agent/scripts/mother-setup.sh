#!/usr/bin/env bash
set -Eeuo pipefail
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENTRY="$HERE/mother-setup.mjs"
[[ -f "$ENTRY" ]] || ENTRY="$HERE/mother-setup.src.mjs"
if [[ ! -f "$ENTRY" ]]; then
  echo "缺少 mother-setup.mjs。请从发布包中完整解压后运行。" >&2
  exit 1
fi
NODE="${NODE:-}"
if [[ -z "$NODE" ]]; then
  if command -v node >/dev/null 2>&1; then
    NODE="$(command -v node)"
  else
    while IFS= read -r candidate; do
      NODE="$candidate"
      break
    done < <(find "${DSH_HOME:-$HOME/.dsh}/dsh-runtimes" -path '*/dependencies/node/bin/node' -type f 2>/dev/null)
  fi
fi
if [[ -z "$NODE" || ! -x "$NODE" ]]; then
  echo "未找到 Node.js。请安装 Node.js 20+，或设置 NODE=/path/to/node。" >&2
  exit 1
fi
exec "$NODE" "$ENTRY" "$@"