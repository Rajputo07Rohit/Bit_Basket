/**
 * The Fast2SMS sender against a local stand-in for their API (no real SMS is sent).
 */
import assert from "node:assert/strict";
import http from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import { createFast2SmsSender } from "../src/sms";

let server: http.Server;
let url = "";
const calls: { key?: string; body: { route: string; variables_values: string; numbers: string } }[] = [];

before(async () => {
  server = http.createServer((req, res) => {
    let raw = "";
    req.on("data", d => { raw += d; });
    req.on("end", () => {
      calls.push({ key: req.headers.authorization, body: JSON.parse(raw) });
      const ok = req.headers.authorization === "good-key";
      res.writeHead(ok ? 200 : 401, { "Content-Type": "application/json" });
      res.end(JSON.stringify(ok ? { return: true, request_id: "r1", message: ["SMS sent successfully."] } : { return: false, message: "Invalid Authentication" }));
    });
  });
  await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/dev/bulkV2`;
});
after(() => { server.close(); });

describe("Fast2SMS", () => {
  test("sends the code on the OTP route with the API key", async () => {
    await createFast2SmsSender({ apiKey: "good-key", url }).sendOtp("9876543210", "123456");
    assert.deepEqual(calls.at(-1), { key: "good-key", body: { route: "otp", variables_values: "123456", numbers: "9876543210" } });
  });

  test("a rejected key throws with Fast2SMS's reason", async () => {
    await assert.rejects(createFast2SmsSender({ apiKey: "bad-key", url }).sendOtp("9876543210", "123456"), /Invalid Authentication/);
  });
});
