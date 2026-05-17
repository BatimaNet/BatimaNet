"""Commission system tests (iteration 3).

Covers:
- POST /api/proposals/{pid}/accept — only owner, computes commission, marks awarded
- POST /api/proposals/{pid}/reject
- GET /api/commissions/mine — summary + items
- Premium pro -> commission_rate = 0
- Cannot accept twice on same project
- Other pending proposals auto-rejected
"""
import os
import uuid
from datetime import datetime, timezone, timedelta
import pytest
import requests
from motor.motor_asyncio import AsyncIOMotorClient
import asyncio

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL").rstrip("/")
API = f"{BASE_URL}/api"
from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "batinet_db")


def _ses():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(email, password):
    s = _ses()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    return s, data["user"]


def _db():
    return AsyncIOMotorClient(MONGO_URL)[DB_NAME]


async def _set_pro_premium(email, until):
    db = _db()
    await db.users.update_one({"email": email}, {"$set": {"premium_until": until}})


async def _clear_commission_data(project_id=None, pro_email="pro@batinet.fr"):
    db = _db()
    pro = await db.users.find_one({"email": pro_email})
    if pro:
        await db.commissions.delete_many({"professional_id": pro["id"]})
    if project_id:
        await db.proposals.delete_many({"project_id": project_id})
        await db.projects.delete_one({"id": project_id})


@pytest.fixture
def client_session():
    s, u = _login("client@batinet.fr", "Client@2026")
    return s, u


@pytest.fixture
def pro_session():
    # ensure non-premium pro
    asyncio.get_event_loop().run_until_complete(_set_pro_premium("pro@batinet.fr", None))
    s, u = _login("pro@batinet.fr", "Pro@2026")
    return s, u


def _make_project_and_proposal(cs, ps, price=10000):
    pr = cs.post(f"{API}/projects", json={
        "title": f"TEST_Commission_{uuid.uuid4().hex[:6]}",
        "description": "test",
        "category": "Rénovation",
        "location": "Paris",
    })
    assert pr.status_code == 200, pr.text
    proj = pr.json()
    pp = ps.post(f"{API}/proposals", json={
        "project_id": proj["id"], "message": "ok", "price": price, "duration_days": 10
    })
    assert pp.status_code == 200, pp.text
    return proj, pp.json()


class TestAccept:
    def test_accept_happy_path_2pct(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop = _make_project_and_proposal(cs, ps, price=10000)
        try:
            r = cs.post(f"{API}/proposals/{prop['id']}/accept")
            assert r.status_code == 200, r.text
            out = r.json()
            assert out["status"] == "accepted"
            assert out["commission_rate"] == 0.02
            assert out["commission_amount"] == 200.0
            assert out["net_amount"] == 9800.0
            # project marked awarded
            d = cs.get(f"{API}/projects/{proj['id']}").json()
            assert d["status"] == "awarded"
            assert d["accepted_proposal_id"] == prop["id"]
        finally:
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))

    def test_non_owner_forbidden(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop = _make_project_and_proposal(cs, ps, price=5000)
        try:
            r = ps.post(f"{API}/proposals/{prop['id']}/accept")
            assert r.status_code == 403
        finally:
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))

    def test_cannot_accept_twice(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop = _make_project_and_proposal(cs, ps, price=2000)
        try:
            r1 = cs.post(f"{API}/proposals/{prop['id']}/accept")
            assert r1.status_code == 200
            # second proposal from pro on same project (create another proposal)
            pp2 = ps.post(f"{API}/proposals", json={
                "project_id": proj["id"], "message": "again", "price": 3000
            }).json()
            r2 = cs.post(f"{API}/proposals/{pp2['id']}/accept")
            assert r2.status_code == 400
            assert "déjà" in r2.json()["detail"].lower() or "accepté" in r2.json()["detail"].lower()
        finally:
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))

    def test_other_proposals_auto_rejected(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop1 = _make_project_and_proposal(cs, ps, price=4000)
        prop2 = ps.post(f"{API}/proposals", json={
            "project_id": proj["id"], "message": "b", "price": 5000
        }).json()
        try:
            r = cs.post(f"{API}/proposals/{prop1['id']}/accept")
            assert r.status_code == 200
            d = cs.get(f"{API}/projects/{proj['id']}").json()
            others = [p for p in d["proposals"] if p["id"] == prop2["id"]]
            assert others and others[0]["status"] == "rejected"
        finally:
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))

    def test_premium_pro_zero_commission(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop = _make_project_and_proposal(cs, ps, price=8000)
        future = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
        asyncio.get_event_loop().run_until_complete(_set_pro_premium("pro@batinet.fr", future))
        try:
            r = cs.post(f"{API}/proposals/{prop['id']}/accept")
            assert r.status_code == 200, r.text
            out = r.json()
            assert out["commission_rate"] == 0.0
            assert out["commission_amount"] == 0.0
            assert out["net_amount"] == 8000.0
            assert out["pro_was_premium"] is True
        finally:
            asyncio.get_event_loop().run_until_complete(_set_pro_premium("pro@batinet.fr", None))
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))


class TestReject:
    def test_reject_proposal(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop = _make_project_and_proposal(cs, ps, price=3000)
        try:
            r = cs.post(f"{API}/proposals/{prop['id']}/reject")
            assert r.status_code == 200
            assert r.json()["status"] == "rejected"
        finally:
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))

    def test_pro_cannot_reject(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop = _make_project_and_proposal(cs, ps, price=1000)
        try:
            r = ps.post(f"{API}/proposals/{prop['id']}/reject")
            assert r.status_code == 403
        finally:
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))


class TestCommissionsMine:
    def test_pro_can_list(self, client_session, pro_session):
        cs, _ = client_session
        ps, _ = pro_session
        proj, prop = _make_project_and_proposal(cs, ps, price=10000)
        try:
            cs.post(f"{API}/proposals/{prop['id']}/accept")
            r = ps.get(f"{API}/commissions/mine")
            assert r.status_code == 200
            data = r.json()
            assert "summary" in data and "items" in data
            assert data["summary"]["count"] >= 1
            assert data["summary"]["total_billed"] >= 10000
            assert data["summary"]["total_commission"] >= 200
            assert data["summary"]["total_net"] >= 9800
        finally:
            asyncio.get_event_loop().run_until_complete(_clear_commission_data(proj["id"]))

    def test_client_forbidden(self, client_session):
        cs, _ = client_session
        r = cs.get(f"{API}/commissions/mine")
        assert r.status_code == 403


# Regression: prior endpoints still ok
class TestRegression:
    def test_login_ok(self):
        s, _ = _login("client@batinet.fr", "Client@2026")
        r = s.get(f"{API}/auth/me")
        assert r.status_code == 200

    def test_packages(self):
        r = requests.get(f"{API}/billing/packages")
        assert r.status_code == 200
        assert "monthly" in r.json()
