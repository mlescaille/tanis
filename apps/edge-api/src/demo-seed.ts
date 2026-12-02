import { AML, RDF_TYPE } from "./ontology";
import { DEFAULT_REGIONAL_CELLS, type Quad } from "./types";

/**
 * Generates a compact, realistic 12-cell dataset with 3 injected cross-border fraud rings
 * so the dashboard can be seeded in one click (in addition to the full Python pyoxigraph seeder).
 */
export function buildQuickDemoDataset(): Map<string, Quad[]> {
  const byCell = new Map<string, Quad[]>();
  for (const c of DEFAULT_REGIONAL_CELLS) {
    byCell.set(c.logicalId, []);
  }

  const push = (cell: string, s: string, p: string, o: string, oType: "iri" | "literal") => {
    const g = `urn:tanis:cell:${cell}:batch:demo-seed-v1`;
    byCell.get(cell)!.push({ s, p, o, oType, g });
  };

  // Background clean accounts & normal local traffic in every regional cell
  for (const c of DEFAULT_REGIONAL_CELLS) {
    const cid = c.logicalId;
    for (let i = 1; i <= 10; i++) {
      const acc = `urn:tanis:account:${cid}:acc_clean_${i}`;
      const person = `urn:tanis:person:clean_${cid}_${i}`;
      const dev = `urn:tanis:device:fp_clean_${cid}_${i}`;
      push(cid, acc, RDF_TYPE, AML.Account, "iri");
      push(cid, acc, AML.label, `${c.label} Retail #${i}`, "literal");
      push(cid, acc, AML.jurisdiction, cid, "literal");
      push(cid, person, RDF_TYPE, AML.Person, "iri");
      push(cid, dev, RDF_TYPE, AML.Device, "iri");
      push(cid, acc, AML.ownedBy, person, "iri");
      push(cid, acc, AML.usedDevice, dev, "iri");
    }
  }

  // --- Ring 1: Shared-Device Mule Ring across us-east, uk-lon, eu-west ---
  const muleDevice = "urn:tanis:device:fp_mule_8842";
  const muleAlert = "urn:tanis:alert:uk-lon:al_velocity_8842";
  const muleBridgeIban = "urn:tanis:ext:iban_mule_exit_01";

  // us-east
  push("us-east", "urn:tanis:account:us-east:acc_mule_1", RDF_TYPE, AML.Account, "iri");
  push("us-east", "urn:tanis:account:us-east:acc_mule_1", AML.label, "US Mule Checking #1", "literal");
  push("us-east", muleDevice, RDF_TYPE, AML.Device, "iri");
  push("us-east", "urn:tanis:account:us-east:acc_mule_1", AML.usedDevice, muleDevice, "iri");
  push("us-east", "urn:tanis:tx:us-east:tx_mule_1", RDF_TYPE, AML.Transfer, "iri");
  push("us-east", "urn:tanis:tx:us-east:tx_mule_1", AML.fromAccount, "urn:tanis:account:us-east:acc_mule_1", "iri");
  push("us-east", "urn:tanis:tx:us-east:tx_mule_1", AML.toAccount, muleBridgeIban, "iri");
  push("us-east", "urn:tanis:tx:us-east:tx_mule_1", AML.amountUsd, "18500", "literal");
  push("us-east", "urn:tanis:tx:us-east:tx_mule_1", AML.timestamp, "2026-11-24T09:14:00Z", "literal");

  // uk-lon
  push("uk-lon", "urn:tanis:account:uk-lon:acc_mule_2", RDF_TYPE, AML.Account, "iri");
  push("uk-lon", "urn:tanis:account:uk-lon:acc_mule_2", AML.label, "UK FastPay Mule #2", "literal");
  push("uk-lon", muleDevice, RDF_TYPE, AML.Device, "iri");
  push("uk-lon", "urn:tanis:account:uk-lon:acc_mule_2", AML.usedDevice, muleDevice, "iri");
  push("uk-lon", muleAlert, RDF_TYPE, AML.Alert, "iri");
  push("uk-lon", muleAlert, AML.severity, "HIGH", "literal");
  push("uk-lon", muleAlert, AML.reason, "Rapid multi-account login from shared device fingerprint", "literal");
  push("uk-lon", muleDevice, AML.flaggedBy, muleAlert, "iri");

  // eu-west (connected via Hop 1 shared device AND Hop 2 exit IBAN)
  push("eu-west", "urn:tanis:account:eu-west:acc_mule_3", RDF_TYPE, AML.Account, "iri");
  push("eu-west", "urn:tanis:account:eu-west:acc_mule_3", AML.label, "EU Clearing Vault #3", "literal");
  push("eu-west", muleBridgeIban, RDF_TYPE, AML.ExternalRef, "iri");
  push("eu-west", "urn:tanis:account:eu-west:acc_mule_3", AML.hasExternalRef, muleBridgeIban, "iri");
  push("eu-west", "urn:tanis:account:eu-west:acc_mule_3", AML.usedDevice, muleDevice, "iri");

  // --- Ring 2: 3-Region Smurfing & Layering across latam-br, ch-zurich, ae-dubai ---
  const layerRef1 = "urn:tanis:ext:iban_layer_9910";
  const layerShell = "urn:tanis:org:lei_bosphorus_hold";
  const layerUbo = "urn:tanis:person:hash_ubo_kestrel";

  push("latam-br", "urn:tanis:account:latam-br:acc_smurf_a", RDF_TYPE, AML.Account, "iri");
  push("latam-br", "urn:tanis:account:latam-br:acc_smurf_a", AML.label, "SAO Trade Acct A", "literal");
  push("latam-br", layerRef1, RDF_TYPE, AML.ExternalRef, "iri");
  push("latam-br", "urn:tanis:tx:latam-br:tx_smurf_1", RDF_TYPE, AML.Transfer, "iri");
  push("latam-br", "urn:tanis:tx:latam-br:tx_smurf_1", AML.fromAccount, "urn:tanis:account:latam-br:acc_smurf_a", "iri");
  push("latam-br", "urn:tanis:tx:latam-br:tx_smurf_1", AML.toAccount, layerRef1, "iri");
  push("latam-br", "urn:tanis:tx:latam-br:tx_smurf_1", AML.amountUsd, "9850", "literal");
  push("latam-br", "urn:tanis:tx:latam-br:tx_smurf_1", AML.timestamp, "2026-11-25T14:22:00Z", "literal");

  push("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", RDF_TYPE, AML.Account, "iri");
  push("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", AML.label, "ZH Correspondent #7", "literal");
  push("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", AML.hasExternalRef, layerRef1, "iri");
  push("ch-zurich", layerShell, RDF_TYPE, AML.ShellCompany, "iri");
  push("ch-zurich", "urn:tanis:account:ch-zurich:acc_layer_mid", AML.ownedBy, layerShell, "iri");

  push("ae-dubai", "urn:tanis:account:ae-dubai:acc_exit_dxb", RDF_TYPE, AML.Account, "iri");
  push("ae-dubai", "urn:tanis:account:ae-dubai:acc_exit_dxb", AML.label, "DXB Treasury Pool", "literal");
  push("ae-dubai", layerShell, RDF_TYPE, AML.ShellCompany, "iri");
  push("ae-dubai", layerUbo, RDF_TYPE, AML.Person, "iri");
  push("ae-dubai", "urn:tanis:account:ae-dubai:acc_exit_dxb", AML.ownedBy, layerShell, "iri");
  push("ae-dubai", layerShell, AML.controlledBy, layerUbo, "iri");
  push("ae-dubai", "urn:tanis:alert:ae-dubai:al_layer_77", RDF_TYPE, AML.Alert, "iri");
  push("ae-dubai", "urn:tanis:alert:ae-dubai:al_layer_77", AML.severity, "CRITICAL", "literal");
  push("ae-dubai", "urn:tanis:alert:ae-dubai:al_layer_77", AML.reason, "Sub-threshold structuring converging into offshore shell", "literal");
  push("ae-dubai", layerShell, AML.flaggedBy, "urn:tanis:alert:ae-dubai:al_layer_77", "iri");

  // --- Ring 3: Sanctioned Beneficial Owner across sg-apac, hk-apac, eu-central ---
  const omegaShell = "urn:tanis:org:lei_shell_omega";
  const sanctionedUbo = "urn:tanis:person:hash_sanctioned_009";
  const sanctionAlert = "urn:tanis:alert:eu-central:al_ofac_009";

  push("sg-apac", "urn:tanis:account:sg-apac:acc_sg_corp", RDF_TYPE, AML.Account, "iri");
  push("sg-apac", "urn:tanis:account:sg-apac:acc_sg_corp", AML.label, "SG Maritime Holdings", "literal");
  push("sg-apac", omegaShell, RDF_TYPE, AML.ShellCompany, "iri");
  push("sg-apac", "urn:tanis:account:sg-apac:acc_sg_corp", AML.ownedBy, omegaShell, "iri");

  push("hk-apac", omegaShell, RDF_TYPE, AML.ShellCompany, "iri");
  push("hk-apac", sanctionedUbo, RDF_TYPE, AML.Person, "iri");
  push("hk-apac", omegaShell, AML.controlledBy, sanctionedUbo, "iri");
  push("hk-apac", "urn:tanis:account:hk-apac:acc_hk_trade", RDF_TYPE, AML.Account, "iri");
  push("hk-apac", "urn:tanis:account:hk-apac:acc_hk_trade", AML.ownedBy, omegaShell, "iri");

  push("eu-central", sanctionedUbo, RDF_TYPE, AML.Person, "iri");
  push("eu-central", sanctionAlert, RDF_TYPE, AML.Alert, "iri");
  push("eu-central", sanctionAlert, AML.severity, "CRITICAL", "literal");
  push("eu-central", sanctionAlert, AML.reason, "EU/OFAC Sanctioned Beneficial Owner Match", "literal");
  push("eu-central", sanctionedUbo, AML.flaggedBy, sanctionAlert, "iri");

  return byCell;
}
