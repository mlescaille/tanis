import { ShieldAlert, ShieldCheck } from "lucide-react";
import type { CellWithStats, RoutingTelemetry } from "../api";

interface Props {
  cells: CellWithStats[];
  telemetry: RoutingTelemetry | null;
  busyCell: string | null;
  onToggleQuarantine: (cell: CellWithStats) => void;
}

type CellRouteVisual = "idle" | "hit" | "pruned" | "fp" | "unavailable";

function classifyCellRoute(cell: CellWithStats, telemetry: RoutingTelemetry | null): CellRouteVisual {
  if (cell.status === "QUARANTINED") return "unavailable";
  if (!telemetry) return "idle";

  if (telemetry.cellsUnavailable.includes(cell.logicalId)) return "unavailable";

  const wasFalsePositive = telemetry.hopTraces.some((h) =>
    h.falsePositiveCells.includes(cell.logicalId)
  );
  const wasQueried = telemetry.hopTraces.some((h) =>
    h.cellsQueried.includes(cell.logicalId)
  );
  const returnedQuads =
    wasQueried &&
    telemetry.hopTraces.some(
      (h) =>
        h.cellsQueried.includes(cell.logicalId) &&
        !h.falsePositiveCells.includes(cell.logicalId) &&
        h.quadsReturned > 0
    );

  if (returnedQuads) return "hit";
  if (wasFalsePositive) return "fp";
  if (wasQueried) return "hit";
  return "pruned";
}

const VISUAL_LABELS: Record<CellRouteVisual, string> = {
  idle: "Ready",
  hit: "Bloom Hit · Queried",
  pruned: "Pruned by Bloom",
  fp: "Bloom False Positive",
  unavailable: "Quarantined / Timeout",
};

export function CellRoutingMap({ cells, telemetry, busyCell, onToggleQuarantine }: Props) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>Live 12-Cell Routing Map</h3>
          <div className="panel-sub">
            Watch which regional vaults light up or get pruned on every query. Click the shield on
            any vault to quarantine or restore it inline and re-run to test blast-radius isolation.
          </div>
        </div>
        <div className="legend">
          <span className="legend-item">
            <span className="dot" style={{ background: "#1d4ed8" }} /> Hit &amp; Queried
          </span>
          <span className="legend-item">
            <span className="dot" style={{ background: "#94a3b8" }} /> Pruned (Skipped)
          </span>
          <span className="legend-item">
            <span className="dot" style={{ background: "#b45309" }} /> False Positive
          </span>
          <span className="legend-item">
            <span className="dot" style={{ background: "#b91c1c" }} /> Quarantined / Unavailable
          </span>
        </div>
      </div>

      <div className="routing-map-grid">
        {cells.map((cell) => {
          const state = classifyCellRoute(cell, telemetry);
          const isQ = cell.status === "QUARANTINED";
          return (
            <div key={cell.logicalId} className={`route-chip route-${state}`}>
              <div className="route-chip-top">
                <span className="route-chip-id">{cell.logicalId}</span>
                <button
                  className="icon-mini"
                  disabled={busyCell === cell.logicalId}
                  onClick={() => onToggleQuarantine(cell)}
                  title={isQ ? `Restore ${cell.logicalId}` : `Quarantine ${cell.logicalId}`}
                >
                  {isQ ? <ShieldCheck size={13} /> : <ShieldAlert size={13} />}
                </button>
              </div>
              <div className="route-chip-label">{cell.label}</div>
              <div className="route-chip-state">{VISUAL_LABELS[state]}</div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
