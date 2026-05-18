"""Iteration 5 — Mandatory verification + Client Premium tests.

Covers:
- register defaults: pro -> unverified, client -> verified
- POST /api/verification/submit auto-approves for pros, 403 for clients
- GET /api/verification/me
- list_professionals filters verification_status='verified'
- create_proposal blocked if pro unverified
- mask_legal: SIRET/Kbis/legal_name masked unless self / admin / client_premium
- billing/packages includes client_monthly (4.99 EUR client)
- billing/checkout enforces target_role
- /auth/me exposes is_verified, is_premium, is_client_premium
- after manually flipping client_premium_until + crediting payment, masking unlocks
"""
import os
import uuid
import asyncio
import pytest
import requests
from datetime import datetime, timezone, timedelta
from dotenv import load_dotenv
from pathlib import Path

# Load backend env so MONGO_URL/DB_NAME are correct
load_dotenv(Path("/app/backend/.env"))
# Load frontend env for REACT_APP_BACKEND_URL
load_dotenv(Path("/app/frontend/.env"))

from motor.motor_asyncio import AsyncIOMotorClient  # noqa: E402

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "").rstrip("/")
assert BASE_URL, "REACT_APP_BACKEND_URL must be set"
API = f"{BASE_URL}/api"
MONGO_URL = os.environ["MONGO_URL"]
DB_NAME = os.environ["DB_NAME"]


def _new_session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(email, password):
    s = _new_session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"Login failed {email}: {r.status_code} {r.text}"
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    return s, data["user"], data["token"]


def _register(email, password, role, **extra):
    s = _new_session()
    body = {"email": email, "password": password, "name": f"TEST_{role}", "role": role, **extra}
    r = s.post(f"{API}/auth/register", json=body)
    assert r.status_code == 200, r.text
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    return s, data["user"], data["token"]


# ---------- Register defaults ----------
class TestRegisterVerificationDefaults:
    def test_new_pro_is_unverified(self):
        email = f"test_pro_{uuid.uuid4().hex[:8]}@batinet.fr"
        s, u, _ = _register(email, "Pass@1234", "professional", profession="Maçon", location="Lyon")
        assert u["verification_status"] == "unverified"
        assert u["is_verified"] is False
        # /auth/me also reflects this
        me = s.get(f"{API}/auth/me").json()
        assert me["is_verified"] is False
        assert me["verification_status"] == "unverified"
        assert "is_premium" in me and "is_client_premium" in me

    def test_new_client_is_verified(self):
        email = f"test_client_{uuid.uuid4().hex[:8]}@batinet.fr"
        s, u, _ = _register(email, "Pass@1234", "client")
        assert u["verification_status"] == "verified"
        assert u["is_verified"] is True


# ---------- Verification endpoints ----------
class TestVerificationFlow:
    def test_pro_submits_verification_auto_approves(self):
        email = f"test_pro_verif_{uuid.uuid4().hex[:8]}@batinet.fr"
        s, u, _ = _register(email, "Pass@1234", "professional", profession="Plombier", location="Nice")
        assert u["is_verified"] is False
        body = {
            "siret": "12345678900099",
            "kbis_number": "B 123 456 789",
            "legal_name": "TEST_SARL Verif",
            "kbis_doc_url": "https://example.com/kbis.pdf",
        }
        r = s.post(f"{API}/verification/submit", json=body)
        assert r.status_code == 200, r.text
        up = r.json()
        assert up["verification_status"] == "verified"
        assert up["is_verified"] is True
        assert up["siret"] == "12345678900099"
        # GET /verification/me
        info = s.get(f"{API}/verification/me").json()
        assert info["verification_status"] == "verified"
        assert info["siret"] == "12345678900099"
        assert info["kbis_number"] == "B 123 456 789"
        assert info["legal_name"] == "TEST_SARL Verif"
        assert info["kbis_doc_url"] == "https://example.com/kbis.pdf"

    def test_client_cannot_submit_verification(self):
        s, _, _ = _login("client@batinet.fr", "Client@2026")
        r = s.post(f"{API}/verification/submit", json={
            "siret": "123456789", "kbis_number": "B12345", "legal_name": "Xyz"
        })
        assert r.status_code == 403

    def test_unverified_pro_cannot_submit_proposal(self):
        # Create a project (as demo client)
        cs, _, _ = _login("client@batinet.fr", "Client@2026")
        proj = cs.post(f"{API}/projects", json={
            "title": "TEST_Project unverified pro",
            "description": "x",
            "category": "Rénovation",
            "location": "Paris",
        }).json()
        # Register a new pro -> unverified
        email = f"test_unv_{uuid.uuid4().hex[:8]}@batinet.fr"
        ps, _, _ = _register(email, "Pass@1234", "professional", profession="Maçon", location="Paris")
        r = ps.post(f"{API}/proposals", json={
            "project_id": proj["id"], "message": "Bonjour", "price": 5000
        })
        assert r.status_code == 403
        assert "vérifi" in r.json()["detail"].lower()

    def test_verified_pro_can_submit_proposal(self):
        cs, _, _ = _login("client@batinet.fr", "Client@2026")
        proj = cs.post(f"{API}/projects", json={
            "title": "TEST_Project verified pro",
            "description": "x",
            "category": "Rénovation",
            "location": "Paris",
        }).json()
        email = f"test_vpro_{uuid.uuid4().hex[:8]}@batinet.fr"
        ps, _, _ = _register(email, "Pass@1234", "professional", profession="Maçon", location="Paris")
        ps.post(f"{API}/verification/submit", json={
            "siret": "11122233300011", "kbis_number": "B99", "legal_name": "TEST_VPro"
        })
        r = ps.post(f"{API}/proposals", json={
            "project_id": proj["id"], "message": "ok", "price": 4200
        })
        assert r.status_code == 200, r.text


# ---------- list_professionals filter ----------
class TestListProfessionalsVerified:
    def test_listing_only_verified(self):
        anon = _new_session()
        # Register a new unverified pro -> should NOT appear
        email = f"test_hide_{uuid.uuid4().hex[:8]}@batinet.fr"
        _register(email, "Pass@1234", "professional", profession="Architecte", location="Paris")
        r = anon.get(f"{API}/professionals")
        assert r.status_code == 200
        pros = r.json()
        emails = [p.get("email") for p in pros]
        assert email not in emails
        # All listed are verified
        for p in pros:
            assert p.get("verification_status") == "verified"
            assert p.get("is_verified") is True
        # Demo pro is verified and present
        assert "pro@batinet.fr" in emails


# ---------- Masking ----------
class TestLegalMasking:
    def test_anon_sees_masked(self):
        anon = _new_session()
        s, pro, _ = _login("pro@batinet.fr", "Pro@2026")
        pro_id = pro["id"]
        u = anon.get(f"{API}/users/{pro_id}").json()
        assert u["is_verified"] is True
        assert u.get("siret") is None
        assert u.get("kbis_number") is None
        assert u.get("legal_name") is None

    def test_non_premium_client_sees_masked(self):
        cs, _, _ = _login("client@batinet.fr", "Client@2026")
        _, pro, _ = _login("pro@batinet.fr", "Pro@2026")
        u = cs.get(f"{API}/users/{pro['id']}").json()
        assert u.get("siret") is None
        assert u.get("legal_name") is None

    def test_pro_himself_sees_unmasked(self):
        ps, pro, _ = _login("pro@batinet.fr", "Pro@2026")
        u = ps.get(f"{API}/users/{pro['id']}").json()
        assert u.get("siret") == "82394765400023"
        assert u.get("kbis_number") == "B 823 947 654"
        assert u.get("legal_name") == "SARL Atelier Dupont"

    def test_admin_sees_unmasked(self):
        try:
            ad, _, _ = _login("admin@batinet.fr", "Admin@2026")
        except AssertionError:
            pytest.skip("Admin account not seeded")
        _, pro, _ = _login("pro@batinet.fr", "Pro@2026")
        u = ad.get(f"{API}/users/{pro['id']}").json()
        assert u.get("siret") == "82394765400023"


# ---------- Billing packages ----------
class TestBillingPackages:
    def test_packages_includes_client_monthly(self):
        anon = _new_session()
        r = anon.get(f"{API}/billing/packages")
        assert r.status_code == 200
        pkgs = r.json()
        assert "monthly" in pkgs and "client_monthly" in pkgs
        assert pkgs["monthly"]["amount"] == 9.99
        assert pkgs["monthly"]["target_role"] == "professional"
        assert pkgs["client_monthly"]["amount"] == 4.99
        assert pkgs["client_monthly"]["target_role"] == "client"
        assert pkgs["client_monthly"]["currency"] == "eur"

    def test_client_can_checkout_client_monthly(self):
        cs, _, _ = _login("client@batinet.fr", "Client@2026")
        r = cs.post(f"{API}/billing/checkout", json={
            "package_id": "client_monthly", "origin_url": BASE_URL
        })
        assert r.status_code == 200, r.text
        d = r.json()
        assert d["url"].startswith("https://")
        assert "session_id" in d

    def test_pro_cannot_checkout_client_monthly(self):
        ps, _, _ = _login("pro@batinet.fr", "Pro@2026")
        r = ps.post(f"{API}/billing/checkout", json={
            "package_id": "client_monthly", "origin_url": BASE_URL
        })
        assert r.status_code == 403

    def test_client_cannot_checkout_monthly_pro_package(self):
        cs, _, _ = _login("client@batinet.fr", "Client@2026")
        r = cs.post(f"{API}/billing/checkout", json={
            "package_id": "monthly", "origin_url": BASE_URL
        })
        assert r.status_code == 403

    def test_pro_can_checkout_monthly(self):
        ps, _, _ = _login("pro@batinet.fr", "Pro@2026")
        r = ps.post(f"{API}/billing/checkout", json={
            "package_id": "monthly", "origin_url": BASE_URL
        })
        assert r.status_code == 200


# ---------- Client Premium credit -> unmask ----------
@pytest.mark.asyncio
async def test_client_premium_unmasks_legal_then_reset():
    """End-to-end: flip client_premium_until in DB and verify masking unlocks; reset after."""
    db_client = AsyncIOMotorClient(MONGO_URL)
    db = db_client[DB_NAME]
    try:
        client_doc = await db.users.find_one({"email": "client@batinet.fr"})
        original_until = client_doc.get("client_premium_until")
        # Set premium 30d ahead
        future = (datetime.now(timezone.utc) + timedelta(days=30)).isoformat()
        await db.users.update_one(
            {"email": "client@batinet.fr"},
            {"$set": {"client_premium_until": future}}
        )

        # Now login again and re-fetch user
        cs, _, _ = _login("client@batinet.fr", "Client@2026")
        me = cs.get(f"{API}/auth/me").json()
        assert me["is_client_premium"] is True

        _, pro, _ = _login("pro@batinet.fr", "Pro@2026")
        u = cs.get(f"{API}/users/{pro['id']}").json()
        assert u.get("siret") == "82394765400023"
        assert u.get("kbis_number") == "B 823 947 654"
        assert u.get("legal_name") == "SARL Atelier Dupont"
    finally:
        # Reset
        if original_until is None:
            await db.users.update_one(
                {"email": "client@batinet.fr"},
                {"$unset": {"client_premium_until": ""}}
            )
        else:
            await db.users.update_one(
                {"email": "client@batinet.fr"},
                {"$set": {"client_premium_until": original_until}}
            )
        db_client.close()
