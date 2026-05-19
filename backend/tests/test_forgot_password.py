"""Tests for forgot/reset password flow (Iteration 6).

Notes:
 - Resend sandbox restricts email delivery; the code is read directly from MongoDB.
 - At the end of the test session, the demo user passwords are restored to their
   original values (Client@2026 / Pro@2026 / Admin@2026) via the reset flow itself.
"""
import os
import time
from datetime import datetime, timezone, timedelta

import pytest
import requests
from pymongo import MongoClient

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL")
if not BASE_URL:
    # fallback to read from frontend .env
    with open("/app/frontend/.env") as f:
        for line in f:
            if line.startswith("REACT_APP_BACKEND_URL"):
                BASE_URL = line.split("=", 1)[1].strip().strip('"')
BASE_URL = BASE_URL.rstrip("/")
API = f"{BASE_URL}/api"

MONGO_URL = os.environ.get("MONGO_URL", "mongodb://localhost:27017")
DB_NAME = os.environ.get("DB_NAME", "batinet_db")

DEMO_USERS = {
    "client@batinet.fr": "Client@2026",
    "pro@batinet.fr": "Pro@2026",
    "admin@batinet.fr": "Admin@2026",
}

# Use the client account for most flow tests
TARGET_EMAIL = "client@batinet.fr"
ORIG_PASSWORD = "Client@2026"
NEW_PASSWORD = "NewPass@TEST123"


@pytest.fixture(scope="session")
def mongo():
    c = MongoClient(MONGO_URL)
    yield c[DB_NAME]
    c.close()


@pytest.fixture(scope="session", autouse=True)
def cleanup_codes(mongo):
    # Wipe any stale codes for the target email at the start
    mongo.password_reset_codes.delete_many({"email": {"$in": list(DEMO_USERS.keys())}})
    yield
    # After all tests, restore each demo user's password using the reset flow
    for email, pwd in DEMO_USERS.items():
        try:
            mongo.password_reset_codes.delete_many({"email": email})
            r = requests.post(f"{API}/auth/forgot-password", json={"email": email}, timeout=15)
            if r.status_code != 200:
                continue
            rec = mongo.password_reset_codes.find_one({"email": email, "used": False})
            if not rec:
                continue
            requests.post(
                f"{API}/auth/reset-password",
                json={"email": email, "code": rec["code"], "new_password": pwd},
                timeout=15,
            )
            # Verify
            login = requests.post(f"{API}/auth/login", json={"email": email, "password": pwd}, timeout=15)
            assert login.status_code == 200, f"Failed to restore password for {email}"
        except Exception as e:
            print(f"WARN: restore password for {email} failed: {e}")


# ---------- Forgot password endpoint ----------
class TestForgotPassword:
    def test_forgot_existing_email_creates_code(self, mongo):
        mongo.password_reset_codes.delete_many({"email": TARGET_EMAIL})
        r = requests.post(f"{API}/auth/forgot-password", json={"email": TARGET_EMAIL}, timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("ok") is True
        assert "email_sent" in data
        # Verify code persisted
        rec = mongo.password_reset_codes.find_one({"email": TARGET_EMAIL, "used": False})
        assert rec is not None, "No code persisted in DB"
        assert isinstance(rec.get("code"), str) and len(rec["code"]) == 6 and rec["code"].isdigit()
        assert rec.get("used") is False
        # expires ~15 min in future (allow 14-16 min window)
        expires = datetime.fromisoformat(rec["expires_at"])
        if expires.tzinfo is None:
            expires = expires.replace(tzinfo=timezone.utc)
        delta = expires - datetime.now(timezone.utc)
        assert timedelta(minutes=13) < delta < timedelta(minutes=16), f"Unexpected expiry: {delta}"

    def test_forgot_unknown_email_same_response_no_code(self, mongo):
        unknown = "no-such-user-xyz@batinet.fr"
        mongo.password_reset_codes.delete_many({"email": unknown})
        r = requests.post(f"{API}/auth/forgot-password", json={"email": unknown}, timeout=15)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data.get("ok") is True
        # No code stored
        rec = mongo.password_reset_codes.find_one({"email": unknown})
        assert rec is None

    def test_forgot_rate_limit_after_3_calls(self, mongo):
        rate_email = "pro@batinet.fr"
        mongo.password_reset_codes.delete_many({"email": rate_email})
        # 3 successful then 429
        for i in range(3):
            r = requests.post(f"{API}/auth/forgot-password", json={"email": rate_email}, timeout=15)
            assert r.status_code == 200, f"call {i} failed: {r.text}"
        r4 = requests.post(f"{API}/auth/forgot-password", json={"email": rate_email}, timeout=15)
        assert r4.status_code == 429, f"Expected 429, got {r4.status_code}: {r4.text}"
        detail = r4.json().get("detail", "")
        assert "Trop de demandes" in detail
        # Clean up for next tests
        mongo.password_reset_codes.delete_many({"email": rate_email})


# ---------- Reset password endpoint ----------
class TestResetPassword:
    def test_reset_invalid_code(self):
        r = requests.post(
            f"{API}/auth/reset-password",
            json={"email": TARGET_EMAIL, "code": "000000", "new_password": "Whatever@1"},
            timeout=15,
        )
        assert r.status_code == 400
        assert "invalide" in r.json().get("detail", "").lower() or "déjà" in r.json().get("detail", "").lower()

    def test_reset_expired_code(self, mongo):
        mongo.password_reset_codes.delete_many({"email": TARGET_EMAIL})
        # Generate a fresh code
        r = requests.post(f"{API}/auth/forgot-password", json={"email": TARGET_EMAIL}, timeout=15)
        assert r.status_code == 200
        rec = mongo.password_reset_codes.find_one({"email": TARGET_EMAIL, "used": False})
        assert rec
        # Force expiry into the past
        past = (datetime.now(timezone.utc) - timedelta(minutes=1)).isoformat()
        mongo.password_reset_codes.update_one({"_id": rec["_id"]}, {"$set": {"expires_at": past}})
        r2 = requests.post(
            f"{API}/auth/reset-password",
            json={"email": TARGET_EMAIL, "code": rec["code"], "new_password": "Whatever@1"},
            timeout=15,
        )
        assert r2.status_code == 400, r2.text
        assert "expiré" in r2.json().get("detail", "").lower() or "expire" in r2.json().get("detail", "").lower()
        mongo.password_reset_codes.delete_many({"email": TARGET_EMAIL})

    def test_full_reset_flow_and_login_with_new_password(self, mongo):
        """Happy path: reset code → reset → login with new pwd → old pwd fails."""
        mongo.password_reset_codes.delete_many({"email": TARGET_EMAIL})
        # Wait briefly to avoid rate limit collision from previous tests
        time.sleep(0.5)
        r = requests.post(f"{API}/auth/forgot-password", json={"email": TARGET_EMAIL}, timeout=15)
        assert r.status_code == 200, r.text
        rec = mongo.password_reset_codes.find_one({"email": TARGET_EMAIL, "used": False})
        assert rec, "Code not generated"
        code = rec["code"]

        # Reset
        r2 = requests.post(
            f"{API}/auth/reset-password",
            json={"email": TARGET_EMAIL, "code": code, "new_password": NEW_PASSWORD},
            timeout=15,
        )
        assert r2.status_code == 200, r2.text
        assert r2.json().get("ok") is True

        # Verify code is marked used in DB
        rec2 = mongo.password_reset_codes.find_one({"_id": rec["_id"]})
        assert rec2.get("used") is True
        assert rec2.get("used_at")

        # Login with new password succeeds
        login_new = requests.post(
            f"{API}/auth/login", json={"email": TARGET_EMAIL, "password": NEW_PASSWORD}, timeout=15
        )
        assert login_new.status_code == 200, login_new.text
        assert "token" in login_new.json()

        # Login with old password fails
        login_old = requests.post(
            f"{API}/auth/login", json={"email": TARGET_EMAIL, "password": ORIG_PASSWORD}, timeout=15
        )
        assert login_old.status_code == 401, login_old.text

    def test_reset_reuse_used_code_fails(self, mongo):
        """After the previous happy path used the code, retrying must 400."""
        # Find the used code from prior test
        used = mongo.password_reset_codes.find_one(
            {"email": TARGET_EMAIL, "used": True}, sort=[("used_at", -1)]
        )
        assert used, "No used code found from previous test"
        r = requests.post(
            f"{API}/auth/reset-password",
            json={"email": TARGET_EMAIL, "code": used["code"], "new_password": "Another@1"},
            timeout=15,
        )
        assert r.status_code == 400
        assert "invalide" in r.json().get("detail", "").lower() or "déjà" in r.json().get("detail", "").lower()


# ---------- Regression: existing endpoints unchanged ----------
class TestRegression:
    def test_login_admin_unchanged(self):
        r = requests.post(
            f"{API}/auth/login", json={"email": "admin@batinet.fr", "password": "Admin@2026"}, timeout=15
        )
        assert r.status_code == 200, r.text
        assert r.json().get("user", {}).get("role") == "admin"

    def test_login_pro_unchanged(self):
        r = requests.post(
            f"{API}/auth/login", json={"email": "pro@batinet.fr", "password": "Pro@2026"}, timeout=15
        )
        assert r.status_code == 200, r.text
