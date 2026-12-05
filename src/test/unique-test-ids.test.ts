import { describe, expect, it } from "vitest";
import { validateKhelaghorId } from "@/lib/security/khelaghor-id";
import { createUniqueTestKhelaghorId } from "./unique-test-ids";

describe("createUniqueTestKhelaghorId", () => {
  it("creates distinct, valid player IDs for concurrent database tests", () => {
    const ids = Array.from({ length: 100 }, createUniqueTestKhelaghorId);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every(validateKhelaghorId)).toBe(true);
  });
});
