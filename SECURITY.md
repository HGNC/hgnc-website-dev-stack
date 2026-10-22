# Security policy

## Scope and posture

This repository is the Docker development stack for genenames.org and nothing more: it builds three long-running containers locally (mysql, solr and the Apache-based webserver) plus the one-shot `db_data` seeder and serves the site on `http://localhost:8079`. It is explicitly **not** production genenames.org — no production data pipeline, no production credentials, and no public exposure are intended or supported. The risks recorded below are accepted for a single-developer machine on a trusted network, which is the environment this stack assumes.

## Secrets policy

Real credentials live only in `.env`, which is gitignored and expected to be file mode `0600`. It holds the MySQL root credentials and the reCAPTCHA Enterprise project id and API/site keys — exactly the set that the tracked `sample.env` names with placeholders only (`<USER>`, `<PSSWRD>`, `<GCP_PROJECT_ID>`, `<RECAPTCHA_ENTERPRISE_API_KEY>`, `<RECAPTCHA_ENTERPRISE_SITE_KEY>`). Copy `sample.env` to `.env`, `chmod 600` it, and fill in real values locally. GCP and reCAPTCHA keys never enter committed files, artefacts, or logs. One deliberate call-out to avoid a misread: `CANONICAL_BASE_URL` is set as a plain literal (`http://localhost:8079`) in the `webserver-dev` environment block of `docker-compose.yml` — it is a non-secret build input (the canonical-link base), not a credential, and it is not sourced from `.env`.

## Accepted-risk register

Known, consciously accepted risks. Each entry is self-contained; the backlog citation is a locator only. The backlog itself is a local planning ledger (`.ai/tasks.md`, untracked), so this file must and does read standalone in a clean clone. Register state as reviewed post-R7-gate-r1 (2026-10-08).

### karma server binds 0.0.0.0 (carry-in backlog item 3 — .ai/tasks.md, local planning ledger, untracked)
- **Risk:** the karma test server binds all interfaces by default, exposing the dev workspace to the local network for the duration of the canonical unit-spec runs.
- **Accepted because:** dev-machine scope; the exposure window exists only while a developer is running the karma gate on their own machine.
- **Mitigation / trigger:** on untrusted networks, run the gates with `LISTEN_ADDR=127.0.0.1` so the karma server binds loopback instead of `0.0.0.0` (the README documents the knob).

### Encoded-path canonical Link asymmetry (carry-in backlog item 3 — .ai/tasks.md, local planning ledger, untracked)
- **Risk:** percent-encoded URL variants (live-verified as the `/%61bout/` class) receive a `Link` header that is not the self-canonical form — the SetEnvIf conditions match the undecoded request path while the LocationMatch emission sees the decoded one.
- **Accepted because:** accept-and-document class: a canonical-emission cosmetic on a dev host; search engines never crawl `localhost:8079`, and no data is exposed.
- **Mitigation / trigger:** accepted and documented; no remediation commissioned (reconciling the pre-decode/post-decode asymmetry sits in the upstream conf/app family).

### Autoindex listings on /css/, /img/, /js/ carry a self-canonical Link (carry-in backlog item 3 — .ai/tasks.md, local planning ledger, untracked)
- **Risk:** Apache's autoindex serves directory listings on `/css/`, `/img/` and `/js/` that carry a self-canonical `Link` header, which Jekyll-rendered pages do not generate (Apache-generated, not static build output).
- **Accepted because:** accept-and-document class: the listings expose only already-public dev assets, and the R5b header gate deliberately asserts neither way on them.
- **Mitigation / trigger:** accepted and documented (fonts-amendment class); no remediation commissioned.

### CANONICAL_BASE_URL post-hardening residuals (carry-in backlog item 6 — .ai/tasks.md, local planning ledger, untracked)
- **Risk:** the strict `host[:port]` validation landed in F1.6 still lets degenerate or semantically-odd hosts pass the regex into the build, and the gulp failure message echoes the rejected value back raw.
- **Accepted because:** operator-privilege-bounded — the value reaches the build only through a literal in `docker-compose.yml` (compose-literal provenance), i.e. only from whoever already edits the repo; zero remote exploitability.
- **Mitigation / trigger:** recorded escalation trigger — the residuals must be hardened before the env-driven base-URL pattern is adopted upstream or any non-literal `CANONICAL_BASE_URL` provenance appears.

### Open /perl-status Apache2::Status endpoint (carry-in backlog item 7 — .ai/tasks.md, local planning ledger, untracked)
- **Risk:** `<Location /perl-status> Allow from all` in the Apache configuration exposes Apache2::Status (runtime interpreter introspection) to anyone who can reach the host on `:8079`, and on this stack that introspection can disclose live env-sourced secrets already loaded into the webserver process — the MySQL root credentials and the reCAPTCHA Enterprise API/site keys from `.env` — LAN-reachable on untrusted networks via the published interfaces, alongside the mysql and solr ports.
- **Accepted because:** upstream ownership — the conf lives in the upstream `hgnc-website-container` repository (`server/`, consumed here as a submodule); the directive predates every reviewed delta of this stack.
- **Mitigation / trigger:** upstream fix — a separate cleanup ticket in the upstream conf; this repo can only consume it via a submodule pointer bump, not patch over it.

### mysql and solr ports published on all host interfaces (carry-in backlog item 7 — .ai/tasks.md, local planning ledger, untracked)
- **Risk:** `docker-compose.yml` publishes mysql on host port `${H_MYSQL_PORT}` (default `9912` from `sample.env`, consumed via `.env`) on all interfaces, and solr on `0.0.0.0:8983`, so both are LAN-reachable on untrusted networks — mysql with the dev root credentials from `.env`.
- **Accepted because:** pre-existing infrastructure posture, bounded by the trusted-network assumption of the scope above; the data is a local dev snapshot.
- **Mitigation / trigger:** known fix — bind the published side to `127.0.0.1:` prefixes in `docker-compose.yml` — but infrastructure pins move only via explicit infra tasks per the project charter, so this stands accepted until one is commissioned.

## Ownership

- The **superproject owns the dev wiring**: `docker-compose.yml`, `scripts/`, and the `.env`/`sample.env` contract. Issues with any of those belong in this repository.
- **Application code and Apache configuration live in upstream HGNC repositories** (`server/`, e.g. `hgnc-website-container`), consumed here via submodule pointer bumps. Fixes there land upstream first; this repo never patches the consumed tree.
- **Security of production genenames.org is owned upstream by HGNC/EBI** and is not reported to or handled by this repository. No security contact channel, GitHub Security Advisories setup, or coordinated-disclosure process is configured for this repo — none exists, and none is claimed.
- The **decision log** (including the explicitly declined tracked `DECISIONS.md`) lives in `.ai/tasks.md` and `docs/adr/` — untracked planning artefacts that are not part of a clean clone.
