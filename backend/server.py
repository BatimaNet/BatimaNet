from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import secrets
import asyncio
import bcrypt
import jwt
import resend
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict
from emergentintegrations.payments.stripe.checkout import (
    StripeCheckout, CheckoutSessionRequest, CheckoutSessionResponse, CheckoutStatusResponse,
)


# ---------- DB ----------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ["JWT_SECRET"]

# Resend (transactional email)
resend.api_key = os.environ.get("RESEND_API_KEY", "")
SENDER_EMAIL = os.environ.get("SENDER_EMAIL", "onboarding@resend.dev")
DEMO_EMAIL_FALLBACK = not bool(resend.api_key)


async def send_email_async(to: str, subject: str, html: str) -> dict:
    """Send a transactional email via Resend. Returns {ok, id, error}."""
    if not resend.api_key:
        logging.warning("Resend not configured — email not sent to %s (subject=%s)", to, subject)
        return {"ok": False, "id": None, "error": "Resend API key missing"}
    params = {"from": SENDER_EMAIL, "to": [to], "subject": subject, "html": html}
    try:
        resp = await asyncio.to_thread(resend.Emails.send, params)
        return {"ok": True, "id": resp.get("id"), "error": None}
    except Exception as e:
        logging.error("Resend send failure to %s: %s", to, e)
        return {"ok": False, "id": None, "error": str(e)}

# ---------- App ----------
app = FastAPI(title="BâtimaNet API")
api = APIRouter(prefix="/api")


# ---------- Helpers ----------
def hash_password(p: str) -> str:
    return bcrypt.hashpw(p.encode(), bcrypt.gensalt()).decode()


def verify_password(p: str, h: str) -> bool:
    try:
        return bcrypt.checkpw(p.encode(), h.encode())
    except Exception:
        return False


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def create_access_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "exp": datetime.now(timezone.utc) + timedelta(days=7),
        "type": "access",
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def public_user(u: dict) -> dict:
    if not u:
        return u
    u = {k: v for k, v in u.items() if k != "_id" and k != "password_hash"}
    # Compute premium status (pro)
    pu = u.get("premium_until")
    is_premium = False
    if pu:
        try:
            is_premium = datetime.fromisoformat(pu) > datetime.now(timezone.utc)
        except Exception:
            is_premium = False
    u["is_premium"] = is_premium
    # Client premium status
    cpu = u.get("client_premium_until")
    is_client_premium = False
    if cpu:
        try:
            is_client_premium = datetime.fromisoformat(cpu) > datetime.now(timezone.utc)
        except Exception:
            is_client_premium = False
    u["is_client_premium"] = is_client_premium
    # Verification
    u["verification_status"] = u.get("verification_status") or ("verified" if u.get("role") == "admin" else "unverified")
    u["is_verified"] = u["verification_status"] == "verified"
    return u


def mask_legal(u: dict, requester: Optional[dict]) -> dict:
    """Hide SIRET/Kbis/legal_name + kbis_doc_url unless requester is the pro himself,
    an admin, or a Client Premium."""
    if not u or u.get("role") != "professional":
        return u
    can_see = False
    if requester:
        if requester.get("id") == u.get("id"):
            can_see = True
        elif requester.get("role") == "admin":
            can_see = True
        elif public_user(requester).get("is_client_premium"):
            can_see = True
    if not can_see:
        for k in ("siret", "kbis_number", "legal_name", "kbis_doc_url"):
            if k in u:
                u[k] = None
    return u


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        auth = request.headers.get("Authorization", "")
        if auth.startswith("Bearer "):
            token = auth[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Non authentifié")
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
        user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0})
        if not user:
            raise HTTPException(status_code=401, detail="Utilisateur introuvable")
        user.pop("password_hash", None)
        return user
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Session expirée")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Jeton invalide")


def set_auth_cookie(response: Response, token: str):
    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=True,
        samesite="none",
        max_age=7 * 24 * 3600,
        path="/",
    )


# ---------- Models ----------
Role = Literal["professional", "client", "admin"]


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6)
    name: str = Field(min_length=2)
    role: Role
    profession: Optional[str] = None  # ex: architecte, maçon, bureau d'études
    company: Optional[str] = None
    location: Optional[str] = None
    phone: Optional[str] = None
    bio: Optional[str] = None


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class ProfileUpdate(BaseModel):
    name: Optional[str] = None
    profession: Optional[str] = None
    company: Optional[str] = None
    location: Optional[str] = None
    phone: Optional[str] = None
    bio: Optional[str] = None
    specialties: Optional[List[str]] = None
    portfolio: Optional[List[dict]] = None  # [{title, description, image_url}]
    avatar_url: Optional[str] = None


class ProjectIn(BaseModel):
    title: str
    description: str
    category: str  # ex: Construction neuve, Rénovation, Bureau d'études
    location: str
    budget_min: Optional[float] = None
    budget_max: Optional[float] = None
    deadline: Optional[str] = None  # ISO date


class ProposalIn(BaseModel):
    project_id: str
    message: str
    price: float
    duration_days: Optional[int] = None


class ReviewIn(BaseModel):
    professional_id: str
    rating: int = Field(ge=1, le=5)
    comment: str


class MessageIn(BaseModel):
    to_user_id: str
    body: str


class ForgotPasswordIn(BaseModel):
    email: EmailStr


class ResetPasswordIn(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6)
    new_password: str = Field(min_length=6)


class VerificationIn(BaseModel):
    siret: str = Field(min_length=9)
    kbis_number: str = Field(min_length=3)
    legal_name: str = Field(min_length=2)
    kbis_doc_url: Optional[str] = None  # URL to the Kbis PDF (optional)


# ---------- AUTH ----------
@api.post("/auth/register")
async def register(payload: RegisterIn, response: Response):
    email = payload.email.lower().strip()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="Email déjà utilisé")
    user = {
        "id": str(uuid.uuid4()),
        "email": email,
        "password_hash": hash_password(payload.password),
        "name": payload.name,
        "role": payload.role,
        "profession": payload.profession,
        "company": payload.company,
        "location": payload.location,
        "phone": payload.phone,
        "bio": payload.bio,
        "specialties": [],
        "portfolio": [],
        "avatar_url": None,
        "verification_status": "unverified" if payload.role == "professional" else "verified",
        "created_at": now_iso(),
    }
    await db.users.insert_one(user)
    token = create_access_token(user["id"], user["email"])
    set_auth_cookie(response, token)
    return {"user": public_user(user), "token": token}


@api.post("/auth/login")
async def login(payload: LoginIn, response: Response):
    email = payload.email.lower().strip()
    user = await db.users.find_one({"email": email}, {"_id": 0})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Identifiants invalides")
    token = create_access_token(user["id"], user["email"])
    set_auth_cookie(response, token)
    return {"user": public_user(user), "token": token}

@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    return {"ok": True}


def _reset_email_html(code: str, name: str) -> str:
    return f"""
    <div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;padding:24px;background:#fff;color:#050505;">
      <div style="font-weight:900;font-size:28px;letter-spacing:-0.02em;">BÂTIMA<span style="color:#6B8E23;">NET</span></div>
      <h1 style="font-size:22px;margin-top:32px;">Réinitialisation de votre mot de passe</h1>
      <p style="font-size:15px;line-height:1.6;color:#333;">Bonjour {name},</p>
      <p style="font-size:15px;line-height:1.6;color:#333;">
        Vous avez demandé la réinitialisation de votre mot de passe BâtimaNet.
        Voici votre code à 6 chiffres (valable 15 minutes) :
      </p>
      <div style="margin:32px 0;padding:24px;border:2px solid #6B8E23;text-align:center;">
        <div style="font-size:36px;font-weight:900;letter-spacing:0.4em;color:#6B8E23;">{code}</div>
      </div>
      <p style="font-size:13px;color:#666;">Si vous n'êtes pas à l'origine de cette demande, ignorez cet email — votre mot de passe reste inchangé.</p>
      <hr style="border:0;border-top:1px solid #e5e5e5;margin:32px 0;">
      <p style="font-size:12px;color:#999;">BâtimaNet — Le réseau du bâtiment français</p>
    </div>
    """


@api.post("/auth/forgot-password")
async def forgot_password(payload: ForgotPasswordIn):
    email = payload.email.lower().strip()

    # Rate limit: max 3 codes per hour per email
    one_hour_ago = (datetime.now(timezone.utc) - timedelta(hours=1)).isoformat()
    recent = await db.password_reset_codes.count_documents({
        "email": email, "created_at": {"$gte": one_hour_ago},
    })
    if recent >= 3:
        raise HTTPException(429, "Trop de demandes. Réessayez dans une heure.")

    user = await db.users.find_one({"email": email}, {"_id": 0, "name": 1, "email": 1})

    # Always respond ok to avoid email enumeration
    if not user:
        return {"ok": True, "message": "Si cet email existe, un code a été envoyé."}

    code = f"{secrets.randbelow(1_000_000):06d}"
    expires_at = (datetime.now(timezone.utc) + timedelta(minutes=15)).isoformat()
    await db.password_reset_codes.insert_one({
        "id": str(uuid.uuid4()),
        "email": email,
        "code": code,
        "created_at": now_iso(),
        "expires_at": expires_at,
        "used": False,
    })

    # Send the email (best-effort — failures logged but don't crash)
    email_result = await send_email_async(
        to=email,
        subject="BâtimaNet — Code de réinitialisation",
        html=_reset_email_html(code, user.get("name", "")),
    )
    logging.info("Password reset code for %s: %s (email %s)", email, code, "sent" if email_result["ok"] else "FAILED")

    return {
        "ok": True,
        "message": "Si cet email existe, un code a été envoyé.",
        "email_sent": email_result["ok"],
    }


@api.post("/auth/reset-password")
async def reset_password(payload: ResetPasswordIn):
    email = payload.email.lower().strip()
    code = payload.code.strip()

    rec = await db.password_reset_codes.find_one({
        "email": email,
        "code": code,
        "used": False,
    })
    if not rec:
        raise HTTPException(400, "Code invalide ou déjà utilisé")

    expires_at = rec.get("expires_at")
    if isinstance(expires_at, str):
        try:
            expires_at = datetime.fromisoformat(expires_at)
        except Exception:
            expires_at = None
    if isinstance(expires_at, datetime) and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if not expires_at or expires_at < datetime.now(timezone.utc):
        raise HTTPException(400, "Code expiré")

    user = await db.users.find_one({"email": email})
    if not user:
        raise HTTPException(404, "Utilisateur introuvable")

    new_hash = hash_password(payload.new_password)
    await db.users.update_one({"email": email}, {"$set": {"password_hash": new_hash}})
    await db.password_reset_codes.update_one(
        {"_id": rec["_id"]},
        {"$set": {"used": True, "used_at": now_iso()}},
    )

    return {"ok": True, "message": "Mot de passe réinitialisé avec succès."}


@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return public_user(user)


# ---------- USERS ----------
@api.get("/users/{user_id}")
async def get_user(user_id: str, request: Request):
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not u:
        raise HTTPException(404, "Utilisateur introuvable")
    u = public_user(u)
    requester = None
    try:
        requester = await get_current_user(request)
    except HTTPException:
        pass
    u = mask_legal(u, requester)
    # Aggregate rating
    pipeline = [
        {"$match": {"professional_id": user_id}},
        {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ]
    agg = await db.reviews.aggregate(pipeline).to_list(1)
    u["avg_rating"] = round(agg[0]["avg"], 1) if agg else None
    u["review_count"] = agg[0]["count"] if agg else 0
    return u


@api.put("/users/me")
async def update_me(payload: ProfileUpdate, user=Depends(get_current_user)):
    upd = {k: v for k, v in payload.model_dump().items() if v is not None}
    if upd:
        await db.users.update_one({"id": user["id"]}, {"$set": upd})
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return public_user(u)


@api.post("/verification/submit")
async def submit_verification(payload: VerificationIn, user=Depends(get_current_user)):
    if user["role"] != "professional":
        raise HTTPException(403, "Réservé aux professionnels")
    # Auto-approval (mock) — in production, an admin would review
    upd = {
        "siret": payload.siret.strip(),
        "kbis_number": payload.kbis_number.strip(),
        "legal_name": payload.legal_name.strip(),
        "kbis_doc_url": payload.kbis_doc_url,
        "verification_status": "verified",
        "verification_submitted_at": now_iso(),
        "verified_at": now_iso(),
    }
    await db.users.update_one({"id": user["id"]}, {"$set": upd})
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})
    return public_user(u)


@api.get("/verification/me")
async def my_verification(user=Depends(get_current_user)):
    u = await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0}) or {}
    return {
        "verification_status": u.get("verification_status", "unverified"),
        "siret": u.get("siret"),
        "kbis_number": u.get("kbis_number"),
        "legal_name": u.get("legal_name"),
        "kbis_doc_url": u.get("kbis_doc_url"),
        "verified_at": u.get("verified_at"),
    }


@api.get("/users/{user_id}/stats")
async def get_user_stats(user_id: str, request: Request):
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not u:
        raise HTTPException(404, "Utilisateur introuvable")
    if u.get("role") != "professional":
        raise HTTPException(400, "Stats réservées aux professionnels")

    # Is the requester the pro themselves?
    is_self = False
    try:
        requester = await get_current_user(request)
        if requester and requester["id"] == user_id:
            is_self = True
    except HTTPException:
        pass

    pro_is_premium = public_user(u).get("is_premium", False)
    expose_financial = is_self or pro_is_premium

    # Proposals submitted by this pro
    proposals = await db.proposals.find({"professional_id": user_id}, {"_id": 0}).to_list(1000)
    total_quoted = len(proposals)
    accepted = [p for p in proposals if p.get("status") == "accepted"]
    rejected = [p for p in proposals if p.get("status") == "rejected"]
    pending = [p for p in proposals if p.get("status") == "pending"]
    projects_delivered = len(accepted)
    acceptance_rate = round((projects_delivered / total_quoted) * 100, 1) if total_quoted else 0.0

    # Avg response time: proposal.created_at - project.created_at, in hours
    deltas = []
    project_ids = list({p["project_id"] for p in proposals if p.get("project_id")})
    projects_map = {}
    if project_ids:
        projs = await db.projects.find({"id": {"$in": project_ids}}, {"_id": 0, "id": 1, "created_at": 1}).to_list(len(project_ids))
        projects_map = {pr["id"]: pr for pr in projs}
    for p in proposals:
        proj = projects_map.get(p.get("project_id"))
        if not proj:
            continue
        try:
            t_proj = datetime.fromisoformat(proj["created_at"])
            t_prop = datetime.fromisoformat(p["created_at"])
            delta_h = (t_prop - t_proj).total_seconds() / 3600.0
            if delta_h >= 0:
                deltas.append(delta_h)
        except Exception:
            pass
    avg_response_hours = round(sum(deltas) / len(deltas), 1) if deltas else None

    # Revenue from accepted proposals (net)
    total_revenue_net = round(sum(p.get("net_amount") or p.get("price", 0) for p in accepted), 2)
    total_revenue_gross = round(sum(p.get("price", 0) for p in accepted), 2)

    # Reviews
    pipeline = [
        {"$match": {"professional_id": user_id}},
        {"$group": {"_id": None, "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ]
    agg = await db.reviews.aggregate(pipeline).to_list(1)
    avg_rating = round(agg[0]["avg"], 1) if agg else None
    review_count = agg[0]["count"] if agg else 0

    # Member since
    member_since = u.get("created_at")

    return {
        "user_id": user_id,
        "is_premium": pro_is_premium,
        "member_since": member_since,
        "total_quoted": total_quoted,
        "projects_delivered": projects_delivered,
        "pending_proposals": len(pending),
        "rejected_proposals": len(rejected),
        "acceptance_rate": acceptance_rate,
        "avg_response_hours": avg_response_hours,
        "total_revenue_gross": total_revenue_gross if expose_financial else None,
        "total_revenue_net": total_revenue_net if expose_financial else None,
        "avg_rating": avg_rating,
        "review_count": review_count,
    }


@api.get("/professionals")
async def list_professionals(
    request: Request,
    q: Optional[str] = None,
    profession: Optional[str] = None,
    location: Optional[str] = None,
    limit: int = 50,
):
    query: dict = {"role": "professional", "verification_status": "verified"}
    if profession:
        query["profession"] = {"$regex": profession, "$options": "i"}
    if location:
        query["location"] = {"$regex": location, "$options": "i"}
    if q:
        query["$or"] = [
            {"name": {"$regex": q, "$options": "i"}},
            {"company": {"$regex": q, "$options": "i"}},
            {"bio": {"$regex": q, "$options": "i"}},
        ]
    cursor = db.users.find(query, {"_id": 0, "password_hash": 0}).limit(limit)
    pros = await cursor.to_list(limit)

    requester = None
    try:
        requester = await get_current_user(request)
    except HTTPException:
        pass

    pros = [mask_legal(public_user(p), requester) for p in pros]
    # Sort: premium first, then by name
    pros.sort(key=lambda x: (not x.get("is_premium", False), x.get("name", "")))
    return pros


# ---------- PROJECTS (appels d'offres) ----------
@api.post("/projects")
async def create_project(payload: ProjectIn, user=Depends(get_current_user)):
    if user["role"] not in ("client", "admin"):
        raise HTTPException(403, "Seuls les clients peuvent publier un projet")
    p = {
        "id": str(uuid.uuid4()),
        "owner_id": user["id"],
        "owner_name": user.get("name"),
        "status": "open",
        "created_at": now_iso(),
        **payload.model_dump(),
    }
    await db.projects.insert_one(p)
    p.pop("_id", None)
    return p


@api.get("/projects")
async def list_projects(
    q: Optional[str] = None,
    category: Optional[str] = None,
    location: Optional[str] = None,
    mine: Optional[bool] = False,
    request: Request = None,
):
    query: dict = {}
    if category:
        query["category"] = {"$regex": category, "$options": "i"}
    if location:
        query["location"] = {"$regex": location, "$options": "i"}
    if q:
        query["$or"] = [
            {"title": {"$regex": q, "$options": "i"}},
            {"description": {"$regex": q, "$options": "i"}},
        ]
    if mine:
        try:
            user = await get_current_user(request)
            query["owner_id"] = user["id"]
        except HTTPException:
            return []
    cursor = db.projects.find(query, {"_id": 0}).sort("created_at", -1).limit(100)
    return await cursor.to_list(100)


@api.get("/projects/{pid}")
async def get_project(pid: str):
    p = await db.projects.find_one({"id": pid}, {"_id": 0})
    if not p:
        raise HTTPException(404, "Projet introuvable")
    # attach proposals
    props = await db.proposals.find({"project_id": pid}, {"_id": 0}).to_list(100)
    p["proposals"] = props
    return p


@api.delete("/projects/{pid}")
async def delete_project(pid: str, user=Depends(get_current_user)):
    p = await db.projects.find_one({"id": pid})
    if not p:
        raise HTTPException(404, "Projet introuvable")
    if p["owner_id"] != user["id"] and user["role"] != "admin":
        raise HTTPException(403, "Action interdite")
    await db.projects.delete_one({"id": pid})
    await db.proposals.delete_many({"project_id": pid})
    return {"ok": True}


# ---------- PROPOSALS (devis) ----------
@api.post("/proposals")
async def create_proposal(payload: ProposalIn, user=Depends(get_current_user)):
    if user["role"] != "professional":
        raise HTTPException(403, "Seuls les professionnels peuvent soumettre un devis")
    if user.get("verification_status") != "verified":
        raise HTTPException(403, "Votre identité doit être vérifiée pour soumettre un devis")
    project = await db.projects.find_one({"id": payload.project_id})
    if not project:
        raise HTTPException(404, "Projet introuvable")
    prop = {
        "id": str(uuid.uuid4()),
        "professional_id": user["id"],
        "professional_name": user.get("name"),
        "professional_company": user.get("company"),
        "created_at": now_iso(),
        "status": "pending",
        **payload.model_dump(),
    }
    await db.proposals.insert_one(prop)
    prop.pop("_id", None)
    return prop


@api.get("/proposals/mine")
async def my_proposals(user=Depends(get_current_user)):
    cursor = db.proposals.find({"professional_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(200)


# ---------- COMMISSION ----------
COMMISSION_RATE_STANDARD = 0.02  # 2% for non-premium pros
COMMISSION_RATE_PREMIUM = 0.0


def commission_for(price: float, is_premium: bool) -> dict:
    rate = COMMISSION_RATE_PREMIUM if is_premium else COMMISSION_RATE_STANDARD
    commission = round(price * rate, 2)
    net = round(price - commission, 2)
    return {"commission_rate": rate, "commission_amount": commission, "net_amount": net}


async def _is_pro_premium(user_id: str) -> bool:
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "premium_until": 1})
    if not u or not u.get("premium_until"):
        return False
    try:
        return datetime.fromisoformat(u["premium_until"]) > datetime.now(timezone.utc)
    except Exception:
        return False


@api.post("/proposals/{pid}/accept")
async def accept_proposal(pid: str, user=Depends(get_current_user)):
    prop = await db.proposals.find_one({"id": pid}, {"_id": 0})
    if not prop:
        raise HTTPException(404, "Devis introuvable")
    project = await db.projects.find_one({"id": prop["project_id"]})
    if not project:
        raise HTTPException(404, "Projet introuvable")
    if project["owner_id"] != user["id"] and user["role"] != "admin":
        raise HTTPException(403, "Seul le client peut accepter un devis")
    if project.get("status") == "awarded":
        raise HTTPException(400, "Ce projet a déjà un devis accepté")

    is_premium = await _is_pro_premium(prop["professional_id"])
    breakdown = commission_for(prop["price"], is_premium)

    await db.proposals.update_one(
        {"id": pid},
        {"$set": {"status": "accepted", "accepted_at": now_iso(), **breakdown, "pro_was_premium": is_premium}},
    )
    # reject all other proposals on this project
    await db.proposals.update_many(
        {"project_id": prop["project_id"], "id": {"$ne": pid}, "status": "pending"},
        {"$set": {"status": "rejected", "rejected_at": now_iso()}},
    )
    await db.projects.update_one(
        {"id": prop["project_id"]},
        {"$set": {"status": "awarded", "accepted_proposal_id": pid, "accepted_at": now_iso()}},
    )

    # Record commission entry
    await db.commissions.insert_one({
        "id": str(uuid.uuid4()),
        "proposal_id": pid,
        "project_id": prop["project_id"],
        "professional_id": prop["professional_id"],
        "client_id": user["id"],
        "price": prop["price"],
        "pro_was_premium": is_premium,
        "created_at": now_iso(),
        "status": "pending_payment",
        **breakdown,
    })

    out = await db.proposals.find_one({"id": pid}, {"_id": 0})
    return out


@api.post("/proposals/{pid}/reject")
async def reject_proposal(pid: str, user=Depends(get_current_user)):
    prop = await db.proposals.find_one({"id": pid})
    if not prop:
        raise HTTPException(404, "Devis introuvable")
    project = await db.projects.find_one({"id": prop["project_id"]})
    if not project or (project["owner_id"] != user["id"] and user["role"] != "admin"):
        raise HTTPException(403, "Action interdite")
    if prop.get("status") == "accepted":
        raise HTTPException(400, "Impossible de refuser un devis déjà accepté")
    await db.proposals.update_one(
        {"id": pid},
        {"$set": {"status": "rejected", "rejected_at": now_iso()}},
    )
    out = await db.proposals.find_one({"id": pid}, {"_id": 0})
    return out


@api.get("/commissions/mine")
async def my_commissions(user=Depends(get_current_user)):
    """Pro: list commissions on his accepted devis."""
    if user["role"] != "professional":
        raise HTTPException(403, "Réservé aux professionnels")
    cursor = db.commissions.find({"professional_id": user["id"]}, {"_id": 0}).sort("created_at", -1)
    items = await cursor.to_list(500)
    summary = {
        "total_billed": round(sum(i["price"] for i in items), 2),
        "total_commission": round(sum(i["commission_amount"] for i in items), 2),
        "total_net": round(sum(i["net_amount"] for i in items), 2),
        "saved_by_premium": round(sum(i["price"] * COMMISSION_RATE_STANDARD for i in items if i["pro_was_premium"]), 2),
        "count": len(items),
    }
    return {"summary": summary, "items": items}


# ---------- REVIEWS ----------
@api.post("/reviews")
async def create_review(payload: ReviewIn, user=Depends(get_current_user)):
    if user["role"] != "client":
        raise HTTPException(403, "Seuls les clients peuvent laisser un avis")
    pro = await db.users.find_one({"id": payload.professional_id, "role": "professional"})
    if not pro:
        raise HTTPException(404, "Professionnel introuvable")
    r = {
        "id": str(uuid.uuid4()),
        "author_id": user["id"],
        "author_name": user.get("name"),
        "created_at": now_iso(),
        **payload.model_dump(),
    }
    await db.reviews.insert_one(r)
    r.pop("_id", None)
    return r


@api.get("/reviews/{professional_id}")
async def get_reviews(professional_id: str):
    cursor = db.reviews.find({"professional_id": professional_id}, {"_id": 0}).sort("created_at", -1)
    return await cursor.to_list(200)


# ---------- MESSAGES ----------
@api.post("/messages")
async def send_message(payload: MessageIn, user=Depends(get_current_user)):
    other = await db.users.find_one({"id": payload.to_user_id})
    if not other:
        raise HTTPException(404, "Destinataire introuvable")
    m = {
        "id": str(uuid.uuid4()),
        "from_user_id": user["id"],
        "to_user_id": payload.to_user_id,
        "body": payload.body,
        "created_at": now_iso(),
        "read": False,
    }
    await db.messages.insert_one(m)
    m.pop("_id", None)
    return m


@api.get("/messages/threads")
async def list_threads(user=Depends(get_current_user)):
    uid = user["id"]
    cursor = db.messages.find(
        {"$or": [{"from_user_id": uid}, {"to_user_id": uid}]},
        {"_id": 0},
    ).sort("created_at", -1)
    msgs = await cursor.to_list(500)
    threads: dict = {}
    for m in msgs:
        other = m["to_user_id"] if m["from_user_id"] == uid else m["from_user_id"]
        if other not in threads:
            threads[other] = m
    # enrich with user info
    user_ids = list(threads.keys())
    users = await db.users.find(
        {"id": {"$in": user_ids}}, {"_id": 0, "password_hash": 0}
    ).to_list(len(user_ids))
    umap = {u["id"]: u for u in users}
    out = []
    for uid_other, last in threads.items():
        u = umap.get(uid_other, {"id": uid_other, "name": "Inconnu"})
        out.append({"user": u, "last_message": last})
    return out


@api.get("/messages/{other_id}")
async def thread_with(other_id: str, user=Depends(get_current_user)):
    uid = user["id"]
    cursor = db.messages.find(
        {
            "$or": [
                {"from_user_id": uid, "to_user_id": other_id},
                {"from_user_id": other_id, "to_user_id": uid},
            ]
        },
        {"_id": 0},
    ).sort("created_at", 1)
    return await cursor.to_list(500)


# ---------- BILLING (Stripe) ----------
PREMIUM_PACKAGES = {
    "monthly": {"amount": 9.99, "currency": "eur", "days": 30, "label": "Premium Pro mensuel", "target_role": "professional"},
    "client_monthly": {"amount": 4.99, "currency": "eur", "days": 30, "label": "Premium Client mensuel", "target_role": "client"},
}


class CheckoutCreateIn(BaseModel):
    package_id: str = "monthly"
    origin_url: str  # frontend window.location.origin


def _get_stripe(request: Request) -> StripeCheckout:
    host_url = str(request.base_url).rstrip("/")
    webhook_url = f"{host_url}/api/webhook/stripe"
    return StripeCheckout(api_key=os.environ["STRIPE_API_KEY"], webhook_url=webhook_url)


@api.post("/billing/checkout")
async def create_billing_checkout(payload: CheckoutCreateIn, request: Request, user=Depends(get_current_user)):
    pkg = PREMIUM_PACKAGES.get(payload.package_id)
    if not pkg:
        raise HTTPException(400, "Forfait invalide")
    role_labels = {"professional": "professionnels", "client": "clients"}
    target_label = role_labels.get(pkg["target_role"], pkg["target_role"])
    if pkg["target_role"] != user["role"] and user["role"] != "admin":
        raise HTTPException(403, f"Ce forfait est réservé aux {target_label}")

    origin = payload.origin_url.rstrip("/")
    success_url = f"{origin}/premium/succes?session_id={{CHECKOUT_SESSION_ID}}"
    cancel_url = f"{origin}/premium/annule"

    stripe = _get_stripe(request)
    req = CheckoutSessionRequest(
        amount=float(pkg["amount"]),
        currency=pkg["currency"],
        success_url=success_url,
        cancel_url=cancel_url,
        metadata={"user_id": user["id"], "package_id": payload.package_id, "purpose": "premium_subscription"},
    )
    session: CheckoutSessionResponse = await stripe.create_checkout_session(req)

    await db.payment_transactions.insert_one({
        "id": str(uuid.uuid4()),
        "session_id": session.session_id,
        "user_id": user["id"],
        "user_email": user["email"],
        "amount": pkg["amount"],
        "currency": pkg["currency"],
        "package_id": payload.package_id,
        "payment_status": "initiated",
        "status": "open",
        "credited": False,
        "created_at": now_iso(),
    })

    return {"url": session.url, "session_id": session.session_id}


async def _credit_premium(tx: dict) -> bool:
    """Credit Premium subscription based on transaction's package target_role.
    Returns True if credited, False if already credited."""
    if tx.get("credited"):
        return False
    pkg = PREMIUM_PACKAGES.get(tx["package_id"], PREMIUM_PACKAGES["monthly"])
    field = "client_premium_until" if pkg.get("target_role") == "client" else "premium_until"
    since_field = "client_premium_since" if pkg.get("target_role") == "client" else "premium_since"
    u = await db.users.find_one({"id": tx["user_id"]})
    current_until = None
    if u and u.get(field):
        try:
            current_until = datetime.fromisoformat(u[field])
        except Exception:
            current_until = None
    base = max(current_until, datetime.now(timezone.utc)) if current_until else datetime.now(timezone.utc)
    new_until = base + timedelta(days=pkg["days"])
    await db.users.update_one(
        {"id": tx["user_id"]},
        {"$set": {field: new_until.isoformat(), since_field: u.get(since_field) or now_iso()}},
    )
    await db.payment_transactions.update_one(
        {"session_id": tx["session_id"]},
        {"$set": {"credited": True, "credited_at": now_iso(), "payment_status": "paid"}},
    )
    return True


@api.get("/billing/status/{session_id}")
async def billing_status(session_id: str, request: Request, user=Depends(get_current_user)):
    tx = await db.payment_transactions.find_one({"session_id": session_id}, {"_id": 0})
    if not tx:
        raise HTTPException(404, "Transaction introuvable")
    if tx["user_id"] != user["id"] and user["role"] != "admin":
        raise HTTPException(403, "Action interdite")

    stripe = _get_stripe(request)
    try:
        status: CheckoutStatusResponse = await stripe.get_checkout_status(session_id)
    except Exception as e:
        return {
            "session_id": session_id,
            "status": "unknown",
            "payment_status": tx.get("payment_status", "unknown"),
            "amount_total": int(round(tx.get("amount", 0) * 100)),
            "currency": tx.get("currency", "eur"),
            "credited": tx.get("credited", False),
            "error": str(e),
        }

    update = {"payment_status": status.payment_status, "status": status.status}
    credited_now = False
    if status.payment_status == "paid" and not tx.get("credited"):
        credited_now = await _credit_premium(tx)
    await db.payment_transactions.update_one({"session_id": session_id}, {"$set": update})

    return {
        "session_id": session_id,
        "status": status.status,
        "payment_status": status.payment_status,
        "amount_total": status.amount_total,
        "currency": status.currency,
        "credited": credited_now or tx.get("credited", False),
    }


@api.get("/billing/packages")
async def list_packages():
    return PREMIUM_PACKAGES


@api.post("/webhook/stripe")
async def stripe_webhook(request: Request):
    body = await request.body()
    signature = request.headers.get("Stripe-Signature", "")
    stripe = _get_stripe(request)
    try:
        event = await stripe.handle_webhook(body, signature)
    except Exception as e:
        raise HTTPException(400, f"Webhook invalide: {e}")
    # Credit user on paid event if not already
    if event.payment_status == "paid" and event.session_id:
        tx = await db.payment_transactions.find_one({"session_id": event.session_id})
        if tx and not tx.get("credited"):
            await _credit_premium(tx)
    return {"ok": True}


# ---------- STATS ----------
@api.get("/stats")
async def stats():
    return {
        "professionals": await db.users.count_documents({"role": "professional"}),
        "clients": await db.users.count_documents({"role": "client"}),
        "projects": await db.projects.count_documents({}),
        "proposals": await db.proposals.count_documents({}),
    }


@api.get("/")
async def root():
    return {"message": "BatiNet API", "version": "1.0"}


# ---------- Startup ----------
@app.on_event("startup")
async def startup():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("role")
    await db.password_reset_codes.create_index("expires_at", expireAfterSeconds=0)
    await db.password_reset_codes.create_index("email")
    await db.projects.create_index("owner_id")
    await db.proposals.create_index("project_id")
    await db.proposals.create_index("professional_id")
    await db.reviews.create_index("professional_id")
    await db.messages.create_index([("from_user_id", 1), ("to_user_id", 1)])
    await db.commissions.create_index("professional_id")
    await db.proposals.create_index("status")

    # seed admin + demo users
    admin_email = os.environ.get("ADMIN_EMAIL")
    admin_password = os.environ.get("ADMIN_PASSWORD")
    if admin_email:
        existing = await db.users.find_one({"email": admin_email})
        if not existing:
            await db.users.insert_one({
                "id": str(uuid.uuid4()),
                "email": admin_email,
                "password_hash": hash_password(admin_password),
                "name": "Admin BatiNet",
                "role": "admin",
                "created_at": now_iso(),
                "specialties": [], "portfolio": [],
            })

    # Migration: mark legacy seeded pro as verified if it has no verification_status
    await db.users.update_one(
        {"email": "pro@batinet.fr", "verification_status": {"$exists": False}},
        {"$set": {
            "verification_status": "verified",
            "siret": "82394765400023",
            "kbis_number": "B 823 947 654",
            "legal_name": "SARL Atelier Dupont",
            "verified_at": now_iso(),
        }},
    )
    # Existing pros without status -> mark as unverified
    await db.users.update_many(
        {"role": "professional", "verification_status": {"$exists": False}},
        {"$set": {"verification_status": "unverified"}},
    )

    # demo pro
    if not await db.users.find_one({"email": "pro@batinet.fr"}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": "pro@batinet.fr",
            "password_hash": hash_password("Pro@2026"),
            "name": "Jean Dupont",
            "role": "professional",
            "profession": "Architecte",
            "company": "Atelier Dupont",
            "location": "Paris",
            "bio": "Architecte spécialisé en rénovation contemporaine depuis 15 ans.",
            "specialties": ["Rénovation", "Construction neuve", "Design d'intérieur"],
            "portfolio": [],
            "avatar_url": None,
            "verification_status": "verified",
            "siret": "82394765400023",
            "kbis_number": "B 823 947 654",
            "legal_name": "SARL Atelier Dupont",
            "verified_at": now_iso(),
            "created_at": now_iso(),
        })
    if not await db.users.find_one({"email": "client@batinet.fr"}):
        await db.users.insert_one({
            "id": str(uuid.uuid4()),
            "email": "client@batinet.fr",
            "password_hash": hash_password("Client@2026"),
            "name": "Marie Lefèvre",
            "role": "client",
            "location": "Lyon",
            "bio": "Propriétaire à la recherche d'artisans qualifiés.",
            "specialties": [], "portfolio": [],
            "created_at": now_iso(),
        })


@app.on_event("shutdown")
async def shutdown():
    client.close()


# Register router & middleware
app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)

logging.basicConfig(level=logging.INFO, format="%(asctime)s - %(name)s - %(levelname)s - %(message)s")
