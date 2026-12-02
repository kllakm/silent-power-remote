import { beforeEach, describe, expect, it, vi } from "vitest";
import { sendWakeOnLan } from "@/lib/wol";

const udp = vi.hoisted(() => ({
  create: vi.fn(),
  bind: vi.fn(),
  setBroadcast: vi.fn(),
  send: vi.fn(),
  close: vi.fn(),
}));

vi.mock("@frontall/capacitor-udp", () => ({ UDP: udp }));

beforeEach(() => {
  vi.resetAllMocks();
  udp.create.mockResolvedValue({ socketId: 42 });
  udp.bind.mockResolvedValue(undefined);
  udp.setBroadcast.mockResolvedValue(undefined);
  udp.send.mockResolvedValue(undefined);
  udp.close.mockResolvedValue(undefined);
});

describe("Android Wake PC", () => {
  it("creates with properties, binds before broadcasting, and sends both magic packets", async () => {
    await sendWakeOnLan("01:02:03:04:05:06");
    expect(udp.create).toHaveBeenCalledWith({ properties: {} });
    expect(udp.bind).toHaveBeenCalledWith({ socketId: 42, address: "0.0.0.0", port: 0 });
    expect(udp.setBroadcast).toHaveBeenCalledWith({ socketId: 42, enabled: true });
    expect(udp.bind.mock.invocationCallOrder[0]).toBeLessThan(udp.setBroadcast.mock.invocationCallOrder[0] ?? 0);
    expect(udp.setBroadcast.mock.invocationCallOrder[0]).toBeLessThan(udp.send.mock.invocationCallOrder[0] ?? 0);
    expect(udp.send).toHaveBeenCalledTimes(2);
    for (const port of [9, 7]) {
      expect(udp.send).toHaveBeenCalledWith({ socketId: 42, address: "255.255.255.255", port, buffer: expect.any(String) });
    }
    const buffer: unknown = udp.send.mock.calls[0]?.[0]?.buffer;
    if (typeof buffer !== "string") throw new Error("No wake packet sent");
    const packet = Uint8Array.from(atob(buffer), (char) => char.charCodeAt(0));
    expect(packet.length).toBe(102);
    expect([...packet.slice(0, 6)]).toEqual([255, 255, 255, 255, 255, 255]);
    expect([...packet.slice(96)]).toEqual([1, 2, 3, 4, 5, 6]);
    expect(udp.close).toHaveBeenCalledWith({ socketId: 42 });
  });

  it("closes the socket when binding fails", async () => {
    udp.bind.mockRejectedValue(new Error("No Wi-Fi connection"));
    await expect(sendWakeOnLan("01:02:03:04:05:06")).rejects.toThrow("No Wi-Fi connection");
    expect(udp.send).not.toHaveBeenCalled();
    expect(udp.close).toHaveBeenCalledWith({ socketId: 42 });
  });

  it("closes the socket when sending fails", async () => {
    udp.send.mockRejectedValue(new Error("Network unreachable"));
    await expect(sendWakeOnLan("01:02:03:04:05:06")).rejects.toThrow("Network unreachable");
    expect(udp.close).toHaveBeenCalledWith({ socketId: 42 });
  });

  it("also sends to the PC's subnet broadcast when its IP is known", async () => {
    await sendWakeOnLan("01:02:03:04:05:06", "192.168.1.42");
    expect(udp.send).toHaveBeenCalledTimes(4);
    expect(udp.send).toHaveBeenCalledWith({ socketId: 42, address: "192.168.1.255", port: 9, buffer: expect.any(String) });
  });

  it("succeeds when only some targets accept the packet", async () => {
    udp.send.mockRejectedValueOnce(new Error("Network unreachable"));
    await expect(sendWakeOnLan("01:02:03:04:05:06", "10.0.0.5")).resolves.toBeUndefined();
  });
});
