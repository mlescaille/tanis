import {
  AlertTriangle,
  ArrowRightLeft,
  HelpCircle,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Zap,
} from "lucide-react";
import type { CellWithStats } from "../api";

interface Props {
  cells: CellWithStats[];
  busyCell: string | null;
  onToggleQuarantine: (cell: CellWithStats) => void;
  onCycleLatency: (cell: CellWithStats) => void;
  onEvacuate: (cell: CellWithStats) => void;
  onPoisonWrite: (cell: CellWithStats) => void;
}

const STATUS_BADGE: Record<string, string> = {
  HEALTHY: "badge badge-ok",
  DEGRADED: "badge badge-warn",
  QUARANTINED: "badge badge-danger",
  EVACUATING: "badge badge-info",
};

export function CellGrid({
  cells,
  busyCell,
  onToggleQuarantine,
  onCycleLatency,
  onEvacuate,
  onPoisonWrite,
}: Props) {
  return (
    <div className="cell-grid">
      {cells.map((cell) => {
        const isBusy = busyCell === cell.logicalId;
        const isQuarantined = cell.status === "QUARANTINED";
        const latency = cell.stats?.chaos?.latencyMs ?? 0;
        const fillPct = ((cell.stats?.bloomFillRatio ?? 0) * 100).toFixed(2);
        const fprPct = ((cell.stats?.estimatedFpr ?? 0) * 100).toFixed(4);

        return (
          <div
            key={cell.logicalId}
            className={`cell-card ${isQuarantined ? "cell-card-quarantined" : latency > 0 ? "cell-card-slow" : ""}`}
          >
            <div className="cell-header">
              <div>
                <div className="cell-title">{cell.logicalId}</div>
                <div className="cell-sub">
                  {cell.label} · <code>{cell.physicalName}</code>
                </div>
              </div>
              {cell.status !== "HEALTHY" && (
                <span className={STATUS_BADGE[cell.status] ?? "badge"}>{cell.status}</span>
              )}
            </div>

            <div className="cell-metrics">
              <div title="RDF facts (subject, predicate, object, graph) persisted in this vault's SQLite Durable Object.">
                <span className="metric-label">
                  Facts (Quads) <HelpCircle size={10} className="help-icon" />
                </span>
                <span className="metric-val">{cell.quadCount}</span>
              </div>
              <div title="Unique hashed bridge entities (Device, Person, ShellCompany, ExternalRef, Account) tracked in this vault's 4-bit Counting Bloom Filter.">
                <span className="metric-label">
                  Entities <HelpCircle size={10} className="help-icon" />
                </span>
                <span className="metric-val">{cell.entityCount}</span>
              </div>
              <div title="Monotonic filter version incremented on every mutation to reject stale out-of-order DO Alarm updates.">
                <span className="metric-label">
                  Filter Epoch <HelpCircle size={10} className="help-icon" />
                </span>
                <span className="metric-val">v{cell.filterEpoch}</span>
              </div>
              <div title="Percentage of the 48,000 Bloom filter bits set to 1, and theoretical false-positive rate (1 - e^(-kn/m))^k.">
                <span className="metric-label">
                  Fill / Est. FPR <HelpCircle size={10} className="help-icon" />
                </span>
                <span className="metric-val">
                  {fillPct}% / {fprPct}%
                </span>
              </div>
            </div>

            <div className="cell-actions">
              <button
                className={`btn-xs ${isQuarantined ? "btn-ok" : "btn-danger"}`}
                disabled={isBusy}
                onClick={() => onToggleQuarantine(cell)}
                title="Isolate this regional vault from reads and writes to prove blast-radius isolation"
              >
                {isQuarantined ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
                {isQuarantined ? "Restore" : "Quarantine"}
              </button>

              <button
                className={`btn-xs ${latency > 0 ? "btn-warn" : ""}`}
                disabled={isBusy}
                onClick={() => onCycleLatency(cell)}
                title="Cycle artificial DO latency: 0ms -> 500ms -> 2200ms (triggers 1500ms router timeout)"
              >
                <Zap size={13} />
                {latency > 0 ? `${latency}ms` : "Latency"}
              </button>

              <button
                className="btn-xs"
                disabled={isBusy}
                onClick={() => onPoisonWrite(cell)}
                title="Send an invalid cross-jurisdiction & negative-USD batch to verify the write-time ontology guard"
              >
                <AlertTriangle size={13} />
                Poison
              </button>

              <button
                className="btn-xs btn-gold"
                disabled={isBusy}
                onClick={() => onEvacuate(cell)}
                title="Live snapshot export + SHA-256 checksum verify + CBF rebuild + atomic swap to next DO generation"
              >
                {isBusy ? <RefreshCw size={13} className="spin" /> : <ArrowRightLeft size={13} />}
                Evacuate
              </button>
            </div>
          </div>
        );
      })}
    </div>
  );
}
