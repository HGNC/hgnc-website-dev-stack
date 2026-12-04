# F11 — Gene-group path URLs: deploy & post-deploy probe runbook

Spec: `.ai/specs/f11-genegroup-path-urls.md` (site-maps repo, D1–D9 + Corrections (1)–(7)).
Requirements: PRD `docs/prd.md` [R13] (site half) / [R14] / [R8]. Evidence base:
`docs/adr/0003-phase2-crawler-evidence.md`, `docs/adr/0004-canonical-host-www.md`.

Authored at Task 8 handover (2026-12-02). All project gates were green at handover
(§2.3); nothing was pushed, merged, built-for-prod, or deployed (D9). Every step below
is **user-owned** — F11 ships via the upstream HGNC release process; this runbook is
the handover artifact, not an automation.

## 1. What F11 shipped (one screen)

1. **Genegroup path URLs serve** (D1/D2, Task 1): an Apache subtree-scoped
   fallback-to-shell for `/data/genegroup/*` — `FallbackResource
   /data/genegroup/index.html` scoped to the genegroup directory — authored as a
   NEW sibling block beside the F6 block (F6 block byte-untouched) in the dev conf
   (`server/conf.d/jekyll.conf`) and mirrored in the live conf
   (`conf.d/live_templ.conf`). Deep path URLs return 200 with the SPA shell; real
   files still serve directly; **no fallback outside the two report subtrees**
   (`/data/gene-symbol-report/*` + `/data/genegroup/*` — the F6+F11 union scope);
   legacy rewrites untouched; the `:8080` dist vhost untouched (F6 scope precedent).
2. **Client-side path-bridge + legacy conversion** (D3, Task 2): the
   **hardened** bridge port inside the genegroup bundle source
   (`genegroup/path-bridge.policy.js` + `path-bridge.run.js` + wiring in
   `genegroup/index.js`) — boot seed (clean path URL → route seeds so the report
   renders at the clean URL), deferred/coalesced/debounced re-flip (legacy
   `#!/group/<N>` → `history.replaceState` to the path form, instant-on-load, one
   history entry), capture-phase hashchange restore, **R1** armed `$$parse` guard,
   **R2** popstate re-seed, **W1** write-guard — the full symbol-report hardening
   set from day one (the naive-first-cut-then-harden arc is the recorded risk class
   this spec exists to avoid). No html5Mode, ever (ADR 0003).
3. **W2 benign-rejection filter** (D3, Task 3): `genegroup/transition-error.policy.js`
   consumed as the blanket `$transitions.onError` hook's first-line filter + a
   filtered `defaultErrorHandler` — benign RejectTypes 2/3/5 + redirected-superseded
   no longer render the error page mid-journey; the type-4/6 CGI class keeps
   redirecting (the hook's hard-error purpose stands).
4. **Canonical flip + per-record `<title>`** (D5/D6, Tasks 4/5): per-record
   self-referencing path-form `rel=canonical` =
   `<origin>/data/genegroup/<resolved family_new.id>` — origin-reflecting, never
   host-hard-coded (C7), built from the RESOLVED response so every arrival form
   dedupes byte-identically; `document.title` = `<groupName> (group <N>) | HUGO
   Gene Nomenclature Committee` (the D6 composition — uniqueness rides the int-PK
   id parenthetical; no-name fallback `Group <N> | HUGO Gene Nomenclature
   Committee`). The 204 branch resets the title to the shell's static form (the
   P2-A-analog fix). Error/notFound/garbage arrivals **clear** the canonical (zero
   tags).
5. **Unknown-ID handling = client-side `noindex`** (D4, Task 6): unknown numeric ids
   (CGI 204 soft-404 → the report state's notFound UI), the `error` state, and
   unparseable subpaths (multi-segment garbage, hash-carrying garbage,
   `index.html` arrivals) carry exactly-one `<meta name="robots" content="noindex">`
   and **zero** canonicals — never an indexable contentless 200. Valid records
   carry **no** noindex (hard negative, harness case H).
6. **CR-3 carry-in discharged** (D8, Task 7): the symbol-report
   `REPORT_BASE_PATH` literal hoisted to a named export of
   `symbol-report/path-bridge.policy.js`, imported by the three carriers
   (`canonical.policy.js`, `index.js`, `path-bridge.run.js`) — behavior-identical,
   byte-identical value; the F11 genegroup policies use the same single-export
   shape from day one (`GENEGROUP_BASE_PATH`).

Legacy `#!` fragment links keep resolving by construction (R13/R8 — fragments never
reach the server; the converter is the backlink-preservation mechanism; **no server
301 exists or may be assumed for fragment URLs**). F11 emits no sitemap — group-URL
admission is F12, gated on the live probes below (apply-order invariant #3).

## 2. Handover state (factual)

### 2.1 Branch surfaces (D9)

| Surface | Branch | Base | F11 commits | Containment |
|---|---|---|---|---|
| `../hgnc-website-dev-stack` (root repo) | `f11-genegroup-path-urls` | `hgnc-dev` @ `3a742bb` | 7 (T2–T7: harness + supersessions + pointer chores) + this T8 commit (the f6 case-K flip per Correction (3), harness cases L/M, this runbook, the F6-runbook row-7 annotation) | clean tree at handover (the `.ai/` tree is gitignored — see the F6 runbook §2.1 commit-mechanics note) |
| `../hgnc-website-dev-stack/server` (container-repo checkout) | `f11-genegroup-path-urls` | `hgnc-dev` | 8 — `f6f9c33` T1 conf, `07f0a20` T2 bridge, `5bc8a19` T3 W2, `e0889aa` T4 canonical, `3c7cc3c` T5 title, `c7f0f3b` T6 noindex, `bdea227` pointer chore, `0690ab2` T7 CR-3 | clean tree at handover; **T8 touches zero server files** |
| `../hgnc-website-container` (deploy repo) | `f11-genegroup-path-urls` | freshly fetched `origin/hgnc-live` @ `ac6d2b9` | exactly 1 — `1cfd016` | `git diff --stat origin/hgnc-live...HEAD` = exactly `conf.d/live_templ.conf` (+19) |

The `hgnc-live` submodule pointer stays at its committed value — F11 does **not**
touch the submodule; promotion to it is the upstream release process.

**Ride-along disclosure (T8 close): none.** The user's former in-flight dirty files
(`docs/prd.md` in root; the `hgnc/dist` pointer in server) landed as their own
pointer/PRD commits during the F11 arc — all four repos read clean-treed at handover
(site-maps carries only this task's docs-only spec delta, §2.4).

### 2.2 Push state (recorded; do not change without user instruction)

Nothing was pushed by the project (D9). Push state at handover (recorded; do not
change without user instruction): all current tips are local and lead; `origin`
carries **stale T5-era user pushes of the same branch name** — the root repo's
`origin/f11-genegroup-path-urls` @ `8cdeeda`, and the shared container-repo
remote's `origin/f11-genegroup-path-urls` @ `bdea227` (the server-checkout
lineage). The container checkout's own live-conf lineage (`1cfd016`, cut from the
freshly fetched `origin/hgnc-live` @ `ac6d2b9` — the F10 stale-tip lesson) is
local-only, as are the current root/server tips. NOTE the name collision:
`../hgnc-website-dev-stack/server` and `../hgnc-website-container` are two
working checkouts of one repository (same remote) whose same-named branches
carry different lineages to different destinations — the server side rides
`hgnc-dev` into the release process (§3 step 1); the container side merges into
`hgnc-live` (§3 step 2). The shared origin ref tracks the server lineage only;
never fast-forward it from the container side.

### 2.3 Gates-green summary at T8 close

Chain run from the dev-stack root, then the plus-legs from the site-maps root (Task 8
Verify; the spec's Commands):

```
cd ../hgnc-website-dev-stack && ./scripts/stack-proof.sh \
  && node scripts/r5c/group-canonical.mjs \
  && node scripts/r5c/symbol-canonical.mjs \
  && node scripts/r5c/f6-path-urls.mjs \
  && node scripts/r5c/f11-genegroup-path-urls.mjs \
  && cd server/hgnc && FIREFOX_BIN=/Applications/Firefox.app/Contents/MacOS/firefox \
       npx karma start karma-canonical.conf.js \
  && cd app && prove -l t/*.t
```

Results at handover (2026-12-02):

1. `stack-proof.sh` — **PROOF PASSED**.
2. `group-canonical.mjs` — **7/7** (superseded to path-form canonicals A/D + the D6
   title literals — the sanctioned supersessions (b) + Correction (5)).
3. `symbol-canonical.mjs` — **12/12** byte-untouched.
4. `f6-path-urls.mjs` — **16/16 A–P** (case K's genegroup leg flipped 404→200 — the
   fourth sanctioned supersession, spec Correction (3)'s T8 disposition; the standing
   15/16 expected-failure discharged; A–J/L–P legs byte-untouched).
5. `f11-genegroup-path-urls.mjs` — **15/15 A–O** (incl. the Task-8 hardening legs:
   L the settled-state invariants battery; M the soak — **0 bar excursions / 0
   gaBeacons / 0 historyGrowth** over the pinned 65s hold, quiesce-then-hold window
   semantics, the finding disclosed in the harness NOTE).
6. Scoped karma — **254/254** (unchanged baseline — T8 adds zero karma specs).
7. `prove -l t/*.t` — **6 files / 31 tests PASS**.
8. Plus-legs (site-maps root, fresh shell): this runbook exists;
   `git -C ../hgnc-website-container log --oneline origin/hgnc-live..HEAD` → only
   `1cfd016`; container porcelain empty; `uv run pytest -q` green (docs-only delta).

T8 touched zero application JS and zero server files — no in-container rebuild was
run or needed (the served bundle is the T7-close build, in sync with the server tree).

### 2.4 site-maps repo

Untouched by F11's code (zero code changes; the Phase-3 split boundary). At T8 close:
on `main`, carrying only this task's docs-only delta — the one dated line (entry (d))
in the spec's Testing Strategy "Existing-test supersession" list recording the f6
case-K flip; full suite `uv run pytest -q` green.

## 3. Deploy path (user-owned — three surfaces)

Deploy in the upstream HGNC release process, promoting **all three** F11 surfaces
together (the genegroup app JS seeds routes from path URLs that only serve 200 once
the live conf fallback is live; the conf alone is harmless — it just serves the
shell at deep paths, where the un-bridged app would boot to its root — and the app
JS alone is harmless — the deep paths 404 until the conf lands).

1. **Site JS/conf source** — the dev-stack `server/` F11 commits (`f6f9c33` dev
   conf, `07f0a20` T2 bridge, `5bc8a19` T3 W2, `e0889aa` T4 canonical, `3c7cc3c` T5
   title, `c7f0f3b` T6 noindex, `0690ab2` T7 CR-3; plus the karma conf listing) ride
   the `hgnc-dev`-branch lineage into production through your normal upstream HGNC
   release process: **build** (gulp/browserify produces the `-bf.js` bundles — the
   F11 modules are durable bundle *source*, D3, so they survive every rebuild) and
   **promote** the built site into the `hgnc-live` submodule as usual. F11 never
   touched the submodule.
2. **Live Apache conf** — merge `../hgnc-website-container` branch
   `f11-genegroup-path-urls` (the single commit `1cfd016`; diff vs
   `origin/hgnc-live` = exactly `conf.d/live_templ.conf` +19 lines, the scoped
   genegroup `FallbackResource` sibling block) into `hgnc-live` per your
   container-repo process. Nothing else in that conf changed: the F6 block, legacy
   rewrites (`/biomart`, `/rest`, `/vgnc`), `ErrorDocument`, `DocumentRoot`,
   `cgi-bin` are untouched.
3. **Container image build + deploy** — build and deploy the container image
   (`Dockerfile` `FROM ubuntu/apache2`, `build.sh`) per the upstream process. F11
   adds **zero infrastructure**: no terraform, no LB change, no robots.txt change,
   no new service.

**Carried from the F6/F10 lessons (binding on every image build + deploy):**

- **amd64 flag** — build the image `--platform linux/amd64` (the F6 remediation's
  arm64-rejection lesson; verify the manifest lists amd64 — `unknown/unknown`
  entries are attestation, normal).
- **Conf-lineage check** — the site image carries the whole site tree **and** the
  conf, and the F10 incident class is a web-team merge silently dropping a conf
  block (the F6 gene-report fallback was lost exactly that way and restored at
  `ac6d2b9`). After any merge that touches the conf lineage, verify BOTH fallback
  blocks survive before building: the F6 block
  (`<Directory /var/www/hgnc-live/…/data/gene-symbol-report>` →
  `FallbackResource /data/gene-symbol-report/index.html`, live conf ~:299–313) and
  the F11 genegroup block (the sibling `FallbackResource
  /data/genegroup/index.html` at ~:315–329 in the F11 branch's version). The
  registered process rule below (§4, first bullet) is the standing probe-side belt
  of this check.

**Mandatory disclosure (m8 / spec Boundaries-Always): every F11 deploy re-fires the
F3 Eventarc trigger** (it fires on every site-revision deploy). Fires that arrive
**before F12 admission run against the old manifest — no group class exists in it,
harmless** (the observed pattern, the F6/F8-era precedent); post-F12-admission fires
read live and emit group URLs. Apply-order invariant #3 stands: this feature's live
200-proof + content bar (§4 below) must be green before F12 admits the group URLs
(the A21 narrowest slice rides F12's admission slice).

## 4. Post-deploy probes (settle-at-live — the F3/F4/F6 pattern)

Run after the deploy settles. These probes are the live half of F11's acceptance
(Success Criteria, third bullet) and the mechanism half of apply-order invariant #3.
Record what you ran in the probe log.

### 4.0 Methodology — pinned (F6 runbook §4.0, carried verbatim in substance)

- **HTTP status + body-head per probe, never body-head alone**; a valid content
  page head starts `<!DOCTYPE html>` and carries `lang="en"` + the Google Tag
  Manager script; an autoindex head starts `<!DOCTYPE HTML PUBLIC "-//W3C//DTD
  HTML 3.2 Final//EN">` with `<title>Index of …`.
- Genegroup observables (title / canonical / noindex / address-bar conversion) are
  **JS-rendered** — `curl` sees only the shell (raw GET carries zero canonicals,
  pre-JS purity). Use a JS-executing probe: browser DevTools, or the Playwright
  snippet in §4.1 from the dev-stack root (existing dependency — nothing to
  install).
- Probe **both apex and www** wherever the observable is host-relevant: the site's
  canonical posture is origin-reflecting (D5, C7), so a www-served record
  self-canonicalizes `www` and an apex-served record self-canonicalizes apex — both
  are correct; neither must cross-point.

### 4.1 The genegroup narrowest-slice probe set (the A21 set end-to-end, D7)

**Status legs** (`curl`, no redirect-following — expected codes):

```sh
for p in \
  /data/genegroup/46 /data/genegroup/171 /data/genegroup/3425 /data/genegroup/594 \
  /data/genegroup/999999 /data/genegroup/group/2 /data/genegroup/not-a-route \
  /data/genegroup/abc /data/genegroup/ ; do
  printf '%-64s ' "https://www.genenames.org${p}"; \
  curl -s -o /dev/null -w '%{http_code}\n' "https://www.genenames.org${p}"; \
done
# expected: 200 ×9 (the four records, the 204/garbage/error arrivals, and the
# bare shell — all serve the SPA shell via the F11 fallback; content is
# JS-rendered; re-run the loop against genenames.org for the apex twin)
```

**Rendered observables** — from `../hgnc-website-dev-stack` (existing Playwright +
system Chrome; nothing to install; the F6 §4.1 snippet form — swap the `targets`
array for the rows below, allow ~2.5s settle per URL):

```sh
cd ../hgnc-website-dev-stack && node --input-type=module -e '
import { chromium } from "playwright";
const targets = [
  "https://www.genenames.org/data/genegroup/46",
  "https://www.genenames.org/data/genegroup/171",
  "https://www.genenames.org/data/genegroup/3425",
  "https://www.genenames.org/data/genegroup/594",
  "https://www.genenames.org/data/genegroup/#!/group/594",
  "https://www.genenames.org/data/genegroup/999999",
  "https://www.genenames.org/data/genegroup/group/2",
  "https://www.genenames.org/data/genegroup/not-a-route",
  "https://www.genenames.org/data/genegroup/abc",
  "https://genenames.org/data/genegroup/594",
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
    h1: await page.$$eval("h1.title", els => els.map(e => e.textContent.trim())),
    canonical: await page.$$eval("link[rel=canonical]", els => els.map(e => e.getAttribute("href"))),
    robots: await page.$$eval("meta[name=robots]", els => els.map(e => e.getAttribute("content"))),
  }));
}
await browser.close();'
```

**Expected per URL** (fail the probe on any miss; expected values pinned at spec
time from the live-verified A21 set, D7):

| Probe | Address bar | `<title>` | canonical | robots | h1 |
|---|---|---|---|---|---|
| `46` | unchanged path URL | `1-acylglycerol-3-phosphate O-acyltransferases (group 46) \| HUGO Gene Nomenclature Committee` (D6) | exactly one, byte-exact `https://www.genenames.org/data/genegroup/46` | none | carries `1-acylglycerol-3-phosphate O-acyltransferases` |
| `171` | unchanged | `5-hydroxytryptamine receptors (group 171) \| HUGO Gene Nomenclature Committee` | exactly one, byte-exact `…/data/genegroup/171` | none | carries `5-hydroxytryptamine receptors` |
| `3425` | unchanged | `1-acylglycerophosphoethanolamine O-acyltransferases (group 3425) \| HUGO Gene Nomenclature Committee` | exactly one, byte-exact `…/data/genegroup/3425` | none | carries `1-acylglycerophosphoethanolamine O-acyltransferases` |
| `594` | unchanged | `Immunoglobulin like domain containing (group 594) \| HUGO Gene Nomenclature Committee` | exactly one, byte-exact `…/data/genegroup/594` | none | carries `Immunoglobulin like domain containing` |
| legacy `#!/group/594` | **converts on load** to `…/data/genegroup/594` (the bridge's replaceState — the acceptance observable, never legacy deindexing) | as the `594` row | as the `594` row | none | as the `594` row |
| unknown numeric `999999` | unchanged | the shell's static `Gene group \| HUGO Gene Nomenclature Committee` (the 204 branch's D6 reset) | **zero** canonical tags | exactly one `noindex` | the notFound UI ("Group not found" class) |
| garbage `group/2` | unchanged | `Gene groups index \| HUGO Gene Nomenclature Committee` (plural — app booted to root at the garbage URL) | **zero** canonical tags | exactly one `noindex` | the index view |
| garbage `not-a-route` | unchanged | as the `group/2` row (same unparseable class) | **zero** | exactly one `noindex` | the index view |
| error-class `abc` | error-state shape `…/data/genegroup/#!/error/…` (record as observed — settle-at-live) | `Gene group index \| HUGO Gene Nomenclature Committee` (the error component's shipped static — singular; a recorded quirk, untouched by F11) | **zero** canonical tags | exactly one `noindex` | `Gene group error` |
| `594` on **apex** (`genenames.org`) | unchanged | same title | exactly one, byte-exact `https://genenames.org/data/genegroup/594` (origin-reflecting posture, D5/C7 — both hosts self-canonicalize their own origin; neither must cross-point) | none | as the `594` row |

**Soak row (harness case M's live twin — the f6 runbook §9.2 row-8/§10.6 row-12
form):** load `594` at the path URL, settle, then observe continuously for **≥60s**
(a poll loop over the real observables — never a fixed glance): h1/title/canonical/
robots **strict-continuous**; the address bar **byte-exact at every poll**;
**GA beacons — any GA beacon fired per excursion** (the incident's own signature
was a GA beacon flip at the self-navigation); **history-entry growth** — record
`history.length` at settle and at window end. Post-W1 expectation: **0 excursions /
0 beacons / 0 history growth** (durations read as upper bounds per the f6
gate-round-4 P3-6 rule). A nonzero excursion reading is a real finding — report it
before F12 admission.

**The F6 §4.1 row-7 superseded expectation (its own disclosure row, the D2
supersession):** `/data/genegroup/group/2` — the F6 runbook's shipped probe row
read "must stay **404** — no genegroup fallback exists or may be added". **That
expectation is superseded by F11's subtree fallback (F11-D2):** the URL now serves
the SPA shell **200** with the client-side garbage-class `noindex` + zero
canonicals (the `group/2` row above — the superseding expectation; the F6 runbook
§4.1 row 7 carries the dated record-only annotation pointing here). This is by
design, not a fallback leak: the scope rule is "no fallback outside the **two**
report subtrees".

**The registered probe-set process rule (binding, carried from the F6/F10
record):** every site-image deploy's probe set includes the **F6 §4.1 gene-report
narrowest slice** (the two approved pairs + withdrawn pick + unknown numeric +
garbage + legacy-fragment rows) **plus, post-F11, this genegroup slice** — not just
change-specific probes (a site-image deploy carries the whole site tree + conf;
the conf-lineage check in §3 is the build-side belt of the same rule).

### 4.2 Pattern-class regression probe — one representative per class

The F11 fallback must not disturb any existing URL surface. Probe one representative
per F1-admitted class — the exact 20-representative set and methodology are pinned
in the F6 runbook §4.2 (same inventory: the manifest classes + the five admitted
landings; `docs/url-surface-inventory.md` §6.3 rows 1–12/15/17–22; standing
exclusions stay excluded — the genegroup SPA shell is row 13, confirmed-and-
excluded, and F11 admits no shell URLs). Status + body-head methodology; **fail**
on any non-200, the autoindex signature, or the styled-404 body (status governs).
Re-run the F6 §4.2 loop as written; extend the representative set only if F12-era
admission adds classes.

## 5. Rollback

No terraform is involved in any F11 change (zero infrastructure); rollback is purely
source + image:

1. **Live conf** — `git revert 1cfd016` on `hgnc-live` in `../hgnc-website-container`
   (or drop the merge from §3 step 2), rebuild/redeploy the image per the upstream
   process. Effect: deep genegroup path URLs 404 again; legacy `#!/group/<N>` links
   keep working by construction (the shell 200s — R13/R8); nothing else in the conf
   was touched (the F6 block is a separate sibling — verify it survives the revert,
   the conf-lineage check).
2. **App JS** — `git revert` the dev-stack `server/` F11 commits (`f6f9c33` …
   `0690ab2`, or revert to the pre-F11 `hgnc-dev` source state) and rebuild/promote
   through the same upstream process. Effect: fragment-form canonicals and the
   shipped title form return on the genegroup surface; legacy URLs never broke. (If
   reverting past `0690ab2` (T7, the CR-3 refactor), the symbol-report surface stays
   behaviorally identical either way — T7 is behavior-identical by construction.)
3. **Or redeploy the prior container image** — the fastest full rollback if the
   image carries both conf and site tree (deploy is idempotent to your process;
   every such deploy re-fires the F3 trigger — harmless pre-F12, per §3).
4. The dev-stack root harness commits are test-only; reverting them is optional and
   never blocks a production rollback.

## 6. Standing watches (A20 / A12)

- **A20 (canonical posture, HGNC web owns):** re-check the site's `rel=canonical`
  www posture at **every site-container deploy touching `rel=canonical`** — F11's
  canonicals are origin-reflecting by construction (C7), so a www-served group
  report must self-canonicalize www (the §4.1 apex/www rows pin it); static-page
  canonicals stay server-side www. A cross-pointing canonical at any deploy is a
  finding, not a drift to absorb.
- **A12 (Search Console, the F6 D7/ADR-0003-A12 trigger):** watch Search Console
  indexing at group scale **after F12 admits the group URLs** — material indexing
  lag at scale triggers the F6b-class rendering-stopgap reconsideration (the standing
  clause; OQ5 = client-rendered content, recorded).
- **m8 cadence:** every F11 deploy re-fires the F3 Eventarc trigger — pre-F12 fires
  run the old manifest (no group class, harmless); post-F12 fires read live and emit
  group URLs (§3's disclosure, restated for the operator).

## 7. Handover / follow-on (F12 gating — apply-order invariant #3)

- **F12 admission stays gated on this feature's live 200-proof + content bar**: the
  §4.1 probe set green (the A21 narrowest slice {46, 171, 3425, 594} end-to-end —
  200 + h1 content + D6 title + exactly-one path-form origin-reflecting canonical +
  no noindex — plus the unknown/garbage/error rows and the gene-report narrowest
  slice re-probe) is the mechanism half of invariant #3; F12's live-read population
  check is the other half. **The A21 pin {46, 171, 3425, 594} rides F12's admission
  slice** (D7 — user-pinned 2026-11-27).
- Guardrails that survive handover: no fallback/rewrite/route outside the two report
  subtrees; never touch the legacy rewrites; never enable html5Mode;
  canonical/title/bridge code builds URLs only from passed-in origin/pathname (C7);
  valid records never carry `noindex`, error/notFound/garbage views never carry a
  canonical (D4/D5); the `hgnc-live` submodule, robots.txt, terraform, and LB config
  are untouched by F11 and must stay so; F11 emits no sitemap (group-URL admission
  is F12's, from the `family_new` source table).
