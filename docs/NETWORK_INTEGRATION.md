# MikroTik RouterOS HotSpot Integration & Bridge Contract

> **Deployment status:** Template files only. Do **not** upload to or modify any production TSU router without explicit OMIS / network-team authorization.

## 1. Preserved Official RouterOS Variables

References:
- [Hotspot customisation](https://help.mikrotik.com/docs/spaces/ROS/pages/87162881/Hotspot+customisation)
- [HotSpot - Captive portal](https://help.mikrotik.com/docs/spaces/ROS/pages/56459266/HotSpot+-+Captive+portal)

Variables carried from `login.html` to the TSU Wi-Fi Portal (`GET /`):
- `$(link-login-only)` — RouterOS login POST endpoint (validated against `HOTSPOT_ALLOWED_ORIGINS`)
- `$(link-logout)` — RouterOS logout endpoint (validated against `HOTSPOT_ALLOWED_ORIGINS`)
- `$(link-orig)` — Original destination URL (`dst`)
- `$(chap-id)` — HTTP-CHAP session identifier
- `$(chap-challenge)` — HTTP-CHAP dynamic challenge string
- `$(popup)` — Status popup preference
- `$(logged-in)` — RouterOS active connection indicator
- `$(error)` — RouterOS error message (mapped to safe visitor copy; never shown raw)

## 2. Authentication Transport & Credential Handling

- **HTTP-CHAP (`http-chap` / `https-chap`):** Computed locally in the browser using self-hosted `public/js/md5.js` (`tsuHexMD5(chapId + password + chapChallenge)`), then POSTed directly from the browser to the validated `link-login-only` endpoint.
- **HTTPS (`https`):** Direct encrypted browser POST to the validated `https://` `link-login-only` endpoint.
- **No downgrade:** Plaintext `http://` without CHAP (`http-pap`) is refused. If `HOTSPOT_REQUIRE_HTTPS=true`, non-HTTPS login URLs are rejected.
- **Zero password storage in Express:** On the welcome page, JavaScript sends only the normalized `username` to `POST /auth/voucher/check` to check semester CSM completion. Voucher passwords are never stored in SQLite, never placed in sessions, never logged, never placed in URLs, and never echoed into HTML.

## 3. Walled Garden Checklist (OMIS / Network Team)

1. Allowlist the TSU Wi-Fi Portal origin (`https://PORTAL_HOST`) in `/ip hotspot walled-garden`.
2. Set `HOTSPOT_ALLOWED_ORIGINS` on the portal server to the exact approved HotSpot origin(s) (for example `https://wifi-gw.tsu.edu.ph`).
3. Configure the RouterOS HotSpot error redirect back to `https://PORTAL_HOST/auth/voucher/callback?error=$(error-esc)&chap-id=$(chap-id-esc)&chap-challenge=$(chap-challenge-esc)&link-login-only=$(link-login-only-esc)&link-orig=$(link-orig-esc)`.
4. For Microsoft 365 sign-in, also allowlist `login.microsoftonline.com`, `login.microsoft.com`, `aadcdn.msauth.net`, and `aadcdn.msftauth.net`.

## 4. Voucher Identity & Semester CSM Enforcement

- Voucher CSM completion uses `HMAC-SHA256(CSM_COMPLETION_SALT, 'voucher:' + normalizedUsername)`, keeping voucher identities strictly separated from Microsoft Entra ID `oid` identifiers.
- **Important limitation:** If TSU issues **individually assigned** voucher usernames, once-per-semester CSM enforcement works reliably per user. If TSU issues **shared/pool** vouchers used by multiple people, once-per-semester enforcement per individual cannot be guaranteed from shared credentials alone; set `VOUCHER_IDENTITY_MODE=shared` in `.env` and document the approved institutional policy.
