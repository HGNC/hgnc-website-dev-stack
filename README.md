# hgnc-website-dev-stack

Docker development environment for genenames.org

__To set up the project:__

cd into your working directory
```bash
git clone https://github.com/HGNC/hgnc-website-dev-stack.git;
cd hgnc-website-dev-stack;
git submodule update --init --recursive
cp sample.env .env
chmod 600 .env
docker-compose up --build
```

Create `.env` from `sample.env` and fill in real values before the first `docker-compose up --build` (gitignored, mode `0600` — secrets policy: [`SECURITY.md`](SECURITY.md)).

Open a browser such as chrome and go to [http://localhost:8079/](http://localhost:8079)

__Rebuilds require the db tarball (D.1):__

`docker-compose up --build` fails unless `db_data/data.tar.gz` is placed first — the `db_data` Dockerfile exits non-zero when the tarball is absent (HGNC OneDrive archive; provenance and placement in `db_data/README.md`). Day-to-day `docker-compose up -d` against the existing image and populated volume is unaffected.

__To verify the running stack:__

```bash
./scripts/stack-proof.sh
```

Brings the stack up if needed (idempotently — it never tears anything down) and asserts mysql health + the `pub_hgnc` table, a 2xx with rendered content on [http://localhost:8079/](http://localhost:8079), and the Perl `prove` suite. Exits 0 only when all three hold — re-run it after every submodule pointer bump.

__To restore the solr core from the index backup (D.3):__

```bash
./scripts/solr-restore.sh
```

One command, offline by design: it preflights the backup, stops `solr-dev`, copies the core into the named volume `hgnc-website-dev-stack_solr-data` (mounted at `/var/solr`) via a throwaway `debian:latest` helper, restarts `solr-dev`, waits for the core to load, and proves it live (`--verify` semantics: browse 200 + `select?q=*:*` `numFound > 0` on :8983, app search 200 on :8079). `./scripts/solr-restore.sh --verify` probes only; the script refuses to overwrite an existing core unless `--force` is given, and `--force` **replaces** the existing core dir (rebuilt in a staging dir, swapped in as the last step — never overlaid, so stale files cannot survive). Env overrides (all optional): `SOLR_BACKUP_DIR` (backup directory; the default is a machine-local path of the form `~/backups/hgnc_2026_09_08` — set it explicitly wherever your flattened backup lives), `SOLR_CORE` (default `hgnc_2026_09_08`; must match `[A-Za-z0-9_-]` — anything else exits 2 before any docker action, including `--verify` probes, because the core name reaches a `docker exec` path and the in-volume restore path), `SOLR_VOLUME` (default `hgnc-website-dev-stack_solr-data`), `SOLR_CONTAINER` (default `hgnc-website-dev-stack-solr-dev-1`), `SOLR_HELPER_IMAGE` (default `debian:latest`), `SOLR_WAIT_TIMEOUT` (seconds to wait for :8983 after start, default 120; must be a positive integer or the script exits 2).

Layout mapping — the backup is flattened, the live core is not; the script assembles the live byte-shape: `core.properties` (`name=hgnc_2026_09_08`, `dataDir=data`) is written by the script; `conf/` is copied from the baked sibling core `/var/solr/data/hgnc/conf/` inside the image, then `managed-schema` and `solrconfig.xml` are overwritten from the backup (plus `replication.properties` → `conf/`); `data/index/` comes from the backup's `index/` **excluding its stale `write.lock`** (a lock file must never enter an offline restore — Solr creates its own at core load). The copied core dir is `chown -R 8983:8983`.

Backup provenance: the backup of record (`~/backups/hgnc_2026_09_08/` on the machine that took it — pass `SOLR_BACKUP_DIR` on any other machine) was taken 2026-10-08 during the volume-wipe recovery (`index/` 53 files incl. `segments_3`, plus flattened `managed-schema`, `solrconfig.xml`, `replication.properties`). **It is the only durable copy of the suffixed core — consider archiving it** (the pre-recreate anonymous solr volume still holding a second copy is not a substitute and must never be pruned as long as it exists). Runtime note: suggester/tlog directories regenerate on core load post-restore, but the suggest dictionary itself is not rebuilt — if autocomplete returns nothing, a suggest rebuild is a separate follow-up, not part of the restore.

__Fast-auth trap after a mysql restart (runbook):__

After a mysql restart the CGIs may 500 until the TLS re-auth warms the `root@'%'` cache row:

```bash
docker exec mysql sh -c 'mysql -h mysql --ssl-mode=REQUIRED -u"$MYSQL_ROOT_USER" -p"$MYSQL_ROOT_PASSWORD" -e "SELECT 1"'
```

The socket form (`-h localhost`) clears only the `root@'localhost'` row — the caching_sha2 fast-auth cache is keyed per account row, and the webserver's DBI leg authenticates as `root@'%'` over TCP. The `docker/mysql-init/01-alter-auth-plugin.sh` init (D.4) runs **only on an empty-datadir first init without db_data seeding** — and this stack's actual rebuild path never gives mysql an empty datadir: the `db_data` one-shot service (compose `db_data`; its Dockerfile declares `VOLUME /var/lib/mysql` and `COPY`s the extracted tarball into it) pre-seeds the datadir on rebuild, so `docker-entrypoint-initdb.d` is skipped and `root@'%'` stays `caching_sha2_password` on every future volume rebuild. The rebuild-path remedy of record is therefore the one-time live `ALTER USER` to `mysql_native_password` plus the TLS warm above. (Amended 2026-10-09 with the Constraints remedy; re-scoped 2026-10-13 by Task D.6 — an earlier revision of this note overstated the init's reach as removing the class entirely on future volume rebuilds.)

__VGNC dump/db-name reconciliation (runbook):__

The dump of record `.tmp/vgnc_public_2026_09_06.sql` (filename dated 09_06) imports into target db `vgnc_public_2026_09_08` — the target follows the `DB_NAME_SUFFIX` convention, not the dump filename. The db was verified populated 2026-10-09; the import log (`.tmp/vgnc.import.log`) does not record the target — this note is the record. Import command shape:

```bash
docker exec -i mysql sh -c 'mysql -u"$MYSQL_ROOT_USER" -p"$MYSQL_ROOT_PASSWORD" vgnc_public_2026_09_08' < .tmp/vgnc_public_2026_09_06.sql
```

__Canonical gates (specs F1/F2/R6W):__

```bash
node scripts/r5c/group-canonical.mjs
node scripts/r5c/symbol-canonical.mjs
cd server/hgnc && FIREFOX_BIN=/Applications/Firefox.app/Contents/MacOS/firefox npx karma start karma-canonical.conf.js
cd server/hgnc/app && prove -lv t/static_canonical_html.t
cd server/hgnc/app && prove -lv t/static_canonical_header.t
```

The gates for the canonical-link work, run from the superproject root with the stack on :8079 (`npm ci` once installs Playwright). `scripts/r5c/group-canonical.mjs` is the R5c acceptance slice — seven headless-Chrome cases (A–G) over the genegroup app, driving the system Google Chrome via Playwright (`channel: 'chrome'`, no browser download). Its wait budgets are env-tunable for slow hosts: `R5C_FIRST_LOAD_MS` (default 30000 — initial bundle fetch + AngularJS boot) and `R5C_SETTLED_MS` (default 15000 — post-boot transitions and assertions); both accept canonical positive integers ≤ 600000 ms — anything else, or anything over that cap, exits 2 before any browser or network activity. The scoped karma run covers the canonical unit specs (the full suite has pre-existing baseline failures); on macOS it needs `FIREFOX_BIN` (path of record: `/Applications/Firefox.app/Contents/MacOS/firefox` — karma-firefox-launcher cannot find Firefox by itself), and on untrusted networks prefer `LISTEN_ADDR=127.0.0.1` so the karma server binds loopback instead of 0.0.0.0. The symbol-slice gate `node scripts/r5c/symbol-canonical.mjs` (spec R6W, re-scoped from spec F3) runs the same way — twelve headless-Chrome cases (A–L) over the symbol-report app with the same `R5C_*_MS` wait knobs and the same exit semantics (0 all pass / 1 case failure / 2 harness or environment error); both harnesses share their case-runner and canonical-assertion scaffolding in `scripts/r5c/_harness-core.mjs`.

The F1 prove checks cover the server-side emission: `cd server/hgnc/app && prove -lv t/static_canonical_html.t` (R5a, spec F1) is the build-time property check over the built `dev/` tree — every layout-rendered page carries exactly one self-canonical, the four excluded pages (the two report shells and the two error pages) carry none, and the walk excludes the `fonts/**` vendor demos — so it needs the in-container rebuild to exist. `cd server/hgnc/app && prove -lv t/static_canonical_header.t` (R5b, spec F1) is the live :8079 check that static responses carry the `Link: <...>; rel="canonical"` header (absent on the shells, error pages, `/cgi-bin/`, assets and non-2xx; queries dropped; `/index.html` normalized), skipping with a reason when the stack is unreachable — the stack-down failure is owned by `stack-proof.sh`.

The F1 emission channels take their absolute base from env vars: `CANONICAL_BASE_URL` (dev value `http://localhost:8079`) feeds the dev chain — gulp's `eleventyDev` passes it to the spawned Eleventy child as `ELEVENTY_CANONICAL_BASE_URL` (→ `site.url`) for the HTML-head canonicals, and Apache interpolates it into the `Link` header. It is set as a literal in the `webserver-dev` environment block of `docker-compose.yml` (not `.env`); every webserver container start re-runs the rebuild (`npm install && gulp build-dev`) and thus consumes it — `run.sh`'s pid-gate always takes the rebuild branch because it checks for `/var/www/daemon.pid` while the pid write lands in `/var/www/hgnc/daemon.pid` — and gulp fails the build loudly on a missing or invalid value. The production chain is deliberately decoupled from that dev literal: `build-dist` runs `eleventyDist`, which defaults the base to `https://www.genenames.org` and can only be overridden by `CANONICAL_BASE_URL_PROD` (same strict fail-loud validation). `eleventyDist` never reads `CANONICAL_BASE_URL` — sharing that env source is exactly how the 2026-10-15 dist rebuild (cloud-live `392d404e`) baked `localhost:8079` canonicals into 180 production pages when the runbook's operator-typed env prefix was omitted, so `gulp build-dist` now needs no env prefix at all.

The static page-parity gate (the Jekyll → Eleventy swap project's F1, not the canonical-links F1 above) pins the Jekyll baseline that every swap slice must reproduce: `cd server/hgnc/app && prove -lv t/static_page_parity.t` walks the built `dev/` tree and asserts the page set (every `*.html` plus the root `robots.txt`) with per-page byte size and SHA-256 against the pinned manifest under `server/hgnc/baseline/` — the gate, the manifests, and the record of record (`BASELINE.md`: pinned SHAs, toolchain state, build commands, R5c counts) all live on the `server` repo's `eleventy-swap` effort branch, and both prove legs of `stack-proof.sh` sweep the gate automatically. The tree and manifest under test are env-switchable — `STATIC_PAGE_PARITY_TREE` and `STATIC_PAGE_PARITY_MANIFEST` (defaults: the built `dev/` tree and `baseline/dev-pages.tsv`; `dist-pages.tsv` is now the NL-D1-masked Jekyll reference the dist assertion runs against — see the dist-gate note below). A regeneration is its own single commit on the effort branch, touching only `baseline/` files — triggered by Jekyll-side drift (toolchain/container divergence from `BASELINE.md`) or content landing; the gate file is never touched by a regen. The gate is frozen from its landing commit (R4): editing a frozen gate to make parity pass is the highest-priority stop — the fix is a normalization-list spec amendment or a new gate, never an edit.

The dist assertion is the same frozen gate, env-switched over an NL-D1-masked scratch copy of `dist/` against `baseline/dist-pages.tsv` (now the NL-D1-masked Jekyll reference, re-pinned F3 Task 2 — Jekyll-derived: the masked promoted tip `3eeeefbcd`, ≡ the F1 Jekyll build modulo `?t=`). NL-D1 is the R5 normalization-list entry declared in the F3 spec: in `dist/**/*.html` only, every match of `\?t=[0-9]{13}` → `?t=0000000000000` (13 zeros, size-neutral), applied host-side to a page-only scratch copy under the superproject `.tmp/` (gitignored, host-only — never to the real `dist/` tree). The invocation of record is the NL-D1 one-liner — copy the `dist/` pages to a superproject `.tmp/` scratch and mask with `perl -pi -e 's/\?t=[0-9]{13}/?t=0000000000000/g'` — then `cd server/hgnc/app && STATIC_PAGE_PARITY_TREE=../../../.tmp/<scratch> STATIC_PAGE_PARITY_MANIFEST=../baseline/dist-pages.tsv prove -lv t/static_page_parity.t`, green 8/8 at steady state and after any build. The raw form (`STATIC_PAGE_PARITY_TREE=../dist`) is red on exactly the 192 `?t=` pages by mechanism (cacheBust stamps a 13-digit `?t=` per build — the sanctioned nondeterminism; sizes equal) and is a recorded profile, never the parity proof. The gate stays frozen (R4): the dist assertion adds an invocation and a regenerated manifest, not a gate edit.

__Post-deploy dev-tree rebuild (runbook, R6W.4 lesson):__

`gulp build-dist` chains `jsCopyDev → dev2dist` through the dev tree, so the production build (no env prefix needed — `eleventyDist` defaults to `https://www.genenames.org`) leaves `server/hgnc/dev/` carrying PRODUCTION canonicals — the static-canonical prove tests go red until the dev base is rebuilt:

```bash
docker exec hgnc-webserver-dev sh -c 'cd /var/www/hgnc && gulp build-dev'
```

The container env supplies the dev base (`CANONICAL_BASE_URL=http://localhost:8079`). Run it after every production dist push.

__Deploy pipeline (R2, consumed unchanged):__

The chain of record is `gulp build-dist → dist sub-repo → GitHub Actions → terraform tfvars → terraform apply → Cloud Run` (PRD R2) — consumed unchanged by the swap; changing the deploy pipeline is a non-goal. `HGNC/cloud-blueprints` (prod terraform) is NOT a charter ground-truth binding (F3 decision 2026-12-16 — R2's consumed-unchanged premise covers the deploy leg). The GitHub Actions consumer surface is a recorded unknown: no pinned checkout carries a workflow (server `.github/workflows/` empty; superproject the same; dist sub-repo none; as of 2026-12-17).

__How to use the stack:__


hgnc-website-dev-stack/  
├─ server/ (Contains [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/hgnc-dev) project)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ build.sh (builds the environment of the container)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ Dockerfile (Controls the building of the server container)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ conf.d/  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ jekyll.conf (controls how apache2 behaves)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ hgnc/
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .vscode/  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ app/ (Contains the src code for HGNC)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ dist/ (Contains [genenames_jekyll - cloud-live branch](https://github.com/HGNC/genenames_jekyll/tree/cloud-live))  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .gitignore  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .gitmodules  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ .jshintrc  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ README.md  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ _config.build.yml  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ _config.yml  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ gulpfile.js (Controls the building of the dev and live builds)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ karma.conf.js  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ package-lock.json  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ package.json  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;│  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ README.md (README for the [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/hgnc-dev) project)  
&nbsp;│  
├─ scripts/ (stack runbooks and R5c canonical harnesses)  
├─ docker/ (mysql-init/ auth-plugin init mounted into the mysql image)  
├─ docker-compose.yml  
├─ SECURITY.md (security policy and accepted-risk register)  
├─ sample.env (tracked placeholder contract for .env)  
├─ README.md  

Development of the HGNC code is conducted as described in the [hgnc-website-container README](https://github.com/HGNC/hgnc-website-container/blob/hgnc-dev/README.md).
