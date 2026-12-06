import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const landing = readFileSync(`${process.cwd()}/src/routes/index.tsx`, "utf8");
const visuals = readFileSync(`${process.cwd()}/src/components/landing/FeatureVisuals.tsx`, "utf8");

describe("Landing page security section", () => {
  it("is reachable from the nav and describes signed, single-use commands", () => {
    expect(landing).toContain('id="security"');
    expect(landing).toContain('href="#security"');
    expect(landing).toContain("Signed commands");
    expect(landing).toContain("Good for 60 seconds, once");
    expect(landing).toContain("secret key shared between your PC and paired phone or browser");
  });

  it("tells users the relay cannot sign commands", () => {
    expect(landing).toContain("The relay can't sign");
    expect(landing).toContain("never sees the key that signs it");
  });

  it("says the firewall and rate limits are handled without user setup", () => {
    expect(landing).toContain("Firewall handled for you");
    expect(landing).toContain("removes its own rules when you uninstall");
    expect(landing).toContain("Limits on how many commands can arrive at once");
  });

  it("shows a signed command envelope", () => {
    expect(visuals).toContain("export function SignedCommandVisual");
    expect(landing).toContain("<SignedCommandVisual />");
  });
});
