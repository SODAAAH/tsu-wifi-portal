# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Node.js 24, Express 5, EJS, semantic HTML, modular Vanilla CSS, minimal Vanilla JavaScript, MSAL Node (`@azure/msal-node`), built-in `node:sqlite` for local persistent storage and sessions, and locally hosted assets (no runtime CDN or external font services).

## Users

Tarlac State University students, faculty, employees, and authorized campus guests connecting devices to campus Wi-Fi across Main Campus, Lucinda Campus, and San Isidro Campus in Tarlac City, often on mobile phones inside captive-portal browsers before unrestricted internet access is granted.

## Product Purpose

Provide a complete, institutional-grade Wi-Fi captive portal for Tarlac State University that welcomes visitors, initiates university Microsoft 365 sign-in, checks eligibility via a dedicated service boundary, presents the verbatim bilingual official TSU Client Satisfaction Measurement (CSM) form, persists validated submissions, and coordinates network authorization behind an isolated adapter.

## Operating Context

- Captive portal rendering must work without unrestricted internet access (all CSS, JS, images, icons, and fonts are self-hosted or local system fonts).
- Microsoft 365 identity endpoints must be allowlisted separately in the campus walled garden by network administrators before live sign-in can complete.
- Institutional Entra ID credentials, eligibility source integration, CSM privacy/retention approval, and MikroTik/network controller specifications are owned by TSU / OMIS.

## Capabilities and Constraints

- Microsoft 365 authentication uses server-side `@azure/msal-node` authorization code flow; real sign-in remains unavailable until institutional credentials are configured, with zero fake success states and zero visitor-facing config/dev messages.
- Existing TSU Wi-Fi voucher authentication uses a direct browser-to-HotSpot handoff validated against `HOTSPOT_ALLOWED_ORIGINS`, supporting HTTP-CHAP (`public/js/md5.js`) and HTTPS without downgrading to plaintext HTTP-PAP and without ever storing voucher passwords in Express, SQLite, sessions, URLs, HTML, or logs.
- Voucher and Microsoft 365 identities are stored under separate HMAC-SHA256 namespaces (`voucher:<normalized>` vs Entra `oid`) for once-per-semester CSM enforcement under explicit `ACADEMIC_SEMESTER` config. Shared vouchers cannot reliably enforce once-per-individual completion.
- Eligibility checks return explicit outcomes (`eligible`, `ineligible`, `unverified`, `unavailable`) from an isolated service; never inferred solely from email suffixes.
- Official TSU CSM questionnaire (`TSU-CSM-202__-___`) is preserved verbatim on one vertically scrollable bilingual page with all official conditional rules and persistent SQLite storage.
- Network authorization never fabricates connectivity; real connectivity is only reported when the network adapter confirms authorization.
- No internal/development/proposal/testing labels appear in visitor-facing UI.

## Brand Commitments

- Institutional colors from TSU Brand Manual: Maroon `#800000`, Golden Yellow `#FFC632`, White `#FFFFFF`.
- Official TSU seal preserved untouched without recoloring, distortion, or recreation.
- Three primary Tarlac City campuses represented automatically every 5 seconds with no manual carousel buttons or dots: Main Campus, Lucinda Campus, San Isidro Campus.
- Official Data Privacy Notice grounded in Republic Act No. 10173 (Data Privacy Act of 2012).

## Evidence on Hand

- Official TSU CSM Form PDF downloaded to `private/source-assets/csm-form-official.pdf` from `https://irc.tsu.edu.ph/media/k52pqzox/client-satisfcatiuon-measurement-csm-form.pdf`.
- Official TSU seal artwork from `https://www.tsu.edu.ph/media/fltp2ml3/sample_logo_2-removebg-preview-2.png`.
- Verified campus photographs preserved in `private/source-assets/campuses/` and documented in `private/asset-manifest.json`.
- Real campus Wi-Fi controller specifications, Entra ID tenant credentials, and final OMIS retention/anonymity sign-off are NOT supplied and are not fabricated.

## Accessibility & Inclusion

WCAG 2.2 AA target: keyboard-first navigation, visible focus rings, ≥4.5:1 text contrast (no gold text on white), ≥44px touch targets, accessible bilingual labels, error summary with focus management, reduced-motion support, and hidden-tab timer pausing.
