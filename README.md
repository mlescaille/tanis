# Tanis

**Catch cross-border fraud rings without pooling customer data.**

**Live Deployment:** https://tanis.thebes-labs.workers.dev

*Named after the ancient Egyptian royal capital famous for its intact sealed vaults.*

**Tanis** is a cell-based, federated Anti-Money Laundering (AML) knowledge graph built on **Cloudflare Workers + SQLite Durable Objects**, **Counting Bloom Filter edge routing**, **RDF/N-Quads ontology enforcement**, an **In-Browser Oxigraph WASM SPARQL 1.1 console**, and a **Python + `pyoxigraph`** ground-truth oracle and benchmark suite.

---

## Why Tanis Exists

Traditional AML graph platforms force a choice between two flawed architectures:
- **Centralized AML Warehouses (Kafka ETL -> Neo4j / TigerGraph):** Pool every country's PII into one central breach target, trigger data-residency friction, and turn regional outages or partner offboarding into multi-month problems.
- **Naive Regional Search:** Keeps data in-region, but broadcasts every alert to every country so tail latency collapses to the slowest region.

**Tanis keeps every jurisdiction's records inside its own isolated SQLite Durable Object**, routes cross-border 1-hop and 2-hop traces at the edge using compact ~6 KB anonymized Bloom filters, isolates regional outages with explicit `partial: true` visibility, and grounds every AI case brief in exact `(vault, subject, predicate, object)` citations.

See [docs/architecture.md](docs/architecture.md) for the full systems design, SQLite schema, Bloom filter math, consistency model, and evacuation protocol.

---

## Verified Production Benchmarks (Cloudflare Edge)

Run via `tools/kg-sim/benchmark.py --api https://tanis.thebes-labs.workers.dev` against 12 live Cloudflare SQLite Durable Objects (4,633 N-Quads, 39 randomized 1-hop and 2-hop queries executed in both Bloom and Naive modes):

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

## Key Capabilities

- **12 Isolated Regional Vaults (`RegionCellDO`):** Single-threaded SQLite RDF quad stores (`SPO`/`POS`/`OSP` indexes) with write-time ontology invariant enforcement (`HTTP 422` on jurisdiction mismatch, self-transfer, or invalid amount).
- **Counting Bloom Filter Edge Routing:** Privacy-preserving `SHA-256(pepper || iri)` Kirsch-Mitzenmacher double hashing (`m = 48,000`, `k = 7`, ~6 KB per vault) with `entity_refs` ref-counting for safe batch retractions and debounced DO Alarm compaction to Cloudflare KV (`Fast KV` vs. `Strict DirectoryDO` consistency toggle).
- **Interactive Chaos & Live Evacuation Workbench:** Per-vault latency injection, quarantine, poison-write testing, persistent Protocol & Chaos Event Log, and live zero-loss evacuation across Durable Object generations.
- **In-Browser Oxigraph WASM SPARQL 1.1 Console:** Lazy-loaded Rust/WASM Oxigraph (`oxigraph@0.5.13`) inside the browser tab executing real `GRAPH ?g` multi-vault joins and `SUM()` aggregations locally with zero server round-trips.
- **Grounded AI Case Brief:** Converts natural-language questions into Zod-validated query plans and produces provenance-cited SAR briefs via **Gemini 2.5 Flash** (with a built-in zero-API-key deterministic rule engine fallback).

---

## Repository Structure

```text
tanis/
├── apps/
│   ├── edge-api/          # Cloudflare Worker + DirectoryDO + RegionCellDO + Bloom router
│   └── web/               # React + Vite + TypeScript UI (Swiss Institutional Light + Oxigraph WASM)
├── ontology/
│   └── aml-ontology.ttl   # Canonical RDF/OWL AML ontology shared across TS & Python
├── tools/
│   └── kg-sim/            # Python + pyoxigraph generator, SPARQL 1.1 oracle, seeder & benchmarks
└── docs/
    └── architecture.md    # Systems design, Bloom math, consistency & evacuation ADRs
```

---

## Local Quickstart

### 1. Install Dependencies & Run Unit Tests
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
Open `http://localhost:5173`, click **Re-seed Demo** (or run the full Python seeder below), and run any of the 3 live scenarios.

*(Optional: add `GEMINI_API_KEY=...` in `apps/edge-api/.dev.vars` to enable live Gemini 2.5 Flash synthesis.)*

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
# 1. Authenticate with Cloudflare (one time)
npx --workspace @tanis/edge-api wrangler login

# 2. Build frontend + verify packaging
npm run deploy:dry-run

# 3. Deploy live (Wrangler 4 auto-provisions the ROUTING_KV namespace & SQLite DO migrations)
npm run deploy

# 4. Seed the live deployment with all 12 regional vaults + 3 fraud rings
curl -X POST https://<your-worker-url>/api/demo/seed
# Or stream the full 4,635-quad Python dataset:
# python tools/kg-sim/seed.py --api https://<your-worker-url>
```

*(Optional: set `GEMINI_API_KEY` on your deployed Worker with `npx --workspace @tanis/edge-api wrangler secret put GEMINI_API_KEY`.)*
