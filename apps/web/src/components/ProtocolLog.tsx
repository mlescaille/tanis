import { CheckCircle2, Info, ShieldAlert, Terminal, Trash2, XCircle } from "lucide-react";
import type { ProtocolEvent } from "../api";

interface Props {
  events: ProtocolEvent[];
  onClear: () => void;
}

export function ProtocolLog({ events, onClear }: Props) {
  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>
            <Terminal size={15} /> Protocol &amp; Chaos Event Log ({events.length})
          </h3>
          <div className="panel-sub">
            Persistent receipts for ontology write rejections, SHA-256 cell evacuations, and
            quarantine changes.
          </div>
        </div>
        {events.length > 0 && (
          <button className="btn-xs" onClick={onClear}>
            <Trash2 size={12} /> Clear
          </button>
        )}
      </div>

      {events.length === 0 ? (
        <div className="log-empty">
          No protocol events yet. Trigger <strong>Poison</strong>, <strong>Evacuate</strong>,{" "}
          <strong>Quarantine</strong>, or a <strong>Guided Scenario</strong> to inspect live wire
          receipts here.
        </div>
      ) : (
        <div className="log-list">
          {events.map((ev) => (
            <div key={ev.id} className={`log-item log-${ev.kind}`}>
              <div className="log-item-head">
                <span className="log-title">
                  {ev.kind === "success" && <CheckCircle2 size={14} />}
                  {ev.kind === "warn" && <ShieldAlert size={14} />}
                  {ev.kind === "error" && <XCircle size={14} />}
                  {ev.kind === "info" && <Info size={14} />}
                  {ev.title}
                </span>
                <span className="log-time">{ev.timestamp}</span>
              </div>
              <div className="log-summary">{ev.summary}</div>
              {ev.details && ev.details.length > 0 && (
                <ul className="log-details">
                  {ev.details.map((d, idx) => (
                    <li key={idx}>
                      <code>{d}</code>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
