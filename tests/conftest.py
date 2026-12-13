"""A small in-memory stand-in for Supabase. Tests never use the real keys, project or AI."""
import os
import uuid
from datetime import datetime, timezone
from types import SimpleNamespace as NS

# Set before anything loads .env, because values that already exist win.
os.environ.update(SUPABASE_URL="https://test.invalid", SUPABASE_SERVICE_KEY="sb_secret_test", GOOGLE_API_KEY="test",
                  CLOUDFLARE_ACCOUNT_ID="", CLOUDFLARE_API_TOKEN="", POLLINATIONS_API_KEY="", ALLOWED_ORIGINS="http://localhost:5173",
                  API_DOCS="", LANGSMITH_TRACING="false", LANGCHAIN_TRACING_V2="false")
for _name in [n for n in os.environ if n.startswith("DAILY_")]:
    del os.environ[_name]

import pytest
from fastapi.testclient import TestClient

import api
import usage
from video import jobs, media, routes


class Query:
    def __init__(self, db, name):
        self.db, self.name, self.tests, self.action, self.value, self.max, self.sort = db, name, [], "select", None, None, None

    def select(self, *_, **__): return self
    def _do(self, action, value): self.action, self.value = action, value; return self
    def insert(self, row): return self._do("insert", row)
    def upsert(self, row): return self._do("insert", row)
    def update(self, changes): return self._do("update", changes)
    def delete(self): return self._do("delete", None)
    def eq(self, key, value): self.tests.append((key, value)); return self
    def limit(self, n): self.max = n; return self
    def order(self, key, desc=False): self.sort = (key, desc); return self

    def execute(self):
        if (self.name, self.action) in self.db.broken:
            raise ConnectionError("simulated outage")
        table = self.db.tables.setdefault(self.name, [])
        if self.action == "insert":
            row = {"id": str(uuid.uuid4()), **self.value}
            table.append(row)
            return NS(data=[dict(row)])
        rows = [r for r in table if all(r.get(k) == v for k, v in self.tests)]
        if self.action == "update":
            for r in rows:
                r.update(self.value)
        if self.action == "delete":
            self.db.tables[self.name] = [r for r in table if r not in rows]
        if self.sort:
            rows.sort(key=lambda r: r[self.sort[0]], reverse=self.sort[1])
        return NS(data=[dict(r) for r in rows][:self.max])


class Bucket:
    def __init__(self, db, name): self.db, self.name = db, name
    def _check(self, action):
        if (self.name, action) in self.db.broken:
            raise ConnectionError("simulated outage")
    def upload(self, path, data, *_): self._check("upload"); self.db.files[(self.name, path)] = data
    def remove(self, paths): self._check("remove"); [self.db.files.pop((self.name, p), None) for p in paths]
    def download(self, path): return self.db.files[(self.name, path)]
    def get_public_url(self, path): return f"https://test.invalid/{self.name}/{path}"
    def list(self, folder, options=None):
        now = datetime.now(timezone.utc).isoformat()
        return [{"name": p, "created_at": now} for b, p in self.db.files if b == self.name and p.startswith(folder + "/")][:options["limit"]]


class FakeSupabase:
    """Login tokens look like "token-anna"; "token-new" belongs to someone who hasn't confirmed their email."""

    def __init__(self):
        self.tables, self.files, self.broken = {}, {}, set()
        self.auth, self.storage = NS(get_user=self._get_user), NS(from_=lambda name: Bucket(self, name))

    def _get_user(self, token):
        if token not in ("token-anna", "token-ben", "token-new"):
            raise ValueError("bad token")
        return NS(user=NS(id=token[6:], email_confirmed_at=None if token == "token-new" else "2026-01-01"))

    def table(self, name): return Query(self, name)

    def rpc(self, name, args):
        def run():
            if ("rpc", name) in self.broken:
                raise ConnectionError("simulated outage")
            rows = self.tables.setdefault("usage_daily", [])
            key = {"user_id": args["p_user"], "day": args["p_day"], "kind": args["p_kind"]}
            row = next((r for r in rows if all(r[k] == v for k, v in key.items())), None)
            if name == "usage_give_back":
                row["used"] -= 1
                return NS(data=None)
            if (row["used"] if row else 0) >= args["p_limit"]:
                return NS(data=False)
            if row:
                row["used"] += 1
            else:
                rows.append({**key, "used": 1})
            return NS(data=True)
        return NS(execute=run)


@pytest.fixture
def db(monkeypatch):
    fake = FakeSupabase()
    monkeypatch.setattr(api, "supabase_admin", fake)
    for module in (usage, routes, media):
        monkeypatch.setattr(module, "supabase_admin", lambda: fake)
    monkeypatch.setattr(jobs, "_jobs", {})
    return fake


@pytest.fixture
def client(db):
    return TestClient(api.app)


@pytest.fixture
def anna():
    return {"Authorization": "Bearer token-anna"}


@pytest.fixture
def ben():
    return {"Authorization": "Bearer token-ben"}


@pytest.fixture
def used(db):
    return lambda kind: sum(r["used"] for r in db.tables.get("usage_daily", []) if r["kind"] == kind)
