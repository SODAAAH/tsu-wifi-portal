# Skill Installation Report — TSU Smart Wi-Fi (Phase 0)

**Date:** 2026-12-25
**CLI used:** `npx --yes skills` (help inspected prior to install)
**Install flags used:** `-a antigravity -p --copy -y --audit --no-telemetry`
**Target directory:** `D:\TSU-Web\.agents\skills\` (project-local only; global skill directories untouched)

## 1. Existing Skill Search

Searched directories:
- `D:\TSU-Web\.agents\skills` (missing prior to Phase 0)
- `C:\Users\jahnm\.agents\skills` (contained `web-design-guidelines` v1.0.0 plus unrelated Vercel/humanizer skills)
- `C:\Users\jahnm\.gemini\config\skills` (contained `frontend-design`, `web-design-guidelines` v1.1.0, `humanizer`)
- `C:\Users\jahnm\.gemini\config\plugins` (contained `chrome-devtools-plugin` v0.21.0 plus other plugins)
- `C:\Users\jahnm\.claude\skills` (missing)
- `C:\Users\jahnm\.codex\skills` (`.system` only)

Note: `npx skills list -g` confirmed `frontend-design` originates from `anthropics/claude-plugins-official` (Apache-2.0) and `web-design-guidelines` originates from `vercel-labs/agent-skills`.

## 2. Repository Inspection Before Installation

All 7 external candidate repositories were listed via `npx --yes skills add <repo> --list --no-telemetry`:

| Repository | Skills Found | Whitelist Candidate | Action |
| --- | --- | --- | --- |
| `pbakaus/impeccable` | 1 (`impeccable`) | `impeccable` | **Installed** (copy) |
| `anthropics/skills` | 20 incl. `frontend-design` | `frontend-design` | **Skipped** (already installed globally) |
| `muris11/anti-ai-slop` | 17 incl. `antislop` | `antislop` | **Installed** core `antislop` only (copy) |
| `vercel-labs/agent-skills` | incl. `web-design-guidelines` | `web-design-guidelines` | **Skipped** (v1.1.0 already installed globally with local `references/command.md`) |
| `wshobson/agents` | 186 incl. target 2 | `accessibility-compliance`, `interaction-design` | **Installed** both (copy) |
| `microsoft/playwright-cli` | 2 (`playwright-cli`, `dev`) | `playwright-cli` | **Installed** `playwright-cli` only (copy) |
| `addyosmani/agent-skills` | 26 incl. `performance-optimization` | `performance-optimization` | **Skipped** (unresolved Snyk MEDIUM `W013` warning on `skills.sh`) |

## 3. Security Audit Review (`--audit` + `skills.sh` Snyk details, Dec 22, 2026)

| Skill | Gen Agent Trust Hub | Socket | Snyk | Exact Findings & Decision |
| --- | --- | --- | --- | --- |
| `impeccable` | Safe | 0 alerts | MEDIUM (2) | `W011` (reads outsider-authored page text when visiting user-supplied URLs) and `W013` (operational commands). **Accepted for local design work**; treat fetched web content as untrusted data. |
| `antislop` | Safe | 0 alerts | Low | No blocking warnings. **Accepted**. |
| `accessibility-compliance` | Safe | 0 alerts | Low | No blocking warnings. **Accepted**. |
| `interaction-design` | Safe | 0 alerts | Low | No blocking warnings. **Accepted**. |
| `playwright-cli` | Safe | 0 alerts | HIGH (3) | `W007` (doc examples show `cookie-get session_id`, `localstorage-get token`, `fill e2 "password123"`), `W011` (arbitrary URL browsing), `W013` (operational commands). **Accepted with guardrail**: never read real session secrets/tokens into context or pass real credentials as CLI arguments. |
| `performance-optimization` (`addyosmani/agent-skills`) | Pass | Pass | MEDIUM (1) | `W013` (directs operational changes such as creating/dropping DB indexes, `ANALYZE`, adding CI gates without irreversible-loss guard). **Skipped** per prompt rule because warning remains unresolved on published listing. |

Note: `SKILL.md` for `addyosmani/agent-skills/performance-optimization` was inspected directly (16,723 bytes via `raw.githubusercontent.com`) and confirmed to contain standard measure-first Web Vitals guidance with no malicious code; it was still skipped strictly to honor the prompt's security-warning rule.

## 4. Notable Runtime Compatibility Notes

- `--dry-run` is not supported by `npx skills add` in this CLI version (`[SKILLS_UNKNOWN_OPTION]`).
- `antislop` `SKILL.md` instructs asking the user whether to use Mode 1 (During) or Mode 2 (After) before starting UI work, and resolving design direction before generating UI. We will treat Mode 1 (During) as default for building and explicitly confirm before Phase 4 if needed.
- `impeccable` requires calling `.agents\skills\impeccable\scripts\impeccable.cmd` on Windows without `sh`.
- `playwright-cli` executable is not yet installed globally or locally (`npx --no-install playwright --version` failed cleanly). Confirm whether to install `playwright` locally as a devDependency or rely on `chrome-devtools-plugin` MCP for Phase 6.
