import { describe, expect, it } from "vitest";
import { formatSignedNumber } from "@/lib/view-format";

describe("formatSignedNumber", () => {
  it("formats missing values as dash", () => {
    expect(formatSignedNumber(null)).toBe("-");
    expect(formatSignedNumber(undefined)).toBe("-");
  });

  it("keeps zero neutral", () => {
    expect(formatSignedNumber(0)).toBe("0");
  });

  it("formats positive and negative compact values", () => {
    expect(formatSignedNumber(1234)).toBe("+1,234");
    expect(formatSignedNumber(-12000)).toBe("-1.2万");
  });
});
