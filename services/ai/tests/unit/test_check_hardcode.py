from pathlib import Path

from tools.check_hardcode import find_violations


def test_flags_url_literal_but_not_docstring(tmp_path: Path):
    f = tmp_path / "m.py"
    f.write_text('"""Gọi http://docs ở docstring thì được."""\nURL = "http://localhost:8000"\n')
    out = find_violations(f)
    assert len(out) == 1
    assert ":2:" in out[0]
