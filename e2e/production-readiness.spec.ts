import { expect, test } from "@playwright/test";

test("offline fallback exposes retry and home navigation", async ({ page }) => {
  await page.goto("/offline");

  await expect(
    page.getByRole("heading", { name: "আপনি এখন অফলাইনে আছেন" })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "সংযোগ পরীক্ষা করুন" })
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "হোমপেজে ফিরুন" })
  ).toHaveAttribute("href", "/");
});

test("unauthenticated organizer navigation leads to the login page", async ({
  page,
}) => {
  const cspErrors: string[] = [];
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      message.text().includes("Content Security Policy")
    ) {
      cspErrors.push(message.text());
    }
  });

  await page.goto("/organizer/tournaments");

  await expect(page).toHaveURL(/\/organizer\/login\?callbackUrl=/);
  await expect(
    page.getByText("আয়োজক লগইন", { exact: true })
  ).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Google দিয়ে লগইন করুন" })
  ).toBeVisible();

  const englishToggle = page
    .getByRole("group", { name: "Language" })
    .getByRole("button", { name: "EN" });
  await englishToggle.click();
  await expect(englishToggle).toHaveAttribute("aria-pressed", "true");
  await expect(
    page.getByText("Organizer Login", { exact: true })
  ).toBeVisible();
  expect(cspErrors).toEqual([]);
});

test("unauthenticated tournament creation is rejected before mutation", async ({
  request,
}) => {
  const response = await request.post("/api/tournaments", {
    data: { name: "Unauthenticated browser test" },
  });

  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toMatchObject({
    code: "UNAUTHENTICATED",
  });
});
