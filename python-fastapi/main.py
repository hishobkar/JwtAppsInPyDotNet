"""
JWT demo with FastAPI.

Flow:
  1. POST /auth/login  -> checks username/password, signs a JWT with the secret key
  2. Client stores the token and sends it on every request:
         Authorization: Bearer <token>
  3. Protected endpoints verify the signature + expiry + issuer + audience.
     No session is stored on the server - the token itself carries the user info.

Run:  uvicorn main:app --reload --port 8000
Docs: http://localhost:8000/docs
"""
from datetime import datetime, timedelta, timezone

import jwt  # PyJWT
from fastapi import Depends, FastAPI, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel

# ---------------------------------------------------------------------------
# JWT settings - IDENTICAL to the .NET API (appsettings.json), so a token
# issued by one backend is accepted by the other.
# In a real app, load the secret from an environment variable / vault.
# ---------------------------------------------------------------------------
SECRET_KEY = "this-is-a-demo-secret-key-change-me-at-least-32-bytes!"
ALGORITHM = "HS256"
ISSUER = "jwt-demo"
AUDIENCE = "jwt-demo-client"
TOKEN_LIFETIME_MINUTES = 15

# Fake user store (never store plain passwords in real life - hash them!)
USERS = {
    "alice": {"password": "password123", "name": "Alice Admin", "role": "admin"},
    "bob": {"password": "password123", "name": "Bob User", "role": "user"},
}

app = FastAPI(title="FastAPI JWT Demo")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:4200"],  # Angular dev server
    allow_methods=["*"],
    allow_headers=["*"],
)

bearer_scheme = HTTPBearer(auto_error=False)


class LoginRequest(BaseModel):
    username: str
    password: str


# ---------------------------------------------------------------------------
# 1) Creating a token
# ---------------------------------------------------------------------------
def create_access_token(username: str) -> str:
    user = USERS[username]
    now = datetime.now(timezone.utc)
    payload = {
        "sub": username,            # subject = who the token is about
        "name": user["name"],
        "role": user["role"],
        "issued_by": "python-fastapi",
        "iss": ISSUER,              # who issued it
        "aud": AUDIENCE,            # who it is meant for
        "iat": now,                 # issued at
        "exp": now + timedelta(minutes=TOKEN_LIFETIME_MINUTES),  # expiry
    }
    # header {"alg":"HS256","typ":"JWT"} is added automatically
    return jwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)


# ---------------------------------------------------------------------------
# 2) Validating a token (a FastAPI dependency)
# ---------------------------------------------------------------------------
def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
) -> dict:
    if credentials is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Missing Authorization: Bearer <token> header")
    try:
        return jwt.decode(
            credentials.credentials,
            SECRET_KEY,
            algorithms=[ALGORITHM],   # never let the token choose the algorithm
            issuer=ISSUER,
            audience=AUDIENCE,
        )
    except jwt.ExpiredSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Token has expired")
    except jwt.InvalidSignatureError:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid signature - token was tampered with")
    except jwt.InvalidTokenError as e:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, f"Invalid token: {e}")


def require_admin(user: dict = Depends(get_current_user)) -> dict:
    if user.get("role") != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admin role required")
    return user


# ---------------------------------------------------------------------------
# Endpoints
# ---------------------------------------------------------------------------
@app.post("/auth/login")
def login(body: LoginRequest):
    user = USERS.get(body.username)
    if not user or user["password"] != body.password:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Invalid username or password")
    return {
        "access_token": create_access_token(body.username),
        "token_type": "Bearer",
        "expires_in": TOKEN_LIFETIME_MINUTES * 60,
    }


@app.get("/api/public")
def public():
    return {"backend": "python-fastapi", "message": "Anyone can see this - no token needed."}


@app.get("/api/profile")
def profile(user: dict = Depends(get_current_user)):
    return {
        "backend": "python-fastapi",
        "message": f"Hello {user['name']}! Your token is valid.",
        "claims": user,
    }


@app.get("/api/admin")
def admin(user: dict = Depends(require_admin)):
    return {"backend": "python-fastapi", "message": f"Welcome to the admin area, {user['name']}."}
