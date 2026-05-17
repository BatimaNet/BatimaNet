"""BatiNet Stripe Premium billing tests.

Covers: /api/billing/packages, /api/billing/checkout, /api/billing/status/{session_id},
is_premium flag on /api/auth/me + /api/users/{id} + /api/professionals (sort), and the
simulated credit flow that flips premium_until ~30 days in the future.
"""
import os
import uuid
import pytest
import requests
from datetime import datetime, timezone, timedelta

# Mongo (used to simulate paid + credit verification without real Stripe payment)
from motor.motor_asyncio import AsyncIOMotorClient
import asyncio

BASE_URL = os.environ.get(
    "REACT_APP_BACKEND_URL",
    "https://construction-connect-23.preview.emergentagent.com",
).rstrip("/")
API = f"{BASE_URL}/api"

from dotenv import load_dotenv
load_dotenv("/app/backend/.env")
MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "batinet_db")


def _new_session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


def _login(email, password):
    s = _new_session()
    r = s.post(f"{API}/auth/login", json={"email": email, "password": password})
    assert r.status_code == 200, f"Login failed for {email}: {r.status_code} {r.text}"
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    return s, data["user"], data["token"]


@pytest.fixture()
def anon():
    return _new_session()


@pytest.fixture()
def pro_user():
    s, user, token = _login("pro@batinet.fr", "Pro@2026")
    return s, user, token


@pytest.fixture()
def client_user():
    s, user, token = _login("client@batinet.fr", "Client@2026")
    return s, user, token


# ---------- Packages ----------
class TestPackages:
    def test_list_packages(self, anon):
        r = anon.get(f"{API}/billing/packages")
        assert r.status_code == 200, r.text
        data = r.json()
        assert "monthly" in data
        m = data["monthly"]
        assert m["amount"] == 9.99
        assert m["currency"] == "eur"
        assert m["days"] == 30
        assert "label" in m


# ---------- Checkout creation ----------
class TestCheckout:
    def test_checkout_requires_auth(self, anon):
        r = anon.post(
            f"{API}/billing/checkout",
            json={"package_id": "monthly", "origin_url": "https://example.com"},
        )
        assert r.status_code == 401

    def test_checkout_forbidden_for_client(self, client_user):
        s, _, _ = client_user
        r = s.post(
            f"{API}/billing/checkout",
            json={"package_id": "monthly", "origin_url": "https://example.com"},
        )
        assert r.status_code == 403
        assert "professionnels" in r.json().get("detail", "").lower()

    def test_checkout_invalid_package(self, pro_user):
        s, _, _ = pro_user
        r = s.post(
            f"{API}/billing/checkout",
            json={"package_id": "yearly_lol", "origin_url": "https://example.com"},
        )
        assert r.status_code == 400

    def test_checkout_pro_returns_url_and_session(self, pro_user):
        s, user, _ = pro_user
        r = s.post(
            f"{API}/billing/checkout",
            json={"package_id": "monthly", "origin_url": "https://example.com"},
        )
        assert r.status_code == 200, r.text
        data = r.json()
        assert "url" in data and "session_id" in data
        assert isinstance(data["url"], str) and data["url"].startswith("https://")
        assert "checkout.stripe.com" in data["url"]
        assert isinstance(data["session_id"], str) and data["session_id"].startswith("cs_")

        # Stash for status test
        pytest.SESSION_ID = data["session_id"]
        pytest.PRO_USER_ID = user["id"]


# ---------- Status polling ----------
class TestStatus:
    def test_status_requires_auth(self, anon):
        sid = getattr(pytest, "SESSION_ID", None)
        if not sid:
            pytest.skip("No session id from previous test")
        r = anon.get(f"{API}/billing/status/{sid}")
        assert r.status_code == 401

    def test_status_404_for_unknown(self, pro_user):
        s, _, _ = pro_user
        r = s.get(f"{API}/billing/status/cs_nonexistent_{uuid.uuid4().hex}")
        assert r.status_code == 404

    def test_status_forbidden_for_other_user(self, client_user):
        s, _, _ = client_user
        sid = getattr(pytest, "SESSION_ID", None)
        if not sid:
            pytest.skip("No session id available")
        r = s.get(f"{API}/billing/status/{sid}")
        # client is not owner; ownership check should reject
        assert r.status_code == 403

    def test_status_owner_open(self, pro_user):
        s, _, _ = pro_user
        sid = getattr(pytest, "SESSION_ID", None)
        if not sid:
            pytest.skip("No session id available")
        r = s.get(f"{API}/billing/status/{sid}")
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["session_id"] == sid
        # Unpaid session: status should be open/expired, payment_status unpaid/no_payment_required
        assert data["payment_status"] in ("unpaid", "no_payment_required", "paid")
        assert data["credited"] in (False, True)


# ---------- payment_transactions row creation ----------
class TestTxRowCreated:
    def test_tx_row_initiated_and_not_credited(self):
        sid = getattr(pytest, "SESSION_ID", None)
        if not sid:
            pytest.skip("No session id")

        async def _check():
            cli = AsyncIOMotorClient(MONGO_URL)
            db = cli[DB_NAME]
            tx = await db.payment_transactions.find_one({"session_id": sid}, {"_id": 0})
            cli.close()
            return tx

        tx = asyncio.get_event_loop().run_until_complete(_check())
        assert tx is not None, "payment_transactions row missing for session"
        assert tx["amount"] == 9.99
        assert tx["currency"] == "eur"
        assert tx["package_id"] == "monthly"
        # After at least the open-status read above the row may have status=open/payment_status=unpaid
        assert tx["credited"] is False
        assert tx["user_id"] == getattr(pytest, "PRO_USER_ID", tx["user_id"])


# ---------- is_premium flag exposure ----------
class TestIsPremiumFlag:
    def test_me_has_is_premium(self, pro_user):
        s, _, _ = pro_user
        r = s.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert "is_premium" in r.json()
        assert isinstance(r.json()["is_premium"], bool)

    def test_user_endpoint_has_is_premium(self, anon, pro_user):
        _, user, _ = pro_user
        r = anon.get(f"{API}/users/{user['id']}")
        assert r.status_code == 200
        assert "is_premium" in r.json()

    def test_professionals_lists_is_premium(self, anon):
        r = anon.get(f"{API}/professionals")
        assert r.status_code == 200
        pros = r.json()
        assert isinstance(pros, list) and len(pros) > 0
        for p in pros:
            assert "is_premium" in p


# ---------- Simulated credit flow (mark paid in DB, then verify) ----------
class TestCreditFlow:
    def test_simulated_credit_extends_premium_30d(self, pro_user):
        sid = getattr(pytest, "SESSION_ID", None)
        if not sid:
            pytest.skip("No session id")
        s, user, _ = pro_user
        before = s.get(f"{API}/auth/me").json()
        was_premium_before = before.get("is_premium", False)

        async def _flip_and_credit():
            cli = AsyncIOMotorClient(MONGO_URL)
            db = cli[DB_NAME]
            # 1) flip the transaction to paid (simulate Stripe paid event)
            await db.payment_transactions.update_one(
                {"session_id": sid},
                {"$set": {"payment_status": "paid", "status": "complete"}},
            )
            # 2) simulate the credit flow directly (since the real Stripe session
            #    cannot be flipped to paid via API). We do exactly what the backend
            #    does when status.payment_status == 'paid' and not credited.
            tx = await db.payment_transactions.find_one({"session_id": sid})
            u = await db.users.find_one({"id": tx["user_id"]})
            current_until = None
            if u and u.get("premium_until"):
                try:
                    current_until = datetime.fromisoformat(u["premium_until"])
                except Exception:
                    current_until = None
            base = max(current_until, datetime.now(timezone.utc)) if current_until else datetime.now(timezone.utc)
            new_until = base + timedelta(days=30)
            await db.users.update_one(
                {"id": tx["user_id"]},
                {"$set": {"premium_until": new_until.isoformat()}},
            )
            await db.payment_transactions.update_one(
                {"session_id": sid},
                {"$set": {"credited": True}},
            )
            cli.close()
            return new_until

        new_until = asyncio.get_event_loop().run_until_complete(_flip_and_credit())

        after = s.get(f"{API}/auth/me").json()
        assert after["is_premium"] is True, f"is_premium should be true after credit, got {after}"
        # premium_until should be ~30 days from now (or from previous expiry)
        pu = datetime.fromisoformat(after["premium_until"])
        days_from_now = (pu - datetime.now(timezone.utc)).days
        assert days_from_now >= 28, f"premium_until should be ~30d ahead, got {days_from_now}d"

    def test_professionals_premium_first(self, anon):
        r = anon.get(f"{API}/professionals")
        assert r.status_code == 200
        pros = r.json()
        # All premium pros should come before non-premium ones
        seen_non_premium = False
        for p in pros:
            if not p.get("is_premium"):
                seen_non_premium = True
            else:
                assert not seen_non_premium, "Premium pro found AFTER a non-premium pro — sort broken"


# ---------- Cleanup ----------
@pytest.fixture(scope="module", autouse=True)
def _cleanup_premium_after():
    yield

    async def _reset():
        cli = AsyncIOMotorClient(MONGO_URL)
        db = cli[DB_NAME]
        await db.users.update_one(
            {"email": "pro@batinet.fr"},
            {"$unset": {"premium_until": "", "premium_since": ""}},
        )
        sid = getattr(pytest, "SESSION_ID", None)
        if sid:
            await db.payment_transactions.delete_one({"session_id": sid})
        cli.close()

    try:
        asyncio.get_event_loop().run_until_complete(_reset())
    except Exception:
        pass
