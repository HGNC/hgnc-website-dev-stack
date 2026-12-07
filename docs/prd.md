# Jekyll → Eleventy SSG swap — PRD

Status: approved
Last updated: 2026-12-07
Supersedes: the canonical-links PRD (delivered — closed 2026-10-16; full text preserved in git history at commit `3a742bb`).

## Problem

genenames.org's static site builds through Jekyll (Ruby), which keeps a third language in the stack purely for the build step. Nothing is functionally broken today, but every static-page change pays the cost of maintaining Ruby + Jekyll + kramdown alongside the JavaScript and Perl that actually run the site. The outcome not reachable now: the static site builds and serves identically — same URLs, same rendered pages, same canonicals — from a Node-only toolchain, with Ruby gone from both the host build and the container image, leaving a two-language stack (JS + Perl).

## Users

- **Primary: the HGNC maintainer** (this repo's owner) — sole editor and operator of the dev-stack superproject; wants the language surface reduced and owns the build and deploy.
- **Secondary: site visitors and Googlebot** — they must observe no change (same URLs, same HTML, same canonicals).
- **Secondary: colleagues sharing the upstream `server/` submodule** — `hgnc-dev` must stay stable and deployable throughout the work.

## Requirements

Every future spec task traces to at least one of R1a, R1b, R2–R7.

R1a. **Gulp pipeline replacement.** Eleventy replaces the `jekyllDev` and `jekyllDist` invocations in the gulp pipeline, including the watch/regeneration wiring. The in-container `gulp` rebuild is the bring-up; the running webserver reflects the served (checked-out) tree (F0).

R1b. **Dev-tree byte-parity.** The `dev/` tree is byte-identical to the pinned Jekyll baseline (R6) — every URL, rendered page, and canonical href preserved — served on :8079 and proven by `stack-proof` plus a NEW per-page built-HTML diff, added as a new gate per R4's new-gate rule.

R2. **Dist parity.** Eleventy replaces `jekyllDist`, producing the `dist/` tree byte-identical to the page set recorded in the pinned baseline at slice-end (dated-news permalinks preserved), consumed unchanged by the existing deploy pipeline (the F0 deploy-mechanism of record: `gulp build-dist` → dist sub-repo → GitHub Actions → terraform tfvars → terraform apply → Cloud Run). No deploy-pipeline change beyond parity.

R3. **Ruby removal (sequenced last).** `server/build.sh` stops installing `ruby ruby-dev` and the `nokogiri jekyll bundler` gems; the webserver image is rebuilt; Ruby absence is proven in-container (no ruby/gem reachable; `build.sh` grep clean). Sequenced after R1a/R1b/R2, once nothing in the stack invokes Jekyll. The `jekyll.conf` filename rename is the only vhost touch and lands as its own reviewable commit in this slice (vhost content functionally byte-identical).

R4. **Frozen acceptance gates.** The existing gates are run, never edited to make parity pass: the Perl `prove` suite, the R5a/R5b build-time canonical gates, the R5c harnesses — four as of the 2026-12-04 site-maps absorption (`group-canonical`, `symbol-canonical`, `f6-path-urls`, `f11-genegroup-path-urls`, all on shared `_harness-core.mjs`) — scoped karma (the three confs: `karma.conf.js`, `karma-canonical`, `karma-pubmedalizer`), and `stack-proof`. Per-harness case counts are read from the harnesses' own output at the pinned baseline (F1 records them), never fixed in this document. New gates introduced by this project's slices (e.g. the per-page byte-parity diff) are added by name in their introducing spec, and once added they too are frozen. Editing a frozen gate — existing or newly added — to make parity pass is the highest-priority stop; the fix is a new gate or a normalization-list spec amendment, never an edit.

R5. **Done-and-trusted.** Acceptance is: (a) the standing R4 battery runs green on the final tree; (b) each slice adds the proofs that slice introduces — the dev-swap slice adds the per-page byte-parity diff (R1b), the dist slice reuses that diff against the pinned `dist/` baseline, the de-Ruby slice adds the Ruby-absence proof (R3); (c) the final user manual smoke on :8079 (home / dated news post / TOC help page / form page / dynamic report shell, recorded in the gate log — the project's standing convention: the spec's execution note + the commit body) and the dev-workflow end-to-end proof (the Eleventy path builds via the existing gulp task wiring incl. watch/regeneration) run on every slice that touches the served path or the build pipeline; (d) the Phase 6 ship gate (the project's ship phase per the charter/`reference.md` phase model — three reviewer personas green + explicit user merge decision) rides on top of the suite gate. A non-identical diff class is accepted only via an explicit normalization-list spec amendment — a normalization-list is a bounded, named set of byte-level transformations (whitespace, encoding, attribute order) declared in its introducing spec and recorded in the diff's commit body — never a silent gate weakening.

R6. **Dependency and baseline discipline.** No new runtime/site dependencies. Build-tooling devDependencies that the parity gate requires — Eleventy pinned at the introducing spec with a Node 20 compatibility check, a diff runner, markdown-parser candidates (markdown-it + compat plugins, chosen per A5) — are in scope and must be named in the spec that introduces them. The Jekyll baseline is a recorded commit + `jekyll -v` + gem state + regenerated baseline output; it regenerates as its own step if Jekyll-side drift occurs or content lands mid-project (content lands = a markdown/front-matter/content change merged to the effort branch).

R7. **Branch workflow.** Every commissioned task in this project traces to R7. All Jekyll→Eleventy work lands on an effort-level integration branch in the `server/` submodule cut off `hgnc-dev` at the tip current when the effort branch is created — tip of record at this amendment: `64b08ea` (2026-12-07; the intake's `de71b56` pin was superseded by the site-maps-project F11/R13 absorption, and upstream movement is live, so the tip is re-verified live at creation, never assumed); each commissioned task runs its `task-<id>` branch (project convention `task-<feature>.<n>`) onto the effort branch per the global TDD contract; `hgnc-dev` stays stable and deployable throughout, merging back only after the full ship gate; superproject pointer bumps and compose/wiring changes land on their own superproject branch, never directly on `hgnc-dev` (charter C1). Operational note: the running dev stack serves the checked-out tree, so each spec states the expected dev-stack state per task.

## Non-goals

- AngularJS → Angular rewrite (a separate future effort).
- Any URL change, redirect, or alias.
- Content, design, or visual changes — pure build parity.
- CMS / editing surface (content stays in-repo markdown + front-matter).
- Captcha/auth changes (the reCAPTCHA-protected forms are untouched).
- Schema changes and pinned-version moves (Solr image tag, MySQL 8.0).
- Bumping the `sql/` or `db_data/` submodules (intake Q10 — charter discipline; any schema or seed change stays upstream in g4public-sql).
- Freezing built HTML as source (declined — Eleventy chosen).
- Perl/mod_perl backend and AngularJS frontend bundle changes.
- Apache vhost restructuring (`jekyll.conf` filename rename only).
- New visitor-data surfaces.
- Production deploy pipeline changes beyond parity.
- Benchmarks/performance work (no performance requirement is on record).

## Data model (sketch)

None. The project swaps the static-site generator; it reads the existing markdown + front-matter sources and Liquid layouts and emits the same HTML. No database, schema, or index change.

## Constraints

- C1 — **Submodule discipline (charter):** all code lands in the `server/` submodule's own repo first, then arrives here as a pointer bump; no dirty submodule trees at task end. R7 operationalises this for the project.
- C2 — **URL contract (intake Q2):** zero public URL changes; canonical hrefs byte-identical including trailing slash. Any future URL change is a separate scope-change decision.
- C3 — **Long-lived stack (charter C9):** never torn down casually; MySQL state persists in its volume. The dev stack serves the checked-out tree, so each spec states the expected dev-stack state per task.
- C4 — **Quality gates (charter C4):** Perl `prove` + manual smoke on :8079 are the real gates; build success proves nothing. R5 encodes the acceptance.
- C5 — **Production topology (ADR 0002):** see ADR 0002 for the topology facts (no cache layer, GFE load balancer → Apache origin, Cloud CDN off). Project consequence: byte-parity asserted on built HTML is inherited by production unchanged.
- C6 — **No CI (charter design):** SHA confirmation (`ls-remote`) is the human-confirmed green check; "done and trusted" is proven by runnable gates, not a CI pipeline.
- C7 — **Pinned service versions** (Solr image tag, MySQL 8.0) move only via explicit infra tasks; never as a side effect of the SSG swap.
- C8 — **Standing foundation gate (charter F0):** `scripts/stack-proof.sh` (mysql healthy + `pub_hgnc`, :8079 homepage smoke, `prove`) is re-run after every pointer bump.

## Risks

| # | Risk | Source | If it bites, we… |
| --- | --- | --- | --- |
| 1 | Byte-parity fidelity across the port (kramdown output, Liquid renderer differences — filters/whitespace — between Jekyll and Eleventy, tocGenerator reimplementation, 22 Liquid layouts) misses a render difference that slips to production | difficulty scan | spend — grind diffs green one class at a time; a provably render-equivalent class returns as an explicit normalization-list spec amendment; a diff that would ship wrong goes to the user as a scope decision, never a silent weakening |
| 2 | A missed Jekyll/Ruby invocation surfaces only after de-Ruby | inventory (gulpfile `jekyllDev`/`jekyllDist` spawn; `build.sh`) | sequence de-Ruby last (R3) so the blast radius is bounded; on discovery, re-open the de-Ruby slice with the user |
| 3 | Baseline/content drift mid-project (content lands; a host-side gem upgrade; upstream `server/` pushes) | upstream / inventory | pinned baseline regenerated as its own step (R6); effort-branch isolation + late merge-back absorbs upstream drift (R7) |
| 4 | Gate false-green — build succeeds while a page differs | charter C4 (build success proves nothing) | per-page byte-parity diff (R1b) + the R5 manual smoke; frozen gates (R4) |
| 5 | An Eleventy or plugin release shifts between pin and introduction | external (npm registry, intake Q10) | pin majors in the introducing spec; re-verify the pinned version against the registry in-container before commit |
| 6 | Superproject push while effort-branch submodule commits live on no remote yields a non-reproducible clone | F2/F3 close-ceremony precedent | couple the superproject push with submodule publish-first, or a recorded-window acceptance, at the close ceremony |

## Assumptions

| # | Assumption | Why | Invalidated if |
| --- | --- | --- | --- |
| A1 | No completion date | user, intake | a date materialises |
| A2 | Sole adopter is the user (prior A5) | default accepted | other HGNC maintainers must review/merge |
| A3 | Browser/device support unchanged (evergreen + mobile) | default accepted | a specific browser regression surfaces |
| A4 | No content freeze; baseline regenerates as its own step on content land (trigger per R6) | user protocol note | a content freeze is wanted instead |
| A5 | Template language / Eleventy version / tocGenerator strategy / markdown parser are spec-time choices, resolved against byte-parity-at-minimum-risk (recommendations on record: keep Liquid; pin Eleventy + Node 20 check; reimplement tocGenerator as a JS plugin with exact output; the diff decides markdown-it) | intake Q7 | a choice is fixed by the user before its spec |

## Open questions

None — empty by Phase 4 close. The four spec-time choices in A5 are enumerated decisions for their introducing specs, not open questions.

## Changelog

| Date | Change | Reason |
| --- | --- | --- |
| 2026-11-26 | Initial draft — supersedes the canonical-links PRD (full text preserved in git history at `3a742bb`) | Phase 2 playback explicitly approved; user decision: supersede-in-place |
| 2026-11-26 | Amended after plan-reviewer (B1–B8 + S1–S6/S8/S9 applied; S10 carried): R1 split into R1a/R1b; R5 restructured to standing-battery + per-slice proof mapping; R4 new-gate rule; R2 baseline-derived count + deploy pipeline named; R7 traceability directive + naming convention; non-goal `sql/`/`db_data/` no-bump added; C5 → ADR 0002 pointer; C8 names `scripts/stack-proof.sh`; risks gained Liquid-renderer, npm-registry, gitlink-reproducibility entries; "normalization-list" and "gate log" defined | plan-reviewer findings; disposition approved by user |
| 2026-11-26 | Status: draft → approved | Phase 3 hard gate — explicit user approval of the final text |
| 2026-12-07 | R7 base de-pinned: effort branch cuts off the live `hgnc-dev` tip at creation (tip of record `64b08ea`; `de71b56` superseded by the site-maps F11/R13 absorption); R4 gate enumeration refreshed to the four-harness reality with baseline-derived counts | Session-start reconciliation (ledger 2026-12-07): ground truth moved under the stalled F1 commissioning; user decision — re-affirm + re-pin |
