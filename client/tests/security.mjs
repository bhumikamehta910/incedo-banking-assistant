import assert from "node:assert/strict";
import { startServer, credentials, session } from "./test-server.mjs";

const server = await startServer(5093);
try {
  const guest = session(server.base);
  const customer = session(server.base);
  const agent = session(server.base);
  const decision = { status: "Approved", reason: "Synthetic review" };
  for (const path of ["profile", "products", "applications", "applications/1/document", "notifications", "tickets", "samples/pdf"]) {
    assert.equal((await guest(path)).status, 401, path);
  }
  for (const path of ["applications/1/decision", "applications/1/kyc", "applications", "tickets", "tickets/1/reply", "tickets/1/analysis"]) {
    assert.equal((await guest(path, {})).status, 401, path);
  }
  const customerLogin = await credentials(server.dir, "Customer");
  const login = await customer("login", customerLogin);
  assert.equal(login.status, 204);
  const setCookie = login.headers.getSetCookie()[0];
  assert.match(setCookie, /httponly/i);
  assert.match(setCookie, /samesite=strict/i);
  const cookie = setCookie.split(";")[0];
  assert.equal((await customer("applications/1/decision", decision)).status, 403);
  for (const route of ["tickets/1/reply", "tickets/1/analysis"]) {
    assert.equal((await customer(route, {})).status, 403);
  }
  const original = await (await customer("profile")).json();
  for (const headers of [
    {},
    { "X-Banking-Request": "wrong" },
    { "X-Banking-Request": "1", Origin: "https://different.example" },
    { "X-Banking-Request": "1", Origin: "null" },
    { "X-Banking-Request": "1", "Sec-Fetch-Site": "cross-site" },
  ]) {
    const response = await fetch(server.base + "/api/profile", {
      method: "POST", headers: { Cookie: cookie, "Content-Type": "application/json", ...headers },
      body: JSON.stringify({ displayName: "Unexpected change", city: "" }),
    });
    assert.equal(response.status, 403);
  }
  const profile = await customer("profile");
  assert.deepEqual(await profile.json(), original);
  assert.equal(profile.headers.get("Cache-Control"), "no-store");
  assert.equal(profile.headers.get("X-Content-Type-Options"), "nosniff");
  assert.match(profile.headers.get("Content-Security-Policy"), /frame-ancestors 'none'/);
  console.log("PASS protected routes, staff role checks, cookie flags, headers and authenticated CSRF rejection");
  for (let i = 0; i < 30; i++) assert.equal((await customer("applications/1/kyc", {})).status, 404);
  assert.equal((await customer("applications/1/kyc", {})).status, 429);
  console.log("PASS per-customer upload limit");

  // All accounts and limits here belong to this temporary API process.
  for (let i = 0; i < 5; i++) {
    assert.equal((await guest("login", { ...customerLogin, password: "Incorrect!123" })).status, 401);
  }
  assert.equal((await guest("login", customerLogin)).status, 401, "Identity lockout");
  assert.equal((await agent("login", await credentials(server.dir, "Agent"))).status, 204);
  for (let i = 0; i < 2; i++) assert.equal((await guest("login", {})).status, 400);
  const limited = await guest("login", {});
  assert.equal(limited.status, 429);
  assert.ok(Number(limited.headers.get("Retry-After")) > 0);
  for (let i = 0; i < 5; i++) assert.equal((await guest("register", {})).status, 400);
  assert.equal((await guest("register", {})).status, 429);
  for (let i = 0; i < 10; i++) assert.equal((await agent("tickets/1/analysis", {})).status, 404);
  assert.equal((await agent("tickets/1/analysis", {})).status, 429);
  console.log("PASS Identity lockout, IP login and registration limits, per-agent analysis limit and Retry-After");
} finally {
  await server.stop();
}

// Inspect the production cookie attributes using only the disposable seeded DB.
const production = await startServer(5093, server.dir, { ASPNETCORE_ENVIRONMENT: "Production" });
try {
  const response = await session(production.base)("login", await credentials(server.dir, "Agent"));
  assert.equal(response.status, 204);
  assert.match(response.headers.getSetCookie()[0], /;\s*secure(?:;|$)/i);
  console.log("PASS production Secure cookie flag");
} finally {
  await production.stop();
}
