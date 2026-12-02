import { AlertOctagon, Filter, Gauge, HelpCircle, Layers } from "lucide-react";
import type { RoutingTelemetry } from "../api";

interface Props {
  telemetry: RoutingTelemetry;
}

export function BloomTelemetry({ telemetry }: Props) {
  const prunePct =
    telemetry.cellsTotal > 0
      ? Math.round((telemetry.cellsPruned / telemetry.cellsTotal) * 100)
      : 0;

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>
            <Filter size={16} /> Bloom Filter Routing Telemetry
          </h3>
          <div className="panel-sub">
            Per-cell filter spec: <code>m=48,000 bits, k=7 hashes (~6 KB/vault, target 1% FPR)</code>
          </div>
        </div>
        <div className="pill-row">
          <span className="pill">{telemetry.mode === "bloom" ? "BLOOM ROUTER" : "NAIVE FAN-OUT"}</span>
          <span
            className="pill"
            title="Fast reads the globally replicated Cloudflare KV manifest; Strict reads directly from control-plane DirectoryDO."
          >
            {telemetry.consistency.toUpperCase()} ({telemetry.manifestSource})
          </span>
          <span className="pill">{telemetry.hopsExecuted} hop(s)</span>
        </div>
      </div>

      {telemetry.partial && (
        <div className="alert-banner">
          <AlertOctagon size={16} />
          <div>
            <strong>Partial Result (Blast-Radius Isolation Active):</strong> The Bloom filter
            matched unavailable/timed-out vault(s):{" "}
            <code>{telemetry.cellsUnavailable.join(", ")}</code>. Healthy jurisdictions still
            returned verified facts. Tanis never silently drops missing jurisdictions.
          </div>
        </div>
      )}

      <div className="stat-strip">
        <div className="stat-box">
          <span
            className="metric-label"
            title="Regional vaults skipped without an RPC because at least one of the 7 Bloom filter bits was 0."
          >
            Vaults Skipped (Pruned) <HelpCircle size={11} className="help-icon" />
          </span>
          <span className="stat-big gold">
            {telemetry.cellsPruned}/{telemetry.cellsTotal}{" "}
            <small>({prunePct}%)</small>
          </span>
        </div>
        <div className="stat-box">
          <span className="metric-label">Vaults Queried</span>
          <span className="stat-big">{telemetry.cellsQueried}</span>
        </div>
        <div className="stat-box">
          <span
            className="metric-label"
            title="Vaults whose Bloom filter matched by hash collision, causing 1 harmless RPC that returned 0 rows."
          >
            Bloom False Positives <HelpCircle size={11} className="help-icon" />
          </span>
          <span className="stat-big">{telemetry.falsePositives}</span>
        </div>
        <div className="stat-box">
          <span className="metric-label">
            <Gauge size={12} /> Total Latency
          </span>
          <span className="stat-big">{telemetry.latencyMs.total} ms</span>
          <span className="metric-sub">
            manifest {telemetry.latencyMs.manifest}ms · probe {telemetry.latencyMs.bloomProbe}ms ·
            RPC {telemetry.latencyMs.scatterGather}ms
          </span>
        </div>
      </div>

      <div className="hop-list">
        {telemetry.hopTraces.map((h) => (
          <div key={h.hop} className="hop-row">
            <div className="hop-tag">
              <Layers size={13} /> Hop {h.hop}
            </div>
            <div className="hop-details">
              <div>
                <strong>
                  {h.hop === 1
                    ? "Initial seed probe:"
                    : "Cross-cell bridge discovered → automatic Hop 2 probe:"}
                </strong>{" "}
                <code>{h.seeds.map((s) => s.replace("urn:tanis:", "")).join(", ")}</code>
              </div>
              <div className="hop-meta">
                <span>Matched: {h.cellsMatchedByBloom.join(", ") || "none"}</span>
                <span>·</span>
                <span>Pruned: {h.cellsPruned.length}</span>
                <span>·</span>
                <span>Quads returned: {h.quadsReturned}</span>
                {h.cellsUnavailable.length > 0 && (
                  <>
                    <span>·</span>
                    <span className="danger-text">
                      Unavailable: {h.cellsUnavailable.join(", ")}
                    </span>
                  </>
                )}
                {h.falsePositiveCells.length > 0 && (
                  <>
                    <span>·</span>
                    <span className="warn-text">FP: {h.falsePositiveCells.join(", ")}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
