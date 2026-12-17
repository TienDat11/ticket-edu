#!/usr/bin/env bash
# Hook PostToolUse của Claude Code: agent vừa Edit/Write file nào thì format + lint ngay file đó.
# Có lỗi -> exit 2: Claude Code đưa stderr cho agent đọc và sửa tiếp (file đã ghi, không hoàn tác).
# Dùng chung cho repo Python (.venv) và TypeScript (node_modules). Không cần jq.
set -uo pipefail

file=$(python3 -c 'import json, sys; print(json.load(sys.stdin).get("tool_input", {}).get("file_path", ""))')
cd "${CLAUDE_PROJECT_DIR:?}" || exit 0
[ -f "$file" ] || exit 0

report() {
  echo "$1" >&2
  echo "Lint chặn file $file. Sửa đúng lỗi trên, KHÔNG tắt luật, KHÔNG sửa file cấu hình lint." >&2
  exit 2
}

case "$file" in
  *.py)
    # .venv gần file nhất: repo Python (P1–P4) có .venv ở gốc, repo trộn (P5b) có ở services/ai.
    # cd vào đó để ruff và mypy đọc đúng pyproject.toml của phần đó.
    file=$(realpath "$file")
    dir=$(dirname "$file")
    while [ "$dir" != "/" ] && [ ! -x "$dir/.venv/bin/ruff" ]; do
      dir=$(dirname "$dir")
    done
    [ -x "$dir/.venv/bin/ruff" ] || report "Không thấy .venv có ruff. Tạo .venv theo README rồi thử lại."
    cd "$dir" || exit 0
    .venv/bin/ruff format --quiet "$file"
    out=$(.venv/bin/ruff check --output-format concise "$file" 2>&1) || report "$out"
    case "$file" in
      */tests/*) ;;
      *) out=$(.venv/bin/mypy "$file" 2>&1) || report "$out" ;;
    esac
    ;;
  *.ts | *.tsx | *.mjs)
    npx --no-install prettier --write --log-level warn "$file"
    out=$(npx --no-install eslint --max-warnings 0 "$file" 2>&1) || report "$out"
    ;;
esac
exit 0
