"""Tests for GET /api/users/{user_id}/stats — iteration 4 public stats."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get(
    "REACT_APP_BACKEND_URL",
    "https://construction-connect-23.preview.emergentagent.com",
).rstrip("/")
API = f"{BASE_URL}/api"


def _new_session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(email, password):
    s = _new_session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, r.text
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    return s, data["user"], data["token"]


def _register_pro(suffix=""):
    s = _new_session()
    email = f"test_stats_pro_{uuid.uuid4().hex[:8]}{suffix}@batinet.fr"
    r = s.post(f"{API}/auth/register", json={
        "email": email, "password": "Pass@1234", "name": "TEST_StatsPro",
        "role": "professional", "profession": "Architecte", "location": "Paris",
    })
    assert r.status_code == 200, r.text
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    # Iter5: pros must be verified before they can submit proposals
    vr = s.post(f"{API}/verification/submit", json={
        "siret": "12345678900099", "kbis_number": "B 000 000 001",
        "legal_name": "TEST_StatsPro SARL",
    })
    assert vr.status_code == 200, vr.text
    return s, vr.json()


def _register_client():
    s = _new_session()
    email = f"test_stats_client_{uuid.uuid4().hex[:8]}@batinet.fr"
    r = s.post(f"{API}/auth/register", json={
        "email": email, "password": "Pass@1234", "name": "TEST_StatsClient", "role": "client",
    })
    assert r.status_code == 200, r.text
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    return s, data["user"]


# ---------- Basic ----------
def test_stats_404_for_unknown_user():
    s = _new_session()
    r = s.get(f"{API}/users/nonexistent-zzz-id/stats")
    assert r.status_code == 404


def test_stats_400_if_not_professional():
    cs, client = _register_client()
    r = cs.get(f"{API}/users/{client['id']}/stats")
    assert r.status_code == 400


def test_stats_public_no_auth_required():
    # Use seeded pro
    s, pro, _ = _login("pro@batinet.fr", "Pro@2026")
    anon = _new_session()
    r = anon.get(f"{API}/users/{pro['id']}/stats")
    assert r.status_code == 200
    data = r.json()
    # Validate all expected keys
    expected_keys = {
        "user_id", "is_premium", "member_since", "total_quoted",
        "projects_delivered", "pending_proposals", "rejected_proposals",
        "acceptance_rate", "avg_response_hours", "total_revenue_gross",
        "total_revenue_net", "avg_rating", "review_count",
    }
    assert expected_keys.issubset(data.keys()), f"Missing keys: {expected_keys - data.keys()}"
    assert data["user_id"] == pro["id"]
    assert isinstance(data["total_quoted"], int)
    assert isinstance(data["projects_delivered"], int)
    assert isinstance(data["acceptance_rate"], (int, float))


# ---------- Fresh pro zero-stats ----------
def test_stats_fresh_pro_zeros():
    ps, pro = _register_pro()
    anon = _new_session()
    r = anon.get(f"{API}/users/{pro['id']}/stats")
    assert r.status_code == 200
    d = r.json()
    assert d["total_quoted"] == 0
    assert d["projects_delivered"] == 0
    assert d["pending_proposals"] == 0
    assert d["rejected_proposals"] == 0
    assert d["acceptance_rate"] == 0.0
    assert d["avg_response_hours"] is None
    assert d["total_revenue_gross"] == 0
    assert d["total_revenue_net"] == 0
    assert d["review_count"] == 0


# ---------- Acceptance rate math + revenue ----------
def test_stats_acceptance_rate_and_revenue():
    """Create fresh pro + client, submit 3 proposals, accept 1, verify math."""
    cs, client = _register_client()
    ps, pro = _register_pro()

    project_ids = []
    proposal_ids = []
    prices = [10000, 20000, 30000]

    for price in prices:
        proj = cs.post(f"{API}/projects", json={
            "title": f"TEST_Stats_Project_{uuid.uuid4().hex[:6]}",
            "description": "desc",
            "category": "Rénovation",
            "location": "Paris",
        }).json()
        assert "id" in proj, proj
        project_ids.append(proj["id"])
        prop = ps.post(f"{API}/proposals", json={
            "project_id": proj["id"], "message": "x",
            "price": price, "duration_days": 10,
        }).json()
        assert "id" in prop, prop
        proposal_ids.append(prop["id"])

    # Accept the first proposal (10000€)
    r = cs.post(f"{API}/proposals/{proposal_ids[0]}/accept")
    assert r.status_code == 200, r.text

    anon = _new_session()
    stats = anon.get(f"{API}/users/{pro['id']}/stats").json()
    assert stats["total_quoted"] == 3
    assert stats["projects_delivered"] == 1
    assert stats["pending_proposals"] == 2  # other two still pending (different projects)
    assert stats["acceptance_rate"] == round((1 / 3) * 100, 1)
    # net_amount = 10000 * 0.98 for non-premium standard rate = 9800
    assert stats["total_revenue_gross"] == 10000
    # accepted proposal has net_amount stored — should equal 9800 (2% commission)
    assert stats["total_revenue_net"] == 9800
    # avg_response_hours computed, should be a non-negative number
    assert stats["avg_response_hours"] is not None
    assert stats["avg_response_hours"] >= 0


# ---------- Multiple accepts on different projects ----------
def test_stats_multiple_accepts():
    cs, client = _register_client()
    ps, pro = _register_pro(suffix="_multi")
    proposals = []
    for price in [1000, 2000, 4000, 8000]:
        proj = cs.post(f"{API}/projects", json={
            "title": f"TEST_M_{uuid.uuid4().hex[:6]}", "description": "x",
            "category": "Rénovation", "location": "Paris"
        }).json()
        p = ps.post(f"{API}/proposals", json={
            "project_id": proj["id"], "message": "x", "price": price
        }).json()
        proposals.append(p["id"])
    # accept 2
    for pid in proposals[:2]:
        r = cs.post(f"{API}/proposals/{pid}/accept")
        assert r.status_code == 200

    stats = _new_session().get(f"{API}/users/{pro['id']}/stats").json()
    assert stats["projects_delivered"] == 2
    assert stats["total_quoted"] == 4
    assert stats["acceptance_rate"] == 50.0
    assert stats["total_revenue_gross"] == 3000  # 1000+2000
    # 2% commission each: 980 + 1960 = 2940
    assert stats["total_revenue_net"] == 2940
