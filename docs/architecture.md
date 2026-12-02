# Tanis Architecture & Engineering Trade-Offs

**Tanis** resolves a core architectural conflict in cross-border financial crime systems: **cells want strict isolation, while fraud graphs want global traversal.**

Instead of copying regional customer records into a centralized graph database (Neo4j, TigerGraph, Neptune) or broadcasting every cross-border search to every region, Tanis partitions each jurisdiction into its own **Cloudflare SQLite Durable Object** and routes multi-hop traversals at the edge using compact, privacy-preserving **Bloom filters**.

---

## 1. System Topology (Zero Global-DO Bottleneck)

A common Durable Objects pitfall is routing all traffic through one global coordinator DO. Tanis avoids that bottleneck by decoupling three layers:

```mermaid
flowchart TD
    Browser["Browser: React UI + Oxigraph WASM SPARQL 1.1"]
    Edge["Cloudflare Worker (Static Assets + /api/* Edge Router)"]
    KV["Cloudflare KV (Consolidated ~72 KB Routing Manifest)"]
    Dir["DirectoryDO (Control Plane: Registry, Epochs, Status)"]

    subgraph Cells["Data Plane: 12 Sovereign Regional Cells (SQLite Durable Objects)"]
        C1["RegionCellDO: us-east"]
        C2["RegionCellDO: eu-west"]
        C3["RegionCellDO: uk-lon"]
        CN["RegionCellDO: ... (9 more)"]
    end

    Py["Python + pyoxigraph Toolchain (Generator, SPARQL Oracle, Benchmarks)"]

    Browser -->|"SPA + /api/*"| Edge
    Py -->|"W3C N-Quads Ingest & Eval"| Edge
    Edge -->|"Fast Read: Consolidated Bloom Manifest"| KV
    Edge -.->|"Strict Read / Admin Mutations"| Dir
    Edge -->|"Direct DO RPC (Writes & Pruned Scatter-Gather)"| C1
    Edge -->|"Direct DO RPC"| C2
    Edge -->|"Direct DO RPC"| C3
    Edge -->|"Direct DO RPC"| CN

    C1 -.->|"Debounced DO Alarm (~6 KB Bitset)"| Dir
    C2 -.->|"Debounced DO Alarm (~6 KB Bitset)"| Dir
    Dir -->|"Atomic Manifest Refresh"| KV
```

### Three Execution Paths
1. **Cell-Local Write Path (Strongly Serializable):**
   `Client -> Edge Worker -> RegionCellDO.ingestQuads()`
   - Writes validate against the AML ontology (`ontology/aml-ontology.ttl`) before touching storage.
   - Quad insertion, `entity_refs` updates, and 4-bit Counting Bloom Filter (CBF) mutations execute inside a single synchronous SQLite transaction (zero `await` calls interleaved).
   - A debounced DO Alarm (`350 ms`) schedules asynchronous filter compaction so writes stay fast.
2. **Async Filter Sync Path (Monotonic Fencing):**
   `RegionCellDO.alarm() -> DirectoryDO.publishCellFilter() -> ROUTING_KV.put()`
   - Compacts each cell's 4-bit CBF into a 1-bit bitset (~6 KB) tagged with `(generation, filterEpoch)`.
   - `DirectoryDO` rejects stale out-of-order updates and writes one consolidated ~72 KB manifest to Cloudflare KV.
3. **Federated Multi-Hop Read Path (Bounded Scatter-Gather):**
   `Investigator -> Edge Worker -> KV Manifest -> Bloom Probe (us) -> k Candidate RegionCellDOs`
   - Supports `consistency: "fast"` (default, KV-cached manifest) and `consistency: "strict"` (`DirectoryDO`-direct for linearizable filter visibility).
   - Hop 1 discovers outbound cross-cell bridge entities (`Device`, `Person`, `ShellCompany`, `ExternalRef`), which automatically trigger Hop 2 Bloom probing across all 12 cells.

---

## 2. Counting Bloom Filter Design & Math

### Parameter Sizing
- Target unique indexed entities per cell: `n = 5,000`
- Target false-positive rate: `p = 0.01` (1%)
- Bitset size: `m = 48,000` bits (`6,000` bytes compacted; `24,000` bytes as packed 4-bit counters)
- Hash functions: `k = 7`

### Privacy-Preserving Double Hashing
Every indexed entity IRI is hashed via Web Crypto `SHA-256(pepper || canonical_iri)`. Two 32-bit unsigned halves `(h1, h2)` drive **Kirsch-Mitzenmacher double hashing**:

```text
idx_i = (h1 + i * h2) mod m,   i in {0, ..., k - 1}
```

No raw customer identifiers, names, or transfers leave the regional cell in the routing manifest.

### Selective Indexing Scope
Only cross-cell bridge classes and accounts enter the Bloom filter (`Account`, `Person`, `ShellCompany`, `Device`, `ExternalRef`). High-cardinality local transaction (`Transfer`) and `Alert` IDs stay out of the filter to keep bit density low and FPR near 1%.

### Safe Batch Retractions (`entity_refs`)
Standard Bloom filters cannot delete retracted facts. Conversely, naive Counting Bloom Filters risk 4-bit counter overflow when a single popular entity appears across dozens of triples inside one cell.

Tanis solves both inside SQLite:
- `entity_refs(entity_hash PRIMARY KEY, iri, ref_count)` tracks how many quads reference each unique entity inside that cell.
- The 4-bit CBF increments **only** on `0 -> 1` transitions and decrements **only** on `1 -> 0` transitions during batch retraction.
- Counters that reach saturation (`15`) are never decremented, preserving the **zero-false-negative invariant**.

---

## 3. SQLite Schema Inside `RegionCellDO`

```sql
CREATE TABLE IF NOT EXISTS quads (
  s TEXT NOT NULL,
  p TEXT NOT NULL,
  o TEXT NOT NULL,
  o_type TEXT NOT NULL CHECK (o_type IN ('iri', 'literal')),
  g TEXT NOT NULL,
  ingested_at INTEGER NOT NULL,
  PRIMARY KEY (s, p, o, g)
);
CREATE INDEX IF NOT EXISTS idx_pos ON quads (p, o, s);
CREATE INDEX IF NOT EXISTS idx_osp ON quads (o, s, p);
CREATE INDEX IF NOT EXISTS idx_g   ON quads (g);

CREATE TABLE IF NOT EXISTS entity_refs (
  entity_hash TEXT PRIMARY KEY,
  iri TEXT NOT NULL,
  ref_count INTEGER NOT NULL CHECK (ref_count > 0)
);

CREATE TABLE IF NOT EXISTS cell_state (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
```

---

## 4. Failure Semantics & Live Cell Evacuation

### Honest Partial Visibility
If a cell matches the Bloom filter but is `QUARANTINED`, errors out, or exceeds the `1500 ms` per-cell scatter-gather timeout, the Edge Router never silently omits it or fails the whole query. It returns verified quads from healthy jurisdictions alongside:

```json
{
  "partial": true,
  "cellsUnavailable": ["eu-west"]
}
```

### Zero-Loss Live Evacuation (`genN -> genN+1`)
Each logical jurisdiction (e.g., `eu-west`) maps to a versioned physical DO name (`eu-west:gen1`). During live evacuation:
1. `DirectoryDO` and source DO mark `eu-west:gen1` as `EVACUATING` (read-only drain).
2. Source DO exports canonical sorted quads plus a `SHA-256` checksum.
3. Fresh target DO `eu-west:gen2` verifies the checksum, atomically loads all quads, and rebuilds `entity_refs` + CBF from scratch.
4. `DirectoryDO` atomically swaps `eu-west -> eu-west:gen2`, restores `HEALTHY`, and publishes the updated manifest to KV.

---

## 5. Semantic Verification & In-Browser Oxigraph WASM

- **Write-Time Ontology Guard:** Every cell validates incoming batches against `ontology/aml-ontology.ttl` (allowed classes/predicates, positive transfer amounts, no self-transfers, strict jurisdiction ownership for `aml:Account`), rejecting bad batches atomically with `HTTP 422`.
- **Server-Side Python Oracle (`tools/kg-sim/`):** Loads all 12 regional N-Quads files into `pyoxigraph.Store` and runs SPARQL 1.1 queries as an independent ground-truth oracle against the distributed edge router.
- **In-Browser Oxigraph WASM (`apps/web/`):** Lazily loads `oxigraph@0.5.13` (`web_bg.wasm`) inside Tab 4 of the Workbench so investigators can execute full SPARQL 1.1 queries directly over returned federated N-Quads in `< 1 ms` with zero server round-trips.

---

## 6. Verified Production Benchmarks (Cloudflare Edge)

Measured via `tools/kg-sim/benchmark.py --api https://tanis.thebes-labs.workers.dev` across 12 live Cloudflare SQLite Durable Objects (4,633 N-Quads, 39 randomized 1-hop and 2-hop queries executed in both modes):

| Metric | Bloom-Routed (`fast` KV) | Naive Fan-Out (All 12) |
| :--- | ---: | ---: |
| False Negatives vs. Naive Oracle | **0** | 0 |
| Average Vaults Pruned | **95.5%** | 0.0% |
| Empirical FPR (Absent Probes) | **0.00%** | N/A |
| P50 Edge Latency (Cloudflare Production) | **7.0 ms** | 54.0 ms |
| P95 Edge Latency (Cloudflare Production) | **70.0 ms** | 110.0 ms |
| Mean Edge Latency (Cloudflare Production) | **18.5 ms** | 65.3 ms |
| In-Browser Oxigraph WASM SPARQL 1.1 | **0.6 to 0.7 ms** (0 server calls) | N/A |

### Production Engineering Note: KV 1-Write/Sec Coalescing
Cloudflare KV enforces a 1 write/second limit per key. Because all 12 cells publish into a single consolidated `routing:manifest` key, `DirectoryDO` coalesces burst filter updates using a Durable Object Alarm (`1100 ms` cooldown window) rather than writing synchronously on every cell mutation. This prevents KV `429` rate-limit errors during bulk ingestion while keeping `consistency: "strict"` immediately linearizable against `DirectoryDO`.
