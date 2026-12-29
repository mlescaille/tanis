import { ArrowRight, Bot, FileCheck2, Send } from "lucide-react";
import { useState } from "react";
import type { CopilotResponse } from "../api";

interface Props {
  loading: boolean;
  response: CopilotResponse | null;
  onInvestigate: (question: string) => void;
  onSelectCitationEntity?: (iri: string) => void;
}

const PRESET_INVESTIGATIONS = [
  {
    title: "Trace Shared-Device Mule Ring",
    tag: "US · UK · EU",
    question: "Investigate device:fp_mule_8842 for cross-border mule ring activity across regions",
  },
  {
    title: "Investigate Cross-Border Smurfing",
    tag: "BR · CH · DXB",
    question: "Trace cross-border smurfing and layering linked to ext:iban_layer_9910",
  },
  {
    title: "Check Sanctioned Shell UBO",
    tag: "SG · HK · DE",
    question: "Check if org:lei_shell_omega connects to any sanctioned beneficial owners",
  },
];

export function CopilotPanel({
  loading,
  response,
  onInvestigate,
  onSelectCitationEntity,
}: Props) {
  const [question, setQuestion] = useState(PRESET_INVESTIGATIONS[0]!.question);

  return (
    <div className="panel">
      <div className="panel-header">
        <div>
          <h3>
            <Bot size={16} /> AI AML Investigator Copilot
          </h3>
          <div className="panel-sub">
            Neuro-symbolic pipeline: the model never reads raw databases directly or invents links.
          </div>
        </div>
        {response && (
          <div className="pill-row">
            <span
              className="pill"
              title={
                response.provider === "gemini"
                  ? `Using live ${response.model ?? "Gemini"} synthesis locked to returned RDF quads.`
                  : response.fallbackReason &&
                      response.fallbackReason !== "no_api_key" &&
                      response.fallbackReason !== "unmatched_query"
                    ? `Deterministic graph engine fallback (${response.fallbackReason}).`
                    : "Deterministic graph engine running over verified RDF quads with zero external LLM calls."
              }
            >
              {response.provider === "gemini"
                ? `${response.model ?? "Gemini"} (Grounded)`
                : response.fallbackReason &&
                    response.fallbackReason !== "no_api_key" &&
                    response.fallbackReason !== "unmatched_query"
                  ? `Deterministic Fallback (${response.fallbackReason})`
                  : "Deterministic Graph Engine"}
            </span>
            {response.plan.seeds.length === 0 ? (
              <span className="pill">No Match</span>
            ) : (
              <span className={`badge risk-${response.riskLevel.toLowerCase()}`}>
                RISK: {response.riskLevel}
              </span>
            )}
          </div>
        )}
      </div>

      <div className="pipeline-strip">
        <div className={`pipe-step ${response ? "pipe-done" : ""}`}>
          <strong>1. Typed Query Plan</strong>
          <span>NL → Zod-validated seeds &amp; hops</span>
        </div>
        <ArrowRight size={14} className="pipe-arrow" />
        <div className={`pipe-step ${response ? "pipe-done" : ""}`}>
          <strong>2. Bloom-Routed Fetch</strong>
          <span>Pruned scatter-gather across 12 vaults</span>
        </div>
        <ArrowRight size={14} className="pipe-arrow" />
        <div className={`pipe-step ${response ? "pipe-done" : ""}`}>
          <strong>3. Cited SAR Brief</strong>
          <span>Every claim locked to returned RDF quads</span>
        </div>
      </div>

      <div className="preset-cards">
        {PRESET_INVESTIGATIONS.map((item) => (
          <button
            key={item.title}
            className="preset-card"
            disabled={loading}
            onClick={() => {
              setQuestion(item.question);
              onInvestigate(item.question);
            }}
          >
            <div className="preset-card-top">
              <strong>{item.title}</strong>
              <span className="pill">{item.tag}</span>
            </div>
            <span>{item.question}</span>
          </button>
        ))}
      </div>

      <form
        className="search-bar"
        onSubmit={(e) => {
          e.preventDefault();
          if (question.trim()) onInvestigate(question);
        }}
      >
        <input
          type="text"
          maxLength={1000}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Ask about a device, shell company, IBAN, or fraud ring..."
        />
        <button type="submit" className="btn-primary" disabled={loading || !question.trim()}>
          <Send size={14} /> {loading ? "Tracing..." : "Investigate"}
        </button>
      </form>

      {response && (
        <div className="copilot-output">
          <div className="plan-bar">
            <strong>Validated Query Plan:</strong>{" "}
            <code>
              seeds=[{response.plan.seeds.length > 0 ? response.plan.seeds.join(", ") : "none"}], maxHops=
              {response.plan.maxHops}
            </code>
          </div>

          <p className="brief-summary">{response.summary}</p>

          <ul className="findings-list">
            {response.findings.map((f, i) => (
              <li key={i}>{f}</li>
            ))}
          </ul>

          {response.citations.length > 0 && (
            <div className="citations-box">
              <div className="citations-title">
                <FileCheck2 size={14} /> Provenance Citations ({response.citations.length} triples.
                Click a row to highlight in graph)
              </div>
              <table className="citations-table">
                <thead>
                  <tr>
                    <th>Vault</th>
                    <th>Subject</th>
                    <th>Predicate</th>
                    <th>Object</th>
                  </tr>
                </thead>
                <tbody>
                  {response.citations.map((c, idx) => (
                    <tr
                      key={idx}
                      className="citation-row"
                      onClick={() => onSelectCitationEntity?.(c.subject)}
                    >
                      <td>
                        <span className="pill">{c.cell}</span>
                      </td>
                      <td>
                        <code>{c.subject.replace("urn:tanis:", "")}</code>
                      </td>
                      <td>
                        <code>{c.predicate}</code>
                      </td>
                      <td>
                        <code>{c.object.replace("urn:tanis:", "")}</code>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
