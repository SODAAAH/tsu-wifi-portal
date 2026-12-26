# Tarlac State University Wi-Fi Portal

Web-based captive portal for **Tarlac State University (TSU)** campus Wi-Fi across **Main Campus**, **Lucinda Campus**, and **San Isidro Campus** in Tarlac City.

Built with Node.js 24, Express 5, EJS, modular Vanilla CSS, minimal Vanilla JavaScript, `@azure/msal-node`, and built-in `node:sqlite`. All assets (styles, scripts, seal, campus photos, and icons) are hosted locally with zero runtime CDN or external font requests so the portal renders inside a walled-garden captive portal before internet access is granted.

## What the Website Does

1. **Welcome & Campus Showcase (`/`)**
   - Displays an automatic 7-slide crossfade across the three Tarlac City campuses (no manual controls, 5-second interval, 600 ms opacity fade, pauses on hidden tabs, respects `prefers-reduced-motion`).
   - Current interleaved order (no consecutive duplicate campus names): Main (Administration Building) → Lucinda (TSU Lagoon) → San Isidro (CCS Building) → Main (Ninoy Aquino Hall) → Lucinda (Curved Glass Lattice) → Main (Museo-Archivo Tarlaqueño) → Lucinda (Student Center).
   - Offers two balanced access methods: **Microsoft 365 Account** (`@azure/msal-node`) and **Wi-Fi Voucher** (browser-to-MikroTik HotSpot handoff supporting HTTP-CHAP and HTTPS without storing passwords in Express, SQLite, sessions, URLs, or logs).

2. **Eligibility & Once-per-Semester CSM Survey (`/eligibility`, `/csm`)**
   - After sign-in, checks eligibility through an isolated service boundary (`eligible`, `ineligible`, `unverified`, `unavailable`).
   - Enforces the verbatim bilingual official TSU **Client Satisfaction Measurement (CSM)** questionnaire once per configured `ACADEMIC_SEMESTER` (persisted in SQLite with `UNIQUE(user_id, semester_id)` and separate HMAC namespaces for Microsoft vs voucher identities). Returning users who already completed the current semester skip straight to connection.

3. **Wi-Fi Authorization & Support (`/connect`, `/voucher/connect`, `/connected`, `/help`, `/privacy`, `/offline`)**
   - Authorizes network access strictly behind an isolated adapter (never fabricates connectivity).
   - Recognizes active HotSpot/network sessions on `/connected` with an already-connected acknowledgement and logout option.
   - Includes safe error (`/auth/error`), offline fallback (`/offline`), Help (`/help`), and Data Privacy Notice (`/privacy`, RA 10173).

## Key Routes

| Route | Purpose |
|---|---|
| `GET /` | Welcome page, 7-slide campus hero, Microsoft 365 & Wi-Fi Voucher login |
| `POST /auth/microsoft` · `GET /auth/callback` | Server-side MSAL Node authentication flow |
| `POST /auth/voucher/check` · `POST /auth/voucher/start` | Voucher check & HotSpot authentication handoff |
| `GET /eligibility` | Account eligibility outcome |
| `GET /csm` · `POST /csm` · `GET /csm/thank-you` | Official bilingual TSU CSM form & submission receipt |
| `GET /connect` · `POST /connect` · `GET /voucher/connect` | Wi-Fi authorization handoff |
| `GET /connected` | Already-connected acknowledgement |
| `GET /auth/error` · `GET /offline` · `GET /help` · `GET /privacy` · `GET /healthz` | Error, offline, support, privacy, and health check |

## Local Development

```powershell
Copy-Item .env.example .env
# Set ACADEMIC_SEMESTER, CSM_COMPLETION_SALT, and (for local dev only) LOCAL_DEV_AUTH=true
npm start
```

> `LOCAL_DEV_AUTH=true` is strictly blocked when `NODE_ENV=production`. Real Microsoft Entra ID sign-in and MikroTik HotSpot settings are owned by TSU / OMIS.

## Verification

```powershell
npm test
npm audit --audit-level=low
```

## Documentation & Artifacts

- [PRODUCT.md](PRODUCT.md) — Product scope, stack, constraints, and brand commitments
- [DESIGN.md](DESIGN.md) — Palette, typography, and layout rules
- [docs/INSTITUTIONAL_DEPENDENCIES.md](docs/INSTITUTIONAL_DEPENDENCIES.md) — External TSU / OMIS credentials, approvals, and policies
- [docs/NETWORK_INTEGRATION.md](docs/NETWORK_INTEGRATION.md) — MikroTik HotSpot integration contract and templates (`docs/mikrotik-hotspot/`)
- [docs/SKILL_USAGE_MATRIX.md](docs/SKILL_USAGE_MATRIX.md) — Skill audit and usage record
- [docs/TSU-WiFi-Portal-Showcase.pdf](docs/TSU-WiFi-Portal-Showcase.pdf) — Full 9-page visual & crossfade transition showcase PDF
