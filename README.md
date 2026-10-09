# hgnc-website-dev-stack

Docker development environment for genenames.org

__To set up the project:__

cd into your working directory
```bash
git clone https://github.com/HGNC/hgnc-website-dev-stack.git;
cd hgnc-website-dev-stack;
git submodule update --init --recursive
docker-compose up --build
```

Open a browser such as chrome and go to [http://localhost:8079/](http://localhost:8079)

__To verify the running stack:__

```bash
./scripts/stack-proof.sh
```

Brings the stack up if needed (idempotently — it never tears anything down) and asserts mysql health + the `pub_hgnc` table, a 2xx with rendered content on [http://localhost:8079/](http://localhost:8079), and the Perl `prove` suite. Exits 0 only when all three hold — re-run it after every submodule pointer bump.

__To restore the solr core from the index backup (D.3):__

```bash
./scripts/solr-restore.sh
```

One command, offline by design: it preflights the backup, stops `solr-dev`, copies the core into the named volume `hgnc-website-dev-stack_solr-data` (mounted at `/var/solr`) via a throwaway `debian:latest` helper, restarts `solr-dev`, waits for the core to load, and proves it live (`--verify` semantics: browse 200 + `select?q=*:*` `numFound > 0` on :8983, app search 200 on :8079). `./scripts/solr-restore.sh --verify` probes only; the script refuses to overwrite an existing core unless `--force` is given. Env overrides (all optional): `SOLR_BACKUP_DIR` (default `/Users/kris/backups/hgnc_2026_09_08`), `SOLR_CORE` (default `hgnc_2026_09_08`), `SOLR_VOLUME` (default `hgnc-website-dev-stack_solr-data`), `SOLR_WAIT_TIMEOUT` (seconds to wait for :8983 after start, default 120).

Layout mapping — the backup is flattened, the live core is not; the script assembles the live byte-shape: `core.properties` (`name=hgnc_2026_09_08`, `dataDir=data`) is written by the script; `conf/` is copied from the baked sibling core `/var/solr/data/hgnc/conf/` inside the image, then `managed-schema` and `solrconfig.xml` are overwritten from the backup (plus `replication.properties` → `conf/`); `data/index/` comes from the backup's `index/` **excluding its stale `write.lock`** (a lock file must never enter an offline restore — Solr creates its own at core load). The copied core dir is `chown -R 8983:8983`.

Backup provenance: `/Users/kris/backups/hgnc_2026_09_08/` was taken 2026-10-08 during the volume-wipe recovery (`index/` 53 files incl. `segments_3`, plus flattened `managed-schema`, `solrconfig.xml`, `replication.properties`). **It is the only durable copy of the suffixed core — consider archiving it** (the pre-recreate anonymous solr volume still holding a second copy is not a substitute and must never be pruned as long as it exists). Runtime note: suggester/tlog directories regenerate on core load post-restore, but the suggest dictionary itself is not rebuilt — if autocomplete returns nothing, a suggest rebuild is a separate follow-up, not part of the restore.

__Canonical gates (specs F1/F2/F3):__

```bash
node scripts/r5c/group-canonical.mjs
node scripts/r5c/symbol-canonical.mjs
cd server/hgnc && FIREFOX_BIN=/Applications/Firefox.app/Contents/MacOS/firefox npx karma start karma-canonical.conf.js
cd server/hgnc/app && prove -lv t/static_canonical_html.t
cd server/hgnc/app && prove -lv t/static_canonical_header.t
```

The gates for the canonical-link work, run from the superproject root with the stack on :8079 (`npm ci` once installs Playwright). `scripts/r5c/group-canonical.mjs` is the R5c acceptance slice — seven headless-Chrome cases (A–G) over the genegroup app, driving the system Google Chrome via Playwright (`channel: 'chrome'`, no browser download). Its wait budgets are env-tunable for slow hosts: `R5C_FIRST_LOAD_MS` (default 30000 — initial bundle fetch + AngularJS boot) and `R5C_SETTLED_MS` (default 15000 — post-boot transitions and assertions); both accept canonical positive integers only — anything else exits 2 before any browser or network activity. The scoped karma run covers the canonical unit specs (the full suite has pre-existing baseline failures); on macOS it needs `FIREFOX_BIN` (path of record: `/Applications/Firefox.app/Contents/MacOS/firefox` — karma-firefox-launcher cannot find Firefox by itself), and on untrusted networks prefer `LISTEN_ADDR=127.0.0.1` so the karma server binds loopback instead of 0.0.0.0. The symbol-slice gate `node scripts/r5c/symbol-canonical.mjs` (spec F3) runs the same way — ten headless-Chrome cases (A–J) over the symbol-report app with the same `R5C_*_MS` wait knobs and the same exit semantics (0 all pass / 1 case failure / 2 harness or environment error).

The F1 prove checks cover the server-side emission: `cd server/hgnc/app && prove -lv t/static_canonical_html.t` (R5a, spec F1) is the build-time property check over the built `dev/` tree — every layout-rendered page carries exactly one self-canonical, the four excluded pages (the two report shells and the two error pages) carry none, and the walk excludes the `fonts/**` vendor demos — so it needs the in-container rebuild to exist. `cd server/hgnc/app && prove -lv t/static_canonical_header.t` (R5b, spec F1) is the live :8079 check that static responses carry the `Link: <...>; rel="canonical"` header (absent on the shells, error pages, `/cgi-bin/`, assets and non-2xx; queries dropped; `/index.html` normalized), skipping with a reason when the stack is unreachable — the stack-down failure is owned by `stack-proof.sh`.

Both F1 emission channels take their absolute base from a single env var, `CANONICAL_BASE_URL` (dev value `http://localhost:8079`): gulp feeds it to Jekyll as `url:` for the HTML-head canonicals and Apache interpolates it into the `Link` header. It is set as a literal in the `webserver-dev` environment block of `docker-compose.yml` (not `.env`); every webserver container start re-runs the rebuild (`npm install && gulp build-dev`) and thus consumes it — `run.sh`'s pid-gate always takes the rebuild branch because it checks for `/var/www/daemon.pid` while the pid write lands in `/var/www/hgnc/daemon.pid` — and gulp fails the build loudly on a missing or invalid value.

__How to use the stack:__


hgnc-website-dev-stack/  
├─ server/ (Contains [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/dev) project)  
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
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ README.md (README for the [hgnc-website-container](https://github.com/HGNC/hgnc-website-container/tree/dev) project)  
&nbsp;│  
├─ solr/ (Solr files ignore for development of HGNC)  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ ...  
&nbsp;│  
├─ sql/ (SQL files ignore for development of HGNC  
&nbsp;│&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;├─ ...  
&nbsp;│  
├─ docker-compose.yml  
├─ README.md  

Development of the HGNC code is conducted as described in the [hgnc-website-container README](https://github.com/HGNC/hgnc-website-container/blob/dev/README.md).
