"""Route tests for schema + db endpoints against the in-memory fake DB."""

from fastapi.testclient import TestClient

from tests.conftest import STANDARD_CONFIG


def test_health(api_client: TestClient):
    assert api_client.get("/api/health").json() == {"status": "ok"}


def test_connections_test_success(api_client, fake_pg):
    res = api_client.post("/api/connections/test", json=STANDARD_CONFIG)
    assert res.status_code == 200
    body = res.json()
    assert body["success"] is True
    assert "PostgreSQL" in body["version"]


def test_connections_test_failure_returns_400(api_client, fake_pg):
    fake_pg.raise_on["test_connection"] = RuntimeError("password authentication failed")
    res = api_client.post("/api/connections/test", json=STANDARD_CONFIG)
    assert res.status_code == 400
    assert res.json()["error"] == "password authentication failed"


def test_introspect_returns_schema_shape(api_client, fake_pg):
    fake_pg.tables = [
        {
            "name": "users",
            "columns": [{"name": "id", "type": "uuid", "nullable": False, "default": None,
                         "maxLength": None, "isPrimaryKey": True, "isUnique": False,
                         "isIndex": False}],
            "foreignKeys": [],
        }
    ]
    body = api_client.post("/api/schema/introspect", json={**STANDARD_CONFIG}).json()
    assert body["success"] is True
    assert body["schema"]["tables"][0]["name"] == "users"


def test_deploy_requires_sql(api_client, fake_pg):
    res = api_client.post(
        "/api/schema/deploy", json={"config": STANDARD_CONFIG, "sql": "   "}
    )
    assert res.status_code == 400


def test_deploy_passes_script_to_db(api_client, fake_pg):
    script = 'CREATE TABLE IF NOT EXISTS "a" (id int);'
    res = api_client.post("/api/schema/deploy", json={"config": STANDARD_CONFIG, "sql": script})
    assert res.status_code == 200
    assert res.json()["success"] is True
    assert fake_pg.deployed_scripts == [script]


def test_deploy_rolls_back_error_shape(api_client, fake_pg):
    fake_pg.raise_on["deploy_script"] = RuntimeError('relation "x" does not exist')
    res = api_client.post(
        "/api/schema/deploy", json={"config": STANDARD_CONFIG, "sql": "SELECT 1;"}
    )
    assert res.status_code == 400
    assert "does not exist" in res.json()["error"]


def test_query_requires_config_and_sql(api_client, fake_pg):
    assert api_client.post("/api/db/query", json={"sql": ""}).status_code == 400
    assert (
        api_client.post("/api/db/query", json={"config": STANDARD_CONFIG}).status_code == 400
    )


def test_query_returns_rows_metadata(api_client, fake_pg):
    fake_pg.query_result = [{"id": 1, "email": "a@b.c"}, {"id": 2, "email": "d@e.f"}]
    body = api_client.post(
        "/api/db/query",
        json={"config": STANDARD_CONFIG, "sql": "SELECT * FROM users;"},
    ).json()

    assert body["success"] is True
    assert body["command"] == "SELECT"
    assert body["rowCount"] == 2
    assert body["rows"][1]["email"] == "d@e.f"
