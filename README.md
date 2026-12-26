# Tanis

**A cell-based federated AML knowledge graph that traces cross-border fraud rings across isolated regional vaults without pooling customer data into a central warehouse.**

- **Live Demo (no setup):** https://tanis.thebes-labs.workers.dev
- **Write-up:** https://www.mlescaille.com/writing/tanis/
- **Full Systems Design & ADRs:** [docs/architecture.md](docs/architecture.md)

![Tanis workbench showing 2-hop Bloom-routed traversal and cross-cell provenance subgraph](docs/screenshot.png)

*Named after the ancient Egyptian royal capital famous for its intact sealed vaults.*

---

## Try It in Two Minutes

1. Open the live deployment at https://tanis.thebes-labs.workers.dev/#/workbench.
2. Click **Trace Shared-Device Mule Ring** (or any of the 3 cross-border fraud ring presets).
3. Watch Bloom-filter routing prune 9 of 12 regional vaults (`eu-west`, `uk-lon`, `us-east` queried) and render the cross-cell provenance graph with per-vault citations.
4. Open the **Chaos & Evacuation** tab to quarantine a jurisdiction (`partial: true` visibility) or trigger a zero-loss `gen1 -> gen2` cell evacuation with SHA-256 verification.
5. Open the **SPARQL Console** tab to run real SPARQL 1.1 queries directly over the returned N-Quads in browser Oxigraph WASM (`< 1 ms`, zero server round-trips).

---

## What It Does

Traditional AML graph platforms force an awkward choice: centralized warehouses (Kafka ETL into Neo4j or TigerGraph) pool every country's PII into a single breach target, while naive regional search broadcasts every alert to every country and pays worst-region tail latency.

Tanis keeps every jurisdiction's records inside its own isolated **Cloudflare SQLite Durable Object** (`RegionCellDO`), routes 1-hop and 2-hop cross-border traces at the edge using compact ~6 KB privacy-preserving **Counting Bloom Filters**, isolates regional outages with explicit `partial: true` visibility, and validates every write against an **RDF/OWL AML ontology** (`HTTP 422` on jurisdiction mismatch, self-transfer, or invalid amount). An optional **AI Investigator Copilot** (Gemini Flash with automatic deterministic fallback) turns natural-language questions into Zod-validated canonical IRI query plans and grounds every claim in returned `(vault, subject, predicate, object)` quads.

---

## Verified Production Benchmarks (Cloudflare Edge)

Measured via `tools/kg-sim/benchmark.py --api https://tanis.thebes-labs.workers.dev` across 12 live Cloudflare SQLite Durable Objects (4,633 N-Quads, 39 randomized 1-hop and 2-hop queries in both Bloom and Naive modes):

| Metric | Bloom-Routed (`fast` KV) | Naive 12-Cell Fan-Out |
| :--- | ---: | ---: |
| False Negatives vs. Naive Oracle | **0** (100% recall parity) | 0 |
| Average Regional Vaults Pruned | **95.5%** | 0.0% |
| Empirical FPR on Absent Probes | **0.00%** | N/A |
| P50 Edge Latency | **7.0 ms** | 54.0 ms |
| P95 Edge Latency | **70.0 ms** | 110.0 ms |
| Mean Edge Latency | **18.5 ms** | 65.3 ms |
| Client-Side Oxigraph WASM SPARQL 1.1 | **0.6 ms** (0 server calls) | N/A |

---

## Design Tradeoffs & What I Would Change at Scale

- **Plain RDF quads in per-cell SQLite over RDF 1.2 reification or a central graph DB:** Storing canonical `(s, p, o, g)` quads with `SPO`/`POS`/`OSP` indexes inside each regional Durable Object gives strict single-threaded serializability, zero cross-region PII pooling, and sub-millisecond local lookups. Batch provenance lives in the named graph IRI (`urn:tanis:cell:<region>:batch:<id>`) so retractions drop a batch cleanly without reification overhead.
- **4-bit Counting Bloom Filter with SQLite `entity_refs` over plain Bloom filters:** Standard Bloom filters cannot handle retractions, and naive counting filters overflow on hub entities. Tracking exact `ref_count` per entity in SQLite means the 4-bit filter only mutates on `0 -> 1` and `1 -> 0` transitions, preserving the zero-false-negative invariant.
- **Debounced KV manifest (`fast`) with an explicit `strict` toggle over synchronous global DO routing:** All 12 cells flush compacted 6 KB bitsets via debounced Durable Object Alarms (`1100 ms` coalescing window) into one ~72 KB Cloudflare KV manifest, avoiding a single global-DO bottleneck and KV's 1 write/sec per-key limit. Investigators can switch to `consistency: "strict"` to read directly from `DirectoryDO` when linearizable filter visibility is required.
- **Guarded AI copilot with deterministic fallback:** The Gemini planner enforces an 8-second `AbortController` timeout, `x-goog-api-key` header auth, and strict `urn:tanis:...` canonical IRI validation. If the model times out, returns malformed JSON, hallucinates non-IRI seeds, or omits unavailable cells during a partial outage, the edge API falls back to the deterministic engine and preserves the `partial: true` warning.
- **What I would change at scale:** Past ~100 jurisdictions or millions of entities per region, I would shard cells by `(jurisdiction, shard_id)`, replace the single consolidated KV manifest with per-region manifests or hierarchical prefix routing to stay well below KV write quotas, rotate keyed Bloom peppers per epoch with signed manifest digests, and stream immutable cell snapshots to cold object storage for regulatory audit retention.

---

## Repository Layout

```text
tanis/
├── apps/
│   ├── edge-api/          # Cloudflare Worker, DirectoryDO, RegionCellDO, Bloom router, Copilot
│   └── web/               # React + Vite + TypeScript UI + lazy-loaded Oxigraph WASM SPARQL
├── ontology/
│   └── aml-ontology.ttl   # Canonical RDF/OWL AML ontology shared across TS and Python
├── tools/
│   ├── kg-sim/            # Python + pyoxigraph generator, SPARQL 1.1 oracle, seeder, benchmarks
│   └── demo-video/        # Remotion architecture showcase video source
└── docs/
    ├── architecture.md    # Systems design, Bloom math, consistency and evacuation ADRs
    └── screenshot.png     # Live workbench screenshot
```

---

## Local Quickstart

### 1. Install Dependencies, Test, and Typecheck
```bash
npm install
npm run test:api
npm run typecheck
```

### 2. Start Edge API & Web Dashboard
```bash
# Terminal 1: Cloudflare Workers + SQLite Durable Objects on :8787
npm run dev:api

# Terminal 2: React + Vite dashboard on :5173
npm run dev:web
```
Open `http://localhost:5173`, click **Re-seed Demo**, and run any of the 3 live scenarios.

*(Optional: set `GEMINI_API_KEY` and `GEMINI_MODEL` in `apps/edge-api/.dev.vars` to enable live Gemini Flash synthesis; default is `gemini-3.6-flash`.)*

### 3. Run Python + `pyoxigraph` Oracle, Seeder & Benchmarks
```bash
cd tools/kg-sim
python3 -m venv .venv && source .venv/bin/activate
pip install -r requirements.txt

python generate.py        # Generate 12 regional N-Quads files + 3 cross-border fraud rings
python verify_local.py    # Run ground-truth SPARQL 1.1 oracle in pyoxigraph
python seed.py            # Stream N-Quads into local Wrangler Durable Object cells
python benchmark.py       # Benchmark Bloom-Routed vs. Naive 12-cell fan-out
```

---

## Deploy to Cloudflare (Single Unified Worker)

`apps/edge-api/wrangler.jsonc` uses **Cloudflare Workers Static Assets** (`run_worker_first: ["/api/*"]`) to deploy both the React/Oxigraph WASM frontend (`apps/web/dist`) and the Durable Objects + KV backend from a single Worker URL.

```bash
npx --workspace @tanis/edge-api wrangler login
npm run deploy:dry-run
npm run deploy
curl -X POST https://<your-worker-url>/api/demo/seed
```

*(Optional: set `GEMINI_API_KEY` with `npx --workspace @tanis/edge-api wrangler secret put GEMINI_API_KEY`.)*
