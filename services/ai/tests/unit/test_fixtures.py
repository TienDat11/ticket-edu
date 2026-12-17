from eval.fixtures_io import validate


def test_fixtures_are_consistent():
    assert validate() == []
