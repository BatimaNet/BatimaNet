"""BatiNet API backend tests.

Covers: auth, users, professionals, projects, proposals, reviews, messages, stats.
NOTE: We use one requests.Session per user because the backend prefers
the access_token cookie over the Authorization Bearer header in get_current_user().
"""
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
    assert r.status_code == 200, f"Login failed for {email}: {r.status_code} {r.text}"
    data = r.json()
    s.headers.update({"Authorization": f"Bearer {data['token']}"})
    return s, data["user"], data["token"]


# ---------- Fixtures ----------
@pytest.fixture(scope="session")
def anon():
    return _new_session()


@pytest.fixture()
def client_user():
    s, user, token = _login("client@batinet.fr", "Client@2026")
    return s, user, token


@pytest.fixture()
def pro_user():
    s, user, token = _login("pro@batinet.fr", "Pro@2026")
    return s, user, token


# ---------- Health ----------
class TestHealth:
    def test_root(self, anon):
        r = anon.get(f"{API}/")
        assert r.status_code == 200
        assert "BatiNet" in r.json().get("message", "")

    def test_stats(self, anon):
        r = anon.get(f"{API}/stats")
        assert r.status_code == 200
        for k in ("professionals", "clients", "projects", "proposals"):
            assert isinstance(r.json()[k], int)


# ---------- Auth ----------
class TestAuth:
    def test_register_client(self):
        s = _new_session()
        email = f"test_client_{uuid.uuid4().hex[:8]}@batinet.fr"
        r = s.post(f"{API}/auth/register", json={
            "email": email, "password": "Pass@1234", "name": "Test Client", "role": "client"
        })
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["user"]["email"] == email.lower()
        assert data["user"]["role"] == "client"
        assert "password_hash" not in data["user"]
        assert "_id" not in data["user"]
        assert isinstance(data["token"], str) and len(data["token"]) > 10
        # httpOnly cookie set
        cookie_names = [c.name for c in r.cookies]
        assert "access_token" in cookie_names

    def test_register_professional(self):
        s = _new_session()
        email = f"test_pro_{uuid.uuid4().hex[:8]}@batinet.fr"
        r = s.post(f"{API}/auth/register", json={
            "email": email, "password": "Pass@1234", "name": "Test Pro",
            "role": "professional", "profession": "Maçon", "location": "Marseille"
        })
        assert r.status_code == 200, r.text
        u = r.json()["user"]
        assert u["role"] == "professional"
        assert u["profession"] == "Maçon"

    def test_register_duplicate(self):
        s = _new_session()
        r = s.post(f"{API}/auth/register", json={
            "email": "client@batinet.fr", "password": "Pass@1234",
            "name": "Duplicate", "role": "client"
        })
        assert r.status_code == 400, f"Expected 400, got {r.status_code}: {r.text}"

    def test_login_demo_client(self, client_user):
        _, user, _ = client_user
        assert user["email"] == "client@batinet.fr"
        assert user["role"] == "client"

    def test_login_demo_pro(self, pro_user):
        _, user, _ = pro_user
        assert user["role"] == "professional"

    def test_login_bad_password(self):
        s = _new_session()
        r = s.post(f"{API}/auth/login", json={
            "email": "client@batinet.fr", "password": "wrongpass"
        })
        assert r.status_code == 401

    def test_me_with_bearer(self):
        # Pure Bearer auth using a fresh session (no cookies)
        bearer_session = _new_session()
        login = requests.post(f"{API}/auth/login", json={
            "email": "client@batinet.fr", "password": "Client@2026"
        })
        token = login.json()["token"]
        bearer_session.headers.update({"Authorization": f"Bearer {token}"})
        r = bearer_session.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert r.json()["email"] == "client@batinet.fr"

    def test_me_without_token(self):
        s = _new_session()
        r = s.get(f"{API}/auth/me")
        assert r.status_code == 401


# ---------- Users / Professionals ----------
class TestUsersAndProfessionals:
    def test_get_user_with_rating(self, anon, pro_user):
        _, pro, _ = pro_user
        r = anon.get(f"{API}/users/{pro['id']}")
        assert r.status_code == 200
        u = r.json()
        assert "avg_rating" in u and "review_count" in u
        assert "password_hash" not in u

    def test_get_user_not_found(self, anon):
        r = anon.get(f"{API}/users/nonexistent-id-xyz")
        assert r.status_code == 404

    def test_update_me(self, pro_user):
        s, _, _ = pro_user
        new_bio = f"Bio updated {uuid.uuid4().hex[:6]}"
        r = s.put(f"{API}/users/me", json={"bio": new_bio, "specialties": ["Test1", "Test2"]})
        assert r.status_code == 200
        assert r.json()["bio"] == new_bio
        # verify persisted via /me
        r2 = s.get(f"{API}/auth/me")
        assert r2.json()["bio"] == new_bio
        assert r2.json()["specialties"] == ["Test1", "Test2"]

    def test_list_professionals(self, anon):
        r = anon.get(f"{API}/professionals")
        assert r.status_code == 200
        emails = [u.get("email") for u in r.json()]
        assert "pro@batinet.fr" in emails

    def test_list_professionals_filter(self, anon):
        r = anon.get(f"{API}/professionals", params={"profession": "Architecte"})
        assert r.status_code == 200
        for u in r.json():
            assert "architecte" in (u.get("profession") or "").lower()


# ---------- Projects ----------
class TestProjects:
    def test_create_project_as_client(self, client_user, anon):
        s, _, _ = client_user
        r = s.post(f"{API}/projects", json={
            "title": "TEST_Rénovation appartement",
            "description": "Rénovation complète",
            "category": "Rénovation",
            "location": "Lyon",
            "budget_min": 10000, "budget_max": 25000,
        })
        assert r.status_code == 200, r.text
        p = r.json()
        assert p["status"] == "open"
        assert p["category"] == "Rénovation"
        # GET to verify persistence
        detail = anon.get(f"{API}/projects/{p['id']}").json()
        assert detail["title"] == p["title"]
        assert "proposals" in detail

    def test_create_project_as_pro_forbidden(self, pro_user):
        s, _, _ = pro_user
        r = s.post(f"{API}/projects", json={
            "title": "X", "description": "Y", "category": "Z", "location": "Paris"
        })
        assert r.status_code == 403

    def test_filter_projects(self, client_user, anon):
        s, _, _ = client_user
        # ensure we have a Lyon project
        s.post(f"{API}/projects", json={
            "title": "TEST_Filter Lyon", "description": "x",
            "category": "Rénovation", "location": "Lyon"
        })
        r = anon.get(f"{API}/projects", params={"location": "Lyon"})
        assert r.status_code == 200
        assert all("lyon" in (p.get("location") or "").lower() for p in r.json())


# ---------- Proposals ----------
class TestProposals:
    def test_pro_submits_proposal(self, client_user, pro_user, anon):
        cs, _, _ = client_user
        ps, _, _ = pro_user
        proj = cs.post(f"{API}/projects", json={
            "title": "TEST_Project for proposal", "description": "desc",
            "category": "Construction neuve", "location": "Paris"
        }).json()
        assert "id" in proj, proj
        r = ps.post(f"{API}/proposals", json={
            "project_id": proj["id"], "message": "Je peux le faire",
            "price": 15000, "duration_days": 30
        })
        assert r.status_code == 200, r.text
        prop = r.json()
        assert prop["price"] == 15000
        assert prop["status"] == "pending"
        # verify attached
        detail = anon.get(f"{API}/projects/{proj['id']}").json()
        assert any(pp["id"] == prop["id"] for pp in detail["proposals"])

    def test_client_cannot_submit_proposal(self, client_user, pro_user):
        cs, _, _ = client_user
        ps, _, _ = pro_user
        # create a real project first so we get 403 (role check) not 404
        proj = cs.post(f"{API}/projects", json={
            "title": "TEST_Block client proposal", "description": "x",
            "category": "Rénovation", "location": "Paris"
        }).json()
        r = cs.post(f"{API}/proposals", json={
            "project_id": proj["id"], "message": "x", "price": 100
        })
        assert r.status_code == 403

    def test_my_proposals(self, pro_user):
        s, _, _ = pro_user
        r = s.get(f"{API}/proposals/mine")
        assert r.status_code == 200
        assert isinstance(r.json(), list)


# ---------- Reviews ----------
class TestReviews:
    def test_client_creates_review(self, client_user, pro_user, anon):
        cs, _, _ = client_user
        _, pro, _ = pro_user
        r = cs.post(f"{API}/reviews", json={
            "professional_id": pro["id"], "rating": 5, "comment": "TEST_Excellent travail"
        })
        assert r.status_code == 200, r.text
        rev = r.json()
        assert rev["rating"] == 5
        lst = anon.get(f"{API}/reviews/{pro['id']}").json()
        assert any(x["id"] == rev["id"] for x in lst)
        u = anon.get(f"{API}/users/{pro['id']}").json()
        assert u["review_count"] >= 1
        assert u["avg_rating"] is not None

    def test_pro_cannot_review(self, pro_user):
        s, pro, _ = pro_user
        r = s.post(f"{API}/reviews", json={
            "professional_id": pro["id"], "rating": 5, "comment": "x"
        })
        assert r.status_code == 403


# ---------- Messages ----------
class TestMessages:
    def test_send_and_list_messages(self, client_user, pro_user):
        cs, cu, _ = client_user
        ps, pu, _ = pro_user
        r1 = cs.post(f"{API}/messages", json={
            "to_user_id": pu["id"], "body": "TEST_Bonjour, intéressé par votre profil"
        })
        assert r1.status_code == 200
        r2 = ps.post(f"{API}/messages", json={
            "to_user_id": cu["id"], "body": "TEST_Bonjour, merci pour votre message"
        })
        assert r2.status_code == 200
        threads = cs.get(f"{API}/messages/threads").json()
        assert any(t["user"]["id"] == pu["id"] for t in threads)
        thread = cs.get(f"{API}/messages/{pu['id']}").json()
        assert len(thread) >= 2
