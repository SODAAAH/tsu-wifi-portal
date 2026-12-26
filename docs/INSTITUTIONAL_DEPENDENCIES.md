# Remaining Institutional Dependencies — Tarlac State University Wi-Fi Portal

These items are intentionally owned by Tarlac State University / OMIS and are never fabricated or exposed to ordinary portal visitors.

1. **Microsoft Entra ID (Microsoft 365) Credentials:**
   - Supply `ENTRA_TENANT_ID`, `ENTRA_CLIENT_ID`, `ENTRA_CLIENT_SECRET`, and HTTPS `ENTRA_REDIRECT_URI`, then set `AUTH_ENABLED=true`.
   - Allowlist required Microsoft identity endpoints (`login.microsoftonline.com`, `login.microsoft.com`, `aadcdn.msauth.net`, `aadcdn.msftauth.net`) in the campus hotspot walled garden so pre-authenticated visitors can reach Microsoft sign-in.
2. **Authoritative Eligibility Source:**
   - Confirm whether eligibility is evaluated from Entra ID group claims (`ELIGIBILITY_PROVIDER=claims_allowlist` + `ELIGIBILITY_ALLOWED_GROUP_IDS`) or an approved TSU student/employee directory API.
3. **Network Authorization & MikroTik HotSpot Voucher Specification:**
   - Provide the approved HotSpot login/logout origin(s) (`HOTSPOT_ALLOWED_ORIGINS`), whether HTTPS login is active (`HOTSPOT_REQUIRE_HTTPS`), whether `http-chap` or `https` is used, and whether TSU vouchers are individually assigned or shared (`VOUCHER_IDENTITY_MODE`).
   - Compatible RouterOS bridge templates are prepared in [docs/mikrotik-hotspot/](file:///D:/TSU-Web/docs/mikrotik-hotspot/) and [NETWORK_INTEGRATION.md](file:///D:/TSU-Web/docs/NETWORK_INTEGRATION.md) — **not** uploaded to any router.
   - Provide the approved campus Wi-Fi controller API contract before implementing `NETWORK_PROVIDER=vendor_http` for the Microsoft 365 flow in `src/services/networkService.js`.
4. **CSM Data Privacy, Retention & Academic Semester Sign-Off:**
   - Set `ACADEMIC_SEMESTER` explicitly in `.env` at the start of each term (for example `2026-2027-1`, `2026-2027-2`, `2026-2027-MID`). It is never guessed from the server clock.
   - Keep `CSM_COMPLETION_SALT` stable across restarts within a semester so returning users are recognized without duplicating completion rows.
   - Confirm retention duration, whether client IP hashes (`CSM_STORE_CLIENT_IP`) or identity linkage (`CSM_LINK_IDENTITY`) should remain `false`, and official reporting access controls for `csm_submissions`.
5. **Production Infrastructure:**
   - Deploy behind TLS (`BASE_URL=https://...`), supply a random 32+ character `SESSION_SECRET`, set `TRUST_PROXY` to the proxy hop count, and replace `SqliteSessionStore` / single-node SQLite with an approved multi-node database and session store if running multiple instances.
6. **Visual Asset Attribution & Clearance (Confirmed by Primary Developer):**
   - Primary developer confirmed institutional usage clearance for the official TSU seal artwork (`tsu-seal.png/.webp`) and San Isidro Campus Facilities photo (`campus-san-isidro-*.webp`).
   - Retain Wikimedia Commons attribution for Main Campus (`CC BY-SA 3.0`, Mjvs87) and Lucinda Campus (`Public Domain`, Judgefloro) as recorded in `private/asset-manifest.json`.
