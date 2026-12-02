import {
  ArrowRight,
  Cpu,
  Database,
  Filter,
  GitBranch,
  Layers,
  Lock,
  Sparkles,
  Terminal,
} from "lucide-react";

interface Props {
  manifestVersion: number;
  totalQuads: number;
  onOpenWorkbench: () => void;
}

export function ArchitecturePage({ manifestVersion, totalQuads, onOpenWorkbench }: Props) {
  return (
    <div className="landing-wrap">
      <section className="arch-hero">
        <div className="hero-eyebrow">
          <Cpu size={13} /> Technical Architecture &amp; Distributed Systems Trade-Offs
        </div>
        <h2 className="arch-title">How Tanis Compresses a Federated AML Graph onto the Edge</h2>
        <p className="arch-subtitle">
          Cells want strict isolation; fraud graphs want global traversal. Tanis resolves that
          tension by decoupling the <strong>Control Plane</strong> (<code>DirectoryDO</code>), the{" "}
          <strong>Routing Read Layer</strong> (<code>Cloudflare KV</code>), and{" "}
          <strong>12 Isolated Data-Plane Cells</strong> (<code>RegionCellDO</code> with SQLite).
        </p>
        <div className="hero-cta-row" style={{ marginBottom: 0 }}>
          <button className="btn-primary" onClick={onOpenWorkbench}>
            Test This Live in Workbench <ArrowRight size={15} />
          </button>
        </div>
      </section>

      {/* Visual 3-Path Request Architecture */}
      <section className="landing-section">
        <div className="section-heading">
          <h3>Three Decoupled Execution Paths (Zero Global-DO Bottleneck)</h3>
          <p>
            Reads never queue behind a single global Durable Object. They probe a KV-replicated
            Bloom manifest in microseconds and talk directly to matching regional cells via DO RPC.
          </p>
        </div>

        <div className="flow-grid">
          <div className="flow-card">
            <div className="pillar-num">PATH 01 · WRITE</div>
            <h4>
              <Lock size={15} /> Cell-Local Serializable Commit
            </h4>
            <div className="flow-chain">
              <span>N-Quads / JSON</span>
              <ArrowRight size={13} />
              <span>RegionCellDO</span>
              <ArrowRight size={13} />
              <span>SQLite TX + CBF</span>
            </div>
            <p>
              Writes route directly to the jurisdiction&apos;s active physical DO (e.g.{" "}
              <code>eu-west:gen4</code>). An ontology guard validates invariants before a single
              synchronous SQLite transaction inserts quads, updates <code>entity_refs</code>, and
              increments the 4-bit Counting Bloom Filter.
            </p>
          </div>

          <div className="flow-card">
            <div className="pillar-num">PATH 02 · ASYNC SYNC</div>
            <h4>
              <GitBranch size={15} /> Alarm-Driven Filter Compaction
            </h4>
            <div className="flow-chain">
              <span>DO Alarm</span>
              <ArrowRight size={13} />
              <span>DirectoryDO</span>
              <ArrowRight size={13} />
              <span>Cloudflare KV</span>
            </div>
            <p>
              A debounced Durable Object Alarm compacts the cell&apos;s 4-bit CBF into a 1-bit
              bitset (~6 KB) tagged with monotonic <code>(generation, filterEpoch)</code>.{" "}
              <code>DirectoryDO</code> rejects out-of-order updates and publishes one ~72 KB
              consolidated manifest (currently <strong>v{manifestVersion}</strong>) to KV.
            </p>
          </div>

          <div className="flow-card">
            <div className="pillar-num">PATH 03 · FEDERATED READ</div>
            <h4>
              <Filter size={15} /> Bounded 2-Hop Scatter-Gather
            </h4>
            <div className="flow-chain">
              <span>KV Manifest</span>
              <ArrowRight size={13} />
              <span>Bloom Probe (μs)</span>
              <ArrowRight size={13} />
              <span>k Candidate DOs</span>
            </div>
            <p>
              Hop 1 hashes seed IRIs with <code>SHA-256(pepper || iri)</code>, skips 75–95% of
              cells, and scatters DO RPCs with a 1500 ms timeout. Outbound bridge IRIs trigger Hop 2
              automatically. Quarantined or timed-out cells surface honestly as{" "}
              <code>partial: true</code>.
            </p>
          </div>
        </div>
      </section>

      {/* Deep-Dive Engineering Decisions */}
      <section className="landing-section">
        <div className="section-heading">
          <h3>Core Systems Design &amp; Trade-Offs</h3>
          <p>
            The exact math, data-structure invariants, and consistency boundaries running inside{" "}
            <code>apps/edge-api/</code>.
          </p>
        </div>

        <div className="arch-detail-grid">
          <div className="pillar-card">
            <div className="pillar-num">BLOOM SIZING &amp; PRIVACY</div>
            <h4>
              <Filter size={15} /> Kirsch–Mitzenmacher Double Hashing
            </h4>
            <p>
              Sized for <code>n = 5,000</code> indexed entities per cell at target{" "}
              <code>p = 1% FPR</code>: <code>m = 48,000 bits</code> (6 KB compact bitset) and{" "}
              <code>k = 7</code> hashes derived from two 32-bit halves of{" "}
              <code>SHA-256(pepper || canonical_iri)</code>. Only cross-cell bridge classes (
              <code>Device</code>, <code>Person</code>, <code>ShellCompany</code>,{" "}
              <code>ExternalRef</code>, <code>Account</code>) are indexed; high-cardinality{" "}
              <code>Transfer</code> &amp; <code>Alert</code> IDs stay out of the filter.
            </p>
          </div>

          <div className="pillar-card">
            <div className="pillar-num">SAFE RETRACTIONS</div>
            <h4>
              <Database size={15} /> Preventing 4-Bit Counter Overflow
            </h4>
            <p>
              Standard Bloom filters cannot delete retracted facts. Each cell keeps a 4-bit Counting
              Bloom Filter paired with a SQLite <code>entity_refs(entity_hash, ref_count)</code>{" "}
              table, so an entity appearing in 20 triples only increments its 7 CBF counters{" "}
              <strong>once</strong> (<code>0 → 1</code>) and decrements <strong>once</strong> on
              batch retraction (<code>1 → 0</code>). Saturated counters (15) never decrement to
              preserve zero-false-negative safety.
            </p>
          </div>

          <div className="pillar-card">
            <div className="pillar-num">CONSISTENCY &amp; EVACUATION</div>
            <h4>
              <Layers size={15} /> Fast (KV) vs. Strict (DirectoryDO)
            </h4>
            <p>
              Default <code>fast</code> reads pull the KV-cached manifest (eventual visibility
              across the short alarm + KV propagation window). Callers needing linearizable filter
              visibility toggle <code>strict</code> to read directly from <code>DirectoryDO</code>.
              Live cell evacuation drains <code>genN</code> read-only, exports canonical N-Quads +
              SHA-256 checksum, rebuilds the CBF in <code>genN+1</code>, and swaps pointers
              atomically.
            </p>
          </div>

          <div className="pillar-card">
            <div className="pillar-num">INFRASTRUCTURE COMPRESSION</div>
            <h4>
              <Terminal size={15} /> pyoxigraph Oracle &amp; Live Benchmarks
            </h4>
            <p>
              A Python + <code>pyoxigraph</code> toolchain (<code>tools/kg-sim/</code>) loads all{" "}
              <strong>{totalQuads.toLocaleString()}</strong> N-Quads into a local Rust-backed RDF
              store to verify ground-truth SPARQL 1.1 answers against the distributed edge router.
              Across 39 dual-mode benchmark queries: <strong>95.5% cells pruned</strong>,{" "}
              <strong>0 false negatives</strong>, <strong>0.00% empirical FPR</strong> on absent
              probes, and <strong>2.5× lower mean latency</strong> (0.7 ms vs. 1.8 ms locally).
            </p>
          </div>
        </div>
      </section>

      {/* Browser WASM + Roadmap */}
      <section className="landing-section">
        <div className="roadmap-card">
          <div>
            <div className="pillar-num">LIVE IN WORKBENCH + NEXT MILESTONE</div>
            <h4>
              <Sparkles size={15} /> In-Browser Oxigraph WASM &amp; Product Roadmap
            </h4>
            <p>
              <strong>Live Now: In-Browser Oxigraph WASM SPARQL 1.1 Console.</strong> Open Tab 4
              in the Live Workbench to hydrate returned federated N-Quads directly into a Rust/WASM
              Oxigraph store inside your browser tab and execute ad-hoc SPARQL 1.1 queries in
              sub-millisecond latency with zero server round-trips.
              <br />
              <strong>Next Milestone: Neuro-Symbolic Extraction &amp; <code>kg-lint</code> / <code>kg-diff</code>.</strong>{" "}
              SHACL-validated LLM ingestion pipeline for unstructured SAR filings, evolving into a
              standalone CLI for linting, entity-linking, and semantically diffing knowledge graphs.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
