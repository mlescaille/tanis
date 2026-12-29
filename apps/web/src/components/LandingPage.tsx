import {
  ArrowRight,
  ArrowRightLeft,
  Check,
  Database,
  Filter,
  Lock,
  Play,
  ShieldAlert,
  X,
} from "lucide-react";

export type GuidedScenarioId = "mule-bloom" | "eu-outage" | "evacuate-poison";

interface Props {
  cellsLoaded: boolean;
  healthyCount: number;
  totalCells: number;
  totalQuads: number;
  onOpenWorkbench: () => void;
  onOpenArchitecture: () => void;
  onLaunchScenario: (scenario: GuidedScenarioId) => void;
}

const MARKET_ROWS = [
  {
    dimension: "Breach & Custody Risk",
    monolith: "Pools every country's PII into one high-value breach target.",
    naive: "Keeps data in-region.",
    tanis: "Every record stays in its regional ledger. Zero central PII exposure.",
  },
  {
    dimension: "Investigation Speed",
    monolith: "Delayed by batch pipelines and stale regional copies.",
    naive: "Queries every country on every alert; stalls on the slowest region.",
    tanis: "Queries only regions with a match. Real-time multi-hop traces with zero misses.",
  },
  {
    dimension: "Outage Resilience",
    monolith: "One country's traffic spike or bad feed degrades the whole bank.",
    naive: "One offline region stalls cross-border investigations.",
    tanis: "Healthy jurisdictions keep answering uninterrupted. Any blind spot is flagged explicitly.",
  },
  {
    dimension: "Audit & SAR Defensibility",
    monolith: "Unstructured AI summaries that can invent entity links.",
    naive: "Inconsistent schemas across siloed country systems.",
    tanis: "Strict rules at intake. Every AI finding cites the exact source record and country.",
  },
  {
    dimension: "Partner & Country Onboarding",
    monolith: "Adding or untangling a country or partner bank takes months.",
    naive: "Custom routing proxies and manual schema sync per country.",
    tanis: "Each jurisdiction runs in its own boundary you can onboard, isolate, or retire independently.",
  },
];

export function LandingPage({
  cellsLoaded,
  healthyCount,
  totalCells,
  totalQuads,
  onOpenWorkbench,
  onLaunchScenario,
}: Props) {
  return (
    <div className="landing-wrap">
      <section className="hero-card">
        <div className="hero-eyebrow">
          Sovereign Financial Crime Intelligence
        </div>
        <h2 className="hero-title">
          Catch cross-border fraud rings without pooling customer data.
        </h2>
        <p className="hero-subtitle">
          Trace mule networks, structuring, and hidden beneficial owners across every region in
          milliseconds while every record stays in-border. Cut investigation time with audit-ready
          case briefs and zero central breach risk.
        </p>

        <div className="hero-cta-row">
          <button
            className="btn-primary btn-lg"
            onClick={() => onLaunchScenario("mule-bloom")}
          >
            <Play size={14} /> Trace a Live Fraud Ring
          </button>
          <button className="btn-ghost btn-lg" onClick={onOpenWorkbench}>
            Open Investigation Workbench <ArrowRight size={15} />
          </button>
        </div>

        <div className="pulse-strip">
          <div className="pulse-item">
            <span className={`pulse-dot ${cellsLoaded ? "" : "pulse-dot-loading"}`} />
            <span>
              {cellsLoaded ? (
                <>
                  <strong>{healthyCount}/{totalCells || 12}</strong> Sovereign Vaults Online
                </>
              ) : (
                <>Connecting to <strong>12</strong> Regional Vaults...</>
              )}
            </span>
          </div>
          <div className="pulse-item">
            <Filter size={13} />
            <span>
              <strong>75–95%</strong> Regions Bypassed per Search
            </span>
          </div>
          <div className="pulse-item">
            <Lock size={13} />
            <span>
              <strong>0 Bytes</strong> of Centralized PII
            </span>
          </div>
          <div className="pulse-item">
            <Database size={13} />
            <span>
              {cellsLoaded ? (
                <>
                  <strong>{totalQuads.toLocaleString()}</strong> Verified Ledger Links
                </>
              ) : (
                <>Loading verified ledger links...</>
              )}
            </span>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="section-heading">
          <h3>Real-time cross-border visibility without centralizing risk</h3>
          <p>
            Faster SAR triage, zero overnight blind spots, and strict per-region isolation in one
            system.
          </p>
        </div>

        <div className="market-table-wrap">
          <table className="market-table">
            <thead>
              <tr>
                <th>Dimension</th>
                <th>
                  Centralized AML Warehouse
                  <span className="th-sub">Copy all regions into one database</span>
                </th>
                <th>
                  Naive Regional Search
                  <span className="th-sub">Query every country on every alert</span>
                </th>
                <th className="th-tanis">
                  Tanis
                  <span className="th-sub">Sovereign regional vaults</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {MARKET_ROWS.map((row) => (
                <tr key={row.dimension}>
                  <td className="dim-cell">{row.dimension}</td>
                  <td className="muted-cell">
                    <X size={13} className="icon-bad" /> {row.monolith}
                  </td>
                  <td className="muted-cell">{row.naive}</td>
                  <td className="tanis-cell">
                    <Check size={14} className="icon-good" /> {row.tanis}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="landing-section">
        <div className="section-heading">
          <h3>See it run live.</h3>
          <p>
            Pick a scenario below to run a real cross-border investigation across 12 isolated
            regional vaults.
          </p>
        </div>

        <div className="scenario-grid">
          <button className="scenario-card" onClick={() => onLaunchScenario("mule-bloom")}>
            <div className="scenario-icon gold-bg">
              <Filter size={17} />
            </div>
            <div className="scenario-body">
              <div className="scenario-title">1. Uncover a 3-Country Mule Ring</div>
              <p>
                Follow one shared device across the US, UK, and EU. See Tanis return every link
                while skipping 9 irrelevant countries.
              </p>
              <span className="scenario-link">
                Run live trace <ArrowRight size={13} />
              </span>
            </div>
          </button>

          <button className="scenario-card" onClick={() => onLaunchScenario("eu-outage")}>
            <div className="scenario-icon red-bg">
              <ShieldAlert size={17} />
            </div>
            <div className="scenario-body">
              <div className="scenario-title">2. Take Europe Offline Mid-Investigation</div>
              <p>
                Quarantine the EU vault live. Watch the US and UK keep answering while Tanis openly
                reports the missing region.
              </p>
              <span className="scenario-link">
                Simulate regional outage <ArrowRight size={13} />
              </span>
            </div>
          </button>

          <button className="scenario-card" onClick={() => onLaunchScenario("evacuate-poison")}>
            <div className="scenario-icon blue-bg">
              <ArrowRightLeft size={17} />
            </div>
            <div className="scenario-body">
              <div className="scenario-title">3. Stop Bad Data &amp; Move a Regional Vault</div>
              <p>
                Block a corrupted cross-border record before it enters storage, then migrate the EU
                vault live with zero lost records.
              </p>
              <span className="scenario-link">
                Test data integrity <ArrowRight size={13} />
              </span>
            </div>
          </button>
        </div>
      </section>
    </div>
  );
}
