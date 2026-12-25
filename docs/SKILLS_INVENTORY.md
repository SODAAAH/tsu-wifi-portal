# Skills Inventory — TSU Smart Wi-Fi

**Verified:** 2026-12-25
**Project-local directory:** `D:\TSU-Web\.agents\skills\`
**Lockfile:** `D:\TSU-Web\skills-lock.json`

## 1. Active Project-Local Skills (Installed in Phase 0)

| Skill | Location | Source Repo | Commit | Hash (SHA-256) | `SKILL.md` Read | Security Status (skills.sh) |
| --- | --- | --- | --- | --- | --- | --- |
| `impeccable` | `.agents/skills/impeccable/SKILL.md` | `pbakaus/impeccable` | `dfc1d237aa85aace4f0a0b5d3dfd14a41626803a` | `f34f224228e2b70c9d32ea14a2ccf90363811e55936fe1f43e7b6d81b966023e` | Yes (67 lines; v4.13.20) | Gen: Safe · Socket: 0 alerts · Snyk: **MEDIUM** (W011, W013) |
| `antislop` | `.agents/skills/antislop/SKILL.md` | `muris11/anti-ai-slop` | `5768372bf3272c7d59c354cec3a16f5c39d036bc` | `8e717fcb76fdd89f9b2e54c555c10630f6a372dc8793832309e7a91e9cfbf799` | Yes (709 lines) | Gen: Safe · Socket: 0 alerts · Snyk: **Low** |
| `accessibility-compliance` | `.agents/skills/accessibility-compliance/SKILL.md` | `wshobson/agents` | `a9ef5575c0232ded3cc5fcdce09bc4cef249d1b5` | `c8ad5b5f83e413bb69e7a7ad251662c91e27cdf7db7d104df68b11aab6d3c534` | Yes (51 lines) | Gen: Safe · Socket: 0 alerts · Snyk: **Low** |
| `interaction-design` | `.agents/skills/interaction-design/SKILL.md` | `wshobson/agents` | `a9ef5575c0232ded3cc5fcdce09bc4cef249d1b5` | `2f0c4351bcfb4b0d82edea9e01916d7388c9ac37ea5edb951b7c3a3afddf038c` | Yes (336 lines) | Gen: Safe · Socket: 0 alerts · Snyk: **Low** |
| `playwright-cli` | `.agents/skills/playwright-cli/SKILL.md` | `microsoft/playwright-cli` | `e21cc1fbaaff0f57dedc4e1a07f174978f729403` | `96f6387ae279535deef88f8cb397c60b5bc4a3902c7f987e1b44920f746cd277` | Yes (529 lines) | Gen: Safe · Socket: 0 alerts · Snyk: **HIGH** (W007, W011, W013) |

## 2. Reused Global / Plugin Skills (No Duplicates Installed)

| Skill / Tool | Location | Source / Version | `SKILL.md` Read | Notes |
| --- | --- | --- | --- | --- |
| `frontend-design` | `C:\Users\jahnm\.gemini\config\skills\frontend-design\SKILL.md` | `anthropics/claude-plugins-official` (Apache-2.0) | Yes (71 lines, 9,461 bytes) | Reused; avoided duplicate install from `anthropics/skills` |
| `web-design-guidelines` | `C:\Users\jahnm\.gemini\config\skills\web-design-guidelines\SKILL.md` | `vercel-labs/agent-skills` (v1.1.0, bundled `references/command.md`) | Yes (51 lines + 191-line `command.md`) | Preferred over `~/.agents/skills/web-design-guidelines` v1.0.0 because v1.1.0 bundles rules offline |
| `chrome-devtools` | `C:\Users\jahnm\.gemini\config\plugins\chrome-devtools-plugin\` | `ChromeDevTools/chrome-devtools-mcp` (v0.21.0, Apache-2.0) | Inspected `plugin.json` & `mcp_config.json` | Available as MCP server `chrome-devtools-plugin_chrome-devtools` (lazy tools) |

## 3. Existing Skill Candidates Not Found Locally

| Requested Name (Section 3A) | Status | Resolution |
| --- | --- | --- |
| `ui-ux-pro-max` | Not found on machine | Use `impeccable` + `frontend-design` + `web-design-guidelines` |
| `anti-ai-slop` | Not found on machine | Replaced by approved project-local `antislop` (`muris11/anti-ai-slop`) |
| `component-reference-design` | Not found on machine | Cover component specs in `docs/COMPONENT_GUIDE.md` using `impeccable` + `frontend-design` |
| `icons` | Not found on machine | Select locally bundled, licensed icons manually in Phase 3; enforce `antislop` R-04 |
| `handoff` | Not found on machine | Structure handoff docs directly per Section 12 Phase 8 checklist |

## 4. Skipped External Candidate

| Candidate | Source Repo | Reason Skipped |
| --- | --- | --- |
| `performance-optimization` | `addyosmani/agent-skills` | Unresolved Snyk **MEDIUM** warning (`W013`) on `skills.sh` (audited Dec 22, 2026). Per strict whitelist rule, skipped installation; using performance guidance from `web-design-guidelines`, `impeccable/reference/optimize.md`, and `chrome-devtools` instead. |
| `frontend-design` (duplicate) | `anthropics/skills` | Already installed globally from `anthropics/claude-plugins-official` |
| `web-design-guidelines` (duplicate) | `vercel-labs/agent-skills` | Already installed globally (v1.1.0 offline-bundled) |
| 16 extra `antislop-*` sub-skills | `muris11/anti-ai-slop` | Not installed to keep workspace lean; core `antislop` contains R-01–R-38, Liveliness Toolkit, and Delivery Gate |

## 5. Additional Files Available Inside Installed Skills (Not Yet Needed in Phase 0)

- `accessibility-compliance/references/`: `aria-patterns.md`, `details.md`, `mobile-accessibility.md`, `wcag-guidelines.md` (read in Phase 2/4/6)
- `impeccable/reference/`: `new-work.md`, `craft-floor.md`, `audit.md`, `optimize.md`, `polish.md`, `clarify.md`, `typeset.md`, `layout.md`, `adapt.md`, `critique.md`, etc. (read immediately before relevant phase/UI edit)
- `interaction-design/references/`: `animation-libraries.md`, `microinteraction-patterns.md`, `scroll-animations.md` (read in Phase 4)
- `playwright-cli/references/`: `request-mocking.md`, `session-management.md`, `test-generation.md`, `tracing.md`, `storage-state.md`, etc. (read in Phase 6)
