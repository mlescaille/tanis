import { describe, expect, it, vi } from "vitest";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {},
}));

import {
  DEFAULT_GEMINI_MODEL,
  deterministicPlan,
  planInvestigation,
  synthesizeBrief,
} from "../src/copilot";
import worker from "../src/index";
import { AML, RDF_TYPE } from "../src/ontology";
import type { Env, FederatedQueryResponse } from "../src/types";

function makeFakeEnv(overrides: Partial<Env> = {}): Env {
  return {
    DIRECTORY_DO: {} as Env["DIRECTORY_DO"],
    REGION_CELL_DO: {} as Env["REGION_CELL_DO"],
    ROUTING_KV: {} as Env["ROUTING_KV"],
    BLOOM_PEPPER: "test-pepper",
    ONTOLOGY_VERSION: "1.0.0",
    ...overrides,
  };
}

function makeQueryResult(overrides: Partial<FederatedQueryResponse["telemetry"]> = {}): FederatedQueryResponse {
  return {
    seeds: ["urn:tanis:device:fp_mule_8842"],
    quads: [
      {
        s: "urn:tanis:account:us-east:acc_001",
        p: AML.usedDevice,
        o: "urn:tanis:device:fp_mule_8842",
        oType: "iri",
        g: "urn:tanis:cell:us-east:batch:b1",
      },
      {
        s: "urn:tanis:account:uk-lon:acc_002",
        p: AML.usedDevice,
        o: "urn:tanis:device:fp_mule_8842",
        oType: "iri",
        g: "urn:tanis:cell:uk-lon:batch:b1",
      },
      {
        s: "urn:tanis:account:uk-lon:acc_002",
        p: RDF_TYPE,
        o: AML.Account,
        oType: "iri",
        g: "urn:tanis:cell:uk-lon:batch:b1",
      },
    ],
    telemetry: {
      mode: "bloom",
      consistency: "fast",
      manifestSource: "kv",
      hopsExecuted: 2,
      cellsTotal: 12,
      cellsMatchedByBloom: 2,
      cellsPruned: 10,
      cellsQueried: 2,
      cellsUnavailable: [],
      falsePositives: 0,
      partial: false,
      hopTraces: [],
      latencyMs: { manifest: 1, bloomProbe: 0.4, scatterGather: 8, total: 10 },
      ...overrides,
    },
  };
}

describe("Tanis Edge API HTTP validation & edge cases", () => {
  it("returns 400 on malformed JSON or non-object bodies instead of 500", async () => {
    const env = makeFakeEnv();

    const badQuery = await worker.fetch(
      new Request("https://tanis.test/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{not-valid-json",
      }),
      env
    );
    expect(badQuery.status).toBe(400);

    const arrayBody = await worker.fetch(
      new Request("https://tanis.test/api/copilot/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "[]",
      }),
      env
    );
    expect(arrayBody.status).toBe(400);

    const emptyBody = await worker.fetch(
      new Request("https://tanis.test/api/copilot/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "",
      }),
      env
    );
    expect(emptyBody.status).toBe(400);
  });

  it("rejects empty, whitespace, and oversized copilot questions with 400", async () => {
    const env = makeFakeEnv();

    const blank = await worker.fetch(
      new Request("https://tanis.test/api/copilot/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "    " }),
      }),
      env
    );
    expect(blank.status).toBe(400);

    const oversized = await worker.fetch(
      new Request("https://tanis.test/api/copilot/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "a".repeat(1001) }),
      }),
      env
    );
    expect(oversized.status).toBe(400);
  });

  it("rejects empty seeds array and exposes configured model on /api/health", async () => {
    const env = makeFakeEnv({ GEMINI_MODEL: "gemini-3.6-flash" });

    const badSeeds = await worker.fetch(
      new Request("https://tanis.test/api/query", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ seeds: [] }),
      }),
      env
    );
    expect(badSeeds.status).toBe(400);

    const health = await worker.fetch(new Request("https://tanis.test/api/health"), env);
    expect(health.status).toBe(200);
    const data = (await health.json()) as { geminiModel: string; geminiEnabled: boolean };
    expect(data.geminiModel).toBe("gemini-3.6-flash");
    expect(data.geminiEnabled).toBe(false);
  });

  it("rejects malformed percent-encoding on batch retraction with 400", async () => {
    const env = makeFakeEnv();
    const res = await worker.fetch(
      new Request("https://tanis.test/api/cells/us-east/batches/%E0%A4%A", {
        method: "DELETE",
      }),
      env
    );
    expect(res.status).toBe(400);
  });
});

describe("Tanis AI Copilot resilience & hallucination guards", () => {
  it("falls back cleanly when Gemini API times out (slow response)", async () => {
    const env = makeFakeEnv({ GEMINI_API_KEY: "test-key" });
    const slowFetch: typeof fetch = (_input, init) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener("abort", () => {
          const err = new Error("aborted");
          err.name = "AbortError";
          reject(err);
        });
      });

    const planRes = await planInvestigation("Trace device:fp_mule_8842", env, {
      timeoutMs: 25,
      fetchImpl: slowFetch,
    });
    expect(planRes.provider).toBe("deterministic");
    expect(planRes.fallbackReason).toBe("timeout");
    expect(planRes.plan.seeds).toContain("urn:tanis:device:fp_mule_8842");

    const brief = await synthesizeBrief("Trace device:fp_mule_8842", planRes.plan, makeQueryResult(), env, {
      timeoutMs: 25,
      fetchImpl: slowFetch,
    });
    expect(brief.provider).toBe("deterministic");
    expect(brief.fallbackReason).toBe("timeout");
    expect(brief.citations.length).toBeGreaterThan(0);
  });

  it("rejects hallucinated non-IRI seeds from AI and falls back to deterministic seeds", async () => {
    const env = makeFakeEnv({ GEMINI_API_KEY: "test-key" });
    let seenHeaders: HeadersInit | undefined;
    let seenUrl = "";
    const badIriFetch: typeof fetch = async (input, init) => {
      seenUrl = String(input);
      seenHeaders = init?.headers;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      seeds: ["https://evil.example/inject", "DROP TABLE quads"],
                      maxHops: 2,
                      focus: "hallucinated",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    };

    const res = await planInvestigation("Trace org:lei_shell_omega", env, { fetchImpl: badIriFetch });
    expect(seenUrl).toContain(DEFAULT_GEMINI_MODEL);
    expect(seenUrl).not.toContain("test-key");
    expect((seenHeaders as Record<string, string>)["x-goog-api-key"]).toBe("test-key");
    expect(res.provider).toBe("deterministic");
    expect(res.fallbackReason).toBe("invalid_plan");
    expect(res.plan.seeds).toEqual(["urn:tanis:org:lei_shell_omega"]);
  });

  it("falls back when AI returns non-JSON or HTTP 503", async () => {
    const env = makeFakeEnv({ GEMINI_API_KEY: "test-key" });
    const plan = deterministicPlan("Trace device:fp_mule_8842");

    const invalidJsonFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Sorry, I cannot comply" }] } }],
        }),
        { status: 200 }
      );

    const b1 = await synthesizeBrief("Trace", plan, makeQueryResult(), env, {
      fetchImpl: invalidJsonFetch,
    });
    expect(b1.provider).toBe("deterministic");
    expect(b1.fallbackReason).toBe("invalid_json");

    const errorFetch: typeof fetch = async () => new Response("Service unavailable", { status: 503 });
    const b2 = await synthesizeBrief("Trace", plan, makeQueryResult(), env, {
      fetchImpl: errorFetch,
    });
    expect(b2.provider).toBe("deterministic");
    expect(b2.fallbackReason).toBe("http_503");
  });

  it("preserves partial-visibility warning even when Gemini omits unavailable cells", async () => {
    const env = makeFakeEnv({ GEMINI_API_KEY: "test-key" });
    const plan = deterministicPlan("Trace device:fp_mule_8842");
    const partialQuery = makeQueryResult({
      partial: true,
      cellsUnavailable: ["eu-west"],
    });

    const omitWarningFetch: typeof fetch = async () =>
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      summary: "Accounts in us-east and uk-lon share device fp_mule_8842.",
                      riskLevel: "HIGH",
                      findings: ["Shared device detected across two cells."],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200 }
      );

    const brief = await synthesizeBrief("Trace device:fp_mule_8842", plan, partialQuery, env, {
      fetchImpl: omitWarningFetch,
    });
    expect(brief.provider).toBe("gemini");
    expect(brief.findings[0]).toContain("Partial visibility");
    expect(brief.findings[0]).toContain("eu-west");
    expect(brief.citations.length).toBe(3);
  });

  it("returns an explicit LOW-risk no-match brief on gibberish instead of fabricating a CRITICAL alert", async () => {
    const plan = deterministicPlan("asdfghjkl qwerty 99999 banana");
    expect(plan.seeds).toEqual([]);

    const env = makeFakeEnv();
    const resp = await worker.fetch(
      new Request("https://tanis.test/api/copilot/investigate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: "asdfghjkl qwerty 99999 banana" }),
      }),
      env
    );
    expect(resp.status).toBe(200);
    const brief = (await resp.json()) as {
      riskLevel: string;
      summary: string;
      citations: unknown[];
      plan: { seeds: string[] };
      queryResult: { quads: unknown[] };
    };
    expect(brief.riskLevel).toBe("LOW");
    expect(brief.plan.seeds).toEqual([]);
    expect(brief.citations).toEqual([]);
    expect(brief.queryResult.quads).toEqual([]);
    expect(brief.summary).toContain("No canonical entity IRI");
  });
});
