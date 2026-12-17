"""Chặn hardcode URL/host trong code Python. Chỉ .env.example và docker-compose.yml được chứa chúng.

Chạy: python -m tools.check_hardcode app mcp_tools   (thoát 1 nếu có vi phạm)
"""

import ast
import re
import sys
from pathlib import Path

PATTERN = re.compile(r"https?://|localhost|127\.0\.0\.1")


def find_violations(path: Path) -> list[str]:
    tree = ast.parse(path.read_text(encoding="utf-8"), filename=str(path))
    docstrings = {
        id(node.body[0].value)
        for node in ast.walk(tree)
        if isinstance(node, (ast.Module, ast.ClassDef, ast.FunctionDef, ast.AsyncFunctionDef))
        and node.body
        and isinstance(node.body[0], ast.Expr)
        and isinstance(node.body[0].value, ast.Constant)
    }
    out = []
    for node in ast.walk(tree):
        if (
            isinstance(node, ast.Constant)
            and isinstance(node.value, str)
            and id(node) not in docstrings
            and PATTERN.search(node.value)
        ):
            snippet = node.value[:60]
            out.append(f"{path}:{node.lineno}: hardcode '{snippet}' -> chuyển vào Settings/.env")
    return out


def main(roots: list[str]) -> int:
    problems = [v for r in roots for p in sorted(Path(r).rglob("*.py")) for v in find_violations(p)]
    print("\n".join(problems) or "check_hardcode: sạch")
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:] or ["app"]))
