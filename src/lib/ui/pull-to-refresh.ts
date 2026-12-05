export const PULL_TO_REFRESH_THRESHOLD = 72;

export function isVerticalPullDownGesture(
  deltaX: number,
  deltaY: number,
  scrollY: number
): boolean {
  return (
    scrollY <= 0 &&
    deltaY > 0 &&
    deltaY > Math.abs(deltaX)
  );
}

export function shouldTriggerPullToRefresh(
  deltaY: number,
  threshold = PULL_TO_REFRESH_THRESHOLD
): boolean {
  return deltaY >= threshold;
}

export function getPullToRefreshProgress(
  deltaY: number,
  threshold = PULL_TO_REFRESH_THRESHOLD
): number {
  return Math.min(Math.max(deltaY / threshold, 0), 1);
}
