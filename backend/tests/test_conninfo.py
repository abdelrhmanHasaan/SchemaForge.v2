"""Unit tests for the libpq conninfo builder."""

import pytest

from app.db.postgres import build_conninfo
from tests.conftest import STANDARD_CONFIG


class Obj:
    """Attribute-bag mimicking the pydantic ConnectionConfig."""

    def __init__(self, **kwargs):
        defaults = dict(
            host=None,
            port=None,
            database=None,
            user=None,
            password=None,
            ssl=None,
            connectionString=None,
        )
        defaults.update(kwargs)
        for k, v in defaults.items():
            setattr(self, k, v)


def test_connection_string_wins():
    info = build_conninfo(Obj(connectionString="postgresql://u:p@db.example.com:6543/app"))
    assert info.startswith("postgresql://u:p@db.example.com:6543/app")
    assert "sslmode=require" in info  # injected when URI lacks sslmode


def test_connection_string_preserves_existing_sslmode():
    uri = "postgresql://u:p@host/db?sslmode=verify-full"
    assert build_conninfo(Obj(connectionString=uri)) == uri


def test_discrete_fields_defaults():
    info = build_conninfo(Obj())
    assert "host=localhost" in info
    assert "port=5432" in info
    assert "dbname=postgres" in info
    assert "user=postgres" in info
    assert "sslmode=disable" in info


def test_ssl_flag_maps_to_require():
    info = build_conninfo(Obj(**STANDARD_CONFIG, ssl="require"))
    assert "sslmode=require" in info


def test_ssl_disabled_maps_to_disable():
    info = build_conninfo(Obj(**STANDARD_CONFIG, ssl="disable"))
    assert "sslmode=disable" in info


def test_password_is_quoted_per_libpq_rules():
    info = build_conninfo(Obj(host="h", user="u", password="p@ss word!", database="d"))
    # libpq keyword/value quoting: single quotes around the value
    assert "password='p@ss word!'" in info


@pytest.mark.parametrize("bad_port", ["not-a-port"])
def test_invalid_port_raises(bad_port):
    with pytest.raises(ValueError):
        build_conninfo(Obj(port=bad_port))
