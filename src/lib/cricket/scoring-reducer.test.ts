import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import path from "node:path";
import {
  computeInningsState,
  computeMatchState,
  validateInningsEvent,
  formatOvers,
  type ScoringEvent,
  type LineupPlayer,
  type MatchContext,
} from "./scoring-reducer";
import type { TournamentRules } from "./rules-schema";
import fixture1 from "./__fixtures__/fixture-1-normal-knockout-chase.json";
import fixture2 from "./__fixtures__/fixture-2-wide-noball-wicket-rotation.json";
import fixture3 from "./__fixtures__/fixture-3-append-only-undo-chain.json";
import fixture4 from "./__fixtures__/fixture-4-last-man-stands.json";
import fixture5 from "./__fixtures__/fixture-5-tie-super-over-retired.json";

describe("Pure Deterministic Event-Sourced Cricket Scoring Reducer", () => {
  it("Golden Fixture 1: complete 2-innings 8-over 9-player match with mid-over target chase", () => {
    const rules = fixture1.rules as TournamentRules;
    const context = fixture1.context as MatchContext;
    const lineup = fixture1.lineup as LineupPlayer[];
    const events = fixture1.events as ScoringEvent[];

    // Also inspect mid-chase state right after Over 5 of Innings 2 (seq 100)
    const midChaseEvents = events.filter((e) => e.sequenceNo <= 100);
    const midChase = computeMatchState(midChaseEvents, rules, lineup, context);
    expect(midChase.status).toBe("IN_PROGRESS");
    expect(midChase.chase).toEqual({
      target: 69,
      runsNeeded: 6,
      ballsRemaining: 18,
      requiredRunRate: 2,
    });

    // Full match completion mid-over in Over 6 (5.4 overs)
    const state = computeMatchState(events, rules, lineup, context);
    expect(state.validationErrors).toEqual([]);
    expect(state.status).toBe(fixture1.expected.status);

    const inn1 = state.innings[1];
    expect(inn1.battingTeamId).toBe("team-tigers");
    expect(inn1.bowlingTeamId).toBe("team-eagles");
    expect(inn1.runs).toBe(fixture1.expected.innings1.runs);
    expect(inn1.wickets).toBe(fixture1.expected.innings1.wickets);
    expect(inn1.legalBalls).toBe(fixture1.expected.innings1.legalBalls);
    expect(inn1.oversFormatted).toBe(fixture1.expected.innings1.oversFormatted);
    expect(inn1.isCompleted).toBe(true);
    expect(inn1.endedReason).toBe(fixture1.expected.innings1.endedReason);
    expect(inn1.fallOfWickets).toHaveLength(5);

    const shakib = inn1.battingCard.find((b) => b.playerId === "t3");
    expect(shakib?.runs).toBe(fixture1.expected.innings1.shakibRuns);
    expect(shakib?.isOut).toBe(false);

    const shoriful = inn1.bowlingCard.find((b) => b.playerId === "e7");
    expect(shoriful?.maidens).toBe(fixture1.expected.innings1.shorifulMaidens);
    expect(shoriful?.ballsBowled).toBe(12);
    expect(shoriful?.oversFormatted).toBe("2.0");
    expect(shoriful?.runsConceded).toBe(4);
    expect(shoriful?.wickets).toBe(1);

    const inn2 = state.innings[2];
    expect(inn2.battingTeamId).toBe("team-eagles");
    expect(inn2.bowlingTeamId).toBe("team-tigers");
    expect(inn2.target).toBe(fixture1.expected.innings2.target);
    expect(inn2.runs).toBe(fixture1.expected.innings2.runs);
    expect(inn2.wickets).toBe(fixture1.expected.innings2.wickets);
    expect(inn2.legalBalls).toBe(fixture1.expected.innings2.legalBalls);
    expect(inn2.oversFormatted).toBe(fixture1.expected.innings2.oversFormatted);
    expect(inn2.isCompleted).toBe(true);
    expect(inn2.endedReason).toBe(fixture1.expected.innings2.endedReason);
    expect(inn2.requiredRuns).toBe(0);
    expect(inn2.ballsRemaining).toBe(14);

    expect(state.result).toEqual({
      isCompleted: fixture1.expected.result.isCompleted,
      winnerTeamId: fixture1.expected.result.winnerTeamId,
      resultType: fixture1.expected.result.resultType,
      marginRuns: null,
      marginWickets: fixture1.expected.result.marginWickets,
      marginBallsRemaining: fixture1.expected.result.marginBallsRemaining,
      tieBreakerType: null,
    });
  });

  it("Golden Fixture 2: Wide & No-Ball + Wicket matrix + runsRan strike-rotation stress test", () => {
    const rules = fixture2.rules as TournamentRules;
    const lineup = fixture2.lineup as LineupPlayer[];
    const events = fixture2.events as ScoringEvent[];

    const state = computeInningsState(events, rules, lineup);
    expect(state.validationErrors).toEqual([]);
    expect(state.runs).toBe(fixture2.expected.runs);
    expect(state.wickets).toBe(fixture2.expected.wickets);
    expect(state.legalBalls).toBe(fixture2.expected.legalBalls);
    expect(state.oversFormatted).toBe(fixture2.expected.oversFormatted);
    expect(state.extras).toEqual(fixture2.expected.extras);
    expect(state.currentStrikerId).toBe(fixture2.expected.currentStrikerId);
    expect(state.currentNonStrikerId).toBe(fixture2.expected.currentNonStrikerId);
    expect(state.needsBowlerChange).toBe(fixture2.expected.needsBowlerChange);
    expect(state.currentBowlerId).toBeNull();

    const bw1 = state.bowlingCard.find((b) => b.playerId === "bw1");
    expect(bw1).toMatchObject(fixture2.expected.bowlerBw1);

    const b3 = state.battingCard.find((b) => b.playerId === "b3");
    expect(b3).toMatchObject(fixture2.expected.batterB3);

    // Check fielding credits: wk got 1 stumping (on wide) + 1 run-out (on wide)
    expect(state.fieldingStats["wk"]).toEqual({
      playerId: "wk",
      catches: 0,
      runOuts: 1,
      stumpings: 1,
    });
    expect(state.fieldingStats["f1"].runOuts).toBe(1);
    expect(state.fieldingStats["f2"].runOuts).toBe(1);

    // Verify all invalid Wide / No-Ball / Bye / Leg-Bye wicket combinations are rejected
    const activeBeforeInvalid = events.slice(0, -1); // while bw1 is still active on ball 5
    for (const probe of fixture2.invalidProbeEvents) {
      const err = validateInningsEvent(
        activeBeforeInvalid,
        probe as ScoringEvent,
        rules,
        lineup
      );
      expect(err?.code).toBe(probe.expectedErrorCode);
    }

    // Applying an invalid event in the stream records validationError without mutating score
    const invalidBall = fixture2.invalidProbeEvents[0] as ScoringEvent;
    const withInvalid = computeInningsState(
      [...activeBeforeInvalid, invalidBall],
      rules,
      lineup
    );
    const baseline = computeInningsState(activeBeforeInvalid, rules, lineup);
    expect(withInvalid.runs).toBe(baseline.runs);
    expect(withInvalid.wickets).toBe(baseline.wickets);
    expect(withInvalid.validationErrors).toHaveLength(1);
    expect(withInvalid.validationErrors[0].code).toBe("INVALID_WICKET_ON_WIDE");
  });

  it("Golden Fixture 3: append-only UNDO chain across over boundary, wicket fall & bowler change restores exact state", () => {
    const rules = fixture3.rules as TournamentRules;
    const lineup = fixture3.lineup as LineupPlayer[];

    const prefix = fixture3.prefixEvents as ScoringEvent[];
    const overAndWicket = fixture3.overAndWicketEvents as ScoringEvent[];
    const undoChain = fixture3.undoChainEvents as ScoringEvent[];
    const redoAndContinue = fixture3.redoAndContinueEvents as ScoringEvent[];

    // Freeze input arrays to prove zero mutation
    const combinedUndoStream = Object.freeze([
      ...prefix,
      ...overAndWicket,
      ...undoChain,
    ]);

    const snapshotAt05 = computeInningsState(prefix, rules, lineup);
    const afterBoundaryAndWicket = computeInningsState(
      [...prefix, ...overAndWicket],
      rules,
      lineup
    );
    expect(afterBoundaryAndWicket.runs).toBe(15);
    expect(afterBoundaryAndWicket.wickets).toBe(1);
    expect(afterBoundaryAndWicket.legalBalls).toBe(8);
    expect(afterBoundaryAndWicket.currentBowlerId).toBe("bw2");

    // Append-only undo chain must restore exact pre-boundary state without deleting events
    const restored = computeInningsState(combinedUndoStream, rules, lineup);
    expect(restored.validationErrors).toEqual([]);
    expect(restored.runs).toBe(fixture3.expected.afterUndoChain.runs);
    expect(restored.wickets).toBe(fixture3.expected.afterUndoChain.wickets);
    expect(restored.legalBalls).toBe(fixture3.expected.afterUndoChain.legalBalls);
    expect(restored.oversFormatted).toBe(
      fixture3.expected.afterUndoChain.oversFormatted
    );
    expect(restored.currentStrikerId).toBe(
      fixture3.expected.afterUndoChain.currentStrikerId
    );
    expect(restored.currentNonStrikerId).toBe(
      fixture3.expected.afterUndoChain.currentNonStrikerId
    );
    expect(restored.currentBowlerId).toBe(
      fixture3.expected.afterUndoChain.currentBowlerId
    );
    expect(restored.needsBowlerChange).toBe(
      fixture3.expected.afterUndoChain.needsBowlerChange
    );
    expect(restored.fallOfWickets).toHaveLength(
      fixture3.expected.afterUndoChain.fallOfWicketsCount
    );
    expect(restored.totalEventCount).toBe(
      fixture3.expected.afterUndoChain.totalEventCount
    );
    expect(restored.activeEventCount).toBe(
      fixture3.expected.afterUndoChain.activeEventCount
    );

    // Exact structural parity on cricket scorecard fields
    expect(restored.battingCard).toEqual(snapshotAt05.battingCard);
    expect(restored.bowlingCard).toEqual(snapshotAt05.bowlingCard);
    expect(restored.currentOverEvents).toEqual(snapshotAt05.currentOverEvents);

    // Redo (UNDO of an UNDO) + continuing play cleanly
    const continued = computeInningsState(
      [...combinedUndoStream, ...redoAndContinue],
      rules,
      lineup
    );
    expect(continued.validationErrors).toEqual([]);
    expect(continued.runs).toBe(fixture3.expected.afterRedoAndContinue.runs);
    expect(continued.wickets).toBe(
      fixture3.expected.afterRedoAndContinue.wickets
    );
    expect(continued.legalBalls).toBe(
      fixture3.expected.afterRedoAndContinue.legalBalls
    );
    expect(continued.oversFormatted).toBe(
      fixture3.expected.afterRedoAndContinue.oversFormatted
    );
    expect(continued.currentStrikerId).toBe(
      fixture3.expected.afterRedoAndContinue.currentStrikerId
    );
    expect(continued.currentNonStrikerId).toBe(
      fixture3.expected.afterRedoAndContinue.currentNonStrikerId
    );
    expect(continued.currentBowlerId).toBe(
      fixture3.expected.afterRedoAndContinue.currentBowlerId
    );
    expect(continued.totalEventCount).toBe(
      fixture3.expected.afterRedoAndContinue.totalEventCount
    );
    expect(continued.activeEventCount).toBe(
      fixture3.expected.afterRedoAndContinue.activeEventCount
    );
  });

  it("Golden Fixture 4: Last Man Stands mode (final batter solo strike & all-out at N wickets)", () => {
    const rules = fixture4.rules as TournamentRules;
    const lineup = fixture4.lineup as LineupPlayer[];

    const upTo8 = fixture4.eventsUpTo8thWicket as ScoringEvent[];
    const soloEvents = fixture4.soloLmsEvents as ScoringEvent[];
    const finalEvents = fixture4.finalWicketEvents as ScoringEvent[];

    // At 8th wicket with LMS=true, innings continues solo with p9 on strike & nonStriker=null
    const at8Lms = computeInningsState(upTo8, rules, lineup);
    expect(at8Lms.validationErrors).toEqual([]);
    expect(at8Lms.isCompleted).toBe(fixture4.expected.at8thWicketLms.isCompleted);
    expect(at8Lms.isLastManStanding).toBe(
      fixture4.expected.at8thWicketLms.isLastManStanding
    );
    expect(at8Lms.wickets).toBe(fixture4.expected.at8thWicketLms.wickets);
    expect(at8Lms.currentStrikerId).toBe(
      fixture4.expected.at8thWicketLms.currentStrikerId
    );
    expect(at8Lms.currentNonStrikerId).toBeNull();
    expect(at8Lms.needsBatterIn).toBe(
      fixture4.expected.at8thWicketLms.needsBatterIn
    );

    // Contrast: with LMS=false, 8th wicket immediately ends the innings (ALL_OUT)
    const at8NoLms = computeInningsState(
      upTo8,
      { ...rules, lastManStands: false },
      lineup
    );
    expect(at8NoLms.isCompleted).toBe(true);
    expect(at8NoLms.endedReason).toBe("ALL_OUT");
    expect(at8NoLms.wickets).toBe(8);

    // Solo batter faces odd runsRan, wide+runsRan, and over-end — ALWAYS retains strike!
    const afterSoloOver = computeInningsState(
      [...upTo8, ...soloEvents],
      rules,
      lineup
    );
    expect(afterSoloOver.validationErrors).toEqual([]);
    expect(afterSoloOver.isCompleted).toBe(
      fixture4.expected.afterSoloOverEnd.isCompleted
    );
    expect(afterSoloOver.isLastManStanding).toBe(true);
    expect(afterSoloOver.runs).toBe(fixture4.expected.afterSoloOverEnd.runs);
    expect(afterSoloOver.legalBalls).toBe(
      fixture4.expected.afterSoloOverEnd.legalBalls
    );
    expect(afterSoloOver.oversFormatted).toBe(
      fixture4.expected.afterSoloOverEnd.oversFormatted
    );
    expect(afterSoloOver.currentStrikerId).toBe(
      fixture4.expected.afterSoloOverEnd.currentStrikerId
    );
    expect(afterSoloOver.currentNonStrikerId).toBeNull();
    expect(afterSoloOver.needsBowlerChange).toBe(true);

    // 9th wicket falls -> innings ALL_OUT
    const allOut = computeInningsState(
      [...upTo8, ...soloEvents, ...finalEvents],
      rules,
      lineup
    );
    expect(allOut.validationErrors).toEqual([]);
    expect(allOut.isCompleted).toBe(
      fixture4.expected.at9thWicketAllOut.isCompleted
    );
    expect(allOut.endedReason).toBe(
      fixture4.expected.at9thWicketAllOut.endedReason
    );
    expect(allOut.runs).toBe(fixture4.expected.at9thWicketAllOut.runs);
    expect(allOut.wickets).toBe(fixture4.expected.at9thWicketAllOut.wickets);
    expect(allOut.legalBalls).toBe(
      fixture4.expected.at9thWicketAllOut.legalBalls
    );
    expect(allOut.oversFormatted).toBe(
      fixture4.expected.at9thWicketAllOut.oversFormatted
    );
    const p9 = allOut.battingCard.find((b) => b.playerId === "p9");
    expect(p9?.runs).toBe(fixture4.expected.at9thWicketAllOut.p9Runs);
    expect(p9?.ballsFaced).toBe(
      fixture4.expected.at9thWicketAllOut.p9BallsFaced
    );
  });

  it("Golden Fixture 5: Tie / Super Over / All-Out transition and RETIRED hurt return vs retired out flow", () => {
    const rules = fixture5.rules as TournamentRules;
    const context = fixture5.context as MatchContext;
    const lineup = fixture5.lineup as LineupPlayer[];
    const regularEvents = fixture5.regularMatchEvents as ScoringEvent[];
    const superOverEvents = fixture5.superOverEvents as ScoringEvent[];

    // Regular 2-innings match ends in a TIE -> SUPER_OVER_BREAK
    const regularState = computeMatchState(regularEvents, rules, lineup, context);
    expect(regularState.validationErrors).toEqual([]);
    expect(regularState.status).toBe(fixture5.expected.afterRegularMatch.status);

    const inn1 = regularState.innings[1];
    expect(inn1.runs).toBe(fixture5.expected.afterRegularMatch.innings1Runs);
    expect(inn1.wickets).toBe(
      fixture5.expected.afterRegularMatch.innings1Wickets
    );
    expect(inn1.oversFormatted).toBe(
      fixture5.expected.afterRegularMatch.innings1Overs
    );
    expect(inn1.endedReason).toBe(
      fixture5.expected.afterRegularMatch.innings1EndedReason
    );

    // Verify RETIRED HURT batter (a1) resumed batting with existing runs preserved
    const a1 = inn1.battingCard.find((b) => b.playerId === "a1");
    expect(a1?.runs).toBe(fixture5.expected.afterRegularMatch.a1Runs);
    expect(a1?.ballsFaced).toBe(
      fixture5.expected.afterRegularMatch.a1BallsFaced
    );
    expect(a1?.isRetiredHurt).toBe(false);
    expect(a1?.isOut).toBe(false);

    // Verify RETIRED OUT batter (a4) counted as wicket + FOW and cannot return
    const a4 = inn1.battingCard.find((b) => b.playerId === "a4");
    expect(a4?.isRetiredOut).toBe(true);
    expect(a4?.isOut).toBe(true);
    expect(inn1.fallOfWickets.some((f) => f.outPlayerId === "a4" && f.wicketType === "RETIRED_OUT")).toBe(true);

    const inn2 = regularState.innings[2];
    expect(inn2.runs).toBe(fixture5.expected.afterRegularMatch.innings2Runs);
    expect(inn2.wickets).toBe(
      fixture5.expected.afterRegularMatch.innings2Wickets
    );
    expect(inn2.oversFormatted).toBe(
      fixture5.expected.afterRegularMatch.innings2Overs
    );
    expect(regularState.result.resultType).toBe(
      fixture5.expected.afterRegularMatch.resultType
    );
    expect(regularState.result.isCompleted).toBe(false);

    // Super Over resolves the Tie
    const fullState = computeMatchState(
      [...regularEvents, ...superOverEvents],
      rules,
      lineup,
      context
    );
    expect(fullState.validationErrors).toEqual([]);
    expect(fullState.status).toBe(fixture5.expected.afterSuperOver.status);

    const so1 = fullState.innings[3];
    expect(so1.isSuperOver).toBe(true);
    expect(so1.battingTeamId).toBe("team-beta"); // Chasing team bats 1st in Super Over
    expect(so1.runs).toBe(fixture5.expected.afterSuperOver.innings3Runs);
    expect(so1.wickets).toBe(fixture5.expected.afterSuperOver.innings3Wickets);
    expect(so1.endedReason).toBe(
      fixture5.expected.afterSuperOver.innings3EndedReason
    );

    const so2 = fullState.innings[4];
    expect(so2.isSuperOver).toBe(true);
    expect(so2.battingTeamId).toBe("team-alpha");
    expect(so2.target).toBe(fixture5.expected.afterSuperOver.innings4Target);
    expect(so2.runs).toBe(fixture5.expected.afterSuperOver.innings4Runs);
    expect(so2.wickets).toBe(fixture5.expected.afterSuperOver.innings4Wickets);
    expect(so2.oversFormatted).toBe(
      fixture5.expected.afterSuperOver.innings4Overs
    );
    expect(so2.endedReason).toBe(
      fixture5.expected.afterSuperOver.innings4EndedReason
    );

    expect(fullState.result).toEqual({
      isCompleted: true,
      winnerTeamId: fixture5.expected.afterSuperOver.winnerTeamId,
      resultType: fixture5.expected.afterSuperOver.resultType,
      marginRuns: null,
      marginWickets: fixture5.expected.afterSuperOver.marginWickets,
      marginBallsRemaining: fixture5.expected.afterSuperOver.marginBallsRemaining,
      tieBreakerType: "SUPER_OVER",
    });
  });

  it("enforces bowler maxOversPerBowler quota, no consecutive overs, INNINGS_END & BY_RUNS result", () => {
    const rules: TournamentRules = {
      schemaVersion: 1,
      playersPerTeam: 9,
      oversPerInnings: 4,
      ballsPerOver: 6,
      lastManStands: false,
      wideRuns: 1,
      wideRebowl: true,
      noBallRuns: 1,
      noBallRebowl: true,
      maxOversPerBowler: 1,
      pointsWin: 2,
      pointsTie: 1,
      pointsAbandoned: 1,
      pointsLoss: 0,
      tiebreakOrder: ["POINTS", "NRR", "HEAD_TO_HEAD", "LOTTERY"],
    };

    const events: ScoringEvent[] = [
      { clientUuid: "ms", eventKind: "MATCH_START", sequenceNo: 1, teamAId: "A", teamBId: "B", tossWonByTeamId: "A", tossDecision: "BAT" },
      { clientUuid: "i1", eventKind: "INNINGS_START", sequenceNo: 2, inningsNo: 1, strikerId: "a1", nonStrikerId: "a2", bowlerId: "b1" },
      { clientUuid: "b1", eventKind: "BALL", sequenceNo: 3, inningsNo: 1, runsOffBat: 4, runsRan: 0 },
      { clientUuid: "b2", eventKind: "BALL", sequenceNo: 4, inningsNo: 1, runsOffBat: 6, runsRan: 0 },
      { clientUuid: "b3", eventKind: "BALL", sequenceNo: 5, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b4", eventKind: "BALL", sequenceNo: 6, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b5", eventKind: "BALL", sequenceNo: 7, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b6", eventKind: "BALL", sequenceNo: 8, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
    ];

    // Bowler b1 already bowled 1 over (maxOversPerBowler = 1) -> must be rejected
    const maxErr = validateInningsEvent(
      events,
      { clientUuid: "chg-bad", eventKind: "BOWLER_CHANGE", sequenceNo: 9, incomingPlayerId: "b1" },
      rules
    );
    expect(maxErr?.code).toBe("BOWLER_MAX_OVERS_EXCEEDED");

    // With maxOversPerBowler = 2, b1 still cannot bowl consecutive overs
    const consecErr = validateInningsEvent(
      events,
      { clientUuid: "chg-consec", eventKind: "BOWLER_CHANGE", sequenceNo: 9, incomingPlayerId: "b1" },
      { ...rules, maxOversPerBowler: 2 }
    );
    expect(consecErr?.code).toBe("CONSECUTIVE_OVERS_NOT_ALLOWED");

    // Early INNINGS_END followed by shorter 2nd innings -> Team A wins BY_RUNS
    const matchWithEarlyEnd = computeMatchState(
      [
        ...events,
        { clientUuid: "i1-end", eventKind: "INNINGS_END", sequenceNo: 9, inningsNo: 1 },
        { clientUuid: "i2-start", eventKind: "INNINGS_START", sequenceNo: 10, inningsNo: 2, strikerId: "b1", nonStrikerId: "b2", bowlerId: "a1" },
        { clientUuid: "i2-b1", eventKind: "BALL", sequenceNo: 11, inningsNo: 2, runsOffBat: 2, runsRan: 2 },
        { clientUuid: "i2-end", eventKind: "INNINGS_END", sequenceNo: 12, inningsNo: 2 },
      ],
      rules
    );

    expect(matchWithEarlyEnd.status).toBe("COMPLETED");
    expect(matchWithEarlyEnd.result).toEqual({
      isCompleted: true,
      winnerTeamId: "A",
      resultType: "BY_RUNS",
      marginRuns: 8,
      marginWickets: null,
      marginBallsRemaining: null,
      tieBreakerType: null,
    });
  });

  it("handles duplicate clientUuid idempotently and formats overs accurately", () => {
    expect(formatOvers(0, 6)).toBe("0.0");
    expect(formatOvers(5, 6)).toBe("0.5");
    expect(formatOvers(6, 6)).toBe("1.0");
    expect(formatOvers(45, 6)).toBe("7.3");

    const rules = fixture2.rules as TournamentRules;
    const dupEvents: ScoringEvent[] = [
      { clientUuid: "d-init", eventKind: "INNINGS_START", sequenceNo: 1, battingTeamId: "A", bowlingTeamId: "B", strikerId: "p1", nonStrikerId: "p2", bowlerId: "bw1" },
      { clientUuid: "d-b1", eventKind: "BALL", sequenceNo: 2, runsOffBat: 4, runsRan: 0 },
      { clientUuid: "d-b1", eventKind: "BALL", sequenceNo: 2, runsOffBat: 4, runsRan: 0 },
    ];
    const state = computeInningsState(dupEvents, rules);
    expect(state.runs).toBe(4);
    expect(state.legalBalls).toBe(1);
    expect(state.totalEventCount).toBe(2);
  });

  it("reverses INNINGS_END via append-only UNDO and enforces RETIRED_HURT -> RETIRED_OUT rules", () => {
    const rules = fixture5.rules as TournamentRules;
    const events: ScoringEvent[] = [
      { clientUuid: "r-init", eventKind: "INNINGS_START", sequenceNo: 1, battingTeamId: "A", bowlingTeamId: "B", strikerId: "a1", nonStrikerId: "a2", bowlerId: "b1" },
      { clientUuid: "r-b1", eventKind: "BALL", sequenceNo: 2, runsOffBat: 2, runsRan: 2 },
      { clientUuid: "r-hurt", eventKind: "RETIRED", sequenceNo: 3, outgoingPlayerId: "a1", incomingPlayerId: "a3", retiredReason: "HURT" },
      { clientUuid: "r-end", eventKind: "INNINGS_END", sequenceNo: 4 },
      { clientUuid: "r-undo-end", eventKind: "UNDO", sequenceNo: 5, targetClientUuid: "r-end" },
      { clientUuid: "r-out", eventKind: "RETIRED", sequenceNo: 6, outgoingPlayerId: "a1", retiredReason: "OUT" },
    ];

    const state = computeInningsState(events, rules);
    expect(state.validationErrors).toEqual([]);
    expect(state.isCompleted).toBe(false);
    expect(state.wickets).toBe(1);
    const a1 = state.battingCard.find((b) => b.playerId === "a1");
    expect(a1?.isRetiredOut).toBe(true);
    expect(a1?.isOut).toBe(true);

    // Once RETIRED_OUT, a1 cannot return via BATTER_IN
    const returnErr = validateInningsEvent(
      events,
      { clientUuid: "r-bad-in", eventKind: "BATTER_IN", sequenceNo: 7, incomingPlayerId: "a1" },
      rules
    );
    expect(returnErr?.code).toBe("BATTER_ALREADY_OUT");
  });

  it("credits completed runs on run-out and sets isBoundary: false", () => {
    const rules = fixture1.rules as TournamentRules;
    const events: ScoringEvent[] = [
      {
        clientUuid: "ro-init",
        eventKind: "INNINGS_START",
        sequenceNo: 1,
        battingTeamId: "team-a",
        bowlingTeamId: "team-b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
      {
        clientUuid: "ro-ball-1",
        eventKind: "BALL",
        sequenceNo: 2,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
        runsOffBat: 0,
        runsRan: 1,
        isWicket: true,
        wicketType: "RUN_OUT",
        outPlayerId: "p2",
        extraType: "NONE",
      },
    ];

    const state = computeInningsState(events, rules);
    expect(state.validationErrors).toEqual([]);
    expect(state.runs).toBe(1);
    expect(state.wickets).toBe(1);

    // Striker (p1) gets credit for the completed run off the bat
    const p1 = state.battingCard.find((b) => b.playerId === "p1");
    expect(p1?.runs).toBe(1);
    expect(p1?.ballsFaced).toBe(1);
    expect(p1?.fours).toBe(0);

    // Dismissed non-striker (p2) is out
    const p2 = state.battingCard.find((b) => b.playerId === "p2");
    expect(p2?.isOut).toBe(true);
    expect(p2?.wicketType).toBe("RUN_OUT");

    // Strike rotated because runsRan was 1, so p1 is now at non-striker end, waiting for incoming batter at striker end
    expect(state.currentStrikerId).toBeNull();
    expect(state.currentNonStrikerId).toBe("p1");
    expect(state.needsBatterIn).toBe(true);

    const lastBall = state.recentBalls[0];
    expect(lastBall.runsOffBat).toBe(1);
    expect(lastBall.runsRan).toBe(1);
    expect(lastBall.isBoundary).toBe(false);
  });

  it("handles explicit boundary flag (all-run 4/6 or overthrows vs true boundary)", () => {
    const rules = fixture1.rules as TournamentRules;
    const events: ScoringEvent[] = [
      {
        clientUuid: "b-init",
        eventKind: "INNINGS_START",
        sequenceNo: 1,
        battingTeamId: "team-a",
        bowlingTeamId: "team-b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
      // Ball 1: All-run 4 (runsOffBat = 4, runsRan = 4, isBoundary = false)
      {
        clientUuid: "b-ball-1",
        eventKind: "BALL",
        sequenceNo: 2,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
        runsOffBat: 4,
        runsRan: 4,
        isBoundary: false,
      },
      // Ball 2: True boundary 4 (runsOffBat = 4, isBoundary = true)
      {
        clientUuid: "b-ball-2",
        eventKind: "BALL",
        sequenceNo: 3,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
        runsOffBat: 4,
        runsRan: 0,
        isBoundary: true,
      },
      // Ball 3: True boundary 6 (runsOffBat = 6, isBoundary omitted -> defaults to true)
      {
        clientUuid: "b-ball-3",
        eventKind: "BALL",
        sequenceNo: 4,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
        runsOffBat: 6,
        runsRan: 0,
      },
      // Ball 4: Overthrow 6 with isBoundary = false
      {
        clientUuid: "b-ball-4",
        eventKind: "BALL",
        sequenceNo: 5,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
        runsOffBat: 6,
        runsRan: 2,
        isBoundary: false,
      },
    ];

    const state = computeInningsState(events, rules);
    expect(state.validationErrors).toEqual([]);
    expect(state.runs).toBe(20);

    const p1 = state.battingCard.find((b) => b.playerId === "p1");
    expect(p1?.runs).toBe(20);
    expect(p1?.ballsFaced).toBe(4);
    // Only 1 boundary four (ball 2)
    expect(p1?.fours).toBe(1);
    // Only 1 boundary six (ball 3)
    expect(p1?.sixes).toBe(1);

    expect(state.recentBalls[0].isBoundary).toBe(false);
    expect(state.recentBalls[1].isBoundary).toBe(true);
    expect(state.recentBalls[2].isBoundary).toBe(true);
    expect(state.recentBalls[3].isBoundary).toBe(false);
  });

  it("contains zero React, DOM, DB, or network dependencies in scoring-reducer.ts", () => {
    const source = readFileSync(
      path.resolve(process.cwd(), "src/lib/cricket/scoring-reducer.ts"),
      "utf8"
    );
    expect(source).not.toMatch(/from\s+["']react["']/);
    expect(source).not.toMatch(/from\s+["']@prisma\/client["']/);
    expect(source).not.toMatch(/from\s+["']@\/lib\/db["']/);
    expect(source).not.toMatch(/\b(window|document|fetch|XMLHttpRequest|indexedDB)\b/);
  });

  it("Batch 2: credits maiden over ONLY when a single bowler bowls all legal deliveries, and counts Bye/Leg-Bye as bowler dot balls", () => {
    const rules: TournamentRules = {
      schemaVersion: 1,
      playersPerTeam: 9,
      oversPerInnings: 4,
      ballsPerOver: 6,
      lastManStands: false,
      wideRuns: 1,
      wideRebowl: true,
      noBallRuns: 1,
      noBallRebowl: true,
      maxOversPerBowler: 2,
      pointsWin: 2,
      pointsTie: 1,
      pointsAbandoned: 1,
      pointsLoss: 0,
      tiebreakOrder: ["POINTS", "WINS", "NRR", "HEAD_TO_HEAD"],
    };

    const events: ScoringEvent[] = [
      {
        clientUuid: "b2-init",
        eventKind: "INNINGS_START",
        sequenceNo: 1,
        inningsNo: 1,
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
      // Over 1: bw1 bowls 3 dots, then is injured and replaced by bw2 for remaining 3 balls (all 0 bowler runs)
      { clientUuid: "b2-o1-1", eventKind: "BALL", sequenceNo: 2, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-o1-2", eventKind: "BALL", sequenceNo: 3, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-o1-3", eventKind: "BALL", sequenceNo: 4, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-inj", eventKind: "BOWLER_CHANGE", sequenceNo: 5, inningsNo: 1, incomingPlayerId: "bw2" },
      { clientUuid: "b2-o1-4", eventKind: "BALL", sequenceNo: 6, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-o1-5", eventKind: "BALL", sequenceNo: 7, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-o1-6", eventKind: "BALL", sequenceNo: 8, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      // Over 2: bw3 bowls 6 balls with 4 dots and 1 Bye + 1 Leg-Bye (0 bowler runs -> maiden + 6 dots!)
      { clientUuid: "b2-chg3", eventKind: "BOWLER_CHANGE", sequenceNo: 9, inningsNo: 1, incomingPlayerId: "bw3" },
      { clientUuid: "b2-o2-1", eventKind: "BALL", sequenceNo: 10, inningsNo: 1, extraType: "BYE", extraRuns: 1, runsRan: 1 },
      { clientUuid: "b2-o2-2", eventKind: "BALL", sequenceNo: 11, inningsNo: 1, extraType: "LEG_BYE", extraRuns: 2, runsRan: 2 },
      { clientUuid: "b2-o2-3", eventKind: "BALL", sequenceNo: 12, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-o2-4", eventKind: "BALL", sequenceNo: 13, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-o2-5", eventKind: "BALL", sequenceNo: 14, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      { clientUuid: "b2-o2-6", eventKind: "BALL", sequenceNo: 15, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
    ];

    const state = computeInningsState(events, rules);
    expect(state.validationErrors).toEqual([]);

    const bw1 = state.bowlingCard.find((b) => b.playerId === "bw1");
    const bw2 = state.bowlingCard.find((b) => b.playerId === "bw2");
    const bw3 = state.bowlingCard.find((b) => b.playerId === "bw3");

    expect(bw1?.maidens).toBe(0);
    expect(bw2?.maidens).toBe(0);
    expect(bw3?.maidens).toBe(1);
    expect(bw3?.dots).toBe(6);
    expect(bw3?.runsConceded).toBe(0);
  });

  it("regression: superseded invalid BOWLED dismissal does not poison match state when undone", () => {
    const rules = fixture1.rules as TournamentRules;
    const events: ScoringEvent[] = [
      {
        clientUuid: "undo-ms",
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId: "team-a",
        teamBId: "team-b",
        tossWonByTeamId: "team-a",
        tossDecision: "BAT",
      },
      {
        clientUuid: "undo-i1",
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        battingTeamId: "team-a",
        bowlingTeamId: "team-b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
      // Ball 1: p1 is on strike, but outPlayerId is erroneously set to non-striker p2 for BOWLED
      {
        clientUuid: "undo-b1-bad",
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        runsOffBat: 0,
        runsRan: 0,
        isWicket: true,
        wicketType: "BOWLED",
        outPlayerId: "p2",
      },
      // Scorer immediately undid the invalid ball
      {
        clientUuid: "undo-u1",
        eventKind: "UNDO",
        sequenceNo: 4,
        inningsNo: 1,
        targetClientUuid: "undo-b1-bad",
      },
      // Ball 1 (corrected): p1 is bowled properly
      {
        clientUuid: "undo-b1-good",
        eventKind: "BALL",
        sequenceNo: 5,
        inningsNo: 1,
        runsOffBat: 0,
        runsRan: 0,
        isWicket: true,
        wicketType: "BOWLED",
        outPlayerId: "p1",
      },
    ];

    const matchState = computeMatchState(events, rules, [
      { playerId: "p1", teamId: "team-a", playerName: "Player 1" },
      { playerId: "p2", teamId: "team-a", playerName: "Player 2" },
      { playerId: "bw1", teamId: "team-b", playerName: "Bowler 1" },
    ]);

    expect(matchState.validationErrors).toEqual([]);
    const inn1 = matchState.innings[1];
    expect(inn1.wickets).toBe(1);
    expect(inn1.battingCard.find((b) => b.playerId === "p1")?.isOut).toBe(true);
    expect(inn1.battingCard.find((b) => b.playerId === "p2")?.isOut).toBe(false);
  });

  it("regression: active invalid BOWLED event produces INVALID_OUT_PLAYER error", () => {
    const rules = fixture1.rules as TournamentRules;
    const events: ScoringEvent[] = [
      {
        clientUuid: "bad-ms",
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId: "team-a",
        teamBId: "team-b",
      },
      {
        clientUuid: "bad-i1",
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        battingTeamId: "team-a",
        bowlingTeamId: "team-b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
      {
        clientUuid: "bad-b1",
        eventKind: "BALL",
        sequenceNo: 3,
        inningsNo: 1,
        isWicket: true,
        wicketType: "BOWLED",
        outPlayerId: "p2", // p2 is non-striker
      },
    ];

    const matchState = computeMatchState(events, rules, []);
    expect(matchState.validationErrors.length).toBeGreaterThan(0);
    expect(matchState.validationErrors[0].code).toBe("INVALID_OUT_PLAYER");
    expect(matchState.validationErrors[0].message).toBe("Only the striker can be dismissed by BOWLED.");
  });

  it("rejects a ball that forges crease or current-bowler IDs", () => {
    const rules = fixture1.rules as TournamentRules;
    const initial: ScoringEvent[] = [
      {
        clientUuid: "identity-init",
        eventKind: "INNINGS_START",
        sequenceNo: 1,
        inningsNo: 1,
        battingTeamId: "team-a",
        bowlingTeamId: "team-b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
    ];

    const wrongStriker = validateInningsEvent(
      initial,
      {
        clientUuid: "identity-wrong-striker",
        eventKind: "BALL",
        sequenceNo: 2,
        strikerId: "p3",
        runsOffBat: 1,
      },
      rules
    );
    expect(wrongStriker?.code).toBe("INVALID_DELIVERY_PLAYER");

    const wrongNonStriker = validateInningsEvent(
      initial,
      {
        clientUuid: "identity-wrong-non-striker",
        eventKind: "BALL",
        sequenceNo: 2,
        nonStrikerId: "p3",
        runsOffBat: 1,
      },
      rules
    );
    expect(wrongNonStriker?.code).toBe("INVALID_DELIVERY_PLAYER");

    const wrongBowler = validateInningsEvent(
      initial,
      {
        clientUuid: "identity-wrong-bowler",
        eventKind: "BALL",
        sequenceNo: 2,
        bowlerId: "bw2",
        runsOffBat: 1,
      },
      rules
    );
    expect(wrongBowler?.code).toBe("NO_BOWLER_SELECTED");
  });

  it("rejects explicit BALL IDs that do not match persisted innings state", () => {
    const rules = fixture1.rules as TournamentRules;
    const initial: ScoringEvent[] = [
      {
        clientUuid: "persisted-state-init",
        eventKind: "INNINGS_START",
        sequenceNo: 1,
        inningsNo: 1,
        battingTeamId: "team-a",
        bowlingTeamId: "team-b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
    ];
    const candidate: ScoringEvent = {
      clientUuid: "persisted-state-forged",
      eventKind: "BALL",
      sequenceNo: 2,
      inningsNo: 1,
      strikerId: "p3",
      nonStrikerId: "p2",
      bowlerId: "bw1",
      runsOffBat: 6,
    };

    expect(
      validateInningsEvent(initial, candidate, rules)?.code
    ).toBe("INVALID_DELIVERY_PLAYER");
    expect(
      computeInningsState([...initial, candidate], rules).validationErrors[0]?.code
    ).toBe("INVALID_DELIVERY_PLAYER");
  });

  it("regression: strike rotation across over boundary and legal deliveries matches cricket rules", () => {
    const rules = fixture1.rules as TournamentRules;
    const events: ScoringEvent[] = [
      {
        clientUuid: "rot-ms",
        eventKind: "MATCH_START",
        sequenceNo: 1,
        teamAId: "team-a",
        teamBId: "team-b",
      },
      {
        clientUuid: "rot-i1",
        eventKind: "INNINGS_START",
        sequenceNo: 2,
        inningsNo: 1,
        battingTeamId: "team-a",
        bowlingTeamId: "team-b",
        strikerId: "p1",
        nonStrikerId: "p2",
        bowlerId: "bw1",
      },
      // Ball 1: 4 runs -> p1 stays on strike
      { clientUuid: "rot-b1", eventKind: "BALL", sequenceNo: 3, inningsNo: 1, runsOffBat: 4, runsRan: 0 },
      // Ball 2: 1 run -> strike swaps to p2
      { clientUuid: "rot-b2", eventKind: "BALL", sequenceNo: 4, inningsNo: 1, runsOffBat: 1, runsRan: 1 },
      // Ball 3: 6 runs -> p2 stays on strike
      { clientUuid: "rot-b3", eventKind: "BALL", sequenceNo: 5, inningsNo: 1, runsOffBat: 6, runsRan: 0 },
      // Ball 4: 0 runs -> p2 stays on strike
      { clientUuid: "rot-b4", eventKind: "BALL", sequenceNo: 6, inningsNo: 1, runsOffBat: 0, runsRan: 0 },
      // Ball 5: 2 runs -> p2 stays on strike
      { clientUuid: "rot-b5", eventKind: "BALL", sequenceNo: 7, inningsNo: 1, runsOffBat: 2, runsRan: 2 },
      // Ball 6: 1 run -> strike swaps to p1
      { clientUuid: "rot-b6", eventKind: "BALL", sequenceNo: 8, inningsNo: 1, runsOffBat: 1, runsRan: 1 },
      // End of over: strike swaps again! -> p2 is on strike for Over 2!
      { clientUuid: "rot-chg", eventKind: "BOWLER_CHANGE", sequenceNo: 9, inningsNo: 1, incomingPlayerId: "bw2" },
      // Ball 7 (over 2, ball 1): 4 runs -> p2 stays on strike
      { clientUuid: "rot-b7", eventKind: "BALL", sequenceNo: 10, inningsNo: 1, runsOffBat: 4, runsRan: 0 },
      // Ball 8 (over 2, ball 2): BOWLED dismissal -> p2 is legally dismissed as striker!
      { clientUuid: "rot-b8", eventKind: "BALL", sequenceNo: 11, inningsNo: 1, isWicket: true, wicketType: "BOWLED", outPlayerId: "p2" },
      { clientUuid: "rot-in3", eventKind: "BATTER_IN", sequenceNo: 12, inningsNo: 1, incomingPlayerId: "p3" },
    ];

    const matchState = computeMatchState(events, rules, [
      { playerId: "p1", teamId: "team-a", playerName: "Player 1" },
      { playerId: "p2", teamId: "team-a", playerName: "Player 2" },
      { playerId: "p3", teamId: "team-a", playerName: "Player 3" },
      { playerId: "bw1", teamId: "team-b", playerName: "Bowler 1" },
      { playerId: "bw2", teamId: "team-b", playerName: "Bowler 2" },
    ]);

    expect(matchState.validationErrors).toEqual([]);
    const inn1 = matchState.innings[1];
    expect(inn1.runs).toBe(18);
    expect(inn1.wickets).toBe(1);
    expect(inn1.legalBalls).toBe(8);
    expect(inn1.currentStrikerId).toBe("p3");
    expect(inn1.currentNonStrikerId).toBe("p1");
  });
});

