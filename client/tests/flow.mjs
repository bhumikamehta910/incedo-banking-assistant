import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { crc32 } from "node:zlib";
import { startServer, credentials, session, apiDir } from "./test-server.mjs";
const stage = Number(process.argv[2] || 4);
let server = await startServer(5091);
try {
  const customer = session(server.base),
    agent = session(server.base),
    stranger = session(server.base);
  const account = {
    email: "case@example.test",
    name: "Case Example",
    password: "Example!6789",
  };
  const status = async (promise, expected) => {
    const response = await promise;
    assert.equal(response.status, expected, await response.text());
  };
  const json = async (promise) => {
    const response = await promise;
    const body = await response.text();
    assert.equal(response.status, 200, body);
    return JSON.parse(body);
  };
  await status(customer("profile"), 401);
  await status(fetch(server.base + "/api/login", { method: "POST" }), 403);
  await status(customer("register", { ...account, password: "weak" }), 400);
  await status(customer("register", { ...account, role: "Agent" }), 204);
  await status(customer("login", { ...account, password: "wrong" }), 401);
  await status(customer("login", account), 204);
  assert.equal((await json(customer("profile"))).role, "Customer");
  await status(
    customer("profile", { displayName: "Updated Example", city: "Demo City" }),
    204,
  );
  const agentLogin = await credentials(server.dir, "Agent");
  await status(agent("login", agentLogin), 204);
  assert.equal((await json(agent("profile"))).role, "Agent");
  await status(
    stranger("login", await credentials(server.dir, "Customer")),
    204,
  );
  console.log(
    "PASS Identity, registration validation, roles, profile update and CSRF",
  );
  let lastId;
  if (stage >= 2) {
    const products = await json(customer("products"));
    assert.equal(products.length, 3);
    const productId = products.find((p) => p.name === "Credit Card").id;
    await status(customer("applications", { productId, purpose: "x" }), 400);
    for (const [format, decision] of [
      ["pdf", "Approved"],
      ["jpg", "Rejected"],
      ["png", "Approved"],
    ]) {
      const { id } = await json(
        customer("applications", {
          productId,
          purpose: "Practice application for assessment",
        }),
      );
      lastId = id;
      const sample = await readFile(
        path.join(apiDir, "Samples", "sample." + format),
      );
      const mime = {pdf:"application/pdf", jpg:"image/jpeg", png:"image/png"}[format];
      const maxBytes = 5 * 1024 * 1024;
      let file = sample;
      if (format === "pdf") {
        // Whitespace after the xref table preserves all object offsets.
        const start = sample.lastIndexOf("startxref");
        file = Buffer.concat([sample.subarray(0, start), Buffer.alloc(maxBytes - sample.length, 32), sample.subarray(start)]);
      } else if (format === "jpg") {
        // Insert a legal JPEG comment segment after SOI.
        file = Buffer.concat([sample.subarray(0, 2), Buffer.from([255, 254, 0, 6]), Buffer.from("DEMO"), sample.subarray(2)]);
      } else {
        // Insert a PNG text chunk before IEND, preserving the synthetic image.
        const chunkData = Buffer.from("tEXtTitle\0Synthetic test");
        const size = Buffer.alloc(4);
        size.writeUInt32BE(chunkData.length - 4);
        const checksum = Buffer.alloc(4);
        checksum.writeUInt32BE(crc32(chunkData));
        file = Buffer.concat([sample.subarray(0, -12), size, chunkData, checksum, sample.subarray(-12)]);
      }
      const filename = format === "jpg" ? "my-synthetic-scan.JPEG" : "my-synthetic-scan." + format;
      const upload = (bytes, name, type = mime) => {
        const f = new FormData();
        f.append("file", new Blob([bytes], {type}), name);
        return f;
      };
      const route = "applications/" + id;
      await status(
        stranger(route + "/kyc", upload(sample, "sample." + format)),
        404,
      );
      await status(
        customer(route + "/kyc", upload("unapproved content", "sample.pdf")),
        400,
      );
      await status(customer(route + "/kyc", upload(sample, "unsafe.exe")), 400);
      await status(
        customer(route + "/kyc", upload(new Uint8Array(maxBytes + 1), filename)),
        400,
      );
      await status(customer(route + "/kyc", upload(sample, filename, "text/plain")), 400);
      await status(customer(route + "/kyc", upload(sample.subarray(0, 20), filename)), 400);
      await status(customer(route + "/kyc", upload(Buffer.concat([sample, Buffer.from("unexpected trailer")]), filename)), 400);
      if (format === "pdf") {
        // This is still a valid PDF. Only its byte count exceeds the limit.
        const oversizedPdf = Buffer.concat([file, Buffer.from("\n")]);
        await status(customer(route + "/kyc", upload(oversizedPdf, filename)), 400);
        const interactive = Buffer.from(sample.toString("latin1").replace("/PageMode /UseNone", "/AA << /S /JS >>  "), "latin1");
        await status(customer(route + "/kyc", upload(interactive, filename)), 400);
      }
      assert.equal(
        (await json(customer("applications"))).find((x) => x.id === id).status,
        "Awaiting KYC",
      );
      await status(
        customer(route + "/kyc", upload(file, filename)),
        204,
      );
      await status(
        customer(route + "/kyc", upload(sample, "sample." + format)),
        409,
      );
      await status(stranger(route + "/document"), 404);
      await status(session(server.base)(route + "/document"), 401);
      const ownerDownload = await customer(route + "/document");
      assert.equal(ownerDownload.headers.get("content-type"), mime);
      assert.deepEqual(Buffer.from(await ownerDownload.arrayBuffer()), file);
      assert.deepEqual(
        Buffer.from(await (await agent(route + "/document")).arrayBuffer()),
        file,
      );
      assert.equal(
        (await json(customer("applications"))).find((x) => x.id === id).status,
        "Pending review",
      );
      if (stage >= 3) {
        const reason = "Sample documents reviewed by staff.";
        await status(
          customer(route + "/decision", { status: decision, reason }),
          403,
        );
        await status(
          agent(route + "/decision", { status: decision, reason: " " }),
          400,
        );
        await status(
          agent(route + "/decision", { status: decision, reason }),
          204,
        );
        await status(
          agent(route + "/decision", { status: decision, reason }),
          409,
        );
        assert.equal(
          (await json(customer("applications"))).find((x) => x.id === id)
            .status,
          decision,
        );
        assert.ok(
          (await json(customer("notifications"))).some((n) =>
            n.text.includes(reason),
          ),
        );
      }
    }
    assert.equal((await json(stranger("applications"))).length, 0);
    console.log(
      "PASS three dummy formats, file limits, retry, ownership and status",
    );
    if (stage >= 3) {
      assert.equal((await json(stranger("notifications"))).length, 0);
      console.log(
        "PASS both decisions, required reason, duplicate review guard and notifications",
      );
    }
  }
  if (stage >= 4) {
    const { id } = await json(
      customer("tickets", {
        subject: "Credit card status",
        text: "I am frustrated about the delay with my application.",
      }),
    );
    const route = "tickets/" + id;
    await status(customer(route + "/analysis", {}), 403);
    await status(stranger(route + "/reply", { text: "Unexpected" }), 403);
    assert.equal((await json(stranger("tickets"))).length, 0);
    const a = await json(agent(route + "/analysis", {}));
    assert.equal(a.source, "Local rules");
    assert.equal(a.sentiment, "Negative");
    assert.ok(a.summary && a.action && a.reply);
    assert.deepEqual(await json(agent(route + "/analysis", {})), a);
    assert.equal((await json(customer("tickets")))[0].messages.length, 1);
    const reply = a.reply + " Reviewed by Sam.";
    await status(agent(route + "/reply", { text: reply }), 204);
    assert.equal(
      (await json(customer("tickets")))[0].messages.at(-1).text,
      reply,
    );
    console.log(
      "PASS ticket isolation, deterministic assistance, human-edited reply delivery",
    );
  }
  await status(customer("logout", {}), 204);
  await status(customer("profile"), 401);
  await server.stop();
  server = await startServer(5091, server.dir);
  await status(customer("login", account), 204);
  assert.equal(
    (await json(customer("profile"))).displayName,
    "Updated Example",
  );
  if (lastId)
    assert.ok(
      (await json(customer("applications"))).some((x) => x.id === lastId),
    );
  console.log("PASS logout and SQLite restart persistence");
} finally {
  await server.stop();
}
