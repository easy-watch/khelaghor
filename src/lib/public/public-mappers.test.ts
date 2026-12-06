import { describe, expect, it } from "vitest";
import { toPublicTournamentApi } from "./public-mappers";

describe("toPublicTournamentApi", () => {
  const tournament = {
    id: "tournament-1",
    slug: "dhaka-cup",
    name: "ঢাকা কাপ",
    pitchType: "SHORT_PITCH",
    format: "KNOCKOUT",
    status: "ONGOING",
    ogVersion: 1,
  };

  it("includes public registration availability without exposing private fields", () => {
    const open = toPublicTournamentApi({ ...tournament, publicRegistrationOpen: true });
    const closed = toPublicTournamentApi({ ...tournament, publicRegistrationOpen: false });

    expect(open.publicRegistrationOpen).toBe(true);
    expect(closed.publicRegistrationOpen).toBe(false);
    expect(open).not.toHaveProperty("joinCode");
    expect(open).not.toHaveProperty("captainPhoneHmac");
  });

  it("defaults registration availability to closed when older callers omit it", () => {
    expect(toPublicTournamentApi(tournament).publicRegistrationOpen).toBe(false);
  });
});
