import { describe, it, expect, beforeEach, afterEach } from "vitest";
import {
  checkFounderAuthority,
  requireFounderAuthority,
  isFounderEmail,
  getFounderEmails,
  FounderAuthError,
} from "./founder";

describe("Task P.3: Founder Authorization & Access Control", () => {
  const originalEnv = process.env;

  beforeEach(() => {
    process.env = { ...originalEnv };
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  describe("Email Allowlist Parsing & isFounderEmail", () => {
    it("parses comma-separated emails from FOUNDER_EMAILS and ADMIN_EMAILS", () => {
      process.env.FOUNDER_EMAILS = "founder1@khelaghor.app, Founder2@Khelaghor.app ";
      delete process.env.ADMIN_EMAILS;

      const emails = getFounderEmails();
      expect(emails).toEqual(["founder1@khelaghor.app", "founder2@khelaghor.app"]);
    });

    it("falls back to ADMIN_EMAILS if FOUNDER_EMAILS is not set", () => {
      delete process.env.FOUNDER_EMAILS;
      process.env.ADMIN_EMAILS = "admin@khelaghor.app";

      const emails = getFounderEmails();
      expect(emails).toEqual(["admin@khelaghor.app"]);
    });

    it("returns false for non-allowlisted, empty, or undefined emails", () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app";

      expect(isFounderEmail(null)).toBe(false);
      expect(isFounderEmail(undefined)).toBe(false);
      expect(isFounderEmail("")).toBe(false);
      expect(isFounderEmail("regular.organizer@gmail.com")).toBe(false);
    });

    it("matches allowlisted emails case-insensitively with trimming", () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app";

      expect(isFounderEmail("founder@khelaghor.app")).toBe(true);
      expect(isFounderEmail(" FOUNDER@Khelaghor.APP ")).toBe(true);
    });
  });

  describe("checkFounderAuthority (401 / 403 / 200)", () => {
    it("returns 401 UNAUTHENTICATED when session is null or user ID is missing", () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app";

      const resNull = checkFounderAuthority(null);
      expect(resNull.authorized).toBe(false);
      expect(resNull.status).toBe(401);
      expect(resNull.code).toBe("UNAUTHENTICATED");

      const resNoId = checkFounderAuthority({ user: { email: "founder@khelaghor.app" } });
      expect(resNoId.authorized).toBe(false);
      expect(resNoId.status).toBe(401);
    });

    it("returns 403 FORBIDDEN when user is authenticated but not in founder allowlist", () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app";

      const session = {
        user: {
          id: "user-organizer-123",
          email: "regular-organizer@club.com",
        },
      };

      const res = checkFounderAuthority(session);
      expect(res.authorized).toBe(false);
      expect(res.status).toBe(403);
      expect(res.code).toBe("FORBIDDEN");
    });

    it("returns 200 authorized when authenticated user is in founder allowlist", () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app,admin@khelaghor.app";

      const session = {
        user: {
          id: "founder-user-999",
          email: "founder@khelaghor.app",
        },
      };

      const res = checkFounderAuthority(session);
      expect(res.authorized).toBe(true);
      expect(res.status).toBe(200);
    });
  });

  describe("requireFounderAuthority", () => {
    it("throws FounderAuthError on 401 unauthenticated", () => {
      expect(() => requireFounderAuthority(null)).toThrow(FounderAuthError);
      try {
        requireFounderAuthority(null);
      } catch (err) {
        expect(err).toBeInstanceOf(FounderAuthError);
        expect((err as FounderAuthError).status).toBe(401);
        expect((err as FounderAuthError).code).toBe("UNAUTHENTICATED");
      }
    });

    it("throws FounderAuthError on 403 non-founder", () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app";

      const nonFounderSession = {
        user: { id: "user-1", email: "organizer@village.com" },
      };

      try {
        requireFounderAuthority(nonFounderSession);
      } catch (err) {
        expect(err).toBeInstanceOf(FounderAuthError);
        expect((err as FounderAuthError).status).toBe(403);
        expect((err as FounderAuthError).code).toBe("FORBIDDEN");
      }
    });

    it("does not throw when user is an authorized founder", () => {
      process.env.FOUNDER_EMAILS = "founder@khelaghor.app";

      const founderSession = {
        user: { id: "founder-1", email: "founder@khelaghor.app" },
      };

      expect(() => requireFounderAuthority(founderSession)).not.toThrow();
    });
  });
});
