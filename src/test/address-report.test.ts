import { beforeEach, describe, expect, it } from "vitest";
import { verifyAddressReport } from "@/lib/command-auth";
import { applyAddressReport, loadPCs, savePCs, type PairedPC } from "@/lib/pcs";

// Same vector as pc-agent/address_report_test.go, so phone and PC agree on the format.
const SIG = "2d6SRrmSQuqxz6NzwBs0lmCoHId__4tv9yFeN8ALUSU";
const TS = 1700000000;
const pc: PairedPC = { id: "sp2_abc", name: "Desk", token: "t", commandKey: "ab".repeat(32), ip: "192.168.86.20", port: 8765, mac: "" };
const report = { v: 1, ip: "192.168.86.42", port: 8765, ts: TS, sig: SIG };
const discovery = { ...report, nonce: "AAECAwQFBgcICQoLDA0ODw", sig: "2DC7gzy6PgGb_CruTc72zKcXvbLFWPPo1Thqtkl1vxs" };

describe("PC address reports", () => {
  beforeEach(() => localStorage.clear());

  it("accepts a fresh report signed by the paired PC", async () => {
    expect(await verifyAddressReport(pc, report, TS * 1000)).toEqual({ ip: "192.168.86.42", port: 8765 });
  });
  it("verifies local discovery against its nonce-bound PC signature", async () => {
    expect(await verifyAddressReport(pc, discovery, TS * 1000)).toEqual({ ip: "192.168.86.42", port: 8765 });
    expect(await verifyAddressReport(pc, { ...discovery, nonce: "BAECAwQFBgcICQoLDA0ODw" }, TS * 1000)).toBeNull();
    expect(await verifyAddressReport(pc, { ...discovery, nonce: "bad" }, TS * 1000)).toBeNull();
  });
  it("rejects a tampered address, a wrong key, a stale report and legacy pairings", async () => {
    expect(await verifyAddressReport(pc, { ...report, ip: "192.168.86.66" }, TS * 1000)).toBeNull();
    expect(await verifyAddressReport({ ...pc, commandKey: "cd".repeat(32) }, report, TS * 1000)).toBeNull();
    expect(await verifyAddressReport(pc, report, (TS + 601) * 1000)).toBeNull();
    const { commandKey: _omit, ...legacy } = pc;
    expect(await verifyAddressReport(legacy, report, TS * 1000)).toBeNull();
  });
  it("saves only verified address changes", async () => {
    savePCs([pc]);
    expect(await applyAddressReport({ ...pc }, { ...report, sig: "x".repeat(43) })).toBe(false);
    expect(loadPCs()[0]?.ip).toBe("192.168.86.20");
  });
});
