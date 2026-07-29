<div align="center">

  <h1>🛡️ SecureAuth Enterprise</h1>
  <p><b>Production-Grade OWASP ASVS Aligned Authentication System</b></p>

  <p>
    <a href="https://img.shields.io/badge/Security-OWASP%20ASVS-indigo?style=for-the-badge&logo=shield">
      <img src="https://img.shields.io/badge/Security-OWASP%20ASVS-indigo?style=for-the-badge&logo=shield" alt="OWASP ASVS" />
    </a>
    <a href="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white">
      <img src="https://img.shields.io/badge/TypeScript-007ACC?style=for-the-badge&logo=typescript&logoColor=white" alt="TypeScript" />
    </a>
    <a href="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB">
      <img src="https://img.shields.io/badge/React-20232A?style=for-the-badge&logo=react&logoColor=61DAFB" alt="React" />
    </a>
    <a href="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white">
      <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" alt="Node.js" />
    </a>
    <a href="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white">
      <img src="https://img.shields.io/badge/Express-000000?style=for-the-badge&logo=express&logoColor=white" alt="Express" />
    </a>
    <a href="https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white">
      <img src="https://img.shields.io/badge/Prisma-2D3748?style=for-the-badge&logo=prisma&logoColor=white" alt="Prisma" />
    </a>
    <a href="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white">
      <img src="https://img.shields.io/badge/SQLite-003B57?style=for-the-badge&logo=sqlite&logoColor=white" alt="SQLite" />
    </a>
    <a href="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white">
      <img src="https://img.shields.io/badge/Tailwind_CSS-38B2AC?style=for-the-badge&logo=tailwind-css&logoColor=white" alt="Tailwind" />
    </a>
  </p>

  <p>
    An enterprise-grade, zero-trust authentication application engineered to resist real-world cyber threats:
    <br />
    <b>Credential Stuffing • Brute Force • Lockout DoS • SQL Injection • XSS • CSRF • Token Reuse • Account Enumeration</b>
  </p>

</div>

---

## 🌟 Key Security Highlights

| Pillar | Security Implementation | Threat Mitigated |
| :--- | :--- | :--- |
| **🔑 Password Hardening** | **Argon2id** (`64MB` memory, `t=3`, `p=1`, `hashLen=32`) + Server-side **PEPPER** | GPU/ASIC offline hash cracking |
| **🛡️ Token Security** | In-Memory JWT Access Token (15m) + **HttpOnly, Secure, `SameSite=Strict`** Refresh Token (7d) | Persistent XSS token theft & session hijacking |
| **🔄 Session Rotation** | SHA-256 hashed refresh tokens with **Token Family Reuse Detection** | Replay attacks & stolen session reuse |
| **⛔ CSRF Defense** | **Double-Submit CSRF Pattern** (`XSRF-TOKEN` cookie + `X-XSRF-TOKEN` header) | Cross-Site Request Forgery |
| **⏱️ Anti-Enumeration** | Unified generic error messages & **Fixed-Cost Dummy Argon2 execution (~250ms)** | Timing attack account enumeration |
| **🚫 Lockout & DoS** | **Dual IP + Account Lockout** (15 min lock after 5 failures) | Lockout DoS attacks against victim emails |
| **🔐 MFA & Recovery** | **AES-256-GCM** encrypted TOTP secret + **8 Hashed Single-Use Recovery Codes** | Authenticator compromise & lockout |
| **🔍 Breach Detection** | **Have I Been Pwned (HIBP)** k-anonymity API lookup with 2s circuit breaker | Compromised breach password reuse |

---

## 🏗️ System Architecture

```
                               ┌─────────────────────────────────────────┐
                               │           React 18 + Vite SPA           │
                               │   (In-Memory Access JWT & CSRF Header)  │
                               └────────────────────┬────────────────────┘
                                                    │
                                        HTTPS / CORS (Strict Origin)
                                                    │
                               ┌────────────────────▼────────────────────┐
                               │          Express API Server             │
                               │   ├── Helmet (Strict CSP & HSTS)        │
                               │   ├── Double-Submit CSRF Middleware     │
                               │   ├── Route Rate Limiters               │
                               │   └── Pino Redacted Logger              │
                               └────────────────────┬────────────────────┘
                                                    │
                                ┌───────────────────┼───────────────────┐
                                │                   │                   │
                     ┌──────────▼──────────┐ ┌──────▼──────┐ ┌──────────▼──────────┐
                     │   Argon2id + Pepper │ │ HIBP API    │ │   Prisma ORM        │
                     │  (Password Hashing) │ │ (k-Anon)    │ │ (SQLite/PostgreSQL) │
                     └─────────────────────┘ └─────────────┘ └─────────────────────┘
```

---

## 🚀 Quickstart Guide

### 1. Prerequisites
- **Node.js**: v18.0.0+
- **npm**: v9.0.0+

### 2. Environment Setup
Create environment files from `.env.example`:
```bash
cp .env.example .env
cp .env.example server/.env
```

### 3. Initialize Database & Client Binaries
```bash
# Push schema and generate Prisma Client (Zero-dependency SQLite out of the box)
npm run db:migrate
```

### 4. Launch Development Servers
```bash
# Starts Express server (Port 5000) and Vite React app (Port 5173) concurrently
npm run dev
```

Visit the app in your browser:
- 🌐 **Frontend UI:** `http://localhost:5173`
- ⚙️ **Backend API:** `http://localhost:5000`

---

## 🧪 Automated Testing

Execute the Vitest automated security test suite:

```bash
npm test
```

### Verified Test Cases:
- ✅ Argon2id OWASP parameter tuning & PEPPER hashing
- ✅ Cryptographic token generation & SHA-256 hashing
- ✅ 8 formatted single-use MFA recovery code generation
- ✅ Double-Submit CSRF header mismatch rejection (`403 Forbidden`)
- ✅ Double-Submit CSRF token header match acceptance (`200 OK`)

---

## 🔒 Deep Security Technical Breakdown

> [!IMPORTANT]
> **Why Argon2id over Plain SHA-256 or Bcrypt?**
> Fast hash functions like SHA-256 allow GPU crackers to attempt billions of combinations per second. **Argon2id** uses **memory-hardness** (allocating 64MB of RAM per verification), rendering hardware-accelerated parallel cracking ineffective. The out-of-band `PEPPER` ensures hashes remain uncrackable even if database backups leak.

> [!NOTE]
> **Token Family Rotation & Reuse Containment Algorithm:**
> Each refresh token belongs to a `familyId`. When a refresh token is used, it is revoked and a new token is issued in the same family. If an attacker attempts to replay a previously revoked refresh token, the server immediately detects reuse and **revokes all tokens matching that `familyId`**, containing the breach instantly.

---

## 📊 STRIDE Threat Matrix

| STRIDE Threat | Risk Description | System Mitigation |
| :--- | :--- | :--- |
| **Spoofing** | Adversary impersonates a user via stolen credentials | Argon2id + Pepper, MFA TOTP, short-lived JWT (15m), HttpOnly SameSite=Strict Refresh Tokens with family reuse revocation. |
| **Tampering** | Payload modification or JWT signature tampering | Double-Submit CSRF validation, HMAC SHA-256 signed JWTs with algorithm whitelist (`HS256`), Zod strict input validation. |
| **Repudiation** | User denies performing sensitive action | Structured `AuditLog` database records (`REGISTER`, `LOGIN`, `MFA`, `TOKEN_REUSE`) correlated with Pino `X-Request-ID`. |
| **Information Disclosure** | Leakage of secrets or account existence | Passwords/MFA secrets hashed or AES-256-GCM encrypted; dummy Argon2 verify for constant-time anti-enumeration; Pino path redaction. |
| **Denial of Service** | Resource exhaustion via hash spam or Lockout DoS | Route rate limiters (`express-rate-limit`), max password length cap (128 chars), 10kb JSON payload cap, dual IP+Account lockout. |
| **Elevation of Privilege** | Session hijacking or unauthorized administrative access | `tokenVersion` counter for instant global session revocation, strict JWT claim checking, no PII stored in JWT payload. |

---

## 💻 Tech Stack Summary

- **Frontend:** React 18, TypeScript, Vite, Tailwind CSS (Glassmorphism dark design), Axios
- **Backend:** Node.js, Express, TypeScript, Zod, Helmet, Cors, Express-Rate-Limit, Pino
- **Database:** Prisma ORM, SQLite (`dev.db` out-of-the-box) / PostgreSQL support
- **Cryptography & Auth:** Argon2id, AES-256-GCM, SHA-256, JsonWebToken, Speakeasy TOTP, QRCode

---

<div align="center">
  <sub>Built with ❤️ for Security-First Web Applications. OWASP ASVS Aligned.</sub>
</div>
