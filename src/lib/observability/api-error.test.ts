import { beforeEach, describe, expect, it, vi } from "vitest";

const { captureException, setTag, setUser, setContext } = vi.hoisted(() => ({
  captureException: vi.fn(),
  setTag: vi.fn(),
  setUser: vi.fn(),
  setContext: vi.fn(),
}));

vi.mock("@sentry/nextjs", () => ({
  withScope: (callback: (scope: unknown) => void) =>
    callback({ setTag, setUser, setContext }),
  captureException,
}));

import { reportApiError } from "./api-error";

describe("reportApiError", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("sends exceptions to Sentry with route, user, request and structured log context", () => {
    const error = new Error("request failed");
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});

    reportApiError(error, {
      route: "/api/example/[id]",
      userId: "user-123",
      requestId: "request-456",
    });

    expect(setTag).toHaveBeenCalledWith("api.route", "/api/example/[id]");
    expect(setTag).toHaveBeenCalledWith("request.id", "request-456");
    expect(setUser).toHaveBeenCalledWith({ id: "user-123" });
    expect(setContext).toHaveBeenCalledWith(
      "api",
      expect.objectContaining({
        route: "/api/example/[id]",
        userId: "user-123",
        requestId: "request-456",
        errorName: "Error",
        message: "request failed",
      })
    );
    expect(captureException).toHaveBeenCalledWith(error);
    expect(consoleError).toHaveBeenCalledWith(expect.stringContaining('"requestId":"request-456"'));

    consoleError.mockRestore();
  });

  it("generates a request id when caller did not supply one", () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {});
    reportApiError("unexpected", { route: "/api/unknown" });

    expect(setTag).toHaveBeenCalledWith("api.route", "/api/unknown");
    expect(setTag).toHaveBeenCalledWith("request.id", expect.any(String));
    expect(captureException).toHaveBeenCalledWith("unexpected");
    consoleError.mockRestore();
  });
});
