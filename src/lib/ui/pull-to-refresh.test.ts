import { describe, expect, it } from "vitest";
import {
  getPullToRefreshProgress,
  isVerticalPullDownGesture,
  PULL_TO_REFRESH_THRESHOLD,
  shouldTriggerPullToRefresh,
} from "./pull-to-refresh";

describe("pull-to-refresh gesture helpers", () => {
  it("recognizes a downward vertical gesture only at the top of the page", () => {
    expect(isVerticalPullDownGesture(4, 20, 0)).toBe(true);
    expect(isVerticalPullDownGesture(4, 20, 12)).toBe(false);
    expect(isVerticalPullDownGesture(20, 4, 0)).toBe(false);
    expect(isVerticalPullDownGesture(0, -20, 0)).toBe(false);
  });

  it("triggers refresh only after the pull threshold is reached", () => {
    expect(shouldTriggerPullToRefresh(PULL_TO_REFRESH_THRESHOLD - 1)).toBe(false);
    expect(shouldTriggerPullToRefresh(PULL_TO_REFRESH_THRESHOLD)).toBe(true);
    expect(shouldTriggerPullToRefresh(100)).toBe(true);
  });

  it("clamps pull indicator progress between zero and one", () => {
    expect(getPullToRefreshProgress(-10)).toBe(0);
    expect(getPullToRefreshProgress(PULL_TO_REFRESH_THRESHOLD / 2)).toBe(0.5);
    expect(getPullToRefreshProgress(PULL_TO_REFRESH_THRESHOLD)).toBe(1);
    expect(getPullToRefreshProgress(200)).toBe(1);
  });
});
