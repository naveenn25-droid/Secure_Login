# Production-Grade Hardened Authentication Web Application

An enterprise-grade, OWASP ASVS aligned Secure Authentication Web Application engineered to withstand real-world cyber threats including SQL injection, Cross-Site Scripting (XSS), Cross-Site Request Forgery (CSRF), credential stuffing, brute force, Lockout DoS attacks, token replay, and account enumeration.

---

## Technical Stack

- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS (Glassmorphism design system)
- **Backend**: Node.js, Express, TypeScript, Zod Schema Validation
- **Database & ORM**: PostgreSQL, Prisma ORM (Strict Parameterized Queries)
- **Password Hashing**: Argon2id (OWASP Parameter Tuned) + Server-side `PEPPER`
- **Security Middleware**: Helmet (Strict Content Security Policy & HSTS), CORS (Allowlist), Double-Submit CSRF Cookie Protection, Express-Rate-Limit, Pino Redacted Logging
- **Sessions & Tokens**: In-Memory Short-Lived JWT Access Tokens (15m) + Rotatable HttpOnly, Secure, `SameSite=Strict` Refresh Tokens (7d) with Family Reuse Revocation
- **MFA**: TOTP (Time-based One-Time Password) with AES-256-GCM Encrypted Secret Storage + 8 Single-Use Hashed Recovery Codes

---

## Quickstart Setup Guide

### 1. Requirements
- Node.js v18+ & npm v9+
- Docker & Docker Compose (or local PostgreSQL 15+)

### 2. Environment Setup
Copy `.env.example` to `.env` in both root and `server/`:
```bash
cp .env.example .env
cp .env.example server/.env
```

### 3. Launch Local PostgreSQL Database
```bash
docker-compose up -d
```

### 4. Install Dependencies & Generate Prisma Client
```bash
# Install dependencies across monorepo
npm install

# Run database migrations
npm run db:migrate
```

### 5. Run Development Servers
```bash
# Starts Express backend (Port 5000) and Vite frontend (Port 5173) concurrently
npm run dev
```

### 6. Run Automated Security Test Suite
```bash
npm run test
```

---

## Deep Security Architecture & Technical Justification

### 1. Argon2id Password Hashing vs. Plain SHA-256
- **Why Argon2id?** SHA-256 and MD5 are extremely fast hashing algorithms designed for high throughput, making them vulnerable to specialized GPU and ASIC brute-force attacks capable of testing billions of combinations per second.
- **Argon2id** is the OWASP winner for password hashing. It combines resistance to side-channel attacks (Argon2i) and GPU cracking attacks (Argon2d) through **memory-hardness**.
- **Configured Parameters**:
  - `type`: Argon2id
  - `memoryCost`: 65536 KB (64 MB) — forces GPU attackers to allocate memory per attempt, neutralizing hardware acceleration.
  - `timeCost`: 3 iterations
  - `parallelism`: 1 thread
  - `hashLength`: 32 bytes
- **Server-Side PEPPER**: A 32-character secret stored in `process.env.PEPPER` appended to passwords prior to hashing. Even if the database is leaked via backup exposure, hashes cannot be cracked without the out-of-band pepper.

### 2. SQL Injection Prevention
- **Prisma Parameterized Queries:** All database interactions use Prisma ORM tagged template literals and query builders. Raw SQL string concatenation is strictly forbidden. User inputs are always sanitized and parameterized at the database driver level.

### 3. Double-Submit CSRF Cookie & Token Architecture
- **Access Tokens:** Short-lived JWT (15 min) stored **strictly in JS memory** in the React client. Access tokens are never saved in `localStorage` or `sessionStorage` (preventing persistent XSS token theft).
- **Refresh Tokens:** Delivered via `HttpOnly`, `Secure` (production), `SameSite=Strict` cookies restricted to the `/api/auth` path.
- **Double-Submit CSRF Pattern:**
  - GET `/api/auth/csrf-token` issues a readable `XSRF-TOKEN` cookie.
  - Client extracts `XSRF-TOKEN` and injects it into the `X-XSRF-TOKEN` HTTP header on all state-changing requests (POST, PUT, DELETE).
  - Server middleware rejects any request where header does not match cookie.

### 4. Refresh Token Family Rotation & Reuse Detection
- Refresh tokens are stored in PostgreSQL as **SHA-256 hashes**.
- Each refresh token belongs to a `familyId`. When a refresh token is used, it is revoked and replaced by a new token in the same family.
- **Reuse Detection:** If an attacker attempts to replay a previously used refresh token, the server immediately detects that `revokedAt !== null` and **revokes all tokens matching that `familyId`**, terminating both the legitimate user and attacker sessions instantly.
- **Concurrent Session Cap:** Users are restricted to 5 active sessions; older sessions are automatically evicted upon overflow.

### 5. Anti-Enumeration & Constant-Time Security
- **Unified Login Response:** Failed logins return a generic `"Invalid email or password"` message regardless of whether the email exists.
- **Dummy Argon2 Verification:** When a non-existent email is submitted for login, the server executes a precomputed dummy `argon2.verify` call (~250-300ms) to ensure response latencies are identical whether a user exists or not, neutralizing timing attack enumeration.

### 6. Dual IP + Account Lockout (Lockout DoS Mitigation)
- Accounts lock for 15 minutes after 5 failed login attempts (`accountLockedUntil`).
- Failures are tracked both by **Account Identifier** and **IP Address** to prevent malicious actors from locking out innocent users by flooding login attempts with a victim's email.

### 7. MFA (TOTP) & AES-256-GCM Encrypted Secret Storage
- TOTP secrets are encrypted at rest using **AES-256-GCM** with a distinct 256-bit `MFA_ENCRYPTION_KEY`.
- 8 single-use recovery codes formatted as `XXXX-XXXX-XXXX-XXXX` are generated during setup, displayed once, and stored as **SHA-256 hashes** in the database.

### 8. Have I Been Pwned (HIBP) Circuit Breaker
- Passwords are checked against the HIBP k-anonymity API (first 5 SHA-1 characters).
- Includes a 2-second timeout circuit breaker that fails open with warning logs to prevent third-party network outages from impacting legitimate registration or password changes.

---

## STRIDE Threat Model Summary

| Threat Category | Potential Risk | Mitigation Applied in System |
| :--- | :--- | :--- |
| **Spoofing** | Adversary impersonating a legitimate user via stolen credentials or tokens | Argon2id + Pepper, MFA TOTP, Short-lived JWT (15m), HttpOnly SameSite=Strict Refresh Tokens with family reuse detection. |
| **Tampering** | Modification of request payloads, JWT claims, or CSRF tokens | Double-Submit CSRF cookie header validation, HMAC SHA-256 signed JWTs with algorithm whitelist (`HS256`), Zod strict input schemas. |
| **Repudiation** | User denying performing a security-sensitive action | Database `AuditLog` records for `REGISTER`, `LOGIN`, `PASSWORD_CHANGE`, `MFA`, `TOKEN_REUSE`, correlated with Pino `requestId`. |
| **Information Disclosure** | Leakage of passwords, secrets, tokens, or account existence | Passwords/MFA secrets hashed or AES-256-GCM encrypted; dummy Argon2 verify for anti-enumeration timing; Pino sensitive path redaction. |
| **Denial of Service** | Resource exhaustion via Argon2 hashing spam or Lockout DoS | Strict route rate limiters (`express-rate-limit`), max password length cap (128 chars), 10kb JSON payload cap, dual IP+Account lockout. |
| **Elevation of Privilege** | Session hijacking or unauthorized administrative access | `tokenVersion` counter for instant global session revocation, strict JWT claim checking, no PII stored in JWT payload. |
