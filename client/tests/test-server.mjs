import { spawn } from "node:child_process";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
export const apiDir = fileURLToPath(new URL("../../api/", import.meta.url));
export async function startServer(port, directory, options = {}) {
  const dir = directory ?? (await mkdtemp(path.join(tmpdir(), "incedo-test-")));
  const base = "http://127.0.0.1:" + port;
  const build = process.env.BANKING_TEST_CONFIGURATION === "Release" ? "Release" : "Debug";
  const proc = spawn(
    "dotnet",
    [path.join(apiDir, "bin", build, "net10.0", "Banking.dll"), "--urls", base],
    {
      cwd: apiDir,
      windowsHide: true,
      env: {
        ...process.env,
        ASPNETCORE_ENVIRONMENT: "Development",
        Banking__DataDir: dir,
        Gemini__Enabled: "false",
        ...options,
      },
      stdio: ["ignore", "pipe", "pipe"],
    },
  );
  let output = "";
  for (const stream of [proc.stdout, proc.stderr])
    stream.on("data", (chunk) => {
      output = (output + chunk).slice(-6000);
    });
  // Allow a cold Windows startup to finish migrations and seed Identity accounts.
  const startupDeadline = Date.now() + 90_000;
  while (Date.now() < startupDeadline) {
    if (proc.exitCode !== null) throw Error(output);
    try {
      if ((await fetch(base + "/api/profile")).status === 401)
        return {
          dir,
          base,
          stop: () =>
            new Promise((resolve) => {
              proc.once("exit", resolve);
              proc.kill();
            }),
        };
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  proc.kill();
  throw Error("Server startup timeout. " + output);
}
export async function credentials(dir, role) {
  const [email, password] = (
    await readFile(path.join(dir, role + "-login.txt"), "utf8")
  )
    .trim()
    .split(/\r?\n/);
  return { email, password };
}
export function session(base) {
  let cookie = "";
  return async (route, body) => {
    const headers = { Cookie: cookie, "X-Banking-Request": "1" };
    if (body && !(body instanceof FormData))
      headers["Content-Type"] = "application/json";
    const res = await fetch(base + "/api/" + route, {
      method: body ? "POST" : "GET",
      headers,
      body:
        body instanceof FormData
          ? body
          : body
            ? JSON.stringify(body)
            : undefined,
    });
    const setCookie = res.headers
      .getSetCookie()
      .find((v) => v.startsWith("incedo.session="));
    if (setCookie) cookie = setCookie.split(";")[0];
    return res;
  };
}
