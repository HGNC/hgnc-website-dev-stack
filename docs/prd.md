# Canonical links for genenames.org — PRD

Status: delivered — closed (complete)
Last updated: 2026-10-16

## Problem

genenames.org publishes every gene symbol report under two URL forms (`#!/hgnc_id/HGNC:1950` and `#!/symbol/<symbol>`) and serves no canonical signal anywhere — no `<link rel="canonical">` in any head, no `Link` response header (confirmed absent from source, built HTML, and Apache config). Google therefore treats the variants as duplicate content, may consolidate ranking signals onto the unstable symbol-form URL, and splits indexing across variants. Nothing mitigates this today; the signal simply does not exist.

## Users

- **Primary: Googlebot / Google Search** — the direct consumer of the canonical declarations this project emits.
- **Secondary: search visitors**, who land on the stable ID-form page rather than a symbol-form duplicate.
- **Secondary: the HGNC maintainer** (this repo's owner), who benefits from correct consolidation and owns the emission code.

A requirement that serves none of these (e.g. a human-facing UI change) does not belong in this project.

## Requirements

**Static emission (unconditional):**

R1. Every HTML file in the Jekyll build output (`dist/**/*.html`) **except** the two dynamic report shells (`data/gene-symbol-report/index.html`, `data/genegroup/index.html`), the error pages (`errors/404/`, `errors/500/`), and the `fonts/**` vendor font-demo pages *(amended 2026-10-02 — see changelog)* contains **exactly one** `<link rel="canonical">` whose `href` is that page's own absolute URL (byte-exact, including trailing slash, per C7).

R2. Apache responses for static HTML paths carry an HTTP `Link: <that page's absolute URL>; rel="canonical"` header. The path set **excludes** `/cgi-bin/`, the two dynamic report shells, and the error pages. The shell exclusion is mandatory, not stylistic: one shell URL serves every report variant, so a header there would mis-canonicalize the entire report family (C5). The concrete Apache matching construct is spec territory; the path set is this.

**Dynamic emission (accepted per ADR 0001, 2026-09-25 — JS-only, canary-gated):**

R3. *(Symbol reports)* After the AngularJS app resolves the route — under **either** URL form, `#!/hgnc_id/HGNC:<N>` or `#!/symbol/<symbol>` — the rendered `<head>` contains exactly one canonical whose `href` is the absolute URL with the `#!/hgnc_id/HGNC:<N>` fragment form. The rendered canonical is **identical regardless of entry form** (ID form wins; symbol form dedupes onto it).

R4. *(Group reports)* After route resolution under `#!/group/<int>`, the rendered `<head>` contains exactly one canonical whose `href` is that same `#!/group/<int>` absolute URL (self-canonical).

R3 and R4 share one contract, binding both (C6), **amended per ADR 0001**:

- **Pre-JS state: no canonical at all in the served shell HTML** (F1-compliant: if HTML can't carry it, leave it out, set only via JS). A non-JS client sees no canonical — harmless absence, never a wrong signal.
- **Single owner:** one **centralised emission helper** (directive/service) owns all canonical DOM mutation — creates the tag on first resolution and updates it on every route transition, preserving the exactly-one invariant. No other code path may touch canonical tags (Risk 3).
- **Root index states** (`#!/` on both apps): helper emits a self-canonical to the fragment-free shell URL.
- **Error states** (`#!/error/...`): helper performs no emission.
- **Not-found reports (204 branch — added 2026-09-29):** a nonexistent integer group id resolves as *success* — the CGI answers HTTP 204, AngularJS `$http` treats it as success, and the report state renders its own notFound UI (a soft-404 that never reaches `#!/error/...`). The helper emits nothing there and **clears any prior tag** — harmless absence, never a wrong signal (same principle as error states; user decision 2026-09-29, discovered at F2 execution).

R6. *(Canary gate — ADR 0001 — **WAIVED 2026-10-08**)* ~~Symbol-report canonical emission is initially restricted to a build-time cohort list of ~10–20 `hgnc_id`s, covering both entry forms; emission is suppressed for non-cohort genes. Observation runs ~6–8 weeks post-deployment via Google Search Console. Pre-registered abort criteria: (i) Google selects the shell URL (fragment-stripped) as canonical for any cohort gene, or (ii) declarations persistently unselected after the window — either halts rollout and returns Option 2 (ADR 0001) to the user as an evidence-backed non-goal amendment.~~ Group-report canonicals (R4) are ungated. ~~Full symbol-report rollout is an explicit user decision after observation, never automatic.~~ **Amended 2026-10-08: the cohort restriction, observation window, and abort criteria are WAIVED by explicit user decision, pre-observation ("full rollout, no watch") — full symbol-report canonical emission for all genes, executed as its own commissioned change (kernel scope-change branch; risk stated at decision: Google's fragment-canonical verdict lands on ~20k pages simultaneously, with no monitoring net — detection relies on organic discovery). M1 is mooted.**

**R7. Security contract (tracked, post-feature):** the superproject root carries a minimal tracked `SECURITY.md` — dev-stack security posture (scope; secrets policy: real credentials only in gitignored `.env`, placeholders in `sample.env`); an accepted-risk register with pointers to the live backlog items (karma `0.0.0.0` bind + `LISTEN_ADDR` note; open `/perl-status` Apache2::Status; `CANONICAL_BASE_URL` operator-privilege-bounded validation with its upstream-adoption trigger; autoindex and encoded-path `Link` notes); and maintainer/upstream ownership. A tracked `DECISIONS.md` is **explicitly declined** — the decision log lives in `.ai/tasks.md` + `docs/adr/`. *(Added 2026-10-05 — user decision at F1 close; security-auditor four-gate surfacing.)*

**Acceptance gate:**

R5. Acceptance is the conjunction of:

- **R5a** — build-time property check (automatable, in the suite): walks `dist/**/*.html`; asserts R1's set has exactly one self-canonical each; asserts the two shells and error pages carry **no** canonical (per ADR 0001: JS-only emission).
- **R5b** — header check (automatable, in the suite): `Link` header present with correct absolute URL on sampled static paths; **absent** on the two shells, `/cgi-bin/`, and error pages.
- **R5c** — dynamic head check (JS-executing, headless-browser-specified): on :8079, rendered canonical is correct and **identical across both symbol-report forms** (ID form) for cohort genes, suppressed for non-cohort genes, correct for a group report, after route resolution.
- **R5d** — the full Perl `prove` suite is green.
- **Production rollout is a separate sign-off; its blocking condition (ADR 0002 residual — Cloud CDN confirmed not enabled, user, 2026-09-25) is satisfied.** R5a–d certify the dev stack only.

Every spec task traces to at least one of R1–R6. Nothing outside R1–R6 is in scope.

## Non-goals

- No URL restructuring and no redirects — both symbol-report URL forms keep resolving exactly as today.
- No changes to the AngularJS hashbang routing itself (routes may gain a canonical side-effect; they do not move).
- No sitemap.xml or robots.txt work (ADR 0001 defers a sitemap of ID-form URLs to future work).
- No internal-link audit or link-target switching (symbol-form → ID-form links) — recorded as future work per ADR 0001; free signal, out of this project's scope.
- No other SEO work: no meta descriptions, Open Graph, or structured data.
- No schema changes — schema authorship lives upstream in g4public-sql.
- No pinned-version changes (Solr image tag, MySQL 8.0) and no other infra movement.
- No HTTP `Link` header for the two dynamic report shells (see R2, C5).
- **No canonical on error pages** (`errors/404/`, `errors/500/`) or on the AngularJS `error` state — canonicalizing a 404 is actively harmful to SEO.

## Data model (sketch)

None. The feature reads identifiers that already exist (`HGNC:<N>`, group ints) and emits link tags/headers. No database, schema, or index change.

## Constraints

- C1 — **Submodule discipline (charter):** all code lands in the `server/` submodule's own repo first, then arrives here as a pointer bump. No dirty submodule trees at task end.
- C2 — **Header impossibility on dynamic reports:** the identifier lives entirely after `#!`; Apache never sees it. Dynamic-report canonicals are `<head>`-only, set client-side.
- C3 — **Stack (as-is):** Jekyll static build with shared `_includes/meta-tags.html`; AngularJS 1.x routes (`symbol-report.config.js`, `genegroup.config.js`) in browserified bundles; Perl/mod_perl CGI endpoints emit JSON only and are not part of the canonical emission path; Apache serves static dist output.
- C4 — **Quality gates (charter):** Perl `prove` plus manual smoke on :8079 are the real gates; karma coverage is thin and build success proves nothing. R5 encodes the automatable majority into the suite; only R5c requires a JS-executing check.
- C5 — **No shell-level `Link` header, rejected outright (ADR 0001):** the header can only address the fragment-free shell URL — it would *perform* the strip-collapse failure server-side and cacheably. Shells carry no header canonical, no exceptions, no `Vary:` gymnastics.
- C6 — **JS-only, single-owner emission:** defined in R3/R4 per ADR 0001 — no canonical in served shell HTML; one centralised helper creates and updates the tag across both apps, preserving the exactly-one invariant.
- C7 — **Base-URL provenance:** the absolute base for all canonical URLs comes from Jekyll's `url:` configuration (env-driven at build time) for static emission; the AngularJS helper constructs absolute URLs from `location.origin` at runtime. No hard-coded host strings (the existing hard-coded `https://www.genenames.org` in `download.controller.js` is precedent to avoid, not follow). Canonical hrefs must byte-match the served URL, including trailing slash.
- C8 — **Production cache posture (per ADR 0002):** no caching layer found — HTML uncached (ETag revalidation), assets build-stamped, no purge step needed. Canonical fixes propagate on next crawl fetch. Rollout gate is the ADR 0002 residual (Cloud CDN confirmed disabled), not cache engineering.
- C9 — **Long-lived stack:** never torn down casually; MySQL state persists in its volume (healthcheck trap).

## Risks

| # | Risk | Source | If it bites, we… |
|---|---|---|---|
| 1 | A wrong canonical reaches production — one-way door; Google reindexes on its own schedule and recovery takes weeks (staleness half retired by ADR 0002: no cache layer serves stale HTML) | difficulty scan | **halt and re-open scope with the user** (A7 — appetite unstated); detection = R5a/R5b before deploy |
| 2 | Fragment-canonical semantics residual: Google honors, ignores, or strips — outcome unknown until observed | external contract, officially discouraged (ADR 0001 F2) | **bounded by the R6 canary**: strip/ignore triggers pre-registered abort → Option 2 returns to the user as an evidence-backed non-goal amendment |
| 3 | Thin JS coverage — a dynamic-canonical regression is invisible to automated gates | charter (karma thin) | R5c in the gate; C6 centralises emission in one helper so the surface stays small |

## Assumptions

| # | Assumption | Why | Invalidated if |
|---|---|---|---|
| A1 | Driver is Google Search consolidation; no other consumer of the header canonical exists | user, intake Q1-followup | an API/other consumer need for `rel="canonical"` headers surfaces |
| A2 | Googlebot is evergreen and JS-executing; non-JS clients see no canonical on shells (harmless absence after ADR 0001) | default accepted, intake; amended 2026-09-25 per ADR 0001 (JS-only emission) | a requirement appears to serve correct canonicals to non-JS crawlers |
| A3 | ~~Production sits behind a cache/CDN with unknown invalidation.~~ **Corrected 2026-09-25 (ADR 0002):** no caching layer found — GFE load balancer straight to Apache origin; HTML uncached (ETag revalidation); assets build-stamped. Cloud CDN confirmed not enabled (user, 2026-09-25) | researcher reconnaissance + HGNC NAR 2026 paper; default accepted at intake, disproven by evidence | ops ever enables Cloud CDN on the LB |
| A4 | ~~Google honors `#!`-bearing and JS-injected canonicals~~ **Resolved 2026-09-25 (ADR 0001):** JS-injection honored (documented); fragment-canonicals discouraged — accepted as a bounded risk behind the R6 canary | OQ1 spike + oracle + user decision | canary abort criteria fire (R6) |
| A5 | Sole adopter is the user, who controls this repo and the upstream submodules | default accepted (Q7) | other HGNC maintainers must review/merge |
| A6 | No completion date | user, intake | a date materialises |
| A7 | Risk appetite unstated | user "don't know", intake Q4 | user chooses spend/delay when a risk bites |
| A8 | User has (or obtains) Google Search Console access with URL Inspection for genenames.org — the R6 observation method | dependency of the canary's readback; default assumed | no GSC access → observation method amended via user decision before full rollout |

## Open questions

| # | Question | Resolved by | Blocks |
|---|---|---|---|
| ~~OQ1~~ | **Resolved 2026-09-25 → ADR 0001:** (a) YES documented; (b) discouraged — mitigated by R6 canary; (c) YES, R2 stands | researcher + oracle + user decision | ~~R3/R4 promotion~~ — accepted with canary |
| ~~OQ2~~ | **Resolved 2026-09-25 → ADR 0002:** no CDN/cache layer found; origin-served, HTML uncached; one residual (Cloud CDN disabled) awaits user/ops | researcher + ADR 0002 | ~~production rollout~~ — now gated only on the ADR 0002 residual |

Empty by Phase 4 close — both get timeboxed spikes before the feature graph is finalised. (Base-URL provenance, root-index policy, error-route policy, and trailing-slash exactness were review findings 6/8/12; all resolved as decisions — C7, R3/R4 contract, C7 — not open questions.)

## Changelog

| Date | Change | Reason |
|---|---|---|
| 2026-09-25 | Initial draft | Phase 2 playback explicitly approved |
| 2026-09-25 | Amended: R5 split into R5a–d with falsifiable checks; R2 shell/error exclusions; R3/R4 marked provisional on OQ1; R1 scoped to enumerated set; C6 replace-not-append contract incl. pre-JS shell canonical, root-index and error-state policy; C7 base-URL provenance + trailing-slash exactness; C5 cache note; error-page non-goals; Risk 1 response rephrased | plan-reviewer findings 1–17, all approved by user with PM-positioned fixes |
| 2026-09-25 | Status: draft → approved | Phase 3 hard gate — explicit user approval |
| 2026-09-25 | A3 struck/corrected (no cache layer found); risk 1 staleness half retired; C8 rewritten; OQ2 resolved → ADR 0002; R5 rollout gate re-pointed | OQ2 spike evidence — kernel recovery branch (assumption disproven, never silently edited) |
| 2026-09-25 | ADR 0002 residual closed: user confirms Cloud CDN not enabled; rollout blocking condition satisfied | user/ops confirmation |
| 2026-09-25 | ADR 0001 accepted (user adopts oracle verdict): R3/R4 accepted JS-only (no pre-JS shell canonical; single-owner helper; root-index emission; error-state silence); new R6 canary gate with pre-registered abort criteria; R5a/R5c re-scoped; C5/C6 rewritten; A2/A4 resolved; OQ1 closed; sitemap + internal-link work recorded as future non-goals; A8 added | Phase 4 decision — Option 1 amended + canary |
| 2026-09-29 | R3/R4 contract: added not-found-reports (204) rule — nonexistent int ids render the notFound UI inside the report state (CGI 204 → $http success → the error state is never reached); helper clears emission (no canonical on a soft-404) | F2 Task-2 RED discovery (recorded in the harness header) + user decision — Option 1 |
| 2026-10-02 | Amended: R1 scope excludes `fonts/**` — 8 IcoMoon/EBI vendor font-demo pages in the build output carry no front-matter, so Jekyll copies them verbatim (no layout, no head include, no canonical injectable without editing vendor sources); they are vendor artifacts, not site pages. Task 4's Apache `LocationMatch` keeps covering `/fonts/**` (self-referential `Link` on a reachable vendor demo — accepted; R5b asserts neither way) | F1 Task-3 execution discovery, user-approved; spec amended first (execution-time corrections), PRD follows — assumption-disproven recovery |
| 2026-10-05 | Amended: R7 added — tracked minimal `SECURITY.md` (posture, accepted-risk register, ticket pointers); tracked `DECISIONS.md` explicitly declined (decision log stays in `.ai/tasks.md` + ADRs) | user decision at F1 close (parked-decision queue; security-auditor four-gate surfacing) — kernel scope-change branch, explicit approval |
| 2026-10-08 | Amended: R6 canary waived — cohort restriction, 6–8-week GSC observation, and pre-registered abort criteria struck by explicit user decision pre-observation ("full rollout, no watch"); full symbol-report rollout for all genes commissioned as its own change; M1 mooted | user decision (kernel scope-change branch; blast-radius risk stated and accepted at decision) |
| 2026-10-16 | Status: approved → delivered — closed (complete). R1–R5 + R7 delivered and ship-closed (F0–F4, R7); R6 waived 2026-10-08 and executed in production via R6W (full rollout, live 2026-10-09) | user decision at close — original purpose verified complete against this PRD |
