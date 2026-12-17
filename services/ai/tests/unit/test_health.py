from ai.errors import ErrorCode


def _db_down() -> None:
    raise ConnectionError("db down")


def test_health_ok_when_reader_db_answers(make_client):
    with make_client() as client:
        r = client.get("/health")
    assert r.status_code == 200
    assert r.json() == {"status": "ok"}


def test_health_is_503_with_standard_body_when_db_unreachable(make_client):
    with make_client(check_health=_db_down) as client:
        r = client.get("/health")
    body = r.json()
    assert r.status_code == 503
    assert body["code"] == ErrorCode.SERVICE_UNAVAILABLE
    assert body["details"] == {"cause": "ConnectionError"}
