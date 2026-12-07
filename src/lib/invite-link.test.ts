import { describe, expect, it } from "vitest";
import { looksLikeActivationKey, parseInviteToken } from "./invite-link";

const TOKEN = "kT3x9Qm2-ZbLw_8vYh1NcRfU5aPd7EoJgS4iXtBqA0y";

describe("parseInviteToken", () => {
  it("accepts the full link from an email", () => {
    expect(parseInviteToken(`https://forgedev.app/invite/${TOKEN}`)).toBe(TOKEN);
  });

  it("accepts a path, a bare token, surrounding spaces and trailing query or hash", () => {
    expect(parseInviteToken(`/invite/${TOKEN}`)).toBe(TOKEN);
    expect(parseInviteToken(TOKEN)).toBe(TOKEN);
    expect(parseInviteToken(`  https://forgedev.app/invite/${TOKEN}?utm=x#top \n`)).toBe(TOKEN);
  });

  it("only ever returns the token, whatever host the link names", () => {
    expect(parseInviteToken(`https://evil.example/invite/${TOKEN}`)).toBe(TOKEN);
  });

  it("rejects things that aren't an invitation", () => {
    expect(parseInviteToken("")).toBeNull();
    expect(parseInviteToken("hello")).toBeNull();
    expect(parseInviteToken("FORGE-AAAAA-BBBBB-CCCCC-DDDDD")).toBeNull();
    expect(parseInviteToken("https://forgedev.app/sign-in")).toBeNull();
    expect(parseInviteToken(`https://forgedev.app/invite/${TOKEN}/../../admin`)).toBe(TOKEN);
    expect(parseInviteToken("/invite/%E0%A4%A")).toBeNull();
    expect(parseInviteToken("x".repeat(3000))).toBeNull();
  });

  it("recognises an activation key so the form can point to sign-up", () => {
    expect(looksLikeActivationKey("FORGE-AAAAA-BBBBB-CCCCC-DDDDD")).toBe(true);
    expect(looksLikeActivationKey(" forge aaaaa bbbbb ccccc ddddd ")).toBe(true);
    expect(looksLikeActivationKey(TOKEN)).toBe(false);
  });
});
