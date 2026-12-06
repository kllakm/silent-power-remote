import { describe, expect, it } from "vitest";
import { pcFromParams, pcFromQrText, upsertPC } from "@/lib/pcs";
import { buildMagicPacket } from "@/lib/wol";

describe("pairing params", () => {
  it("builds a PC from id, token, ip, port, mac and name", () => {
    const pc = pcFromParams(new URLSearchParams("id=a1&token=t&ip=192.168.1.5&port=9000&mac=aa-bb-cc-dd-ee-ff&name=Desk"));
    expect(pc).toEqual({ id: "a1", token: "t", ip: "192.168.1.5", port: 9000, mac: "AA:BB:CC:DD:EE:FF", name: "Desk", os: "windows" });
  });
  it("defaults the port to 8765 and rejects missing token", () => {
    expect(pcFromParams(new URLSearchParams("id=a&token=t&ip=1.2.3.4"))?.port).toBe(8765);
    expect(pcFromParams(new URLSearchParams("id=a&ip=1.2.3.4"))).toBeNull();
  });
  it("reads a scanned pairing URL and its fragment-only command key", () => {
    const key = "00".repeat(32);
    const pc = pcFromQrText(`https://x.app/?id=a&token=t&ip=10.0.0.2#commandKey=${key}`);
    expect(pc?.ip).toBe("10.0.0.2");
    expect(pc?.commandKey).toBe(key);
    expect(pcFromQrText(`https://x.app/?id=a&token=t&ip=10.0.0.2#commandKey=bad`)).toBeNull();
  });
  it("upgrades the same id in place and never downgrades its command key", () => {
    const a = pcFromParams(new URLSearchParams("id=a&token=t1&ip=1.1.1.1"));
    if (!a) throw new Error("Pairing should be valid");
    const upgraded = { ...a, commandKey: "11".repeat(32) };
    expect(upsertPC([a], upgraded)).toEqual([upgraded]);
    expect(upsertPC([upgraded], a)[0]?.commandKey).toBe(upgraded.commandKey);
  });
  it("preserves Linux from a URL and JSON QR payload", () => {
    expect(pcFromQrText("https://x.app/app/?id=linux&token=t&ip=10.0.0.2&os=linux")?.os).toBe("linux");
    expect(pcFromQrText('{"id":"linux","token":"t","ip":"10.0.0.2","os":"linux"}')?.os).toBe("linux");
  });
  it("treats legacy and unknown OS pairings as Windows", () => {
    expect(pcFromParams(new URLSearchParams("id=a&token=t&ip=10.0.0.2"))?.os).toBe("windows");
    expect(pcFromParams(new URLSearchParams("id=a&token=t&ip=10.0.0.2&os=other"))?.os).toBe("windows");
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
