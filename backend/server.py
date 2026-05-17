from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

import os
import uuid
import logging
import bcrypt
import jwt
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends, Query
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict


# ---------- DB ----------
mongo_url = os.environ["MONGO_URL"]
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ["DB_NAME"]]

JWT_ALGORITHM = "HS256"
JWT_SECRET = os.environ["JWT_SECRET"]

# ---------- App ----------
app = FastAPI(title="BatiNet API")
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


@api.get("/auth/me")
async def me(user=Depends(get_current_user)):
    return user


# ---------- USERS ----------
@api.get("/users/{user_id}")
async def get_user(user_id: str):
    u = await db.users.find_one({"id": user_id}, {"_id": 0, "password_hash": 0})
    if not u:
        raise HTTPException(404, "Utilisateur introuvable")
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
    return u


@api.get("/professionals")
async def list_professionals(
    q: Optional[str] = None,
    profession: Optional[str] = None,
    location: Optional[str] = None,
    limit: int = 50,
):
    query: dict = {"role": "professional"}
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
    return await cursor.to_list(limit)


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
    await db.projects.create_index("owner_id")
    await db.proposals.create_index("project_id")
    await db.proposals.create_index("professional_id")
    await db.reviews.create_index("professional_id")
    await db.messages.create_index([("from_user_id", 1), ("to_user_id", 1)])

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
