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

  it("includes public squad details while omitting private player fields", () => {
    const rawTournament = {
      ...tournament,
      teams: [{
        id: "team-1",
        name: "ঢাকা টাইগার্স",
        shortName: "DT",
        isEliminated: false,
        squad: [{
          id: "squad-1",
          isCaptain: true,
          jerseyNo: 7,
          player: {
            id: "player-1",
            name: "রহিম",
            khelaghorId: "KH-123",
            playingRole: "BATTER",
            phoneHmac: "private-hmac",
            userId: "private-user",
            joinCode: "private-code",
          },
        }],
      }],
    };
    const result = toPublicTournamentApi(rawTournament);

    expect(result.teams[0]?.squad[0]).toMatchObject({
      id: "player-1",
      name: "রহিম",
      khelaghorId: "KH-123",
      role: "BATTER",
      jerseyNo: 7,
      isCaptain: true,
    });
    expect(result.teams[0]?.squad[0]).not.toHaveProperty("phoneHmac");
    expect(result.teams[0]?.squad[0]).not.toHaveProperty("userId");
    expect(result.teams[0]?.squad[0]).not.toHaveProperty("joinCode");
  });
});
