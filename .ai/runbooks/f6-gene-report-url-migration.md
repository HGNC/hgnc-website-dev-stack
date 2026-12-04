# F6 — Gene-report URL migration: deploy & post-deploy probe runbook

Spec: `.ai/specs/f6-gene-report-url-migration.md` (site-maps repo, D1–D10). Requirements:
PRD `docs/prd.md` [R8]/[R9]. Evidence base: `docs/adr/0003-phase2-crawler-evidence.md`.

Authored at Task 6 handover (2026-11-13). All project gates were green at handover
(§2.3); nothing was pushed, merged, built-for-prod, or deployed (D9). Every step
below is **user-owned** — F6 ships via the upstream HGNC release process; this
runbook is the handover artifact, not an automation.

## 1. What F6 shipped (one screen)

1. **Path URLs serve** (D1/D2, Task 1): Apache subtree-scoped fallback-to-shell for
   `/data/gene-symbol-report/*` — `FallbackResource /data/gene-symbol-report/index.html`
   scoped to the report directory in the dev conf (`server/conf.d/jekyll.conf`) and
   mirrored in the live conf (`conf.d/live_templ.conf`). Deep path URLs return 200
   with the SPA shell; real files still serve directly; `/data/genegroup/*` stays 404
   (scope pin — no fallback outside the report subtree; legacy rewrites untouched).
2. **Legacy converter + path seeding** (D3, Task 2): `path-bridge.policy.js` +
   `path-bridge.run.js` inside the symbol-report bundle source. Legacy
   `#!/hgnc_id/HGNC:n` and `#!/symbol/<sym>` links convert **on load, client-side** to
   the path form (`history.replaceState`, one history entry, instant — D8; no
   html5Mode, ever). Clean path URLs seed the SPA route so reports render at the
   clean URL.
3. **Canonical flip** (D5, Tasks 3+5b): per-record self-referencing path-form
   `rel=canonical` = `<origin>/data/gene-symbol-report/hgnc_id/<resolved ID>` —
   origin-reflecting, never a hard-coded host (C7); symbol forms dedupe onto the ID
   path form byte-identically; error / notFound / garbage arrivals **clear** the
   canonical (zero tags).
4. **Per-record `<title>`** (D6, Task 4): `<symbol> (HGNC:<n>) | HUGO Gene
   Nomenclature Committee`; when the symbol is absent/empty (withdrawn entries):
   `HGNC:<n> | HUGO Gene Nomenclature Committee`.
5. **Unknown-ID handling** (D4, Task 5): unknown numeric IDs (CGI 204 soft-404), the
   error state, and unparseable report subpaths carry exactly-one
   `<meta name="robots" content="noindex">` and **zero** canonicals — never an
   indexable contentless 200. Valid records carry **no** noindex (hard negative).

Legacy `#!` fragment links keep resolving by construction — fragments never reach the
server and the shell 200s identically (D8(i)). The converter is the
backlink-preservation mechanism; **no server 301 exists or may be assumed for
fragment URLs** (D8(iv)).

## 2. Handover state (factual)

### 2.1 Branch surfaces (D9)

| Surface | Branch | Base | F6 commits | Containment |
|---|---|---|---|---|
| `../hgnc-website-dev-stack` (root repo) | `f6-path-urls` | `hgnc-dev` | 5 (harness `scripts/r5c/f6-path-urls.mjs` cases A–H; superseded `symbol-canonical.mjs`; submodule refs) | clean tree at handover |
| `../hgnc-website-dev-stack/server` (container-repo checkout) | `f6-path-urls` | `hgnc-dev` | 6 — `4c56973` T1 dev conf, `bfa7670` T2 path-bridge, `8489ab0` T3 canonical, `7e5073a` T4 title, `73c8e93` T5 noindex, `af57b11` T5b canonical amendment | clean tree at handover |
| `../hgnc-website-container` (deploy repo) | `f6-path-urls` | freshly fetched `origin/hgnc-live` | exactly 1 — `9b982f7` | `git diff --stat origin/hgnc-live...HEAD` = exactly `conf.d/live_templ.conf` (+16) |

The `hgnc-live` submodule pointer in `../hgnc-website-container` stays at its
committed value `8d00848` — F6 does **not** touch the submodule; promotion to it is
the upstream release process. T6 authored exactly one file: this runbook.

**Commit mechanics for this file (disclosed at handover):** the dev-stack root's
`.gitignore` ignores the whole `.ai/` tree (line 16; all prior-project
`.ai/specs/*.md` are likewise untracked — `git ls-files .ai` is empty). The runbook
therefore does **not** appear in `git status --porcelain`, and the handover tree
reads clean with it present. To commit it, either
`git add -f .ai/runbooks/f6-gene-report-url-migration.md` or amend `.gitignore`
first — a user-side house-style call (F6 makes no `.gitignore` change; it is
outside the task's Files list).

> **Post-remediation state (2026-11-16, F6 gate round 2; this block
> governs — §2.3/§3/§5 snapshots above are T6-close historical state):**
> server branch adds `80a1b81` (P2-A title reset) + `f35510c` (P2-B
> hash-independent noindex capture) — **8 commits total**; root adds
> `79cd910`, `fed76ef`, `42f8c8b`, `8d53a0b` (remediation) plus this
> runbook commit — **11 including it**. Current gates: karma 102/102,
> f6-path-urls 11/11 (A–K), symbol-canonical 12/12, group-canonical 7/7,
> prove 6 files/31 tests, site-maps 301. File-set containment unchanged
> (remediation = pure insertions into already-sanctioned files).
> *[Corrected 2026-11-16, F6 gate round 3 (P3-A/P3-B; record-only): the
> root count above is wrong — `9d25440..f6-path-urls` is **12 commits**,
> not 11: the named list omits `63aec8c` (the Task-2 pointer chore
> recording server `80a1b81` into the root submodule). And "pure
> insertions" overstates `f35510c`: its `index.js` edit is +32/−16 —
> the only deletions are the old capture seam it replaces (the site-maps
> ledger's gate-remediation T3 row is the precise record). File-set
> containment (13 server / 4 root files) is unaffected and stands.]*

### 2.2 Push state (recorded; do not change without user instruction)

Recorded at handover (orchestrator):

> dev-stack root and server f6-path-urls each track origin/f6-path-urls and are
> equal with it (pushed at some point — user-side backup, presumed);
> ../hgnc-website-container f6-path-urls tracks origin/hgnc-live (ahead 1, NOT
> pushed as a branch; a stale origin/f6-path-urls backup exists remotely, 3 commits
> behind local).

Observed at T6 close (re-verify with these commands):

1. `git -C ../hgnc-website-dev-stack rev-list --left-right --count origin/f6-path-urls...HEAD` → `0	0` (equal).
2. `git -C ../hgnc-website-dev-stack/server rev-list --left-right --count origin/f6-path-urls...HEAD` → `0	0` (equal).
3. `git -C ../hgnc-website-container branch -vv | grep '^\*'` → `f6-path-urls 9b982f7 [origin/hgnc-live: ahead 1]`.
4. Both container-repo checkouts share the remote `HGNC/hgnc-website-container`;
   its remote `f6-path-urls` ref holds the **server** lineage tip `af57b11` (equal
   with the server checkout) — it is not a backup of the container branch, whose
   `hgnc-live`-based lineage is wholly divergent from it.

### 2.3 Gates-green summary at T6 close

Chain run from the site-maps cwd (Task 6 Verify; see the spec's Commands):

```
cd ../hgnc-website-dev-stack && ./scripts/stack-proof.sh \
  && node scripts/r5c/group-canonical.mjs \
  && node scripts/r5c/symbol-canonical.mjs \
  && node scripts/r5c/f6-path-urls.mjs \
  && cd server/hgnc && FIREFOX_BIN=/Applications/Firefox.app/Contents/MacOS/firefox \
       npx karma start karma-canonical.conf.js \
  && cd app && prove -l t/*.t \
  && git -C ../../.. status --porcelain \
  && git -C .. status --porcelain \
  && git -C ../../../hgnc-website-container status --porcelain
```

Results at handover:

1. `stack-proof.sh` — **PROOF PASSED** (mysql healthy + `pub_hgnc`; `:8079` 2xx;
   prove green host-side `Files=6, Tests=31` and in-container `Files=6, Tests=25`,
   DB-leg pins executed).
2. `group-canonical.mjs` — **7/7** (genegroup untouched — the regression proof that
   F6 changed nothing outside the report subtree).
3. `symbol-canonical.mjs` — **12/12** (A–L; superseded to path-form expectations, T3).
4. `f6-path-urls.mjs` — **8/8** (A–H: converter, seeding, canonical+dedupe, title,
   unknown-ID noindex, garbage noindex, valid-record hard negative).
5. Scoped karma — **TOTAL: 101 SUCCESS** (7 spec files incl. the four F6 specs:
   path-bridge, canonical, title, noindex).
6. `prove -l t/*.t` — **All tests successful. Files=6, Tests=31 … Result: PASS**.
7. Tree legs: root and server porcelain empty (exit 0). The chain's literal third
   leg `git -C ../../../hgnc-website-container …` fails with `fatal: cannot change
   to '../../../hgnc-website-container': No such file or directory` — a spec-literal
   path artifact (the relative path resolves inside the dev-stack, not to the
   sibling checkout), not a gate failure; the corrected check from the site-maps
   cwd (`git -C ../hgnc-website-dev-stack status --porcelain && git -C
   ../hgnc-website-dev-stack/server status --porcelain && git -C
   ../hgnc-website-container status --porcelain`) exits 0 with all three trees
   clean. A pm-side spec amendment is being surfaced for the literal.
8. `git -C ../hgnc-website-container log --oneline origin/hgnc-live..HEAD` → exactly
   `9b982f7` (T1).

T6 touched zero application JS — markdown only; no in-container bundle rebuild was
run or needed (rebuild is required only after app-JS edits).

### 2.4 site-maps repo

Untouched by F6 (zero code changes; the split boundary). At T6 close: on `main`,
clean tree, full suite `uv run pytest -q` → **301 passed** (baseline unchanged).

## 3. Deploy path (user-owned — three surfaces)

Deploy in the upstream HGNC release process, promoting **all three** F6 surfaces
together (the live conf fallback and the app JS are mutually dependent: the app JS
seeds routes from path URLs that only serve 200 once the conf is live; the conf
alone is harmless — it just serves the shell at deep paths).

1. **Site JS/conf source** — the dev-stack `server/` F6 commits (`4c56973` dev
   conf, `bfa7670` T2 path-bridge, `8489ab0` T3 canonical flip, `7e5073a` T4 title,
   `73c8e93` T5 noindex, `af57b11` T5b amendment; plus the karma conf listing)
   ride the `hgnc-dev`-branch lineage into production through your normal upstream
   HGNC release process: **build** (gulp/browserify produces the `-bf.js` bundles —
   the F6 modules are durable bundle *source*, D3, so they survive every rebuild)
   and **promote** the built site into the `hgnc-live` submodule (`cloud-live`
   branch) as usual. F6 never touched the submodule.
2. **Live Apache conf** — merge `../hgnc-website-container` branch `f6-path-urls`
   (the single commit `9b982f7`; diff vs `origin/hgnc-live` = exactly
   `conf.d/live_templ.conf` +16 lines, the scoped `FallbackResource`) into
   `hgnc-live` per your container-repo process. Nothing else in that conf changed:
   legacy rewrites (`/biomart`, `/rest`, `/vgnc`), `ErrorDocument`,
   `DocumentRoot`, `cgi-bin` are untouched.
3. **Container image build + deploy** — build and deploy the container image
   (`Dockerfile` `FROM ubuntu/apache2`, `build.sh`) per the upstream process. F6
   adds **zero infrastructure**: no terraform, no LB change, no robots.txt change,
   no new service (D7 — F6b dropped).

**Mandatory disclosure (m8 / spec Boundaries-Always): every deploy re-fires the F3
Eventarc trigger** (it fires on every site-revision deploy). Fires that arrive
before F8 admission run against the **old manifest — harmless**; post-F8-admission
fires read live via F7. Apply-order invariants #1–#3 stand: R11 must be applied
before any admission-carrying deploy; the narrowest slice must be proven end-to-end
before admission scales (§4.1 below is the mechanism half of invariant #3; F8's
live-read population check is the other half).

## 4. Post-deploy probes (settle-at-live — the F3/F4 pattern)

Run after the deploy settles. These probes are the live half of F6's acceptance
(Success Criteria, third bullet) and the mechanism half of apply-order invariant #3.

### 4.0 Methodology — pinned

- **HTTP status + body-head per probe, never body-head alone.** The site's 404 page
  carries a full styled HTML body (modern doctype + GTM) — body shape alone never
  proves anything, and autoindex detection (bare `/useful/`, `/tools/` return 200 as
  `mod_autoindex` listings) must combine status with the body head
  (inventory §6.1 P2b note). A valid content page head starts `<!DOCTYPE html>` and
  carries `lang="en"` + the Google Tag Manager script; an autoindex head starts
  `<!DOCTYPE HTML PUBLIC "-//W3C//DTD HTML 3.2 Final//EN">` with `<title>Index of …`.
- Gene-report observables (title / canonical / noindex / address-bar conversion)
  are **JS-rendered** — `curl` sees only the shell (raw GET carries zero canonicals,
  pre-JS purity). Use a JS-executing probe: browser DevTools, or the Playwright
  snippet in §4.1 from the dev-stack root (existing dependency — nothing to install).
- Probe **both apex and www** wherever the observable is host-relevant: the site's
  canonical posture is origin-reflecting (D5, C7), so a www-served record
  self-canonicalizes `www` and an apex-served record self-canonicalizes apex —
  both are correct; neither must cross-point.

### 4.1 Narrowest-slice gene probe set (invariant #3, mechanism half)

**Probe set** (record what you ran in the probe log):

1. Approved pair 1: `HGNC:5` / `A1BG`.
2. Approved pair 2: `HGNC:11998` / `TP53`.
3. **One withdrawn entry, picked from the source table at probe time** (do not
   pre-pin a row): pick the numerically lowest `gd_hgnc_id` with
   `gd_status = 'Entry Withdrawn'` visible to you at probe time (via your DB access
   path to `g4public_<suffix>.pub_hgnc`, or equivalently the first withdrawn entry
   in the site's own data export / search tool); write the picked `HGNC:<n>` into
   the probe log. This record probes the D6 no-symbol title fallback under live data.
4. Unknown numeric: `HGNC:99999999`.
5. Garbage subpath: `/data/gene-symbol-report/not-a-route`.
5a. Hash-carrying garbage (F6 gate round-2 addition; harness case J's live
    twin): `/data/gene-symbol-report/not-a-route#!/foo` — rendered
    observables pinned (exactly one `noindex`, zero canonicals); address bar
    not pinned — record as observed (settle-at-live).
6. Legacy fragment URL: `/data/gene-symbol-report/#!/hgnc_id/HGNC:5`.
7. Negative scope: `/data/genegroup/group/2` (must stay **404** — no genegroup
   fallback exists or may be added; Boundaries-Always).
   [Record-only annotation, 2026-12-02 — F11 (spec
   `.ai/specs/f11-genegroup-path-urls.md`, D2's disclosed supersession; spec
   Correction (3), user-ratified 2026-11-30): the row's 404 expectation is
   superseded by F11's Task-1 genegroup subtree fallback, now shipped in the
   live-conf lineage — the URL serves the SPA shell **200** with the
   client-side garbage-class `noindex` and zero canonicals (two-segment
   subpath → unparseable → root boot). The superseding probe row, with the
   expected-value table, is the F11 runbook §4.1's `group/2` row:
   `../hgnc-website-dev-stack/.ai/runbooks/f11-genegroup-path-urls.md`.
   The row text above stands verbatim as the shipped record; the scope rule
   it encoded now reads "no fallback outside the two report subtrees"
   (F6's + F11's). The status-legs `expected: 404` curl block below is
   historical apparatus of the shipped row and stands byte-untouched.]

**Status legs** (`curl`, no redirect-following — expected codes):

```sh
for p in \
  /data/gene-symbol-report/hgnc_id/HGNC:5 \
  /data/gene-symbol-report/hgnc_id/HGNC:11998 \
  /data/gene-symbol-report/hgnc_id/HGNC:99999999 \
  /data/gene-symbol-report/not-a-route \
  /data/gene-symbol-report/ ; do
  printf '%-64s ' "https://genenames.org${p}"; \
  curl -s -o /dev/null -w '%{http_code}\n' "https://genenames.org${p}"; \
done
# expected: 200 200 200 200 200  (all serve the SPA shell; content is JS-rendered)
curl -s -o /dev/null -w '%{http_code}\n' https://genenames.org/data/genegroup/group/2
# expected: 404  (negative scope probe — apex and www)
```

**Rendered observables** — from `../hgnc-website-dev-stack` (existing Playwright +
system Chrome; nothing to install):

```sh
cd ../hgnc-website-dev-stack && node --input-type=module -e '
import { chromium } from "playwright";
const targets = [
  "https://genenames.org/data/gene-symbol-report/hgnc_id/HGNC:5",
  "https://genenames.org/data/gene-symbol-report/hgnc_id/HGNC:11998",
  // replace with the withdrawn entry picked above:
  "https://genenames.org/data/gene-symbol-report/hgnc_id/HGNC:<withdrawn-pick>",
  "https://genenames.org/data/gene-symbol-report/hgnc_id/HGNC:99999999",
  "https://genenames.org/data/gene-symbol-report/not-a-route",
  "https://genenames.org/data/gene-symbol-report/#!/hgnc_id/HGNC:5",
  "https://www.genenames.org/data/gene-symbol-report/hgnc_id/HGNC:5",
];
const browser = await chromium.launch({ channel: "chrome" });
const page = await browser.newPage();
for (const url of targets) {
  await page.goto(url, { timeout: 30000, waitUntil: "load" });
  await page.waitForTimeout(2500); // allow route resolution + metadata settle
  console.log(JSON.stringify({
    loaded: url,
    bar: page.url(),
    title: await page.title(),
    canonical: await page.$$eval("link[rel=canonical]", els => els.map(e => e.getAttribute("href"))),
    robots: await page.$$eval("meta[name=robots]", els => els.map(e => e.getAttribute("content"))),
  }));
}
await browser.close();'
```

**Expected per URL** (fail the probe on any miss):

| Probe | Address bar | `<title>` | canonical | robots |
|---|---|---|---|---|
| `HGNC:5` (apex) | unchanged path URL | `A1BG (HGNC:5) \| HUGO Gene Nomenclature Committee` (D6) | exactly one, byte-exact `https://genenames.org/data/gene-symbol-report/hgnc_id/HGNC:5` | none |
| `HGNC:11998` (apex) | unchanged | `TP53 (HGNC:11998) \| HUGO Gene Nomenclature Committee` | exactly one, byte-exact the URL | none |
| withdrawn pick (apex) | unchanged | D6 composition live for that record — symbol form if the record serves a symbol, else the withdrawn fallback `HGNC:<n> \| HUGO Gene Nomenclature Committee` | exactly one, byte-exact the URL | none |
| `HGNC:99999999` | unchanged | `Gene symbol report \| HUGO Gene Nomenclature Committee` (shell's static singular title — D6 pins notFound unchanged) | **zero** canonical tags | exactly one `noindex` |
| garbage subpath | unchanged | `Gene symbol reports \| HUGO Gene Nomenclature Committee` (plural root title — app booted to root) | **zero** canonical tags | exactly one `noindex` |
| hash-carrying garbage (`not-a-route#!/foo`, row 5a) | not pinned — record as observed (settle-at-live) | `Gene symbol reports \| HUGO Gene Nomenclature Committee` (root boot, plural static — same as garbage subpath) | **zero** canonical tags | exactly one `noindex` |
| legacy `#!/hgnc_id/HGNC:5` | **converts on load** to `https://genenames.org/data/gene-symbol-report/hgnc_id/HGNC:5` (D8 — the converter is the acceptance observable, never legacy deindexing) | as the `HGNC:5` row | as the `HGNC:5` row | none |
| `HGNC:5` on **www** | unchanged | same title | exactly one, byte-exact `https://www.genenames.org/data/gene-symbol-report/hgnc_id/HGNC:5` (origin-reflecting posture, D5/C7 — the site's own www posture) | none |

> **Residual (re-disclosed 2026-11-16, F6 gate round-1 CR-P3; record-only):** a
> hash-present non-base arrival (e.g.
> `/data/gene-symbol-report/not-a-route#!/hgnc_id/HGNC:5`) renders the valid
> record with title/noindex/canonical all verified correct (probe, 2026-11-16),
> but the address bar settles on the garbage-prefixed hybrid
> `/data/gene-symbol-report/not-a-route/hgnc_id/HGNC:5` — probe-verified harm
> is cosmetic-for-crawlers (canonical dominance). Fixing it needs a
> `pathBridgeDecision`-internal basePath-derivation change (wider blast radius:
> every fragment load's re-flip target, the hashchange mid-transition
> base-restore, seeding) — ruled out this round. The garbage-row expectations
> above stand unchanged; the hybrid bar is a known residual, not a probe
> failure.

> **TE-P3-4 — settle-at-live residual (disclosed 2026-11-16, F6 gate round
> 2):** in-app fragment navigation and back/forward traversal
> (hashchange/popstate re-flip) are untested at every tier; disclosed
> in-code at `path-bridge.run.js:69-72`. At the first post-deploy run,
> settle live: walk one in-app fragment jump and one back/forward
> traversal and watch the address bar. (The round-1 "runbook-disclosed"
> label predates this line — see the spec's dated annotation.)

Also confirm the report **content** rendered for the valid records (an `h1.gene-symbol`
heading with the symbol — the harness's settled observable), and the notFound UI text
("able to find this symbol report") for the unknown numeric.

### 4.2 Pattern-class regression probe — one representative per class (20)

The F6 fallback must not disturb any existing URL surface. Probe one representative
per F1-admitted class — the 15 manifest classes (`src/sitemap_gen/manifests/genenames-org.toml`;
inventory §6.3 rows 1–12 with row 11 split into useful-links + useful-instructions,
plus row 15 PDFs and row 17 live-wins hcop) **plus the five admitted landings**
(rows 18–22) = 20 representatives. Standing exclusions stay excluded (SPA shells
row 13, `/errors/*` row 14, `BingSiteAuth.xml` row 16).

```sh
for p in \
  "/" \
  "/about/guidelines/" \
  "/about/privacy/requests-feedback/" \
  "/help/faq/" \
  "/news/announcements/2020/02/26/Alliance-of-Genomic-Resources-cross-references-now-in-REST/" \
  "/news/newsletters/2018/05/11/HGNC-Newsletter-Spring-2018/" \
  "/news/" \
  "/download/" \
  "/download/archive/monthly/json/" \
  "/contact/feedback/" \
  "/useful/links/journals/" \
  "/useful/instructions-to-authors/" \
  "/tools/hcop/" \
  "/files/2000-07-01-Nome-News-Issue-1.pdf" \
  "/download/hcop/tsv/" \
  "/about/" \
  "/help/" \
  "/news/announcements/" \
  "/news/newsletters/" \
  "/useful/links/" ; do
  code=$(curl -s -o /tmp/f6-probe-body -w '%{http_code}' "https://genenames.org${p}"); \
  head1=$(head -c 60 /tmp/f6-probe-body | tr -d "\n"); \
  printf '%s  %s  %s\n' "${code}" "${p}" "${head1}"; \
done
```

| # | Representative | Class (manifest id) | §6.3 row | Expected |
|---|---|---|---|---|
| 1 | `/` | home | 1 | 200 + modern doctype head |
| 2 | `/about/guidelines/` | about-topic | 2 | 200 + content head |
| 3 | `/about/privacy/requests-feedback/` | about-subpage | 3 | 200 + content head |
| 4 | `/help/faq/` | help-topic | 4 | 200 + content head |
| 5 | `/news/announcements/2020/02/26/Alliance-of-Genomic-Resources-cross-references-now-in-REST/` | news-announcement | 5 | 200 + content head |
| 6 | `/news/newsletters/2018/05/11/HGNC-Newsletter-Spring-2018/` | news-newsletter | 6 | 200 + content head |
| 7 | `/news/` | news-index | 7 | 200 + content head |
| 8 | `/download/` | download-page | 8 | 200 + content head |
| 9 | `/download/archive/monthly/json/` | download-archive | 9 | 200 + **built page** head (not a listing) |
| 10 | `/contact/feedback/` | contact-page | 10 | 200 + content head |
| 11 | `/useful/links/journals/` | useful-links | 11 (split) | 200 + content head |
| 12 | `/useful/instructions-to-authors/` | useful-instructions | 11 (split) | 200 + content head |
| 13 | `/tools/hcop/` | tools-page | 12 | 200 + content head |
| 14 | `/files/2000-07-01-Nome-News-Issue-1.pdf` | files-pdf | 15 | 200 + `%PDF` head |
| 15 | `/download/hcop/tsv/` | download-hcop-tsv | 17 | 200 + content head (live-wins page) |
| 16 | `/about/` | landing | 18 | 200 + content head, **not** an autoindex |
| 17 | `/help/` | landing | 19 | 200 + content head, not an autoindex |
| 18 | `/news/announcements/` | landing | 20 | 200 + content head, not an autoindex |
| 19 | `/news/newsletters/` | landing | 21 | 200 + content head, not an autoindex |
| 20 | `/useful/links/` | landing | 22 | 200 + content head, not an autoindex |

Content head = `<!DOCTYPE html>` + `lang="en"` + GTM; **fail** on any non-200, on
the autoindex signature (`Index of …` / HTML-3.2-Final doctype), or on the styled-404
body (status governs). Optionally re-run the loop against `www.genenames.org` —
both hosts serve; apex is the indexed contract.

## 5. Rollback

No terraform is involved in any F6 change (zero infrastructure — D7); rollback is
purely source + image:

1. **Live conf** — `git revert 9b982f7` on `hgnc-live` in `../hgnc-website-container`
   (or drop the merge from §3 step 2), rebuild/redeploy the image per the upstream
   process. Effect: deep path URLs 404 again; legacy `#!` links keep working by
   construction (the shell 200s — D8(i)); nothing else in the conf was touched.
2. **App JS** — `git revert` the dev-stack `server/` F6 commits (`4c56973`, `bfa7670`,
   `8489ab0`, `7e5073a`, `73c8e93`, `af57b11` — or revert to the pre-F6 `hgnc-dev`
   source state) and rebuild/promote through the same upstream process. Effect:
   fragment-form canonicals and the static title return; legacy URLs never broke.
3. **Or redeploy the prior container image** — the fastest full rollback if the
   image carries both conf and site tree (deploy is idempotent to your process;
   every such deploy re-fires the F3 trigger — harmless pre-F8, per §3).
4. The dev-stack root harness commits are test-only; reverting them is optional and
   never blocks a production rollback.

## 6. Recorded revisit trigger (D7 / ADR 0003 A12)

> **Search Console shows material indexing lag at gene scale post-launch →
> F6b-class reconsideration (rendering stopgap tier).**

OQ5 = (a) client-rendered content + per-record metadata; F6b (dynamic /
self-hosted pre-rendering) is **dropped** (D7). The trigger above is the standing
clause under which F6b-class work is reconsidered. ADR 0003 already carries the
dated annotation recording this (pm-side, landed with the spec-approval docs
commit); this runbook restates the trigger for the operator. Watch Search Console
coverage at gene scale after F8 admits the gene URLs.

## 7. Guardrails that survive handover

- `/data/genegroup/*` stays 404 — no fallback, rewrite, or route outside
  `/data/gene-symbol-report/*`; never touch the legacy rewrites (`/biomart`,
  `/rest`, `/vgnc`).
- Never enable `html5Mode`; the converter is the only legacy→path mechanism (D3).
- Canonical/title/converter code builds URLs only from passed-in origin/pathname —
  never a hard-coded host (C7).
- Valid records never carry `noindex`; error/notFound/garbage views never carry a
  canonical (D4/D5).
- F6 emits no sitemap — gene-URL admission is F8, gated on these live probes
  (pattern-class 200-proof with content bar, never status alone).
- robots.txt, the `hgnc-live` submodule pointer, terraform, and LB config are
  untouched by F6 and must stay so.

## 8. Diagnosis — live-incident post-settle self-navigation to the `#!/` bare-base degenerate

> Diagnosis block of record — diagnosis amended 2026-11-19 (F6 live-race
> remediation Task 1, spec `.ai/specs/f6-live-race-remediation.md`, site-maps
> repo; docs-first: this record precedes any hardening feat commit). Record-only
> addendum: every section above is verbatim-untouched. The reproduction below was
> observed **ad hoc** with an uncommitted scratch Playwright probe
> (`/tmp/f6-race-diagnosis-probe.mjs`, outside both repos, nothing added to any
> `git status`); **no behavioral RED is committed** — the deterministic committed
> RED lands with Task 2's harness case L, which consumes this battery verbatim
> (docs-class task; F3-T1 precedent, sanctioned by the spec's Testing Strategy
> — says so honestly).

**Incident (site-maps ledger `.ai/tasks.md` row 938, 2026-11-19):** on the
deployed revision (promotion `5272a5391` on cloud-live, image
`2026-11-19T11.13.10`), gene-report pages **self-navigated to the `#!/`
bare-base degenerate ~36s after load** (user observation on HGNC:1097; GA
beacon flip at ~36s with self-referencing referrer = self-navigation; console
showed fragment-form URLs at manifest-fetch errors). Live window closed by
rollback (tfvars image → `2026-11-10T15.50.22`, `live` pushed @ `dd76d98`;
conf merge `9b982f7` retained as harmless). pm identification: the
T2-recorded **guard-gap race** — a late digest after the 250ms debounce
closes re-enters the `LocationHashbangUrl.$$parse` degenerate.

### 8.1 Dev-harness reproduction (probe, 2026-11-19, unmodified ship-run bundle at `:8079`)

Battery: a settled `HGNC:5` path-URL page — byte-exact bar at
`http://localhost:8079/data/gene-symbol-report/hgnc_id/HGNC:5`, connected
`h1.gene-symbol` ("A1BG"), D6 title — then one trigger per leg, **each leg on
a fresh page load** (unambiguous attribution), each followed by a 10s
stability window polling address bar / `h1.gene-symbol` / `document.title`
every 500ms. Baseline immediately before: `node scripts/r5c/f6-path-urls.mjs`
→ **11/11 (A–K)** all green (one earlier run of the same harness this session
failed case A with the incident signature and passed on immediate re-run —
see 8.3). Leg results:

| Leg | Trigger | Reproduced | First deviation | Observables |
|---|---|---|---|---|
| 0 | control — no trigger | — | none in 10s | settled state holds (post-settle quiescence absent an event) |
| a | synthetic `HashChangeEvent` dispatch (`window.dispatchEvent(new HashChangeEvent('hashchange'))`) | **YES** | +18ms | bar leaves byte-exact path form → `#!/` bare-base; h1 detaches; title resets to plural root |
| b | synthetic `PopStateEvent` dispatch (`window.dispatchEvent(new PopStateEvent('popstate'))`) | **YES** | +11ms | same as leg a |
| c | `location.hash = ''` | no — no-op | none in 10s | no hashchange fires (no fragment to clear); bar/h1/title hold byte-exact |
| d | `location.hash = '#!/'` | **YES** | +14ms | same as leg a |

**Degenerate URL form observed:**
`http://localhost:8079/data/gene-symbol-report/#!/` — the `#!/` bare-base
form of ledger 938, byte-identical. The page fully self-navigates away from
the record at its canonical URL: report DOM replaced by the root view (h1
gone), `document.title` reset to `Gene symbol reports | HUGO Gene Nomenclature
Committee` (plural root), bar off the path form. All three reproducing legs
were already fully degenerate at the **first post-trigger poll (≤18ms)**: the
mechanism is synchronous with the event — the live ~36s latency was the
TRIGGER's, not the mechanism's (some real-world post-settle
hashchange/popstate-class event fired ~36s after load; the GA beacon flip AT
~36s is the self-navigation itself).

### 8.2 Two-beat mechanism (source-verified this session against the vendored AngularJS 1.8.3 — `server/hgnc/node_modules/angular/angular.js` of this tree; every cite below re-read, not relayed)

1. **Cache delta — the guard gap.** The shipped re-flip is a raw
   `window.history.replaceState` (`path-bridge.run.js`, `flipTo` — sets
   `firstFlipLanded` and flips silently). It bypasses `$browser`'s URL cache:
   the `lastBrowserUrl` closure (`angular.js:6630`) is updated only by the
   `self.url()` setter (`:6690`) or by `fireStateOrUrlChange` (`:6773`).
   Post-flip, `lastBrowserUrl` still holds the pre-flip fragment/hybrid URL
   while `location.href` holds the path form — a standing delta that **any**
   later `hashchange`/`popstate` observes: Angular's listeners
   (`:6809`/`:6811`, `cacheStateAndFireUrlChange`) run `fireStateOrUrlChange`
   (`:6765`), which sees `lastBrowserUrl !== self.url()` and pushes the
   current URL to the `onUrlChange` listeners. The 250ms debounce only sizes
   how long after the last app-side sighting the flip lands; it cannot retire
   this delta — any event, however late, observes it (structurally the
   guard-gap, for ANY post-flip event). Second, bridge-side entry: the
   capture-phase `hashchange` restore in `path-bridge.run.js` fires on any
   post-`firstFlipLanded` hashchange because the settled pathname
   (`basePath + subpath`) never equals `basePath`, rewriting
   `basePath + location.hash` — hash-writing events reach bare-base forms
   through it too (leg d).
2. **`$$parse` poison → write lands the degenerate form.** The `$location`
   `onUrlChange` callback (`:15446–15474`) runs `$location.$$parse(newUrl)`
   (`:15458`) with newUrl = the path-form URL **before** broadcasting
   `$locationChangeStart` (`:15461`). `LocationHashbangUrl.$$parse` (`:14702`)
   maps a base-stripped remainder that is not `#`-prefixed, in non-html5
   mode, to `withoutHashUrl = ''` (`:14723` — the degenerate); `$$compose`
   (`:14855–14859`) recomposes `absUrl() = $$normalizeUrl('') = appBase`
   (`:14772–14774`) — the model now holds the bare base with no route. The
   `if ($location.absUrl() !== newUrl) return;` early-return (`:15466`) then
   bypasses the `defaultPrevented` restore (a `$locationChangeStart` veto is
   structurally too late — the poison lands before any listener can speak),
   and the following digest's `$locationWatch` write commits the model to the
   browser; the router's `$urlRouterProvider.otherwise('/')`
   (`symbol-report.config.js:43`) lands the app at its hashbang root
   (`appBase + '#!/'` under the pinned `hashPrefix('!')`) — the observed
   `#!/` bare-base degenerate. Full-document `location.replace` is the
   `sameBase` setter branch (`:6689`–`:6705`) — the reason the shipped raw
   `replaceState` flip (not a `$browser.url()` write) is correct and stays.

### 8.3 Corroboration and trigger identity

- **Spontaneous manifestation (same session, no synthetic trigger):** the
  first `f6-path-urls.mjs` run failed case A (legacy `#!/hgnc_id/HGNC:5`
  load) with the incident signature — bar
  `http://localhost:8079/data/gene-symbol-report/#!/`, plural root title,
  report never rendered; the immediate re-run passed 11/11. The race is live
  in the dev harness and timing-dependent — it manifests in whichever digest
  loses the ordering, at load time (case A's window) or post-settle (the
  battery legs above).
- **Live-trigger identity: `[Inferred]`** — not provable from the dev
  reproduction. The live trigger was some real-world post-settle
  hashchange/popstate-class event ~36s after load; the battery shows the
  entry class is wide (two observer-class + one write-class trigger
  reproduce it). The Task-2 hardening (R1 parse-seam guard + R2 traversal
  re-seed) is trigger-agnostic by construction: it closes the seam the delta
  feeds, for any late event.

### 8.4 Pin for Task 2 (harness case L)

Task 2's case L consumes **this battery verbatim** as sequential trigger legs
on a settled `HGNC:5` path-URL page: synthetic `HashChangeEvent` dispatch,
synthetic `PopStateEvent` dispatch, `location.hash = ''`, `location.hash =
'#!/'` — each followed by a stability window asserting byte-exact bar,
connected h1, unchanged title, single canonical, no noindex. Reproducing
legs pinned this session: **a, b, d** (observables: bar leaves the byte-exact
path form → `#!/` bare-base; h1 detaches; title resets to the plural root;
≤18ms post-trigger). Leg c pins the benign twin (must stay byte-exact; it
already does pre-hardening). Post-hardening, every leg — a through d — must
hold the settled state byte-identically.

## 9. Re-deploy amendment — F6 live-race remediation close (2026-11-19)

> **Record-only addendum — amended 2026-11-19 (F6 live-race remediation
> Task 5; spec `.ai/specs/f6-live-race-remediation.md`, site-maps repo;
> §8-precedent convention): every section above — including §3 and §4.1 —
> is verbatim-untouched; the dated addenda below amend them.** This block
> closes the remediation's runbook half: the re-deploy recipe (§9.1), the
> extended live probe set (§9.2 — the §4.1 additive rows), TE-P3-4's closure
> (§9.3), and the F8 unblock statement (§9.4), plus one correction of
> record (§9.5). Nothing here changes ownership: every step remains
> user-owned (§3's preamble governs); the project pushed, merged, promoted,
> built-for-prod, and deployed nothing (§8's incident facts, cited below,
> are the user-run release flow's).

### 9.1 §3 addendum — the re-deploy (amends the deploy path above)

The remediation ships **no new deploy mechanics**: re-promotion and
redeploy ride the established §3 flow unchanged — build → promote →
container image → terraform apply, upstream-release-owned throughout — with
two build-output changes and one already-recorded carry-over:

1. **The amd64 build flag is standing practice.** The incident deploy
   (ledger row 938; §8 above) pins the lesson: promotion `5272a5391` landed
   on cloud-live, but **image-1 was rejected by Cloud Run — an arm64 image
   built on Apple Silicon ("manifest must support amd64")**; the working
   rebuild used `--platform linux/amd64` (image tag `2026-11-19T11.13.10`).
   Every subsequent image build carries the flag.
2. **`site.webmanifest` now rides the build output.** Task 4's disposition
   (spec W1): the dist chain's `copyAdmDist` gained the extension-scoped
   glob `app/img/**/*.{ico,webmanifest}` (server commit `38d5dad`), so
   `img/hgnc/favicon/site.webmanifest` — emitted as
   `<link rel="manifest">` by every shell layout and previously **404ing
   live** — and its same-class sibling `favicon.ico` (referenced by
   `app/_includes/meta-tags.html:5`) reach `dist` through the normal
   build. No manual copy step exists or is needed; the pre-existing 404
   class surfaced by the incident console (not caused by it) closes with
   the next promote.
3. **The conf merge is already retained as harmless.** `9b982f7`
   (`conf.d/live_templ.conf` +16, the scoped `FallbackResource`) survived
   the incident rollback: rollback ran per §5 item 3 — **tfvars image →
   `2026-11-10T15.50.22`, `live` pushed @ `dd76d98`** — moving only the
   image; the fallback conf serves the shell at deep paths regardless and
   broke nothing. The re-deploy therefore re-runs **§3 steps 1 and 3 only**
   (source build+promote; image build with the amd64 flag + deploy);
   §3 step 2 (conf merge) is done. The §3 m8 disclosure governs this deploy
   too: it re-fires the F3 trigger — harmless pre-F8 per §3.

Recorded with it: the incident deploy's **first post-deploy probes are what
found the ~36s self-navigation** (§8's subject) — the extended §4.1 probe
set below (§9.2) is the re-deploy's post-deploy gate, not optional.

### 9.2 §4.1 additive probe rows (extend the narrowest-slice gene probe set above)

Add these rows to the §4.1 probe set on the **redeployed revision** — the
live twins of the remediation's harness cases M/N (methodology:
`scripts/r5c/f6-path-urls.mjs`, cases L/M/N) plus the webmanifest
disposition's live confirmation:

**8. >60s hold — live twin (harness case M's twin, ≥120s live).** Load
`HGNC:5` at the path URL, settle, then observe **continuously for ≥120s**
(the harness soaks a labeled 65s window deliberately spanning the
incident's ~36s latency; the live twin is doubled — spec Corrections
2026-11-19 #3), a poll loop over the real observables — never a fixed
glance. Harness semantics to carry live: h1/title/canonical/noindex are
**strict-continuous** (any deviation is an immediate FAIL — the incident
family); the address bar is **excursion-bounded** — byte-exact at every
poll, brief excursions (the disclosed bar-only reconcile transient,
observed 251–263ms, NOT product-fixed) absorbed iff self-healing within the
2500ms budget; a stall or oscillation is a FAIL. On top of that, watch the
three live-only observables:
   - **excursion count** — count every self-healed excursion (the
     harness's recorded metric the live window is compared against);
   - **GA beacons** — any GA beacon fired per excursion (the incident's own
     signature was a GA beacon flip at the self-navigation);
   - **history-entry growth** — each transient excursion **pushes a history
     entry (~1 per cycle; Task 3 finding, spec Corrections 2026-11-19 #4)**:
     record `history.length` at settle and at window end and compare.

**9. Back/forward walk — live twin (harness case N's twin).** Walk with a
JS-executing probe, recording the address bar + rendered record identity at
**every observed stop**: settle `HGNC:5` at its path URL → in-app fragment
nav (`location.hash = '#!/hgnc_id/HGNC:11998'`) → must settle at the TP53
path URL via the shipped restore+re-flip → `history.back()` → the
(replaceState-mutated) traversed-to entry must re-render the **right
record** at the byte-correct path URL with title/canonical correct and no
degenerate → and, in a fresh arrangement (prior site page → report page),
`history.back()` reaches the prior page directly and `history.forward()`
re-boots the report entry cross-document, rendering the right record at the
byte-correct path URL. **Disclosed (Task 3, empirically pinned — spec
Corrections #4):** `location.hash` writes push history entries, so the
forward stack is truncated after an in-app nav and a forward attempt from a
back stop is observed as a no-op — walk each acceptance clause in the
arrangement where it is real (the harness's two sub-walks, mirrored above);
a pinned expectation is that each stop **holds** byte-correct across a
forward no-op.

**10. `site.webmanifest` → 200.**
`curl -s -o /dev/null -w '%{http_code}\n'
https://genenames.org/img/hgnc/favicon/site.webmanifest` → expected **200**
(previously 404 live; the Task-4 disposition's live confirmation — apex;
www optional per §4.0's both-hosts rule).

### 9.3 TE-P3-4 — closed at the automated tier (2026-11-19, F6 live-race remediation)

The settle-at-live residual disclosed above (§4.1's 2026-11-16 block) is
**closed**: harness cases **L–N** (`scripts/r5c/f6-path-urls.mjs`) now
exercise the full family — **L**: the post-settle re-entry battery
(§8.1's pinned triggers a–d) holds the settled state byte-identically;
**M**: the ≥60s excursion-counted soak; **N**: the back/forward walk —
right record at every observed stop, no degenerate. **The walk's ACTUAL
carrier, on the record** (Task 3's empirical finding from the first ever
exercise of R2 — see `path-bridge.run.js`'s record-only annotation of
2026-11-19, ≈lines 346–369): the stops are carried by **R1's parse
redirect + Angular's own `$locationWatch`/urlRouter sync + the shipped
hashchange restore + re-flip**; **R2's popstate re-seed is the live belt
for the bfcache / no-cache-delta (stale-model) popstate class**, not the
walk's carrier (its dead one-argument guard — found by case N and fixed
under Task 3's contingent clause, user-ratified 2026-11-19 — is disclosed
in that annotation). The automated walk closed the tier; **live
confirmation rides the §9.2 walk twin (row 9) on the redeployed
revision**.

### 9.4 F8 unblock (apply-order invariant #3's re-proof)

**Invariant #3's re-proof = the extended §4.1 probe set (§4.1 above +
§9.2 rows 8–10) green on the redeployed revision.** When it is, F8
gene-class admission may proceed (F8's own live-read population check is
the invariant's other half, unchanged). **Corrections-2026-11-19-#3
disposition rule — applies before F8 admission:** live-confirmed bar
flicker, **any** GA beacon per excursion, **or** history-entry growth →
**follow-up micro-spec BEFORE F8 admission** (invariant #3's re-proof
includes hold quality); live-clean → **record-only closure**. The named
follow-up candidate, if the rule triggers: silencing the standing
model-vs-bar write (the transient's source, per Corrections #3).

### 9.5 Corrections #1 of record — R1's hybrid target is appBase-relative

Recorded alongside the re-deploy addenda per spec Corrections #1
(2026-11-19; found by the worker during Task 2 execution, source-verified +
empirically probed on the live dev harness; user-approved same day): R1's
parse-seam guard redirects report-route path-form parses to the equivalent
hybrid **`appBase + '#!/' + subpath` — appBase-relative, NOT
subtree-base-relative.** On direction-(b) path-URL boots (the deliverable's
own load form) AngularJS sets `appBase = stripHash(initialUrl)` = the
loaded record path (vendored `angular.js:15354`), so a subtree-base hybrid
is indigestible there (`LocationHashbangUrl.$$parse` digests only
appBase/appBaseNoFile-prefixed URLs, `:14703` — every other input takes the
poison branch); the shipped pure export is the two-argument
`pathHrefToReportHybrid(href, baseHref)`, and the run block passes the app
base captured once at run-block time, pre-boot-seed (equal to Angular's
`appBase` by construction). The shipped hardening implements the corrected
form (server commit `593dac2`); this note records it in the deploy record
because the re-deployed bundle is the corrected one.

## 10. F6 post-redeploy live defects — dual diagnosis seed (2026-11-23)

> **Diagnosis-seed block of record — added 2026-11-23 (F6 post-redeploy
> live-defects hotfix Task 1; spec `.ai/specs/f6-post-redeploy-live-defects-hotfix.md`,
> site-maps repo; §8-precedent convention: §1–§9 verbatim-untouched, single EOF
> hunk, docs-first — this record precedes any hotfix feat commit).** The
> reproduction below was observed **ad hoc** with uncommitted scratch
> Playwright probes (`/tmp/f6-t2-throttle-diagnosis.mjs`,
> `/tmp/f6-t1-trigger-pin.mjs`, `/tmp/f6-w1-diag*.mjs` — outside both repos,
> nothing added to any `git status`); **no behavioral RED is committed** — the
> deterministic committed REDs land with Task 2's case O and Task 4's case P,
> which consume this record verbatim (docs-class task; parent-T1/F3-T1
> precedent, sanctioned by the spec's Testing Strategy — says so honestly).

### 10.1 Defect citations and inputs of record

- **Ledger 2026-11-20, row 951 (LIVE-DEFECT REPORT):** slow-network (3G)
  search→gene selection throws `Transition Rejection (type: 2, superseded,
  detail "null")` in `symbol-report-bf.js` via ui-router `_defaultErrorHandler`
  — first observed at `www.genenames.org/tools/search/#!/?query=`;
  reporter attributes "since the URL changes" (F6 + remediation redeploy
  `2026-11-20T16.19.05`).
- **Ledger 2026-11-20, row 952 (LIVE-DEFECT ESCALATION):** the rejection
  renders an **ERROR PAGE** (cut-down error UI, not console-only) on the core
  search→report flow — P1, user-visible, primary journey, live since the
  redeploy, reports plural.
- **Ledger 2026-11-20, row 953 (DEFECT-HANDLING DECISION):** user **HOLD AND
  HOTFIX** — no rollback; Track 2 promoted PRIMARY/P1; Track 1 rides the same
  cycle and redeploy. The optional **prod evidence probe** (exact error-time
  URL, reload-recovery shape under DevTools 3G) was requested there and is
  **NOT provided** — recorded as such; the dev reproduction below supplies the
  error-time URL shape, and the live recovery probe remains Task 6's
  user-owned row. [Observed, not-provided]
- **Ledger 2026-11-23, row 954:** spec pm review APPROVED; this task
  commissioned docs-first.
- Diagnosis target: the **unmodified** served bundle at `:8079` (dist pointer
  `5498f19` — the live-race-remediation promote that redeploy
  `2026-11-20T16.19.05` serves); no rebuild run, none sanctioned.

### 10.2 Track 2 — the throttled search→report error page: reproduction, attribution, pathway classification

**Method `[Confirmed]` (probe, 2026-11-23, 3/3 consecutive reproductions,
fresh context each):** CDP `Network.emulateNetworkConditions` (Fast-3G class
per the spec's env note: `offline=false, latency=400 ms,
downloadThroughput=50 000 B/s, uploadThroughput=50 000 B/s` — 400 kbps each
way, 400 ms RTT) → load `/tools/search/#!/?query=A1BG` → click the first
gene result (`div.search-result a`, href
`/data/gene-symbol-report/#!/hgnc_id/HGNC:5` — the direction-(a) full-page
fragment boot, `search.service.js:40`) → poll the report boot. In-page
instrumentation (probe-side only, zero served-byte changes): `$transitions`
onStart/onSuccess/onError + `$locationChangeStart/Success` + a `$browser.url`
setter wrap registered ahead of the app's own run blocks (via an
`angular.bootstrap` wrapper), `History.prototype.{push,replace}State` wraps,
hashchange/popstate capture listeners, verbatim `console.error` capture.

**Verbatim console signature (captured, matches the live report byte-for-byte
modulo the rejection's own `$id` counter):**

```text
Transition Rejection($id: 1 type: 2, message: The transition has been superseded by a different transition, detail: "null")
```

**The causal trace `[Confirmed]` (page-local ms; run 2 of 3; all three runs
identical in shape, timings ±25 ms):**

| t/ms | beat |
|---|---|
| 70396 | boot commit: initial `$locationChangeStart/Success` (fragment form) |
| 70398 | **T#0 onStart (init)→iReport** `{hgncId: HGNC:5}` — the initial sync transition; its `SymbolReport.getReport` XHR pends (seconds under throttle) |
| 70649 | `history.replaceState → /data/gene-symbol-report/hgnc_id/HGNC:5` — **the bridge's load-time re-flip** (`flipTo`, +253 ms after the boot sighting = the `URL_SETTLE_DEBOUNCE_MS=250` debounce), landing **mid-pending-window** and creating the standing bar-vs-model delta |
| 70814 | `$locationChangeStart(to: path form, from: hybrid)` — a guard digest's `onUrlChange` assimilation of the raw flip: `$$parse(path)` is **R1-redirected** to the hybrid, then the `absUrl() !== newUrl` early-return (angular.js `:15466`) quiesces this beat — no write (the remediation working as designed) |
| 70815 | `$locationChangeStart(to: hybrid, from: path)` + **`$browser.url() SET` hybrid, `replace:false`** + `history.pushState(hybrid)` — the **next** digest's `$locationWatch` commits the model's hybrid to the bar (`urlOrStateChanged`, `:15489`; under direction (a) the hybrid is NOT sameBase vs the flipped path form, so the write takes the history-API branch `:6697–6699` — **a pushed history entry**) |
| 70826 | `$locationChangeSuccess(hybrid)` → `urlRouter.listen()`'s sync (`@uirouter/angularjs` `locationServices.js:38–39`, `urlRouterProvider.js:29`) |
| 70827 | **T#1 onError type 5 IGNORED** ("The transition was ignored") — T#1 is sync's duplicate transition to the same target; `_ignoredReason() = "SameAsPending"` (`transition.js:501–520`, vs pending T#0). A benign dedup class |
| 70827–70829 | **the blanket 2023 hook fires on T#1's IGNORED rejection** (`index.js:203–210`: `$transitions.onError({}, …)` → `stateService.go(errorState)`) → T#2 (init)→error starts and **succeeds in 2 ms** — **the error page renders** (DOM poll: `h1.title` = "Symbol report error", error `<dl>` present, `document.title` reset to the plural root "Gene symbol reports | HUGO…", bar → `…/#!/error/` — the error-time URL shape; the reload-recovery question is Task 6's user-owned probe) |
| 71180 | **T#0 onError type 2 SUPERSEDED detail "null"** (T#0's resolve settled; the newer-transition chain had long since taken over) → `rejectedTransitionHandler` → `_defaultErrorHandler` (`stateService.js:341–366`, handler at `:33`) logs the **verbatim live signature**; the blanket hook fires again for T#0 too |
| 71180+ | **unbounded error→error IGNORED cascade**: every `go('error')` from the hook lands as an error→error transition, is rejected IGNORED ("SameAsCurrent"), which re-fires the hook — T#3…T#579+ in the captured window (576 elided), no terminator → **the renderer dies (OOM) ~54–61 s after the error page renders**, in 3/3 runs `[Observed]` — the live defect is worse than the error page alone; the spin is the same hook mishandling IGNORED in a loop |

**Attribution `[Confirmed]` (from the trace; pre-F6 comparison NOT needed —
instrumentation conclusive, per the disposition's only-if-inconclusive
gate):** the interleave is **bridge-origin, Angular-executed**. The delta
creating beat is the F6 bridge's load-time re-flip landing inside the pending
initial-resolve window — machinery that did not exist pre-F6 on direction (a)
(`[Inferred]` counterfactual, source-cited: nothing else writes the path form
mid-boot; the initial `$browser.url($location.absUrl(), true)` at
`angular.js:15440` writes the fragment form there). The transition-starting
beat is Angular's own `$locationWatch` commit + ui-router's
`$locationChangeSuccess` sync — pre-existing machinery with no delta to
assimilate pre-F6. This fires the spec's **bridge-attribution disposition
row**: W2 lands AND the beat is recorded here; no bridge edit in Task 1;
W2-contingent fires only if post-W2 the throttled flow still fails to render.

**Pathway classification `[Confirmed]` (source-cited):** a benign control-flow
rejection reaches the error state through the **blanket 2023 hook**
(`index.js:203–210`, blame `d5109d6` 2023-10-11, pre-F6) + the
**`rejectedTransitionHandler`→`defaultErrorHandler` chain**
(`stateService.js:341–366`; the console line is `_defaultErrorHandler`'s
`Rejection.toString()`, `rejectFactory.js:33–37`; only IGNORED and
redirected-SUPERSEDED are diverted, `:344–362`). The first **rendering**
rejection is the **type-5 SameAsPending IGNORE** (T#1); the **reported**
signature is T#0's type-2 superseded rejection, logged after the page already
rendered the error state; both benign classes flow through the one hook, and
the type-5 half is what makes the cascade unbounded. **W2's policy matrix
covers both by construction** (`isHardTransitionError` → false for types
{2 incl. redirected, 3, 5}): post-W2, T#1's IGNORE is filtered → no
error-state go → T#0 is never superseded → T#0's resolve completes and the
report renders; the type-6/4 CGI-error class keeps redirecting (case P's
boot-class twin pins it).

### 10.3 Track 1 — the transient's trigger pin + the W1 broadcast-inertness confirmation

**Trigger-composition pin `[Confirmed]` (settled
`…/data/gene-symbol-report/hgnc_id/HGNC:5`, fresh load per leg, ≥3
reproductions):** the **synthetic `HashChangeEvent` alone arms the flush** —
3/3 reproductions of the observable: the bar leaves the byte-exact path form
(record-hybrid `…HGNC:5#!/hgnc_id/HGNC:5` → restore-form
`…/data/gene-symbol-report/#!/hgnc_id/HGNC:5`), **history growth +1 per
cycle**, self-heal ~250–350 ms (the re-flip's 250 ms debounce after the last
sighting; dev baselines 251–266 ms nominal, §9.2, durations read as upper
bounds per P3-6). The
event+`$rootScope.$apply()` composition also reproduces (2 excursions — the
mutator adds its own flush cycle) and is recorded as the **secondary** leg;
**the spec's fallback row does NOT fire** — case O's primary trigger is the
event alone. Mechanism (events-verified): the synthetic event observes the
standing `lastBrowserUrl`-vs-href delta every bridge re-flip leaves
(`fireStateOrUrlChange`, angular.js `:6762–6777`) → the `onUrlChange`
digest's `$locationWatch` commits the standing model-hybrid through
`$browser.url()` (sameBase hash branch here, direction (b)) — the §9.2
transient class, deterministically armed by the one event.

**W1 broadcast-inertness `[Confirmed]` (instrumental, probe-side prototype of
the swallow — the sanctioned method):** a probe-side `$browser.url` setter
wrap mirroring the W1 predicate exactly (swallow iff the called url === the
equivalent hybrid of the current document URL under the boot-captured
appBaseHref — `pathHrefToReportHybrid(documentHref, appBaseHref)` semantics,
`path-bridge.policy.js`), armed post-settle, then the pinned trigger: in
every run where the flush armed, **the guarded write was swallowed**
(predicate exact-match logged); in one instrumented run the trigger was
outright inert (the standing cache delta had just been consumed by an
earlier cycle — the arm condition is the delta, the mechanism above), which
is the arm-side timing dependence, distinct from the residual below. Where
armed, the bar's byte-exact path form held against the guarded beat, and **the `$locationChangeStart/Success`
broadcasts kept firing** — including the re-observation cycles (to==from,
the standing delta by design) — **with no bar write, no history push, no
hashchange from them**: the broadcasts are inert at the choke point, which is
what W1's pin claims and what this task was commissioned to confirm.

**Residual finding `[Observed]`/`[Inferred]` (Task 2 consumes; candidate
factual correction to W1's trigger-scope claim, pm-ratified amendment
pending):** in 2/3 instrumented runs a ~250 ms shell-hybrid excursion +
1 history entry **survived the prototype** — fired by a write that **never
touches `$browser.url`** (no setter-wrap event; unattributable beyond that:
`location.hash`/`href` are `[LegacyUnforgeable]` **own** properties of the
location instance in Chrome — `Object.getOwnPropertyDescriptor(Location.prototype,
'hash')` is `undefined`, so no probe can wrap them). By code-path elimination
the leading candidate is the **bridge's hashchange re-seed branch**
(`path-bridge.run.js`, the Corrections-2026-11-19-#2 no-route-fragment
carve-out: a hashless hashchange + route-shaped pathname → raw
`window.location.hash = reportSubpathToLegacyHash(…)` — a bridge-own raw
write the W1 pin deliberately does not guard). Timing-dependent (1/3 runs
inert; the re-seed races the assimilation beat). Scope note for the design
call this feeds: the re-seed branch fires **only on the hashless-event
class** — natural hashchanges carry fragments, so the live row-8 0/0/0
expectation post-W1 is unaffected; it is case O's **synthetic** trigger that
reaches it. Task 2 decides (and case O's determinism battery measures its
rate); if case O's zero-observable assertion cannot be squared with this
seam, the spec's missed-class/STOP-Ask-first rows govern — never papered
over.

### 10.4 Pins Tasks 2/3/4 consume verbatim

- **Case O (Task 2) — trigger:** on a settled
  `http://localhost:8079/data/gene-symbol-report/hgnc_id/HGNC:5` page
  (connected `h1.gene-symbol` "A1BG", byte-exact bar, D6 title, single
  canonical, zero noindex — case-L precondition set),
  `window.dispatchEvent(new HashChangeEvent('hashchange'));` — **event-alone
  (the primary; reproduces 3/3 pre-fix)**, with the +`$apply` composition as
  the recorded secondary leg. Observables: zero excursions from the byte-exact
  path form, zero `history.length` growth, invariants strict-continuous; the
  pre-fix RED = the pinned excursion pair + +1 growth, heal ~250–350 ms.
  Consume the §10.3 residual finding before freezing the legs.
- **Case P (Task 4) — trigger (provenance: ORGANIC, 3/3):** CDP throttle ON
  (`offline=false, latency=400, downloadThroughput=50000,
  uploadThroughput=50000` — Fast-3G class; record and env-tune) →
  `/tools/search/#!/?query=A1BG` → click the first `div.search-result a`
  (gene; href `/data/gene-symbol-report/#!/hgnc_id/HGNC:5`) → assert the
  report renders and **no error state**. Pre-fix RED observables (pinned):
  `h1.title` textContent === "Symbol report error" (the rendered error title;
  **note for the case's title assertion: `document.title` on the error page is
  the plural root "Gene symbol reports | HUGO…" — it is the `h1` that carries
  "Symbol report error"**, plus the error `<dl>`), error-time URL shape
  `…/data/gene-symbol-report/#!/error/`. **Assertion-window guidance
  `[Observed]`:** the error DOM is stable for ~54–61 s before the cascade's
  renderer death — the case's reads must complete well inside that window;
  the crash is the defect's own spin, not a probe artifact (3/3, unmodified
  bundle). Post-fix expectation: no error state at all, bar settles byte-exact
  at the path form, single canonical, no noindex; the nonexistent-ID twin
  (error state still renders for the type-6 CGI class) rides the same
  machinery.
- **W2 (Task 3):** the classification of record is §10.2's — **both** benign
  classes (type-5 SameAsPending IGNORE renders; type-2 superseded logs and
  perpetuates the spin) flow through the one 2023 blanket hook;
  `isHardTransitionError` must return false for both (the pinned matrix
  already does), the hook's first-line filter removes the error-state
  redirect, and the `defaultErrorHandler` registration silences the false-
  alarm console line (hard errors still log). The recorded bridge beat (the
  mid-window re-flip) stays recorded; no bridge edit rides Task 3 unless the
  W2-contingent disposition fires post-verification.
- **Disposition rows fired this task:** throttled repro reproduced organically
  (3/3 — case P consumes the organic trigger; no synthetic interleave pinned);
  attribution = bridge-origin/Angular-executed (bridge row: W2 + beat
  recorded); pre-F6 comparison not needed (conclusive); case-O trigger
  event-alone (fallback row not fired; +$apply secondary). **Spec-flaw
  findings: none requirement-level**; two factual-correction-class records
  above (§10.3 residual scope; §10.4 case-P title observable) await pm
  ratification per the standing doctrine.

> **Completion block of record — added 2026-11-24 (F6 post-redeploy
> live-defects hotfix Task 6, the closing task; spec
> `.ai/specs/f6-post-redeploy-live-defects-hotfix.md`, site-maps repo;
> §8-precedent convention: §1–§9 and the §10 seed above are
> verbatim-untouched — single EOF hunk; record-only — cites, never
> re-litigates).** Tasks 2–5 landed the mechanisms and proofs this block
> closes on. Everything below hands the deploy and the live twins to the
> user per doctrine: the project pushed, merged, promoted, built-for-prod,
> and deployed **nothing** (spec Never-list) and never touched
> `genenames.org` — the live rows are recorded **PENDING, user-run**.

### 10.5 §9.1 addendum — the hotfix re-deploy (rides §9.1 unchanged)

[Confirmed] The hotfix ships **no new deploy mechanics**: the re-deploy
rides §9.1 verbatim — the established §3 flow, upstream-release-owned
throughout, **§3 steps 1 and 3 only** (source build + promote; container
image build with the standing `--platform linux/amd64` flag — §9.1
item 1 — + deploy); §3 step 2 (the conf merge) is already retained as
harmless (§9.1 item 3). The webmanifest rides the build output per §9.1
item 2 (the `38d5dad` dist-chain glob — no manual copy step exists or
is needed). The §3 m8 disclosure governs this deploy too: it re-fires
the F3 Eventarc trigger — harmless pre-F8 per §3. What the re-deploy
consumes is the branch lineage's source: the hotfix's server-repo
delta vs the remediation's `hgnc-dev` baseline is exactly seven files —
`transition-error.policy{,.spec}.js` (new — W2's policy + RejectType
matrix), `index.js` (the scoped onError-hook filter +
`defaultErrorHandler` registration), `path-bridge.run.js` (the W1
`$browser.url` guard + carry-ins #1/#4), `path-bridge.policy{,.spec}.js`
(`isStandingMismatchWrite` + additive rows, carry-in #3's annotations
among them), and the `karma-canonical.conf.js` listing (the dev-stack
root adds harness cases O/P and this runbook — test/doc surface, not
deployed).

### 10.6 Live probe rows — the hotfix's post-deploy gate (user-run, recorded PENDING)

Run on the redeployed revision after it settles, per §4.0's methodology
(JS-executing probe for rendered observables; the both-hosts rule where
host-relevant). Every row below is **user-owned** (spec Out of Scope;
§3's preamble governs) — recorded as the pending gate, never
project-executed.

**11. Throttled search→report live twin (Track 2's live half — the
§10.2/§10.4 journey).** [Target] DevTools-3G or an equivalent
Fast-3G-class throttle (~400 kbps down/up, ~400 ms RTT — §10.2's pinned
profile) on prod: load the search page (`/tools/search/#!/?query=…`;
the reporter's first observation was www — §10.1 row 951; both hosts
serve, §4.0) under throttle → run the search→result-click journey (the
direction-(a) full-page fragment boot, `search.service.js:40`'s link
shape) → expect the **report to render the right record** (connected
`h1.gene-symbol`) with **no error state**: the error page's
distinguishing observables are the rendered h1 ("Symbol report error")
and the error `<dl>` — `document.title` stays the static shell and never
discriminates (spec Corrections 2026-11-23 #1; §10.4's pinned note).
Bar settles byte-exact at the path form, single canonical, no noindex.
**Recovery probe:** reload of an error-time URL shape —
`…/data/gene-symbol-report/#!/error/…` (§10.2's pinned form), or the
exact error-time URL the reporter holds if provided (§10.1's
not-provided prod-evidence note makes this the user's row) — must
render the record, not the error state. Harness-side grounds: case P's
organic Fast-3G journey 10/10 + the CGI-400 error-state twin 10/10
across the T5 battery (§10.8).

**12. §9.2 row-8 hold twin, re-probed (Track 1's live half).**
[Target] Load `HGNC:5` at the path URL, settle, then observe
continuously for **≥120s** under §9.2 row 8's methodology
(h1/title/canonical/noindex strict-continuous; the excursion-bounded
bar with the 2500 ms self-heal budget) — now with the **post-W1
expectation: 0 excursions / 0 GA beacons / 0 history-entry growth**
(durations read as upper bounds per gate-round-4 P3-6). Harness-side
grounds: W1 swallows the standing-mismatch write at the `$browser.url`
choke point (§10.3), case M read 0 excursions in all 20 battery runs,
and case O's channel leg read "0 flush writes landed" 10/10 (§10.8) —
this row's dev twin is 0/0/0 by construction.

**13. §9.2 row-9 walk twin, re-confirmed — the post-W1 re-base (spec
Corrections 2026-11-23 #4's downstream clause).** [Target] §9.2 row 9's
forward-truncation disclosure ("a forward attempt from a back stop is
observed as a no-op") is **superseded post-W1**: it encoded an artifact
of the transient class this hotfix silences — the pushed history entry
W1 now swallows. §9.2 stays verbatim above as the artifact-era record.
The live walk-twin expects forward-after-back to **traverse
byte-correctly OR no-op — both acceptable forms post-W1**; the gate is
stop correctness: right record, byte-correct path URL, title/canonical
correct, no degenerate, at **every observed stop** (both §9.2
sub-walks). Harness-side grounds: case N's sanctioned A3 re-base, green
in every T5 battery run (§10.8).

**14. §9.2 row-10 webmanifest, re-confirmed.** [Target]
`curl -s -o /dev/null -w '%{http_code}\n'
https://genenames.org/img/hgnc/favicon/site.webmanifest` → **200**
(unchanged row; the §9.1-item-2 build-output class — re-confirm it
survived the rebuild).

### 10.7 Closures of record — disposition rule (§9.4) + F8 unblock, conditional on the user-run twins

**Disposition-rule closure statement (§9.4's
Corrections-2026-11-19-#3 rule).** When the user-run row-8 twin (row 12
above) reads **0 excursions / 0 beacons / 0 history growth** on the
redeployed revision, the rule's obligation is **discharged — record-only
closure, no follow-up micro-spec**. Any nonzero reading **re-arms** it:
follow-up micro-spec **before** F8 admission (invariant #3's re-proof
includes hold quality). The discharge takes effect when the twin reads
clean — recorded conditionally here, per the rule's own letter.

**F8-unblock statement.** When **both** live twins are green — the
throttled search→report journey clean (row 11, recovery probe included)
**and** the row-8 twin 0/0/0 (row 12) — **F8 gene-class admission may
proceed**; F8's own live-read population check (apply-order invariant
#3's other half) is unchanged. Recorded as **pending on the user-run
gate** — the project unblocks nothing by fiat.

### 10.8 Verification records + carry-in dispositions of record

- **Track-2 diagnosis (§10.2):** the bridge-origin/Angular-executed
  attribution, the IGNORED-then-superseded pathway classification, and
  the error→error cascade record stand as written; **W2's fix**
  implements the classification — `isHardTransitionError`
  (`transition-error.policy.js` + its RejectType matrix) consumed at the
  two sites (the `index.js` onError-hook first-line filter + the
  filtered `defaultErrorHandler` registration); case P is its committed
  boundary proof, the karma matrix its policy proof.
- **Track-1 diagnosis (§10.3):** the event-alone trigger pin and the W1
  broadcast-inertness confirmation stand as written; the §10.3 residual
  became spec Corrections 2026-11-23 #2's designed-restore envelope
  (case O's bar legs assert it). **W1's guard**
  (`isStandingMismatchWrite` + the run-block `$browser.url` wrap)
  implements the pin; case O's channel leg is its committed proof.
- **Determinism record (Task 5 — site-maps pm GO commit `76fe66c`,
  2026-11-24):** **20/20 consecutive full-battery greens** (10 worker +
  10 independently re-launched orchestrator runs) — 16/16 (A–P) per
  run, 59 PASS / 0 FAIL, **case-M excursion count 0 in all 20 runs**
  (the operative zero-gate held every run), case-O channel "0 flush
  writes landed" 10/10 with the designed-restore envelope arm (one
  self-healed cycle, 372–381 ms, growth +1), case-P organic Fast-3G
  report-render 10/10 + CGI-400 error-state twin 10/10 (twin form per
  spec Corrections 2026-11-24 #5), the case-N A3 re-base + case-L
  battery green throughout; full chains exit 0 — karma **138/138**
  (= 115+8+15), f6-path-urls 16/16, symbol 12/12, group 7/7, prove
  6/31.
- **Carry-in dispositions of record (gate-round-4 carry-in register,
  ledger row 949 — updated, not struck):**
  - **#1 — duplicate `flipOnFragment` registration: LANDED** with the
    Task-2 touch (the dedupe + dated record-only annotation at
    `path-bridge.run.js` ≈:221 — this round's only sanctioned
    server-repo deletion);
  - **#3 — SA-P3-1/CR-P3-3 comment-accuracy dispositions: LANDED**
    with the Task-2 touch (the two dated record-only annotations at
    `path-bridge.policy.js` ≈:161 and ≈:192 — comments corrected in
    record, behavior byte-unchanged);
  - **#4 — R2 one-line null-base guard: LANDED** with the Task-2 touch
    (the belt + dated record-only annotation at `path-bridge.run.js`
    ≈:461);
  - **#5 (case-L precondition cosmetic) and CR-3 (base-path literal):
    STILL CARRIED** — explicitly not struck (spec Out of Scope; case L
    is byte-untouched here, CR-P3's wider-blast-radius ruling stands).

### 10.9 Handover closing record (2026-11-24)

[Confirmed] **The pending gate is the user-run post-deploy pass:** the
two live twins — the throttled search→report journey (row 11, recovery
probe included) and the row-8 0/0/0 hold twin (row 12) — with rows 13/14
riding the same pass; §10.7's closures and the F8 unblock take effect
only on those readings. **Nothing was pushed, merged, promoted,
built-for-prod, or deployed by the project at any point in this
hotfix** (spec Never-list): both `f6-live-defects-hotfix` branches
(dev-stack root + `server/`) hand over **unmerged and unpushed for user
review**; the container repo and the `hgnc-live` submodule are
untouched; site-maps is docs-only for this work. The full gates chain
re-ran green at this close (stack-proof, f6-path-urls 16/16, symbol
12/12, group 7/7, karma 138/138, prove 6/31, site-maps 329). §1–§9
remain verbatim-untouched (single EOF hunk).
