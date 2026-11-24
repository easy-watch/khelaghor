import { describe, it, expect } from "vitest";
import {
  TournamentRulesBaseSchema,
  TournamentRulesSchema,
  migrateTournamentRules,
} from "./rules-schema";

describe("TournamentRulesBaseSchema", () => {
  it("provides interview-locked defaults (9 players, 8 overs, 2 max overs/bowler)", () => {
    const defaults = TournamentRulesBaseSchema.parse({});
    expect(defaults.playersPerTeam).toBe(9);
    expect(defaults.oversPerInnings).toBe(8);
    expect(defaults.ballsPerOver).toBe(6);
    expect(defaults.lastManStands).toBe(true);
    expect(defaults.maxOversPerBowler).toBe(2);
    expect(defaults.wideRuns).toBe(1);
    expect(defaults.wideRebowl).toBe(true);
    expect(defaults.noBallRuns).toBe(1);
    expect(defaults.noBallRebowl).toBe(true);
    expect(defaults.pointsWin).toBe(2);
    expect(defaults.pointsTie).toBe(1);
    expect(defaults.pointsLoss).toBe(0);
    expect(defaults.tiebreakOrder).toEqual([
      "POINTS",
      "NRR",
      "HEAD_TO_HEAD",
      "LOTTERY",
    ]);
  });

  it("supports .partial() cleanly for multi-step UI forms without ZodEffects runtime errors", () => {
    // Multi-step form step 1: only pitch type / overs
    const Step1Schema = TournamentRulesBaseSchema.partial();
    expect(typeof Step1Schema.partial).toBe("function");
    const partialResult = Step1Schema.parse({
      oversPerInnings: 6,
    });

    expect(partialResult.oversPerInnings).toBe(6);
    // Since playersPerTeam has .default(9), it defaults to 9 cleanly
    expect(partialResult.playersPerTeam).toBe(9);
  });

  it("supports .pick() cleanly for step-specific validation", () => {
    const PitchStepSchema = TournamentRulesBaseSchema.pick({
      playersPerTeam: true,
      oversPerInnings: true,
      maxOversPerBowler: true,
    });

    const parsed = PitchStepSchema.parse({
      playersPerTeam: 10,
      oversPerInnings: 10,
      maxOversPerBowler: 2,
    });

    expect(parsed.playersPerTeam).toBe(10);
    expect(parsed.oversPerInnings).toBe(10);
  });
});

describe("TournamentRulesSchema (Refined Validation)", () => {
  it("accepts valid rule combinations", () => {
    const valid = TournamentRulesSchema.parse({
      playersPerTeam: 9,
      oversPerInnings: 8,
      maxOversPerBowler: 2,
    });

    expect(valid.playersPerTeam).toBe(9);
    expect(valid.oversPerInnings).toBe(8);
    expect(valid.maxOversPerBowler).toBe(2);
  });

  it("rejects when oversPerInnings exceeds maxOversPerBowler * playersPerTeam", () => {
    // If 4 players and max 1 over per bowler, max possible overs = 4. 8 overs is impossible.
    expect(() =>
      TournamentRulesSchema.parse({
        playersPerTeam: 4,
        oversPerInnings: 8,
        maxOversPerBowler: 1,
      })
    ).toThrowError(/oversPerInnings cannot exceed maxOversPerBowler \* playersPerTeam/);
  });

  it("rejects when maxOversPerBowler exceeds oversPerInnings", () => {
    // In an 8-over match, a bowler cannot bowl 10 overs
    expect(() =>
      TournamentRulesSchema.parse({
        playersPerTeam: 9,
        oversPerInnings: 8,
        maxOversPerBowler: 10,
      })
    ).toThrowError(/maxOversPerBowler cannot exceed oversPerInnings/);
  });

  it("migrateTournamentRules applies defaults and parses successfully", () => {
    const migrated = migrateTournamentRules({});
    expect(migrated.playersPerTeam).toBe(9);
    expect(migrated.oversPerInnings).toBe(8);
  });
});
