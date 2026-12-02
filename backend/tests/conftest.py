import os

import pytest
from fastapi.testclient import TestClient

os.environ["EVERWELL_DATABASE_URL"] = "sqlite:///./test.db"

from app import db as dbmod  # noqa: E402
from app import models  # noqa: E402
from app.main import app  # noqa: E402
from app.security import CSRF_COOKIE, limiter  # noqa: E402
from app.seed import seed  # noqa: E402


@pytest.fixture()
def client(tmp_path):
    dbmod.configure(f"sqlite:///{tmp_path / 'test.db'}")
    models.Base.metadata.create_all(dbmod.engine())
    limiter.reset()
    db = next(dbmod.get_db())
    seed(db)
    db.close()
    with TestClient(app, base_url="http://testserver") as c:
        yield c


def csrf(client: TestClient) -> dict:
    return {"X-CSRF-Token": client.cookies.get(CSRF_COOKIE, "")}


def login(client: TestClient, email="sarah@everwell.demo", password="everwell-demo-2026") -> dict:  # noqa: S107
    r = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    return r.json()
