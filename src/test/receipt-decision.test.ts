import { describe, expect, it } from "vitest";

import { getAutomaticDecision, parseAmount, referenceMatches } from "@/lib/receipt-ai.server";

const expected = { amount: 15000, reference: "123456789", entity: "00123", paymentMethod: "reference" as const };
const valid = {
  amount: "15.000,00 Kz", reference: "Ref: 123 456 789", entity: "123", bank: "BAI", confirmation: "OK",
  payment_confirmed: true, suspicious: false, confidence: 92, reason: "Dados coincidem.",
};

describe("receipt automatic decision", () => {
  it("approves a valid receipt despite formatting differences", () => {
    expect(getAutomaticDecision(valid, expected).approve).toBe(true);
  });

  it("leaves a receipt for manual review when confidence is below 85", () => {
    expect(getAutomaticDecision({ ...valid, confidence: 84 }, expected).approve).toBe(false);
  });

  it("leaves a receipt for manual review when the amount differs", () => {
    expect(getAutomaticDecision({ ...valid, amount: "14.000,00" }, expected).approve).toBe(false);
  });

  it("reads thousands separators as thousands", () => {
    expect(parseAmount("15.000 Kz")).toBe(15000);
    expect(parseAmount("15 000,50")).toBe(15000.5);
  });

  it("matches an express phone with a country prefix", () => {
    expect(referenceMatches("+244 923 456 789", "923456789", "express")).toBe(true);
    expect(referenceMatches("923456780", "923456789", "express")).toBe(false);
  });
});
