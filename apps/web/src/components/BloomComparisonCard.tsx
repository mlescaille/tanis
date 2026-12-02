import { CheckCircle2, Scale, X } from "lucide-react";
import type { FederatedQueryResponse } from "../api";

interface Props {
  bloom: FederatedQueryResponse;
  naive: FederatedQueryResponse;
  onDismiss: () => void;
}

export function BloomComparisonCard({ bloom, naive, onDismiss }: Props) {
  const bloomSet = new Set(bloom.quads.map((q) => `${q.s}|${q.p}|${q.o}|${q.g}`));
  const naiveSet = new Set(naive.quads.map((q) => `${q.s}|${q.p}|${q.o}|${q.g}`));
  let missingFromBloom = 0;
  for (const key of naiveSet) {
    if (!bloomSet.has(key)) missingFromBloom++;
  }

  const bt = bloom.telemetry;
  const nt = naive.telemetry;
  const prunePct = bt.cellsTotal > 0 ? Math.round((bt.cellsPruned / bt.cellsTotal) * 100) : 0;

  return (
    <div className="panel compare-panel">
      <div className="panel-header">
        <div>
          <h3>
            <Scale size={15} /> Live Comparison: Bloom Router vs. Naive 12-Cell Fan-Out
          </h3>
          <div className="panel-sub">
            Same query executed back-to-back in both modes to verify fan-out savings and zero false
            negatives.
          </div>
        </div>
        <div className="pill-row">
          <span className="badge badge-ok">
            <CheckCircle2 size={12} style={{ verticalAlign: "middle", marginRight: 4 }} />
            {missingFromBloom === 0
              ? `100% Recall Parity (${bloom.quads.length} identical quads)`
              : `${missingFromBloom} quad(s) differed`}
          </span>
          <button className="btn-xs" onClick={onDismiss} title="Close comparison">
            <X size={13} />
          </button>
        </div>
      </div>

      <div className="compare-grid">
        <div className="compare-col compare-bloom">
          <div className="compare-col-title">Bloom-Routed ({bt.consistency.toUpperCase()})</div>
          <div className="compare-metrics">
            <div>
              <span className="metric-label">Cells Queried</span>
              <span className="stat-big gold">
                {bt.cellsQueried} / {bt.cellsTotal}
              </span>
            </div>
            <div>
              <span className="metric-label">Cells Pruned</span>
              <span className="stat-big gold">
                {bt.cellsPruned} ({prunePct}%)
              </span>
            </div>
            <div>
              <span className="metric-label">False Positives</span>
              <span className="stat-big">{bt.falsePositives}</span>
            </div>
            <div>
              <span className="metric-label">Total Latency</span>
              <span className="stat-big">{bt.latencyMs.total} ms</span>
            </div>
          </div>
        </div>

        <div className="compare-col">
          <div className="compare-col-title">Naive Fan-Out (Broadcast All Vaults)</div>
          <div className="compare-metrics">
            <div>
              <span className="metric-label">Cells Queried</span>
              <span className="stat-big">
                {nt.cellsQueried} / {nt.cellsTotal}
              </span>
            </div>
            <div>
              <span className="metric-label">Cells Pruned</span>
              <span className="stat-big">0 (0%)</span>
            </div>
            <div>
              <span className="metric-label">Wasted Vault RPCs</span>
              <span className="stat-big warn-text">
                {Math.max(0, nt.cellsQueried - bt.cellsQueried)}
              </span>
            </div>
            <div>
              <span className="metric-label">Total Latency</span>
              <span className="stat-big">{nt.latencyMs.total} ms</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
