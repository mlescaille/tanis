import { z } from "zod";
import { AML } from "./ontology";
import type {
  Citation,
  CopilotResponse,
  Env,
  FederatedQueryResponse,
  Quad,
} from "./types";

export const DEFAULT_GEMINI_MODEL = "gemini-3.6-flash";
export const DEFAULT_GEMINI_TIMEOUT_MS = 8_000;

export const CANONICAL_TANIS_IRI_RE =
  /^urn:tanis:(account|person|org|device|ext|tx|alert):[a-z0-9:_-]+$/i;

const QueryPlanSchema = z.object({
  seeds: z
    .array(z.string().trim().regex(CANONICAL_TANIS_IRI_RE, "Must be a canonical urn:tanis IRI"))
    .min(1)
    .max(6),
  maxHops: z.union([z.literal(1), z.literal(2)]).default(2),
  focus: z.string().trim().min(1).max(240).default("Cross-region AML ring investigation"),
});

const BriefSchema = z.object({
  summary: z.string().trim().min(1).max(1200),
  riskLevel: z.enum(["LOW", "MEDIUM", "HIGH", "CRITICAL"]),
  findings: z.array(z.string().trim().min(1).max(600)).min(1).max(12),
});

type QueryPlan = z.infer<typeof QueryPlanSchema>;

export interface CopilotOptions {
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

const SHORT_ENTITY_PATTERNS: Array<{ regex: RegExp; prefix: string }> = [
  { regex: /\b(urn:tanis:[a-z0-9:_-]+)\b/gi, prefix: "" },
  { regex: /\bdevice:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:device:" },
  { regex: /\borg:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:org:" },
  { regex: /\bperson:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:person:" },
  { regex: /\bext:([a-z0-9_-]+)\b/gi, prefix: "urn:tanis:ext:" },
  { regex: /\baccount:([a-z0-9-]+:[a-z0-9_-]+)\b/gi, prefix: "urn:tanis:account:" },
];

export function resolveGeminiModel(env: Pick<Env, "GEMINI_MODEL">): string {
  const configured = env.GEMINI_MODEL?.trim();
  return configured ? configured : DEFAULT_GEMINI_MODEL;
}

function isAbortError(err: unknown): boolean {
  if (!(err instanceof Error)) return false;
  return err.name === "AbortError" || err.name === "TimeoutError";
}

async function callGeminiJson(
  prompt: string,
  env: Env,
  options?: CopilotOptions
): Promise<{ ok: true; text: string; model: string } | { ok: false; reason: string; model: string }> {
  const model = resolveGeminiModel(env);
  if (!env.GEMINI_API_KEY) {
    return { ok: false, reason: "no_api_key", model };
  }

  const fetchImpl = options?.fetchImpl ?? fetch;
  const timeoutMs = options?.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(new Error("Gemini request timed out")), timeoutMs);

  try {
    const resp = await fetchImpl(
      `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": env.GEMINI_API_KEY,
        },
        signal: controller.signal,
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
      return { ok: false, reason: `http_${resp.status}`, model };
    }

    const data = (await resp.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return { ok: false, reason: "empty_response", model };
    }
    return { ok: true, text: rawText, model };
  } catch (err) {
    return { ok: false, reason: isAbortError(err) ? "timeout" : "network_error", model };
  } finally {
    clearTimeout(timer);
  }
}

export function deterministicPlan(question: string): QueryPlan {
  const seeds = new Set<string>();
  for (const { regex, prefix } of SHORT_ENTITY_PATTERNS) {
    regex.lastIndex = 0;
    let m: RegExpExecArray | null;
    while ((m = regex.exec(question)) !== null) {
      const value = m[1]!;
      const iri = prefix ? `${prefix}${value}` : value;
      if (CANONICAL_TANIS_IRI_RE.test(iri)) {
        seeds.add(iri);
      }
    }
  }

  const lower = question.toLowerCase();
  if (seeds.size === 0) {
    if (lower.includes("device") || lower.includes("mule") || lower.includes("fp_mule_8842")) {
      seeds.add("urn:tanis:device:fp_mule_8842");
    } else if (
      lower.includes("smurf") ||
      lower.includes("layer") ||
      lower.includes("iban") ||
      lower.includes("structur")
    ) {
      seeds.add("urn:tanis:ext:iban_layer_9910");
    } else if (
      lower.includes("shell") ||
      lower.includes("sanction") ||
      lower.includes("ubo") ||
      lower.includes("beneficial owner")
    ) {
      seeds.add("urn:tanis:org:lei_shell_omega");
    }
  }

  const maxHops: 1 | 2 = lower.includes("1 hop") || lower.includes("single hop") ? 1 : 2;
  return {
    seeds: Array.from(seeds).slice(0, 6),
    maxHops,
    focus: question.trim().slice(0, 240) || "Cross-region fraud ring analysis",
  };
}

export async function planInvestigation(
  question: string,
  env: Env,
  options?: CopilotOptions
): Promise<{
  plan: QueryPlan;
  provider: "gemini" | "deterministic";
  model?: string;
  fallbackReason?: string;
}> {
  const fallback = deterministicPlan(question);
  if (!env.GEMINI_API_KEY) {
    return { plan: fallback, provider: "deterministic", fallbackReason: "no_api_key" };
  }

  const prompt = [
    "You are the Tanis AML Ontology Query Planner.",
    "Convert the investigator's question into a strict JSON object with keys: seeds (string[] of canonical IRIs), maxHops (1 or 2), focus (short string).",
    "Canonical IRI prefixes: urn:tanis:device:<id>, urn:tanis:person:<id>, urn:tanis:org:<id>, urn:tanis:ext:<id>, urn:tanis:account:<cellId>:<accId>.",
    "Known demo ring seeds if referenced by concept: urn:tanis:device:fp_mule_8842 (shared-device mule ring), urn:tanis:ext:iban_layer_9910 (cross-border smurfing/layering), urn:tanis:org:lei_shell_omega (sanctioned beneficial owner).",
    `Question: ${question}`,
  ].join("\n");

  const res = await callGeminiJson(prompt, env, options);
  if (!res.ok) {
    return { plan: fallback, provider: "deterministic", model: res.model, fallbackReason: res.reason };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(res.text);
  } catch {
    return { plan: fallback, provider: "deterministic", model: res.model, fallbackReason: "invalid_json" };
  }

  const parsed = QueryPlanSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return { plan: fallback, provider: "deterministic", model: res.model, fallbackReason: "invalid_plan" };
  }

  return { plan: parsed.data, provider: "gemini", model: res.model };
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
    predicate: q.p
      .replace("urn:tanis:ontology:aml#", "aml:")
      .replace("http://www.w3.org/1999/02/22-rdf-syntax-ns#", "rdf:"),
    object: q.o,
    graph: q.g,
  }));
}

function partialVisibilityWarning(cellsUnavailable: string[]): string {
  return `WARNING: Partial visibility. Bloom filter matched unavailable cell(s) [${cellsUnavailable.join(", ")}]. Evidence from those jurisdictions is omitted.`;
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
  if (plan.seeds.length === 0) {
    findings.push(
      "Include a canonical entity ID (for example device:fp_mule_8842, ext:iban_layer_9910, or org:lei_shell_omega) or ask about a mule ring, smurfing/layering, or sanctioned shell UBO."
    );
  } else if (quads.length === 0) {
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
    findings.push(partialVisibilityWarning(queryResult.telemetry.cellsUnavailable));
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
    plan.seeds.length === 0
      ? "No canonical entity IRI or known AML scenario matched that question. Nothing was queried across the 12 regional vaults."
      : quads.length === 0
        ? `Bloom-routed traversal pruned ${queryResult.telemetry.cellsPruned}/${queryResult.telemetry.cellsTotal} cells and found no linked records for ${plan.seeds.join(", ")}.`
        : `Investigated ${plan.seeds.join(", ")} across ${queryResult.telemetry.hopsExecuted} hop(s). Bloom routing pruned ${queryResult.telemetry.cellsPruned} of ${queryResult.telemetry.cellsTotal} regional cells and surfaced ${quads.length} verified quads across ${cellsTouched.size} jurisdiction(s)${queryResult.telemetry.partial ? " (PARTIAL: unavailable cells flagged)" : ""}.`;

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
  env: Env,
  options?: CopilotOptions
): Promise<CopilotResponse> {
  const deterministic = deterministicSynthesize(plan, queryResult);
  if (!env.GEMINI_API_KEY || plan.seeds.length === 0) {
    return {
      provider: "deterministic",
      fallbackReason: !env.GEMINI_API_KEY ? "no_api_key" : "unmatched_query",
      plan,
      ...deterministic,
      queryResult,
    };
  }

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

  const res = await callGeminiJson(prompt, env, options);
  if (!res.ok) {
    return {
      provider: "deterministic",
      model: res.model,
      fallbackReason: res.reason,
      plan,
      ...deterministic,
      queryResult,
    };
  }

  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(res.text);
  } catch {
    return {
      provider: "deterministic",
      model: res.model,
      fallbackReason: "invalid_json",
      plan,
      ...deterministic,
      queryResult,
    };
  }

  const parsed = BriefSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return {
      provider: "deterministic",
      model: res.model,
      fallbackReason: "invalid_brief",
      plan,
      ...deterministic,
      queryResult,
    };
  }

  // Enforce partial-visibility safety invariant even if the LLM omits unavailable cells
  const findings = [...parsed.data.findings];
  if (queryResult.telemetry.partial) {
    const combinedText = `${parsed.data.summary} ${findings.join(" ")}`.toLowerCase();
    const missingMention = queryResult.telemetry.cellsUnavailable.some(
      (cell) => !combinedText.includes(cell.toLowerCase())
    );
    if (missingMention) {
      findings.unshift(partialVisibilityWarning(queryResult.telemetry.cellsUnavailable));
    }
  }

  return {
    provider: "gemini",
    model: res.model,
    plan,
    summary: parsed.data.summary,
    riskLevel: parsed.data.riskLevel,
    findings,
    citations: deterministic.citations,
    queryResult,
  };
}
