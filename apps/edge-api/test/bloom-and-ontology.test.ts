import { describe, expect, it } from "vitest";
import {
  base64ToBytes,
  CountingBloomFilter,
  DEFAULT_BLOOM_K,
  DEFAULT_BLOOM_M,
  hashEntity,
  testBitset,
} from "../src/bloom";
import { AML, parseNQuads, RDF_TYPE, shouldIndexInBloom, validateQuadsBatch } from "../src/ontology";
import type { Quad } from "../src/types";

describe("CountingBloomFilter & Kirsch-Mitzenmacher Hashing", () => {
  it("has zero false negatives and supports safe retractions", async () => {
    const cbf = new CountingBloomFilter(DEFAULT_BLOOM_M, DEFAULT_BLOOM_K);
    const pepper = "test-pepper";

    const e1 = await hashEntity("urn:tanis:device:fp_mule_8842", pepper);
    const e2 = await hashEntity("urn:tanis:org:lei_shell_omega", pepper);
    const e3 = await hashEntity("urn:tanis:person:never_inserted", pepper);

    cbf.increment(e1.indices);
    cbf.increment(e2.indices);

    const bitset = base64ToBytes(cbf.toCompactBitsetBase64());
    expect(testBitset(bitset, e1.indices)).toBe(true);
    expect(testBitset(bitset, e2.indices)).toBe(true);
    expect(testBitset(bitset, e3.indices)).toBe(false);

    // Retract e1 -> e1 should disappear, e2 must remain present
    cbf.decrement(e1.indices);
    const afterRetract = base64ToBytes(cbf.toCompactBitsetBase64());
    expect(testBitset(afterRetract, e1.indices)).toBe(false);
    expect(testBitset(afterRetract, e2.indices)).toBe(true);
  });

  it("matches theoretical FPR within expected bounds at n=1000", async () => {
    // Smaller m=10000, k=7 for quick empirical verification (theoretical ~0.8%)
    const m = 10_000;
    const k = 7;
    const cbf = new CountingBloomFilter(m, k);
    const pepper = "bench-pepper";

    for (let i = 0; i < 1000; i++) {
      const h = await hashEntity(`urn:tanis:account:us-east:acc_${i}`, pepper, m, k);
      cbf.increment(h.indices);
    }

    const bitset = cbf.toCompactBitset();
    let falsePositives = 0;
    const trials = 1000;
    for (let i = 0; i < trials; i++) {
      const h = await hashEntity(`urn:tanis:account:eu-west:absent_${i}`, pepper, m, k);
      if (testBitset(bitset, h.indices)) falsePositives++;
    }

    const empiricalFpr = falsePositives / trials;
    const theoreticalFpr = cbf.estimatedFpr(1000);
    expect(empiricalFpr).toBeLessThan(0.03);
    expect(Math.abs(empiricalFpr - theoreticalFpr)).toBeLessThan(0.02);
  });
});

describe("AML Ontology Validator & N-Quads Parser", () => {
  it("accepts valid quads and rejects jurisdiction mismatch + self-transfers", () => {
    const valid: Quad[] = [
      {
        s: "urn:tanis:account:us-east:acc_1",
        p: RDF_TYPE,
        o: AML.Account,
        oType: "iri",
        g: "urn:tanis:cell:us-east:batch:b1",
      },
      {
        s: "urn:tanis:tx:us-east:tx_1",
        p: AML.fromAccount,
        o: "urn:tanis:account:us-east:acc_1",
        oType: "iri",
        g: "urn:tanis:cell:us-east:batch:b1",
      },
      {
        s: "urn:tanis:tx:us-east:tx_1",
        p: AML.toAccount,
        o: "urn:tanis:ext:iban_99",
        oType: "iri",
        g: "urn:tanis:cell:us-east:batch:b1",
      },
      {
        s: "urn:tanis:tx:us-east:tx_1",
        p: AML.amountUsd,
        o: "12500",
        oType: "literal",
        g: "urn:tanis:cell:us-east:batch:b1",
      },
    ];
    expect(validateQuadsBatch("us-east", valid)).toHaveLength(0);

    const invalid: Quad[] = [
      {
        s: "urn:tanis:account:eu-west:acc_wrong",
        p: RDF_TYPE,
        o: AML.Account,
        oType: "iri",
        g: "urn:tanis:cell:us-east:batch:b2",
      },
      {
        s: "urn:tanis:tx:us-east:tx_bad",
        p: AML.fromAccount,
        o: "urn:tanis:account:us-east:acc_1",
        oType: "iri",
        g: "urn:tanis:cell:us-east:batch:b2",
      },
      {
        s: "urn:tanis:tx:us-east:tx_bad",
        p: AML.toAccount,
        o: "urn:tanis:account:us-east:acc_1",
        oType: "iri",
        g: "urn:tanis:cell:us-east:batch:b2",
      },
      {
        s: "urn:tanis:tx:us-east:tx_bad",
        p: AML.amountUsd,
        o: "-50",
        oType: "literal",
        g: "urn:tanis:cell:us-east:batch:b2",
      },
    ];

    const violations = validateQuadsBatch("us-east", invalid);
    const codes = violations.map((v) => v.code);
    expect(codes).toContain("JURISDICTION_MISMATCH");
    expect(codes).toContain("SELF_TRANSFER");
    expect(codes).toContain("INVALID_TRANSFER_AMOUNT");
  });

  it("indexes bridge entities + accounts in Bloom filter but skips Transfers & Alerts", () => {
    expect(shouldIndexInBloom("urn:tanis:device:fp_1")).toBe(true);
    expect(shouldIndexInBloom("urn:tanis:org:lei_1")).toBe(true);
    expect(shouldIndexInBloom("urn:tanis:person:p_1")).toBe(true);
    expect(shouldIndexInBloom("urn:tanis:ext:iban_1")).toBe(true);
    expect(shouldIndexInBloom("urn:tanis:account:us-east:acc_1")).toBe(true);
    expect(shouldIndexInBloom("urn:tanis:tx:us-east:tx_1")).toBe(false);
    expect(shouldIndexInBloom("urn:tanis:alert:uk-lon:al_1")).toBe(false);
  });

  it("parses W3C N-Quads with IRIs and typed literals", () => {
    const nq = `
      <urn:tanis:account:us-east:acc_1> <http://www.w3.org/1999/02/22-rdf-syntax-ns#type> <urn:tanis:ontology:aml#Account> <urn:tanis:cell:us-east:batch:b1> .
      <urn:tanis:tx:us-east:tx_1> <urn:tanis:ontology:aml#amountUsd> "9500"^^<http://www.w3.org/2001/XMLSchema#decimal> <urn:tanis:cell:us-east:batch:b1> .
    `;
    const quads = parseNQuads(nq, "urn:default");
    expect(quads).toHaveLength(2);
    expect(quads[0]!.oType).toBe("iri");
    expect(quads[1]!.oType).toBe("literal");
    expect(quads[1]!.o).toBe("9500");
  });
});
