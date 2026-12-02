import type { OntologyViolation, Quad } from "./types";

export const RDF_TYPE = "http://www.w3.org/1999/02/22-rdf-syntax-ns#type";
export const AML_NS = "urn:tanis:ontology:aml#";

export const AML = {
  // Classes
  Account: `${AML_NS}Account`,
  Person: `${AML_NS}Person`,
  ShellCompany: `${AML_NS}ShellCompany`,
  Device: `${AML_NS}Device`,
  ExternalRef: `${AML_NS}ExternalRef`,
  Transfer: `${AML_NS}Transfer`,
  Alert: `${AML_NS}Alert`,

  // Object properties
  ownedBy: `${AML_NS}ownedBy`,
  controlledBy: `${AML_NS}controlledBy`,
  usedDevice: `${AML_NS}usedDevice`,
  hasExternalRef: `${AML_NS}hasExternalRef`,
  fromAccount: `${AML_NS}fromAccount`,
  toAccount: `${AML_NS}toAccount`,
  flaggedBy: `${AML_NS}flaggedBy`,

  // Datatype properties
  amountUsd: `${AML_NS}amountUsd`,
  timestamp: `${AML_NS}timestamp`,
  jurisdiction: `${AML_NS}jurisdiction`,
  label: `${AML_NS}label`,
  severity: `${AML_NS}severity`,
  reason: `${AML_NS}reason`,
} as const;

export const ALLOWED_CLASSES = new Set<string>([
  AML.Account,
  AML.Person,
  AML.ShellCompany,
  AML.Device,
  AML.ExternalRef,
  AML.Transfer,
  AML.Alert,
]);

export const ALLOWED_PREDICATES = new Set<string>([
  RDF_TYPE,
  AML.ownedBy,
  AML.controlledBy,
  AML.usedDevice,
  AML.hasExternalRef,
  AML.fromAccount,
  AML.toAccount,
  AML.flaggedBy,
  AML.amountUsd,
  AML.timestamp,
  AML.jurisdiction,
  AML.label,
  AML.severity,
  AML.reason,
]);

export const BLOOM_INDEXED_PREFIXES = [
  "urn:tanis:account:",
  "urn:tanis:person:",
  "urn:tanis:org:",
  "urn:tanis:device:",
  "urn:tanis:ext:",
];

export const CROSS_CELL_BRIDGE_PREFIXES = [
  "urn:tanis:person:",
  "urn:tanis:org:",
  "urn:tanis:device:",
  "urn:tanis:ext:",
];

/**
 * Only cross-cell bridge classes + Accounts are indexed into per-cell Bloom Filters.
 * High-cardinality local Transfer & Alert IDs are excluded to keep filters ~6 KB at 1% FPR.
 */
export function shouldIndexInBloom(iri: string): boolean {
  return BLOOM_INDEXED_PREFIXES.some((prefix) => iri.startsWith(prefix));
}

export function isCrossCellBridge(iri: string): boolean {
  return CROSS_CELL_BRIDGE_PREFIXES.some((prefix) => iri.startsWith(prefix));
}

/**
 * Validates a batch of quads against Tanis AML ontology invariants before committing to a cell.
 */
export function validateQuadsBatch(logicalCellId: string, quads: Quad[]): OntologyViolation[] {
  const violations: OntologyViolation[] = [];

  if (quads.length === 0) {
    violations.push({
      code: "EMPTY_BATCH",
      message: "Ingest batch must contain at least one quad.",
    });
    return violations;
  }

  // Group transfer properties to enforce cross-triple transfer invariants
  const transfers = new Map<
    string,
    { from?: string; to?: string; amount?: string; timestamp?: string; sample?: Quad }
  >();

  for (const q of quads) {
    if (!q.s || !q.p || !q.o || !q.g) {
      violations.push({
        code: "MALFORMED_QUAD",
        message: "Quad must have non-empty subject, predicate, object, and graph.",
        quad: q,
      });
      continue;
    }

    if (!ALLOWED_PREDICATES.has(q.p)) {
      violations.push({
        code: "UNKNOWN_PREDICATE",
        message: `Predicate '${q.p}' is not part of AML ontology v1.0.0.`,
        quad: q,
      });
    }

    if (q.p === RDF_TYPE) {
      if (q.oType !== "iri" || !ALLOWED_CLASSES.has(q.o)) {
        violations.push({
          code: "UNKNOWN_CLASS",
          message: `Class '${q.o}' is not an allowed AML ontology class.`,
          quad: q,
        });
      }

      // Jurisdiction ownership invariant: local accounts must match this cell's logicalId
      if (q.o === AML.Account && q.s.startsWith("urn:tanis:account:")) {
        const parts = q.s.split(":");
        // urn:tanis:account:<cellId>:<accId>
        const accountRegion = parts[3];
        if (accountRegion && accountRegion !== logicalCellId) {
          violations.push({
            code: "JURISDICTION_MISMATCH",
            message: `Account '${q.s}' belongs to jurisdiction '${accountRegion}', cannot be asserted in cell '${logicalCellId}'.`,
            quad: q,
          });
        }
      }
    }

    // Track Transfer fields for invariant checks
    if (q.s.startsWith("urn:tanis:tx:")) {
      const entry = transfers.get(q.s) ?? { sample: q };
      if (q.p === AML.fromAccount) entry.from = q.o;
      if (q.p === AML.toAccount) entry.to = q.o;
      if (q.p === AML.amountUsd) entry.amount = q.o;
      if (q.p === AML.timestamp) entry.timestamp = q.o;
      transfers.set(q.s, entry);
    }

    if (q.p === AML.amountUsd) {
      const numeric = Number(q.o);
      if (!Number.isFinite(numeric) || numeric <= 0) {
        violations.push({
          code: "INVALID_TRANSFER_AMOUNT",
          message: `Transfer amountUsd '${q.o}' must be a positive number.`,
          quad: q,
        });
      }
    }

    if (q.p === AML.timestamp) {
      const parsed = Date.parse(q.o);
      if (Number.isNaN(parsed)) {
        violations.push({
          code: "INVALID_TIMESTAMP",
          message: `Timestamp '${q.o}' is not a valid ISO-8601 datetime.`,
          quad: q,
        });
      }
    }
  }

  for (const [txIri, tx] of transfers.entries()) {
    if (tx.from && tx.to && tx.from === tx.to) {
      violations.push({
        code: "SELF_TRANSFER",
        message: `Transfer '${txIri}' has identical fromAccount and toAccount ('${tx.from}').`,
        quad: tx.sample,
      });
    }
  }

  return violations;
}

/**
 * Parses standard W3C N-Quads text lines into Tanis Quad objects.
 * Supports IRI objects (<...>) and typed/plain literals ("..."^^<...>).
 */
export function parseNQuads(text: string, defaultGraph: string): Quad[] {
  const quads: Quad[] = [];
  const lines = text.split(/\r?\n/);

  const lineRegex =
    /^\s*<([^>]+)>\s+<([^>]+)>\s+(?:<([^>]+)>|"((?:\\.|[^"\\])*)"(?:\^\^<[^>]+>|@[a-zA-Z0-9-]+)?)\s*(?:<([^>]+)>)?\s*\.\s*$/;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const match = lineRegex.exec(line);
    if (!match) {
      throw new Error(`Invalid N-Quads line: ${line}`);
    }

    const s = match[1]!;
    const p = match[2]!;
    const iriObj = match[3];
    const litObj = match[4];
    const g = match[5] ?? defaultGraph;

    if (iriObj !== undefined) {
      quads.push({ s, p, o: iriObj, oType: "iri", g });
    } else {
      const unescaped = (litObj ?? "").replace(/\\"/g, '"').replace(/\\\\/g, "\\");
      quads.push({ s, p, o: unescaped, oType: "literal", g });
    }
  }

  return quads;
}

export function serializeQuadsToNQuads(quads: Quad[]): string {
  return quads
    .map((q) => {
      const obj =
        q.oType === "iri"
          ? `<${q.o}>`
          : `"${q.o.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
      return `<${q.s}> <${q.p}> ${obj} <${q.g}> .`;
    })
    .join("\n");
}
