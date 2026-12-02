import { describe, expect, it } from "vitest";
import { pcFromParams, pcFromQrText, upsertPC } from "@/lib/pcs";
import { buildMagicPacket } from "@/lib/wol";

describe("pairing params", () => {
  it("builds a PC from id, token, ip, port, mac and name", () => {
    const pc = pcFromParams(new URLSearchParams("id=a1&token=t&ip=192.168.1.5&port=9000&mac=aa-bb-cc-dd-ee-ff&name=Desk"));
    expect(pc).toEqual({ id: "a1", token: "t", ip: "192.168.1.5", port: 9000, mac: "AA:BB:CC:DD:EE:FF", name: "Desk" });
  });
  it("defaults the port to 8765 and rejects missing token", () => {
    expect(pcFromParams(new URLSearchParams("id=a&token=t&ip=1.2.3.4"))?.port).toBe(8765);
    expect(pcFromParams(new URLSearchParams("id=a&ip=1.2.3.4"))).toBeNull();
  });
  it("reads a scanned pairing URL", () => {
    expect(pcFromQrText("https://x.app/?id=a&token=t&ip=10.0.0.2")?.ip).toBe("10.0.0.2");
  });
  it("re-pairing the same id replaces the old entry", () => {
    const a = pcFromParams(new URLSearchParams("id=a&token=t1&ip=1.1.1.1"))!;
    const b = { ...a, token: "t2" };
    expect(upsertPC([a], b)).toEqual([b]);
  });
});

describe("magic packet", () => {
  it("is 6×FF then the MAC 16 times", () => {
    const p = buildMagicPacket("01:02:03:04:05:06");
    expect(p.length).toBe(102);
    expect([...p.slice(0, 6)]).toEqual([255, 255, 255, 255, 255, 255]);
    expect([...p.slice(96)]).toEqual([1, 2, 3, 4, 5, 6]);
  });
});
