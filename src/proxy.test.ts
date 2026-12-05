import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { proxy } from "./proxy";

describe("Next.js proxy", () => {
  it("attaches a correlation id to page and API responses", () => {
    const pageResponse = proxy(new NextRequest("https://app.example/t/cup"));
    expect(pageResponse.headers.get("x-request-id")).toBeTruthy();

    const apiResponse = proxy(new NextRequest("https://app.example/api/health"));
    expect(apiResponse.headers.get("x-request-id")).toBeTruthy();
  });

  it("enforces a static-compatible CSP for public cache-friendly pages", () => {
    const response = proxy(new NextRequest("https://app.example/t/cup"));
    const csp = response.headers.get("Content-Security-Policy");
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("script-src 'self' 'unsafe-inline'");
    expect(csp).toContain("object-src 'none'");
  });

  it("allows scripts to hydrate on Cache Components partial-prerendered operator pages", () => {
    for (const pathname of [
      "/organizer/tournaments/new",
      "/founder",
      "/scorer/match-1",
    ]) {
      const response = proxy(new NextRequest(`https://app.example${pathname}`, {
        headers: pathname.startsWith("/organizer/")
          ? { cookie: "authjs.session-token=authenticated" }
          : undefined,
      }));
      const csp = response.headers.get("Content-Security-Policy");

      expect(csp, pathname).toContain("script-src 'self' 'unsafe-inline'");
      expect(csp, pathname).not.toContain("'strict-dynamic'");
      expect(response.headers.get("x-middleware-request-x-nonce"), pathname).toBeNull();
    }
  });

  it("coarsely gates unauthenticated organizer pages and tournament writes", async () => {
    const pageResponse = proxy(new NextRequest("https://app.example/organizer/tournaments"));
    expect(pageResponse.status).toBe(307);
    expect(pageResponse.headers.get("location")).toContain("/organizer/login");

    const apiResponse = proxy(
      new NextRequest("https://app.example/api/tournaments", { method: "POST" })
    );
    expect(apiResponse.status).toBe(401);
    expect(await apiResponse.json()).toMatchObject({ code: "UNAUTHENTICATED" });
  });

  it("allows organizer login and cookie-bearing requests through", () => {
    const loginResponse = proxy(new NextRequest("https://app.example/organizer/login"));
    expect(loginResponse.status).toBe(200);

    const apiResponse = proxy(
      new NextRequest("https://app.example/api/tournaments", {
        method: "POST",
        headers: { cookie: "__Secure-authjs.session-token.0=chunk" },
      })
    );
    expect(apiResponse.status).toBe(200);
  });

  it("allows scorer-session cookies through tournament write gate for scorer-only writes", () => {
    const response = proxy(
      new NextRequest(
        "https://app.example/api/tournaments/t1/teams/team1/players/inline",
        {
          method: "POST",
          headers: { cookie: "kg_scorer_session=signed-token" },
        }
      )
    );
    expect(response.status).toBe(200);
  });
});
