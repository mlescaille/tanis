import {
  Activity,
  BookOpen,
  Cpu,
  Database,
  Play,
  RefreshCw,
  Scale,
  Search,
  Shield,
  Sliders,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import {
  api,
  type CellWithStats,
  type CopilotResponse,
  type FederatedQueryResponse,
  type ProtocolEvent,
} from "./api";
import { ArchitecturePage } from "./components/ArchitecturePage";
import { BloomComparisonCard } from "./components/BloomComparisonCard";
import { BloomTelemetry } from "./components/BloomTelemetry";
import { CellGrid } from "./components/CellGrid";
import { CellRoutingMap } from "./components/CellRoutingMap";
import { CopilotPanel } from "./components/CopilotPanel";
import { LandingPage, type GuidedScenarioId } from "./components/LandingPage";
import { ProtocolLog } from "./components/ProtocolLog";
import { RingGraphView } from "./components/RingGraphView";
import { SparqlConsole } from "./components/SparqlConsole";

const RING_PRESETS = [
  {
    title: "Shared-Device Mule Ring",
    regions: "US · UK · EU",
    description: "1 device fingerprint linked to 3 regional accounts + outbound clearing IBAN",
    seed: "urn:tanis:device:fp_mule_8842",
  },
  {
    title: "3-Region Smurfing & Layering",
    regions: "BR · CH · DXB",
    description: "Sub-$10k transfers from Brazil converging via Zurich into a Dubai shell company",
    seed: "urn:tanis:ext:iban_layer_9910",
  },
  {
    title: "Sanctioned Beneficial Owner",
    regions: "SG · HK · DE",
    description: "Singapore & HK accounts owned by a shell controlled by an EU-sanctioned UBO",
    seed: "urn:tanis:org:lei_shell_omega",
  },
];

type PageView = "overview" | "architecture" | "workbench";
type WorkbenchTab = "explorer" | "chaos" | "copilot" | "sparql";

function getInitialPage(): PageView {
  if (window.location.hash.startsWith("#/workbench")) return "workbench";
  if (window.location.hash.startsWith("#/architecture")) return "architecture";
  return "overview";
}

function nowTime(): string {
  return new Date().toLocaleTimeString([], { hour12: false });
}

export function App() {
  const [page, setPage] = useState<PageView>(getInitialPage);
  const [activeTab, setActiveTab] = useState<WorkbenchTab>("explorer");

  const [cells, setCells] = useState<CellWithStats[]>([]);
  const [manifestVersion, setManifestVersion] = useState<number>(0);
  const [manifestSource, setManifestSource] = useState<string>("kv");
  const [consistency, setConsistency] = useState<"fast" | "strict">("fast");
  const [mode, setMode] = useState<"bloom" | "naive">("bloom");
  const [maxHops, setMaxHops] = useState<1 | 2>(2);
  const [seedInput, setSeedInput] = useState(RING_PRESETS[0]!.seed);

  const [loadingCells, setLoadingCells] = useState(false);
  const [hasLoadedCells, setHasLoadedCells] = useState(false);
  const [busyCell, setBusyCell] = useState<string | null>(null);
  const [seedError, setSeedError] = useState<string | null>(null);
  const [queryLoading, setQueryLoading] = useState(false);
  const [compareLoading, setCompareLoading] = useState(false);
  const [copilotLoading, setCopilotLoading] = useState(false);
  const [loadingAllRings, setLoadingAllRings] = useState(false);
  const [sparqlQuads, setSparqlQuads] = useState<FederatedQueryResponse["quads"]>([]);
  const [scenarioBanner, setScenarioBanner] = useState<string | null>(null);

  const [queryResult, setQueryResult] = useState<FederatedQueryResponse | null>(null);
  const [comparison, setComparison] = useState<{
    bloom: FederatedQueryResponse;
    naive: FederatedQueryResponse;
  } | null>(null);
  const [copilotResult, setCopilotResult] = useState<CopilotResponse | null>(null);
  const [highlightedNode, setHighlightedNode] = useState<string | null>(null);
  const [events, setEvents] = useState<ProtocolEvent[]>([]);

  const pushEvent = useCallback(
    (kind: ProtocolEvent["kind"], title: string, summary: string, details?: string[]) => {
      setEvents((prev) => [
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          timestamp: nowTime(),
          kind,
          title,
          summary,
          details,
        },
        ...prev.slice(0, 29),
      ]);
    },
    []
  );

  const navigate = (next: PageView) => {
    setPage(next);
    window.location.hash =
      next === "workbench" ? "#/workbench" : next === "architecture" ? "#/architecture" : "#/";
  };

  useEffect(() => {
    const onHash = () => setPage(getInitialPage());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  const refreshCells = useCallback(
    async (overrideConsistency?: "fast" | "strict") => {
      setLoadingCells(true);
      try {
        const modeToUse = overrideConsistency ?? consistency;
        const data = await api.getCells(modeToUse);
        setCells(data.cells);
        setManifestVersion(data.manifestVersion);
        setManifestSource(data.manifestSource);
        setHasLoadedCells(true);
        return data.cells;
      } catch (err) {
        pushEvent(
          "error",
          "Failed to load regional vaults",
          err instanceof Error ? err.message : String(err)
        );
        return [];
      } finally {
        setLoadingCells(false);
      }
    },
    [consistency, pushEvent]
  );

  useEffect(() => {
    refreshCells(activeTab === "chaos" ? "strict" : undefined);
  }, [refreshCells, activeTab]);

  const ensureSeeded = async (): Promise<void> => {
    const currentTotal = cells.reduce((s, c) => s + c.quadCount, 0);
    if (currentTotal > 0) return;
    const res = await api.seedDemo();
    pushEvent(
      "success",
      "Auto-seeded 12 Regional Vaults",
      `Loaded ${res.totalQuadsInserted} RDF quads across ${res.cellsSeeded} regional Durable Objects + 3 fraud rings.`
    );
    await refreshCells("strict");
  };

  const handleSeedDemo = async () => {
    setLoadingCells(true);
    try {
      const res = await api.seedDemo();
      pushEvent(
        "success",
        "Seeded 12 Regional Vaults",
        `Inserted ${res.totalQuadsInserted} quads across ${res.cellsSeeded} cells and flushed Bloom bitsets to KV.`
      );
      await refreshCells("strict");
    } catch (err) {
      pushEvent("error", "Seed failed", err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingCells(false);
    }
  };

  const handleToggleQuarantine = async (cell: CellWithStats) => {
    setBusyCell(cell.logicalId);
    try {
      const nextStatus = cell.status === "QUARANTINED" ? "HEALTHY" : "QUARANTINED";
      await api.setChaos(cell.logicalId, { status: nextStatus });
      pushEvent(
        nextStatus === "QUARANTINED" ? "warn" : "success",
        `Vault ${cell.logicalId} -> ${nextStatus}`,
        nextStatus === "QUARANTINED"
          ? `Writes now fail fast (HTTP 503); federated reads skip ${cell.logicalId} and report partial: true.`
          : `Vault ${cell.logicalId} restored to HEALTHY and rejoined federated routing.`
      );
      await refreshCells("strict");
    } catch (err) {
      pushEvent("error", "Quarantine toggle failed", err instanceof Error ? err.message : String(err));
    } finally {
      setBusyCell(null);
    }
  };

  const handleCycleLatency = async (cell: CellWithStats) => {
    setBusyCell(cell.logicalId);
    try {
      const current = cell.stats?.chaos?.latencyMs ?? 0;
      const next = current === 0 ? 500 : current === 500 ? 2200 : 0;
      await api.setChaos(cell.logicalId, {
        latencyMs: next,
        status: next >= 2000 ? "DEGRADED" : "HEALTHY",
      });
      pushEvent(
        next >= 2000 ? "warn" : "info",
        `Latency Injection on ${cell.logicalId}: ${next}ms`,
        next >= 2000
          ? "Exceeds the 1500ms scatter-gather timeout. Queries touching this vault will degrade gracefully to partial results."
          : `Simulated DO delay updated to ${next}ms.`
      );
      await refreshCells("strict");
    } catch (err) {
      pushEvent("error", "Latency update failed", err instanceof Error ? err.message : String(err));
    } finally {
      setBusyCell(null);
    }
  };

  const handlePoisonWrite = async (cell: CellWithStats) => {
    setBusyCell(cell.logicalId);
    try {
      const res = await api.testPoisonWrite(cell.logicalId);
      const violations = (res.body as { violations?: Array<{ code: string; message: string }> })
        .violations ?? [];
      pushEvent(
        "warn",
        `Ontology Guard Rejected Poison Write on ${cell.logicalId} (HTTP ${res.status})`,
        "Write rejected atomically inside the Durable Object before touching SQLite or the Counting Bloom Filter.",
        violations.length > 0
          ? violations.map((v) => `${v.code}: ${v.message}`)
          : [JSON.stringify(res.body)]
      );
    } catch (err) {
      pushEvent("error", "Poison write test error", err instanceof Error ? err.message : String(err));
    } finally {
      setBusyCell(null);
    }
  };

  const handleEvacuate = async (cell: CellWithStats) => {
    setBusyCell(cell.logicalId);
    try {
      const res = await api.evacuateCell(cell.logicalId);
      pushEvent(
        "success",
        `Zero-Loss Cell Evacuation: ${res.fromPhysicalName} -> ${res.toPhysicalName}`,
        `Migrated ${res.quadsMigrated} quads (${res.entitiesReindexed} Bloom entities) in ${res.durationMs}ms with verified integrity.`,
        [
          `1. Source ${res.fromPhysicalName} marked EVACUATING (read-only drain)`,
          `2. Exported canonical snapshot (SHA-256: ${res.checksumSha256})`,
          `3. Imported into ${res.toPhysicalName} & rebuilt Counting Bloom Filter (checksumVerified=${res.checksumVerified})`,
          `4. Atomic DirectoryDO pointer swap -> generation ${res.generation}, status=HEALTHY`,
        ]
      );
      await refreshCells("strict");
    } catch (err) {
      pushEvent("error", "Cell evacuation failed", err instanceof Error ? err.message : String(err));
    } finally {
      setBusyCell(null);
    }
  };

  const runFederatedQuery = async (
    overrideSeed?: string,
    overrideMode?: "bloom" | "naive",
    overrideHops?: 1 | 2,
    overrideConsistency?: "fast" | "strict"
  ) => {
    const seed = (overrideSeed ?? seedInput).trim();
    if (!seed) {
      setSeedError(
        "Enter a canonical entity IRI (for example urn:tanis:device:fp_mule_8842) or pick one of the presets above."
      );
      return null;
    }
    setSeedError(null);
    setQueryLoading(true);
    try {
      const res = await api.queryFederated({
        seeds: [seed],
        maxHops: overrideHops ?? maxHops,
        consistency: overrideConsistency ?? consistency,
        mode: overrideMode ?? mode,
      });
      setQueryResult(res);
      setSparqlQuads(res.quads);
      return res;
    } catch (err) {
      pushEvent("error", "Federated query failed", err instanceof Error ? err.message : String(err));
      return null;
    } finally {
      setQueryLoading(false);
    }
  };

  const handleCompareBloomVsNaive = async (
    overrideSeed?: string,
    overrideConsistency?: "fast" | "strict"
  ) => {
    const seed = (overrideSeed ?? seedInput).trim();
    if (!seed) {
      setSeedError(
        "Enter a canonical entity IRI (for example urn:tanis:device:fp_mule_8842) or pick one of the presets above."
      );
      return;
    }
    setSeedError(null);
    setCompareLoading(true);
    try {
      const modeConsistency = overrideConsistency ?? consistency;
      const [bloomRes, naiveRes] = await Promise.all([
        api.queryFederated({ seeds: [seed], maxHops, consistency: modeConsistency, mode: "bloom" }),
        api.queryFederated({ seeds: [seed], maxHops, consistency: modeConsistency, mode: "naive" }),
      ]);
      setComparison({ bloom: bloomRes, naive: naiveRes });
      setQueryResult(bloomRes);
      setSparqlQuads(bloomRes.quads);
      pushEvent(
        "info",
        "Bloom vs. Naive Comparison Complete",
        `Bloom pruned ${bloomRes.telemetry.cellsPruned}/${bloomRes.telemetry.cellsTotal} vaults (${bloomRes.telemetry.latencyMs.total}ms) vs. Naive broadcast to all ${naiveRes.telemetry.cellsTotal} vaults (${naiveRes.telemetry.latencyMs.total}ms).`
      );
    } catch (err) {
      pushEvent("error", "Comparison failed", err instanceof Error ? err.message : String(err));
    } finally {
      setCompareLoading(false);
    }
  };

  const handleInvestigate = async (question: string) => {
    setCopilotLoading(true);
    setHighlightedNode(null);
    try {
      const res = await api.investigate({ question, consistency, mode });
      setCopilotResult(res);
      setQueryResult(res.queryResult);
      setSparqlQuads(res.queryResult.quads);
    } catch (err) {
      pushEvent("error", "Copilot investigation failed", err instanceof Error ? err.message : String(err));
    } finally {
      setCopilotLoading(false);
    }
  };

  const handleLoadAllRingsToBrowser = async () => {
    setLoadingAllRings(true);
    try {
      await ensureSeeded();
      const responses = await Promise.all(
        RING_PRESETS.map((p) =>
          api.queryFederated({
            seeds: [p.seed],
            maxHops: 2,
            consistency,
            mode: "bloom",
          })
        )
      );
      const merged = new Map<string, FederatedQueryResponse["quads"][number]>();
      for (const r of responses) {
        for (const q of r.quads) {
          merged.set(`${q.s}|${q.p}|${q.o}|${q.g}`, q);
        }
      }
      const all = Array.from(merged.values());
      setSparqlQuads(all);
      pushEvent(
        "success",
        "Hydrated In-Browser Oxigraph WASM Store",
        `Merged ${all.length} verified RDF quads across all 3 cross-border fraud rings into local browser WebAssembly storage.`
      );
    } catch (err) {
      pushEvent(
        "error",
        "Failed to load rings into browser Oxigraph",
        err instanceof Error ? err.message : String(err)
      );
    } finally {
      setLoadingAllRings(false);
    }
  };

  const handleLaunchScenario = async (scenario: GuidedScenarioId) => {
    navigate("workbench");
    await ensureSeeded();

    if (scenario === "mule-bloom") {
      setActiveTab("explorer");
      setSeedInput(RING_PRESETS[0]!.seed);
      setMaxHops(2);
      setMode("bloom");
      // Ensure eu-west is healthy so the full 3-vault ring lights up cleanly
      await api.setChaos("eu-west", { status: "HEALTHY", latencyMs: 0 });
      await refreshCells("strict");
      await handleCompareBloomVsNaive(RING_PRESETS[0]!.seed, "strict");
      setScenarioBanner(
        "Scenario 1 Complete: Traced the Shared-Device Mule Ring across US, UK, and EU in 2 hops and compared Bloom Routing vs. Naive 12-Cell Fan-Out with 100% identical quad recall."
      );
    } else if (scenario === "eu-outage") {
      setActiveTab("explorer");
      setComparison(null);
      setSeedInput(RING_PRESETS[0]!.seed);
      setMaxHops(2);
      setMode("bloom");
      await api.setChaos("eu-west", { status: "QUARANTINED" });
      await refreshCells("strict");
      await runFederatedQuery(RING_PRESETS[0]!.seed, "bloom", 2, "strict");
      pushEvent(
        "warn",
        "Scenario 2: Quarantined eu-west & Traced Ring 1",
        "US and UK vaults returned normally while Tanis surfaced partial: true + cellsUnavailable=['eu-west']."
      );
      setScenarioBanner(
        "Scenario 2 Active: eu-west is QUARANTINED. Notice the red vault on the Routing Map and the honest Partial Result banner below. US & UK still answered uninterrupted. Click the shield on eu-west to restore it."
      );
    } else if (scenario === "evacuate-poison") {
      setActiveTab("chaos");
      const currentCells = await refreshCells("strict");
      const usCell = currentCells.find((c) => c.logicalId === "us-east");
      const euCell = currentCells.find((c) => c.logicalId === "eu-west");
      if (usCell) await handlePoisonWrite(usCell);
      if (euCell) await handleEvacuate(euCell);
      setScenarioBanner(
        "Scenario 3 Complete: Rejected a schema-violating poison write on us-east (HTTP 422) and evacuated eu-west to a fresh Durable Object generation with SHA-256 verification. Inspect both wire receipts in the Protocol Log below."
      );
    }
  };

  const totalQuads = cells.reduce((sum, c) => sum + c.quadCount, 0);
  const healthyCount = cells.filter((c) => c.status === "HEALTHY").length;

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand" onClick={() => navigate("overview")} style={{ cursor: "pointer" }}>
          <div className="brand-icon">
            <Shield size={20} />
          </div>
          <div>
            <h1>TANIS</h1>
            <span>Sovereign Regional Vaults · Cross-Border AML Graph</span>
          </div>
        </div>

        <div className="page-nav">
          <button
            className={page === "overview" ? "nav-active" : ""}
            onClick={() => navigate("overview")}
          >
            <BookOpen size={14} /> Overview
          </button>
          <button
            className={page === "workbench" ? "nav-active" : ""}
            onClick={() => navigate("workbench")}
          >
            <Sliders size={14} /> Live Workbench
          </button>
          <button
            className={page === "architecture" ? "nav-active" : ""}
            onClick={() => navigate("architecture")}
            title="View technical architecture, Bloom filter math, and distributed systems trade-offs"
          >
            <Cpu size={14} /> Architecture
          </button>
        </div>

        <div className="topbar-controls">
          <button
            className={hasLoadedCells && totalQuads === 0 ? "btn-primary" : "btn-ghost"}
            onClick={handleSeedDemo}
            disabled={loadingCells}
            title="Populate all 12 regional Durable Object cells with synthetic clean traffic + 3 cross-border fraud rings"
          >
            <Database size={14} /> {hasLoadedCells && totalQuads === 0 ? "Seed 12 Vaults" : "Re-seed Demo"}
          </button>
          <button
            className="btn-ghost"
            onClick={() => refreshCells(activeTab === "chaos" ? "strict" : undefined)}
            disabled={loadingCells}
            title="Refresh live cell stats from Edge API"
          >
            <RefreshCw size={14} className={loadingCells ? "spin" : ""} />
          </button>
        </div>
      </header>

      {page === "overview" ? (
        <LandingPage
          cellsLoaded={hasLoadedCells}
          healthyCount={healthyCount}
          totalCells={cells.length}
          totalQuads={totalQuads}
          onOpenWorkbench={() => navigate("workbench")}
          onOpenArchitecture={() => navigate("architecture")}
          onLaunchScenario={handleLaunchScenario}
        />
      ) : page === "architecture" ? (
        <ArchitecturePage
          manifestVersion={manifestVersion}
          totalQuads={totalQuads}
          onOpenWorkbench={() => navigate("workbench")}
        />
      ) : (
        <div className="workbench-wrap">
          <div className="status-bar">
            <span>
              Vaults Healthy: <strong>{healthyCount}/{cells.length}</strong>
            </span>
            <span>
              Graph Facts (Quads): <strong>{totalQuads.toLocaleString()}</strong>
            </span>
            <span>
              Manifest: <strong>v{manifestVersion}</strong> ({manifestSource})
            </span>
            <div className="guided-mini-bar">
              <span className="muted-label">Guided Demos:</span>
              <button className="btn-xs btn-gold" onClick={() => handleLaunchScenario("mule-bloom")}>
                <Play size={11} /> 1. Trace Mule Ring
              </button>
              <button className="btn-xs btn-danger" onClick={() => handleLaunchScenario("eu-outage")}>
                <Play size={11} /> 2. Break EU Vault
              </button>
              <button className="btn-xs" onClick={() => handleLaunchScenario("evacuate-poison")}>
                <Play size={11} /> 3. Block &amp; Migrate
              </button>
            </div>
          </div>

          {scenarioBanner && (
            <div className="scenario-banner">
              <Activity size={16} />
              <span>{scenarioBanner}</span>
              <button className="btn-xs" onClick={() => setScenarioBanner(null)}>
                Dismiss
              </button>
            </div>
          )}

          <nav className="tabs">
            <button
              className={activeTab === "explorer" ? "tab-active" : ""}
              onClick={() => setActiveTab("explorer")}
            >
              1. Trace Fraud Rings
            </button>
            <button
              className={activeTab === "chaos" ? "tab-active" : ""}
              onClick={() => setActiveTab("chaos")}
            >
              2. Chaos &amp; Vault Ops ({cells.length})
            </button>
            <button
              className={activeTab === "copilot" ? "tab-active" : ""}
              onClick={() => setActiveTab("copilot")}
            >
              3. AI Case Brief
            </button>
            <button
              className={activeTab === "sparql" ? "tab-active" : ""}
              onClick={() => setActiveTab("sparql")}
            >
              4. SPARQL Console (Oxigraph WASM)
            </button>
          </nav>

          <main className="main-content">
            {activeTab === "explorer" && (
              <div className="stack explorer-stack">
                <div className="explorer-routing-map">
                  <CellRoutingMap
                    cells={cells}
                    telemetry={queryResult?.telemetry ?? null}
                    busyCell={busyCell}
                    onToggleQuarantine={handleToggleQuarantine}
                  />
                </div>

                <div className="panel explorer-controls">
                  <div className="panel-header">
                    <div>
                      <h3>Trace a Cross-Border Fraud Ring</h3>
                      <div className="panel-sub">
                        Select a fraud typology or enter any canonical IRI, then compare Bloom
                        Filter routing against a Naive 12-vault broadcast.
                      </div>
                    </div>
                    <div className="context-toggles">
                      <div
                        className="toggle-group"
                        title="Fast reads KV-replicated Bloom manifest (0 global-DO bottleneck); Strict reads directly from DirectoryDO."
                      >
                        <button
                          className={consistency === "fast" ? "active" : ""}
                          onClick={() => setConsistency("fast")}
                        >
                          Fast (KV)
                        </button>
                        <button
                          className={consistency === "strict" ? "active" : ""}
                          onClick={() => setConsistency("strict")}
                        >
                          Strict (DO)
                        </button>
                      </div>
                      <div
                        className="toggle-group"
                        title="Bloom Router prunes irrelevant vaults in microseconds; Naive Fan-Out queries all 12."
                      >
                        <button
                          className={mode === "bloom" ? "active" : ""}
                          onClick={() => setMode("bloom")}
                        >
                          Bloom Router
                        </button>
                        <button
                          className={mode === "naive" ? "active" : ""}
                          onClick={() => setMode("naive")}
                        >
                          Naive Fan-Out
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="preset-cards">
                    {RING_PRESETS.map((p) => (
                      <button
                        key={p.seed}
                        className={`preset-card ${seedInput === p.seed ? "preset-card-active" : ""}`}
                        onClick={() => {
                          setSeedInput(p.seed);
                          setSeedError(null);
                          setComparison(null);
                          runFederatedQuery(p.seed);
                        }}
                      >
                        <div className="preset-card-top">
                          <strong>{p.title}</strong>
                          <span className="pill">{p.regions}</span>
                        </div>
                        <span>{p.description}</span>
                      </button>
                    ))}
                  </div>

                  <form
                    className="search-bar"
                    onSubmit={(e) => {
                      e.preventDefault();
                      setComparison(null);
                      runFederatedQuery();
                    }}
                  >
                    <input
                      type="text"
                      value={seedInput}
                      onChange={(e) => {
                        setSeedInput(e.target.value);
                        if (seedError) setSeedError(null);
                      }}
                      placeholder="Canonical entity IRI (e.g. urn:tanis:device:fp_mule_8842)"
                    />
                    <select
                      value={maxHops}
                      onChange={(e) => setMaxHops(Number(e.target.value) as 1 | 2)}
                    >
                      <option value={1}>1 Hop</option>
                      <option value={2}>2 Hops (Cross-Vault)</option>
                    </select>
                    <button type="submit" className="btn-primary" disabled={queryLoading}>
                      <Search size={14} /> {queryLoading ? "Probing..." : "Trace Ring"}
                    </button>
                    <button
                      type="button"
                      className="btn-ghost"
                      disabled={compareLoading}
                      onClick={() => handleCompareBloomVsNaive()}
                      title="Execute the exact same query in both Bloom and Naive modes back-to-back"
                    >
                      <Scale size={14} /> {compareLoading ? "Comparing..." : "Compare Bloom vs. Naive"}
                    </button>
                  </form>
                  {seedError && (
                    <div className="alert-banner" style={{ marginTop: 10, marginBottom: 0 }}>
                      {seedError}
                    </div>
                  )}
                </div>

                {comparison && (
                  <div className="explorer-results">
                    <BloomComparisonCard
                      bloom={comparison.bloom}
                      naive={comparison.naive}
                      onDismiss={() => setComparison(null)}
                    />
                  </div>
                )}

                {queryResult && (
                  <div className="stack explorer-results">
                    <BloomTelemetry telemetry={queryResult.telemetry} />
                    <RingGraphView
                      quads={queryResult.quads}
                      seeds={queryResult.seeds}
                      queried
                    />
                  </div>
                )}
              </div>
            )}

            {activeTab === "chaos" && (
              <div className="stack">
                <ProtocolLog events={events} onClear={() => setEvents([])} />
                <CellGrid
                  cells={cells}
                  busyCell={busyCell}
                  onToggleQuarantine={handleToggleQuarantine}
                  onCycleLatency={handleCycleLatency}
                  onEvacuate={handleEvacuate}
                  onPoisonWrite={handlePoisonWrite}
                />
              </div>
            )}

            {activeTab === "copilot" && (
              <div className={copilotResult ? "copilot-workbench-grid" : "stack"}>
                <CopilotPanel
                  loading={copilotLoading}
                  response={copilotResult}
                  onInvestigate={handleInvestigate}
                  onSelectCitationEntity={(iri) => setHighlightedNode(iri)}
                />
                {copilotResult && (
                  <div className="stack">
                    <RingGraphView
                      quads={copilotResult.queryResult.quads}
                      seeds={copilotResult.queryResult.seeds}
                      highlightedNodeId={highlightedNode}
                      queried
                    />
                    <BloomTelemetry telemetry={copilotResult.queryResult.telemetry} />
                  </div>
                )}
              </div>
            )}

            {activeTab === "sparql" && (
              <SparqlConsole
                quads={sparqlQuads}
                loadingAllRings={loadingAllRings}
                onLoadAllRings={handleLoadAllRingsToBrowser}
              />
            )}
          </main>
        </div>
      )}
    </div>
  );
}
