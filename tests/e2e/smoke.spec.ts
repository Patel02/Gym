import { test, expect, type Page } from "@playwright/test";

async function selectLocale(page: Page, label: "EN" | "हिं" | "ગુ", isMobile: boolean) {
  if (isMobile) {
    const mobileGroup = page.getByRole("group", { name: "Mobile language switcher" });
    if (!(await mobileGroup.isVisible())) {
      await page.getByRole("button", { name: "Open navigation menu" }).click();
      await expect(mobileGroup).toBeVisible();
    }
    await mobileGroup.getByRole("button", { name: label, exact: true }).click();
    const closeBtn = page.getByRole("button", { name: "Close navigation menu" });
    if (await closeBtn.isVisible()) {
      await closeBtn.click();
      await expect(mobileGroup).toBeHidden();
    }
    return;
  }

  const desktopGroup = page.getByRole("group", { name: "Language switcher" });
  await expect(desktopGroup).toBeVisible();
  await desktopGroup.getByRole("button", { name: label, exact: true }).click();
}

test.describe("Federation OS v1.2.0 E2E Baseline", () => {
  test("blocks unauthenticated access to privileged routes", async ({ page }) => {
    for (const route of ["/super-admin", "/super-admin/white-label", "/admin/logs", "/dashboard"]) {
      await page.goto(route);
      await expect(page).toHaveURL(/\/login/);
    }
  });

  test("switches EN / HI / GU locale and persists wpi_locale cookie on championships", async ({
    page,
    context,
    isMobile,
  }) => {
    await page.goto("/championships");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Championships 2027");

    await selectLocale(page, "हिं", Boolean(isMobile));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("चैंपियनशिप 2027");
    let cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "wpi_locale")?.value).toBe("hi");

    await selectLocale(page, "ગુ", Boolean(isMobile));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("ચેમ્પિયનશિપ 2027");
    cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "wpi_locale")?.value).toBe("gu");

    await selectLocale(page, "EN", Boolean(isMobile));
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Championships 2027");
    cookies = await context.cookies();
    expect(cookies.find((c) => c.name === "wpi_locale")?.value).toBe("en");
  });

  test("translates strength calculator tool headings cleanly across locales", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/tools/strength-calculator");
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Strength Percentile & GL Calculator"
    );

    await selectLocale(page, "हिं", Boolean(isMobile));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "स्ट्रेंथ और IPF GL कैलकुलेटर"
    );

    await selectLocale(page, "EN", Boolean(isMobile));
    await expect(page.getByRole("heading", { level: 1 })).toContainText(
      "Strength Percentile & GL Calculator"
    );
  });

  test("verifies health, fail-closed auth APIs, and public verification fallback", async ({
    request,
    page,
  }) => {
    const health = await request.get("/api/health");
    expect(health.status()).toBe(200);
    const body = await health.json();
    expect(body.status).toBe("ok");
    expect(body.db).toBe("connected");

    const athleteBadgeNoParam = await request.get("/api/badge/athlete");
    expect(athleteBadgeNoParam.status()).toBe(400);

    const athleteBadgeUnauth = await request.get("/api/badge/athlete?userId=test");
    expect(athleteBadgeUnauth.status()).toBe(401);

    const podiumBadgeUnauth = await request.get("/api/badge/podium?certificateId=test");
    expect(podiumBadgeUnauth.status()).toBe(401);

    const idCardUnauth = await request.get("/api/pdf/id-card?userId=test");
    expect(idCardUnauth.status()).toBe(401);

    const certPdfUnauth = await request.get("/api/pdf/certificate?certificateId=test");
    expect(certPdfUnauth.status()).toBe(401);

    const verifyResp = await page.goto("/verify/INVALID-CODE-CHECK", {
      waitUntil: "domcontentloaded",
    });
    expect(verifyResp?.status()).toBe(200);
    await expect(page.locator("main")).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Invalid Credential");
  });
});
