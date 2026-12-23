# JWT demo: Python FastAPI + .NET 11 + Angular

```
Jwt/
├── python-fastapi/    FastAPI backend       → http://localhost:8000
├── dotnet-core-11/    ASP.NET Core (.NET 11) → http://localhost:5000
└── angular-client/    Angular 22 UI          → http://localhost:4200
```

Both backends use the **same secret, issuer and audience**. A token issued by one is
accepted by the other. That's the point of JWT: the token proves itself, and
the server stores no session.

## Run it (3 terminals)

**1. FastAPI** (Python 3.10+)
```powershell
cd python-fastapi
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
Swagger UI: http://localhost:8000/docs

**2. .NET 11** (.NET 11 SDK)
```powershell
cd dotnet-core-11
dotnet run
```

**3. Angular** (Node 20.19+ / 22+)
```powershell
cd angular-client
npm install
npm start
```
Open http://localhost:4200

Users: `alice` / `password123` (role **admin**) and `bob` / `password123` (role **user**).

## How JWT works

A JWT is three base64url parts joined by dots: `header.payload.signature`

| Part | Example | Purpose |
|---|---|---|
| Header | `{"alg":"HS256","typ":"JWT"}` | Signing algorithm |
| Payload | `{"sub":"alice","role":"admin","exp":1797849864,...}` | Claims about the user |
| Signature | `HMACSHA256(header + "." + payload, SECRET)` | Proves nobody changed it |

1. **Login**: client POSTs username and password to `/auth/login`.
2. **Sign**: the server checks them and builds the payload (`sub`, `role`, `iss`, `aud`, `exp`...). It then signs header and payload with its secret key.
3. **Store**: Angular saves the token (here in `localStorage`).
4. **Send**: `auth.interceptor.ts` adds `Authorization: Bearer <token>` to each request.
5. **Verify**: the server recomputes the signature with its secret. It rejects the token if the signature doesn't match, the token has expired (`exp`), or the issuer/audience is wrong. If the token passes, the claims *are* the logged-in user. No database or session lookup is needed.

### Things to try in the UI
- Log in on **FastAPI**, call **.NET**: 200 (shared secret)
- Log in as **bob**, call `/api/admin`: **403** (valid token, wrong role)
- Untick "Attach header": **401** missing token
- Click **Tamper**: the role changes to admin but the old signature stays. Result: **401 invalid signature**
- Wait 15 minutes: **401 token expired**

### Where it happens in the code
| | FastAPI (`main.py`) | .NET (`Program.cs`) |
|---|---|---|
| Create token | `create_access_token()` → `jwt.encode` | `/auth/login` → `JsonWebTokenHandler.CreateToken` |
| Validate token | `get_current_user()` → `jwt.decode` | `AddJwtBearer(...)` `TokenValidationParameters` |
| Protect route | `Depends(get_current_user)` | `.RequireAuthorization()` |
| Role check | `require_admin` | `.RequireAuthorization("AdminOnly")` |

### Before production
- Load the secret from env vars or a vault. Never commit it.
- Hash passwords (bcrypt/argon2).
- Use HTTPS. Keep access tokens short-lived and add refresh tokens.
- `localStorage` is readable by any script on the page (XSS risk). Many apps use HttpOnly cookies instead.
- For many services, consider RS256: a private key signs, and services verify with only the public key.
