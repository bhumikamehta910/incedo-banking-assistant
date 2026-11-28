import { chromium, expect } from "@playwright/test";
import { preview } from "vite";
import { startServer, credentials, apiDir } from "./test-server.mjs";
import path from "node:path";
const api = await startServer(5092);
let web, browser;
try {
  web = await preview({
    preview: {
      host: "127.0.0.1",
      port: 5192,
      strictPort: true,
      proxy: { "/api": { target: api.base, changeOrigin: false } },
    },
  });
  browser = await chromium.launch({ channel: "msedge", headless: true });
  const customer = await browser.newContext({
    viewport: { width: 1280, height: 850 },
  });
  const agent = await browser.newContext();
  const c = await customer.newPage(),
    a = await agent.newPage();
  const errors = [];
  for (const page of [c, a])
    page.on("pageerror", (error) => errors.push(error.message));
  const button = (page, name) =>
    page.getByRole("button", { name, exact: true });
  async function login(page, email, password) {
    await page.goto("http://127.0.0.1:5192");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await button(page, "Sign in").click();
    await expect(button(page, "Overview")).toBeVisible();
  }
  const documentResponse = await c.goto("http://127.0.0.1:5192");
  expect(documentResponse.headers()["content-security-policy"]).toContain("script-src 'self'");
  expect(documentResponse.headers()["x-frame-options"]).toBe("DENY");
  await button(c, "Create an account").click();
  await c.getByLabel("Display name").fill("Taylor Demo");
  await c.getByLabel("Email address").fill("taylor@example.test");
  await c.getByLabel("Password", { exact: true }).fill("Demo!Test5678");
  await button(c, "Create account").click();
  await expect(c.getByText("Account created.", { exact: false })).toBeVisible();
  await login(c, "taylor@example.test", "Demo!Test5678");
  await button(c, "Apply for Credit Card").click();
  await c
    .getByLabel("Purpose of application")
    .fill("Demonstrate a synthetic credit card request.");
  await button(c, "Save application").click();
  await c
    .getByLabel("Dummy KYC file", { exact: false })
    .setInputFiles(path.join(apiDir, "Samples", "sample.pdf"));
  await button(c, "Upload document").click();
  await expect(c.getByText("Pending review", { exact: true })).toBeVisible();
  await c.reload();
  await button(c, "Applications").click();
  await expect(c.getByText("Pending review", { exact: true })).toBeVisible();
  const staff = await credentials(api.dir, "Agent");
  await login(a, staff.email, staff.password);
  await button(a, "Applications").click();
  const downloaded = a.waitForEvent("download");
  await a.getByRole("link", { name: /Download/ }).click();
  const doc = await downloaded;
  if (doc.suggestedFilename() !== "document.pdf")
    throw Error("Unexpected KYC download");
  await a.getByLabel("Review decision").selectOption("Approved");
  await a
    .getByLabel("Reason", { exact: true })
    .fill("Synthetic document reviewed and accepted.");
  await button(a, "Save decision").click();
  await expect(a.getByText("Approved", { exact: true })).toBeVisible();
  await button(c, "Refresh workspace").click();
  await expect(c.getByText("Approved", { exact: true })).toBeVisible();
  await button(c, "Notifications").click();
  await expect(c.getByText(/was approved/)).toBeVisible();
  await button(c, "Support tickets").click();
  await button(c, "New ticket").click();
  await c.getByLabel("Subject").fill("Credit card update");
  await c
    .getByLabel("Message", { exact: true })
    .fill("I am worried about the next step for my credit card.");
  await button(c, "Submit ticket").click();
  await expect(
    c.getByRole("heading", { name: "Credit card update" }),
  ).toBeVisible();
  await button(a, "Refresh workspace").click();
  await button(a, "Support tickets").click();
  await button(a, "Analyze ticket").click();
  await expect(a.getByText("Offline demo · Local rules")).toBeVisible();
  for (const label of ["Summary", "Sentiment", "Recommended next action", "Suggested response"]) {
    const value = a.locator("dt").filter({ hasText: label }).locator("xpath=following-sibling::dd[1]");
    await expect(value).toHaveText(/\S/);
  }
  await expect(a.getByText("Negative", { exact: true })).toBeVisible();
  await button(a, "Use suggested response").click();
  const draft = a.getByLabel("Your reviewed reply");
  if (!(await draft.inputValue())) throw Error("Missing editable suggestion");
  const edited =
    "I reviewed your application. Your message included the literal text <b>status</b>.";
  await draft.fill(edited);
  await button(a, "Send reply").click();
  await expect(a.getByText(edited, { exact: true })).toBeVisible();
  await button(c, "Refresh workspace").click();
  await expect(c.getByText(edited, { exact: true })).toBeVisible();
  await expect(c.locator(".message b")).toHaveCount(0);
  await c.setViewportSize({ width: 390, height: 844 });
  await button(c, "Overview").click();
  await expect(button(c, "Explore products")).toBeVisible();
  if (await c.evaluate(() => document.documentElement.scrollWidth > innerWidth))
    throw Error("Mobile layout overflows");
  await button(c, "Profile").click();
  await c.getByLabel("City").fill("Sample City");
  await button(c, "Save profile").click();
  await expect(c.getByText("Profile saved.")).toBeVisible();
  if (errors.length) throw Error(errors.join("\n"));
  console.log(
    "PASS full ten-step demo in independent Edge sessions, mobile width, profile and browser errors",
  );
} finally {
  await browser?.close();
  if (web) await new Promise((resolve) => web.httpServer.close(resolve));
  await api.stop();
}
