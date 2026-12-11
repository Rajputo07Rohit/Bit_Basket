/**
 * The 2Factor client against a local stand-in for their API (no real SMS is sent).
 */
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { createTwoFactorOtp } from "../src/sms";

let server: http.Server;
let url = "";
let lastPath = "";
const reply: Record<string, [number, string, string]> = {
  "/good/SMS/9876543210/AUTOGEN/OTP1": [200, "Success", "session-1"],
  "/good/SMS/VERIFY/session-1/123456": [200, "Success", "OTP Matched"],
  "/good/SMS/VERIFY/session-1/000000": [400, "Error", "OTP Mismatch"],
  "/good/SMS/VERIFY/session-old/123456": [200, "Success", "OTP Expired"],
};

before(async () => {
  server = http.createServer((req, res) => {
    lastPath = req.url!;
    const [status, Status, Details] = reply[req.url!] ?? [400, "Error", "Invalid API Key"];
    res.writeHead(status, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ Status, Details }));
  });
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
after(() => { server.close(); });

describe("2Factor", () => {
  test("asks for a code with the OTP1 template and returns the session id", async () => {
    assert.equal(await createTwoFactorOtp({ apiKey: "good", url }).send("9876543210"), "session-1");
    assert.equal(lastPath, "/good/SMS/9876543210/AUTOGEN/OTP1");
  });

  test("tells right, wrong and expired codes apart", async () => {
    const sms = createTwoFactorOtp({ apiKey: "good", url });
    assert.equal(await sms.verify("session-1", "123456"), "ok");
    assert.equal(await sms.verify("session-1", "000000"), "wrong");
    assert.equal(await sms.verify("session-old", "123456"), "expired");
  });

  test("a rejected key throws with 2Factor's reason", async () => {
    const sms = createTwoFactorOtp({ apiKey: "bad", url });
    await assert.rejects(sms.send("9876543210"), /Invalid API Key/);
    await assert.rejects(sms.verify("session-1", "123456"), /Invalid API Key/);
  });
});
