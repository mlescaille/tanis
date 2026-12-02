import { z } from "zod";
import { AML } from "./ontology";
import type {
  Citation,
  CopilotResponse,
  Env,
  FederatedQueryResponse,
  Quad,
} from "./types";

const QueryPlanSchema = z.object({
  seeds: z.array(z.string().min(1)).min(1).max(6),
  maxHops: z.union([z.literal(1), z.literal(2)]).default(2),
  focus: z.string().min(1).default("Cross-region AML ring investigation"),
});

type QueryPlan = z.infer<typeof QueryPlanSchema>;

const SHORT_ENTITY_PATTERNS: Array<{ regex: RegExp; prefix: string }> = [
  { regex: /\b(urn:tanis:[a-z0-9:_-]+)\b/gi, prefix: "" },
  { regex: /\bdevice:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:device:" },
  { regex: /\borg:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:org:" },
  { regex: /\bperson:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:person:" },
  { regex: /\bext:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:ext:" },
  { regex: /\baccount:([a-z0-9-]+:[a-z0-9_-]+)\b/gi, prefix: "urn:tanis:account:" },
];

export function deterministicPlan(question: string): QueryPlan {
  const seeds = new Set<string>();
  for (const { regex, prefix } of SHORT_ENTITY_PATTERNS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(question)) !== null) {
      const value = m[1]!;
      seeds.add(prefix ? `${prefix}${value}` : value);
    }
  }

  const lower = question.toLowerCase();
  if (seeds.size === 0) {
    if (lower.includes("device") || lower.includes("mule")) {
      seeds.add("urn:tanis:device:fp_mule_8842");
    } else if (lower.includes("smurf") || lower.includes("layer") || lower.includes("iban")) {
      seeds.add("urn:tanis:ext:iban_layer_9910");
    } else if (lower.includes("shell") || lower.includes("sanction") || lower.includes("ubo")) {
      seeds.add("urn:tanis:org:lei_shell_omega");
    } else {
      seeds.add("urn:tanis:device:fp_mule_8842");
    }
  }

  const maxHops: 1 | 2 = lower.includes("1 hop") || lower.includes("single hop") ? 1 : 2;
  return {
    seeds: Array.from(seeds).slice(0, 6),
    maxHops,
    focus: question.trim() || "Cross-region fraud ring analysis",
  };
}

export async function planInvestigation(
  question: string,
  env: Env
): Promise<{ plan: QueryPlan; provider: "gemini" | "deterministic" }> {
  const fallback = deterministicPlan(question);
  if (!env.GEMINI_API_KEY) {
    return { plan: fallback, provider: "deterministic" };
  }

  try {
    const prompt = [
      "You are the Tanis AML Ontology Query Planner.",
      "Convert the investigator's question into a strict JSON object with keys: seeds (string[] of canonical IRIs), maxHops (1 or 2), focus (short string).",
      "Canonical IRI prefixes: urn:tanis:device:<id>, urn:tanis:person:<id>, urn:tanis:org:<id>, urn:tanis:ext:<id>, urn:tanis:account:<cellId>:<accId>.",
      "Known demo ring seeds if referenced by concept: urn:tanis:device:fp_mule_8842 (shared-device mule ring), urn:tanis:ext:iban_layer_9910 (cross-border smurfing/layering), urn:tanis:org:lei_shell_omega (sanctioned beneficial owner).",
      `Question: ${question}`,
    ].join("\n");

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      }
    );

    if (!resp.ok) {
      return { plan: fallback, provider: "deterministic" };
    }

    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return { plan: fallback, provider: "deterministic" };

    const parsed = QueryPlanSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) return { plan: fallback, provider: "deterministic" };
    return { plan: parsed.data, provider: "gemini" };
  } catch {
    return { plan: fallback, provider: "deterministic" };
  }
}

function extractCellFromGraph(graph: string): string {
  // urn:tanis:cell:<logicalId>:batch:<id>
  const parts = graph.split(":");
  return parts[3] ?? "unknown";
}

function buildCitations(quads: Quad[], limit = 16): Citation[] {
  return quads.slice(0, limit).map((q) => ({
    cell: extractCellFromGraph(q.g),
    subject: q.s,
    predicate: q.p.replace("urn:tanis:ontology:aml#", "aml:").replace("http://www.w3.org/1999/02/22-rdf-syntax-ns#", "rdf:"),
    object: q.o,
    graph: q.g,
  }));
}

function deterministicSynthesize(
  plan: QueryPlan,
  queryResult: FederatedQueryResponse
): Omit<CopilotResponse, "provider" | "plan" | "queryResult"> {
  const quads = queryResult.quads;
  const cellsTouched = new Set<string>();
  const accounts = new Set<string>();
  const devices = new Set<string>();
  const shellCompanies = new Set<string>();
  const alerts = new Set<string>();
  let totalUsd = 0;

  for (const q of quads) {
    cellsTouched.add(extractCellFromGraph(q.g));
    if (q.s.startsWith("urn:tanis:account:")) accounts.add(q.s);
    if (q.o.startsWith("urn:tanis:account:")) accounts.add(q.o);
    if (q.s.startsWith("urn:tanis:device:") || q.o.startsWith("urn:tanis:device:")) {
      if (q.s.startsWith("urn:tanis:device:")) devices.add(q.s);
      if (q.o.startsWith("urn:tanis:device:")) devices.add(q.o);
    }
    if (q.s.startsWith("urn:tanis:org:") || q.o.startsWith("urn:tanis:org:")) {
      if (q.s.startsWith("urn:tanis:org:")) shellCompanies.add(q.s);
      if (q.o.startsWith("urn:tanis:org:")) shellCompanies.add(q.o);
    }
    if (q.p === AML.flaggedBy) alerts.add(q.o);
    if (q.p === AML.amountUsd) {
      const amt = Number(q.o);
      if (Number.isFinite(amt)) totalUsd += amt;
    }
  }

  const findings: string[] = [];
  if (quads.length === 0) {
    findings.push(
      `No graph facts matched seeds [${plan.seeds.join(", ")}] across ${queryResult.telemetry.cellsTotal} regional cells.`
    );
  } else {
    findings.push(
      `Cross-region footprint: ${accounts.size} account(s) spanning ${cellsTouched.size} jurisdiction cell(s) (${Array.from(cellsTouched).join(", ")}).`
    );
    if (devices.size > 0) {
      findings.push(`Shared device bridge(s) detected: ${Array.from(devices).join(", ")}.`);
    }
    if (shellCompanies.size > 0) {
      findings.push(`Corporate/shell entity linkage: ${Array.from(shellCompanies).join(", ")}.`);
    }
    if (totalUsd > 0) {
      findings.push(`Observed linked transfer volume: $${totalUsd.toLocaleString("en-US")} USD.`);
    }
    if (alerts.size > 0) {
      findings.push(`Active risk/sanction alerts linked to subgraph: ${Array.from(alerts).join(", ")}.`);
    }
  }

  if (queryResult.telemetry.partial) {
    findings.push(
      `WARNING — Partial visibility: Bloom filter matched unavailable cell(s) [${queryResult.telemetry.cellsUnavailable.join(", ")}]. Evidence from those jurisdictions is omitted.`
    );
  }

  let riskLevel: CopilotResponse["riskLevel"] = "LOW";
  if (alerts.size > 0 && cellsTouched.size >= 2) {
    riskLevel = "CRITICAL";
  } else if (cellsTouched.size >= 3 || (shellCompanies.size > 0 && totalUsd > 25_000)) {
    riskLevel = "HIGH";
  } else if (cellsTouched.size >= 2 || alerts.size > 0) {
    riskLevel = "MEDIUM";
  }

  const summary =
    quads.length === 0
      ? `Bloom-routed traversal pruned ${queryResult.telemetry.cellsPruned}/${queryResult.telemetry.cellsTotal} cells and found no linked records for ${plan.seeds.join(", ")}.`
      : `Investigated ${plan.seeds.join(", ")} across ${queryResult.telemetry.hopsExecuted} hop(s). Bloom routing pruned ${queryResult.telemetry.cellsPruned} of ${queryResult.telemetry.cellsTotal} regional cells and surfaced ${quads.length} verified quads across ${cellsTouched.size} jurisdiction(s)${queryResult.telemetry.partial ? " (PARTIAL — unavailable cells flagged)" : ""}.`;

  return {
    summary,
    riskLevel,
    findings,
    citations: buildCitations(quads),
  };
}

export async function synthesizeBrief(
  question: string,
  plan: QueryPlan,
  queryResult: FederatedQueryResponse,
  env: Env
): Promise<CopilotResponse> {
  const deterministic = deterministicSynthesize(plan, queryResult);
  if (!env.GEMINI_API_KEY) {
    return {
      provider: "deterministic",
      plan,
      ...deterministic,
      queryResult,
    };
  }

  try {
    const compactQuads = queryResult.quads.slice(0, 80).map((q) => ({
      cell: extractCellFromGraph(q.g),
      s: q.s,
      p: q.p.replace("urn:tanis:ontology:aml#", "aml:"),
      o: q.o,
    }));

    const prompt = [
      "You are the Tanis AML Investigator Copilot. Produce a grounded JSON SAR brief using ONLY the verified RDF quads below.",
      "Do NOT invent entities, transfers, or alerts not present in the quads.",
      "If partial=true, explicitly warn which cells were unavailable.",
      'Return JSON: { "summary": string, "riskLevel": "LOW"|"MEDIUM"|"HIGH"|"CRITICAL", "findings": string[] }',
      `Question: ${question}`,
      `Telemetry: partial=${queryResult.telemetry.partial}, missingCells=${JSON.stringify(queryResult.telemetry.cellsUnavailable)}, cellsPruned=${queryResult.telemetry.cellsPruned}/${queryResult.telemetry.cellsTotal}`,
      `Verified Quads: ${JSON.stringify(compactQuads)}`,
    ].join("\n");

    const resp = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(env.GEMINI_API_KEY)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.1,
          },
        }),
      }
    );

    if (!resp.ok) {
      return { provider: "deterministic", plan, ...deterministic, queryResult };
    }

    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return { provider: "deterministic", plan, ...deterministic, queryResult };
    }

    const BriefSchema = z.object({
      summary: z.string().min(1),
      riskLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
      findings: z.array(z.string()).min(1),
    });
    const parsed = BriefSchema.safeParse(JSON.parse(rawText));
    if (!parsed.success) {
      return { provider: "deterministic", plan, ...deterministic, queryResult };
    }

    return {
      provider: "gemini",
      plan,
      summary: parsed.data.summary,
      riskLevel: parsed.data.riskLevel,
      findings: parsed.data.findings,
      citations: deterministic.citations,
      queryResult,
    };
  } catch {
    return { provider: "deterministic", plan, ...deterministic, queryResult };
  }
}
