from ai.errors import AppError, ErrorCode


def test_unknown_route_returns_standard_envelope(make_client):
    with make_client() as client:
        r = client.get("/khong-co")
    assert r.status_code == 404
    assert r.json()["code"] == ErrorCode.NOT_FOUND
    assert "detail" not in r.json()


def test_business_code_maps_to_422():
    err = AppError("leak_detected", "x")
    assert err.status == 422
    assert err.to_body() == {"code": "leak_detected", "message": "x"}
