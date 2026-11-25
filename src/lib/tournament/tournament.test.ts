import { describe, it, expect, beforeAll } from "vitest";
import { db } from "@/lib/db";
import { StaffRole } from "@prisma/client";
import {
  TournamentStep1Schema,
  TournamentStep2Schema,
  TournamentStep3Schema,
  PITCH_PRESETS,
} from "./tournament-schema";
import { slugifyTitle, generateUniqueTournamentSlug } from "./slug";
import {
  createTournament,
  softDeleteTournament,
  updateTournament,
  TournamentServiceError,
} from "./tournament-service";

describe("Task 2.1: Create Tournament & Pitch Presets (9 Players / 8 Overs Default)", () => {
  let testOrganizerUserId: string;

  beforeAll(async () => {
    // Find or create a test organizer user
    const organizer = await db.user.upsert({
      where: { email: "wizard-organizer@khelaghor.test" },
      update: { name: "আহমেদ রফিক" },
      create: {
        email: "wizard-organizer@khelaghor.test",
        name: "আহমেদ রফিক",
      },
    });
    testOrganizerUserId = organizer.id;
  });

  describe("1. Multi-Step Form Step-Wise Validation (Zero ZodEffects Errors)", () => {
    it("Step 1 validates basic tournament information cleanly", () => {
      const valid = TournamentStep1Schema.safeParse({
        name: "মিরপুর নাইট ক্রিকেট কাপ",
        venue: "মিরপুর ইনডোর মাঠ",
        district: "ঢাকা",
        upazila: "মিরপুর",
        pitchType: "SHORT_PITCH",
        format: "KNOCKOUT",
      });
      expect(valid.success).toBe(true);

      const invalid = TournamentStep1Schema.safeParse({
        name: "ক", // Too short (< 3 chars)
      });
      expect(invalid.success).toBe(false);
    });

    it("Step 2 allows .pick() and step-wise validation without ZodEffects runtime errors", () => {
      // Calling .pick() on TournamentStep2Schema or TournamentRulesBaseSchema directly proves it is a pure ZodObject
      const picked = TournamentStep2Schema.pick({
        playersPerTeam: true,
        oversPerInnings: true,
      });

      const validPicked = picked.safeParse({
        playersPerTeam: 9,
        oversPerInnings: 8,
      });
      expect(validPicked.success).toBe(true);

      // Verify Pitch Presets adhere to ground truth defaults (9 players, 8 overs)
      expect(PITCH_PRESETS.SHORT_PITCH.rules.playersPerTeam).toBe(9);
      expect(PITCH_PRESETS.SHORT_PITCH.rules.oversPerInnings).toBe(8);
      expect(PITCH_PRESETS.SHORT_PITCH.rules.maxOversPerBowler).toBe(2);
      expect(PITCH_PRESETS.SHORT_PITCH.rules.lastManStands).toBe(true);

      const step2Valid = TournamentStep2Schema.safeParse(PITCH_PRESETS.SHORT_PITCH.rules);
      expect(step2Valid.success).toBe(true);
    });

    it("Step 3 validates publication status and registration toggles", () => {
      const valid = TournamentStep3Schema.safeParse({
        status: "ONGOING",
        publicRegistrationOpen: true,
        customSlug: "mirpur-cup-2026",
      });
      expect(valid.success).toBe(true);
    });
  });

  describe("2. Bowler Quota Feasibility Rejection", () => {
    it("rejects when maxOversPerBowler exceeds oversPerInnings", async () => {
      await expect(
        createTournament(
          {
            name: "অসম্ভব কোটা টুর্নামেন্ট ১",
            pitchType: "CUSTOM",
            format: "KNOCKOUT",
            status: "DRAFT",
            publicRegistrationOpen: false,
            rules: {
              schemaVersion: 1,
              playersPerTeam: 9,
              oversPerInnings: 6,
              ballsPerOver: 6,
              maxOversPerBowler: 8, // 8 > 6 -> impossible
              lastManStands: true,
              wideRuns: 1,
              wideRebowl: true,
              noBallRuns: 1,
              noBallRebowl: true,
            },
          },
          testOrganizerUserId
        )
      ).rejects.toThrowError(TournamentServiceError);
    });

    it("rejects when total bowler capacity cannot cover total innings overs", async () => {
      await expect(
        createTournament(
          {
            name: "অসম্ভব কোটা টুর্নামেন্ট ২",
            pitchType: "CUSTOM",
            format: "KNOCKOUT",
            status: "DRAFT",
            publicRegistrationOpen: false,
            rules: {
              schemaVersion: 1,
              playersPerTeam: 5,
              oversPerInnings: 20, // 5 players * 2 max overs = 10 max overs < 20 overs
              ballsPerOver: 6,
              maxOversPerBowler: 2,
              lastManStands: true,
              wideRuns: 1,
              wideRebowl: true,
              noBallRuns: 1,
              noBallRebowl: true,
            },
          },
          testOrganizerUserId
        )
      ).rejects.toThrowError(TournamentServiceError);
    });
  });

  describe("3. Unique Slug Generation & Collision Avoidance", () => {
    it("slugifyTitle transliterates Bengali cricket terms into URL-safe slugs", () => {
      const slug = slugifyTitle("বিজয় দিবস নাইট শর্ট পিচ টুর্নামেন্ট ২০২৬");
      expect(slug).toContain("bijoy-dibosh-night-short-pitch-tournament-2026");
    });

    it("generateUniqueTournamentSlug guarantees collision-free unique slugs", async () => {
      const testTitle = "উত্তরা চ্যালেঞ্জ কাপ ২০২৬";
      const slug1 = await generateUniqueTournamentSlug(testTitle);
      expect(slug1).toContain("uttara");

      // Create a tournament with this slug
      const t1 = await createTournament(
        {
          name: testTitle,
          customSlug: slug1,
          pitchType: "SHORT_PITCH",
          format: "KNOCKOUT",
          status: "ONGOING",
          publicRegistrationOpen: false,
          rules: PITCH_PRESETS.SHORT_PITCH.rules,
        },
        testOrganizerUserId
      );

      // Now generating slug for identical title must produce a suffixed unique slug
      const slug2 = await generateUniqueTournamentSlug(testTitle, slug1);
      expect(slug2).not.toBe(slug1);
      expect(slug2).toBe(`${slug1}-2`);

      // Cleanup
      await db.tournamentStaff.deleteMany({ where: { tournamentId: t1.id } });
      await db.tournament.delete({ where: { id: t1.id } });
    });
  });

  describe("4. TournamentStaff.OWNER Creation & Soft-Delete Slug Mutation", () => {
    it("creates tournament, assigns creator as TournamentStaff.OWNER, and frees slug on soft-delete", async () => {
      const uniqueName = `ধানমন্ডি নাইট ট্রফি-${Date.now()}`;

      // 1. Create Tournament via Service
      const tournament = await createTournament(
        {
          name: uniqueName,
          venue: "ধানমন্ডি ক্লাব মাঠ",
          district: "ঢাকা",
          upazila: "ধানমন্ডি",
          pitchType: "SHORT_PITCH",
          format: "KNOCKOUT",
          status: "ONGOING",
          publicRegistrationOpen: true,
          rules: PITCH_PRESETS.SHORT_PITCH.rules,
        },
        testOrganizerUserId
      );

      expect(tournament).toBeDefined();
      expect(tournament.organizerId).toBe(testOrganizerUserId);
      expect(tournament.format).toBe("KNOCKOUT");
      expect(tournament.status).toBe("ONGOING");
      expect(tournament.pitchType).toBe("SHORT_PITCH");

      const originalSlug = tournament.slug;

      // 2. Verify TournamentStaff row was automatically created with role OWNER
      const staffRow = await db.tournamentStaff.findUnique({
        where: {
          tournamentId_userId: {
            tournamentId: tournament.id,
            userId: testOrganizerUserId,
          },
        },
      });

      expect(staffRow).not.toBeNull();
      expect(staffRow?.role).toBe(StaffRole.OWNER);
      expect(staffRow?.isActive).toBe(true);
      expect(staffRow?.label).toBe("প্রধান আয়োজক");

      // 3. Soft-delete the tournament
      const deleteResult = await softDeleteTournament(tournament.id, testOrganizerUserId);
      expect(deleteResult.success).toBe(true);
      expect(deleteResult.freedSlug).toBe(originalSlug);
      expect(deleteResult.mutatedSlug).toContain(`${originalSlug}-deleted-`);

      // 4. Verify in DB that soft-deleted tournament has mutated slug and deletedAt set
      const softDeletedInDb = await db.tournament.findFirst({
        where: {
          id: tournament.id,
          deletedAt: { not: null },
        },
      });

      expect(softDeletedInDb).not.toBeNull();
      expect(softDeletedInDb?.deletedAt).not.toBeNull();
      expect(softDeletedInDb?.slug).toBe(deleteResult.mutatedSlug);

      // 5. Verify the clean original slug is now free for re-use without unique collision!
      const reusedTournament = await createTournament(
        {
          name: uniqueName,
          customSlug: originalSlug,
          pitchType: "SHORT_PITCH",
          format: "KNOCKOUT",
          status: "DRAFT",
          publicRegistrationOpen: false,
          rules: PITCH_PRESETS.SHORT_PITCH.rules,
        },
        testOrganizerUserId
      );

      expect(reusedTournament.slug).toBe(originalSlug);

      // Final cleanup
      await db.tournamentStaff.deleteMany({
        where: { tournamentId: { in: [tournament.id, reusedTournament.id] } },
      });
      await db.tournament.deleteMany({
        where: { id: { in: [tournament.id, reusedTournament.id] } },
      });
    });
  });

  describe("5. Format Persistence (KNOCKOUT, GROUP_KNOCKOUT, SINGLE_LEAGUE)", () => {
    it("persists all 3 tournament formats accurately instead of hardcoding KNOCKOUT", async () => {
      const formats = ["KNOCKOUT", "GROUP_KNOCKOUT", "SINGLE_LEAGUE"] as const;
      const createdIds: string[] = [];

      for (const fmt of formats) {
        const created = await createTournament(
          {
            name: `ফরম্যাট টেস্ট ${fmt} ২০২৬`,
            pitchType: "SHORT_PITCH",
            format: fmt,
            status: "DRAFT",
            publicRegistrationOpen: false,
            rules: PITCH_PRESETS.SHORT_PITCH.rules,
          },
          testOrganizerUserId
        );
        createdIds.push(created.id);
        expect(created.format).toBe(fmt);

        const inDb = await db.tournament.findUnique({
          where: { id: created.id },
          select: { format: true },
        });
        expect(inDb?.format).toBe(fmt);
      }

      await db.tournamentStaff.deleteMany({
        where: { tournamentId: { in: createdIds } },
      });
      await db.tournament.deleteMany({
        where: { id: { in: createdIds } },
      });
    });
  });

  describe("6. OWNER-Only updateTournament (Publish DRAFT -> ONGOING & Registration Toggle)", () => {
    it("enforces OWNER-only authorization, publishes DRAFT -> ONGOING, and toggles publicRegistrationOpen", async () => {
      const scorer = await db.user.upsert({
        where: { email: "update-scorer@khelaghor.test" },
        update: { name: "স্কোরার" },
        create: { email: "update-scorer@khelaghor.test", name: "স্কোরার" },
      });

      const outsider = await db.user.upsert({
        where: { email: "update-outsider@khelaghor.test" },
        update: { name: "আউটসাইডার" },
        create: { email: "update-outsider@khelaghor.test", name: "আউটসাইডার" },
      });

      const draftTournament = await createTournament(
        {
          name: "খসড়া টুর্নামেন্ট ২০২৬",
          pitchType: "SHORT_PITCH",
          format: "KNOCKOUT",
          status: "DRAFT",
          publicRegistrationOpen: false,
          rules: PITCH_PRESETS.SHORT_PITCH.rules,
        },
        testOrganizerUserId
      );

      await db.tournamentStaff.create({
        data: {
          tournamentId: draftTournament.id,
          userId: scorer.id,
          role: StaffRole.SCORER,
          label: "Scorer",
        },
      });

      // Unauthenticated -> 401
      await expect(
        updateTournament(draftTournament.id, { status: "ONGOING" }, null)
      ).rejects.toMatchObject({ status: 401, code: "UNAUTHENTICATED" });

      // Outsider -> 403
      await expect(
        updateTournament(draftTournament.id, { status: "ONGOING" }, outsider.id)
      ).rejects.toMatchObject({ status: 403 });

      // SCORER (non-OWNER) -> 403
      await expect(
        updateTournament(draftTournament.id, { status: "ONGOING" }, scorer.id)
      ).rejects.toMatchObject({ status: 403 });

      // OWNER publishes DRAFT -> ONGOING and opens registration
      const published = await updateTournament(
        draftTournament.id,
        {
          status: "ONGOING",
          publicRegistrationOpen: true,
          district: "কুমিল্লা",
          upazila: "লাকসাম",
        },
        testOrganizerUserId
      );

      expect(published.status).toBe("ONGOING");
      expect(published.publicRegistrationOpen).toBe(true);
      expect(published.district).toBe("কুমিল্লা");
      expect(published.upazila).toBe("লাকসাম");

      // OWNER toggles registration back to false
      const toggledOff = await updateTournament(
        draftTournament.id,
        { publicRegistrationOpen: false },
        testOrganizerUserId
      );
      expect(toggledOff.publicRegistrationOpen).toBe(false);

      // Invalid transition: ONGOING -> DRAFT must be rejected
      await expect(
        updateTournament(draftTournament.id, { status: "DRAFT" }, testOrganizerUserId)
      ).rejects.toMatchObject({ status: 400, code: "INVALID_STATUS_TRANSITION" });

      // Cleanup
      await db.tournamentStaff.deleteMany({
        where: { tournamentId: draftTournament.id },
      });
      await db.tournament.delete({
        where: { id: draftTournament.id },
      });
    });
  });
});
