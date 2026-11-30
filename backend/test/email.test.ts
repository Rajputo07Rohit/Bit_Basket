/**
 * Login codes by email: a local SMTP server stands in for Gmail/Brevo, so a real email is
 * sent over SMTP and the code is read back out of it.
 */
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, describe, test } from "node:test";
import request from "supertest";
import { SMTPServer } from "smtp-server";
import type { Express } from "express";
import type { MongoClient } from "mongodb";
import { createApp } from "../src/app";
import { collections, connect } from "../src/db";
import { env } from "../src/env";
import { createBrevoApiMailer, createOtpMailer, parseFrom } from "../src/mailer";
import http from "node:http";
import { seed } from "../src/seed";

const inbox: { to: string; raw: string }[] = [];
let smtp: SMTPServer;
let port = 0;
let app: Express;
let brevoApp: Express;
let brevoBadKeyApp: Express;
let brevo: http.Server;
const brevoCalls: { path: string; key: string; body: { sender: { name?: string; email: string }; to: { email: string }[]; subject: string; textContent: string } }[] = [];
let brokenApp: Express;
let client: MongoClient;
let c: ReturnType<typeof collections>;
const mailers: ReturnType<typeof createOtpMailer>[] = [];

before(async () => {
  smtp = new SMTPServer({
    authOptional: true, disabledCommands: ["STARTTLS"], logger: false,
    onAuth: (auth, _s, cb) => cb(auth.username === "mailer" && auth.password === "secret" ? null : new Error("bad login"), { user: "mailer" }),
    onData: (stream, session, cb) => {
      let raw = "";
      stream.on("data", (d: Buffer) => { raw += d.toString("utf8"); });
      stream.on("end", () => { inbox.push({ to: session.envelope.rcptTo[0].address, raw }); cb(); });
    },
  });
  await new Promise<void>(r => smtp.listen(0, "127.0.0.1", () => r()));
  port = (smtp.server.address() as AddressInfo).port;

  // A stand-in for api.brevo.com: accepts the key "good-key", rejects anything else like Brevo does.
  brevo = http.createServer((req, res) => {
    let raw = ""; req.on("data", d => raw += d); req.on("end", () => {
      const key = String(req.headers["api-key"] ?? "");
      if (key !== "good-key") { res.writeHead(401, { "content-type": "application/json" }); return res.end(JSON.stringify({ code: "unauthorized", message: "Key not found" })); }
      if (req.url === "/v3/smtp/email") brevoCalls.push({ path: req.url, key, body: JSON.parse(raw) });
      res.writeHead(201, { "content-type": "application/json" }); res.end(JSON.stringify({ messageId: "<x@brevo>" }));
    });
  });
  await new Promise<void>(r => brevo.listen(0, "127.0.0.1", () => r()));
  const brevoUrl = `http://127.0.0.1:${(brevo.address() as AddressInfo).port}`;

  const conn = await connect(env.mongoUri, env.testDbName);
  client = conn.client;
  await seed(conn.db);
  c = collections(conn.db);
  const good = createOtpMailer({ host: "127.0.0.1", port, secure: false, user: "mailer", pass: "secret", from: "BIT Basket <codes@bitbasket.test>" });
  const bad = createOtpMailer({ host: "127.0.0.1", port: 1, secure: false, from: "x@y.z" }); // nothing listens on port 1
  mailers.push(good, bad);
  // No otpDevCode: every code is random, like production.
  app = createApp(c, { jwtSecret: "t", sendOtp: good.sendOtp });
  const api = createBrevoApiMailer({ apiKey: "good-key", from: "BIT-Basket <codes@bitbasket.test>", baseUrl: brevoUrl });
  const badKey = createBrevoApiMailer({ apiKey: "wrong", from: "x@y.z", baseUrl: brevoUrl });
  brevoApp = createApp(c, { jwtSecret: "t", sendOtp: api.sendOtp });
  brevoBadKeyApp = createApp(c, { jwtSecret: "t", sendOtp: badKey.sendOtp });
  brokenApp = createApp(c, { jwtSecret: "t", sendOtp: bad.sendOtp });
});
after(async () => {
  mailers.forEach(m => m.close());
  await new Promise<void>(r => smtp.close(() => r()));
  await new Promise<void>(r => brevo.close(() => r()));
  await client?.close();
});

const codeIn = (raw: string) => raw.match(/login code is (\d{6})/)?.[1];

describe("login codes by email", () => {
  test("a student gets a random code by email and can log in with it", async () => {
    await request(app).post("/api/auth/student/send-otp").send({ email: "24ece0077@bitmesra.ac.in" }).expect(204);
    const mail = inbox.at(-1)!;
    assert.equal(mail.to, "24ece0077@bitmesra.ac.in");
    assert.match(mail.raw, /Subject: \d{6} is your BIT Basket login code/);
    assert.match(mail.raw, /From: BIT Basket <codes@bitbasket\.test>/);
    const code = codeIn(mail.raw);
    assert.ok(code, "the email contains the code");
    const r = await request(app).post("/api/auth/student/verify").send({ email: "24ece0077@bitmesra.ac.in", otp: code }).expect(200);
    assert.ok(r.body.token);
  });

  test("staff codes are emailed too, and differ each time", async () => {
    await request(app).post("/api/auth/staff/send-otp").send({ email: "admin@bitbasket.in" }).expect(204);
    const first = codeIn(inbox.at(-1)!.raw);
    await c.otps.deleteOne({ _id: "staff:admin@bitbasket.in" }); // skip the 30-second resend limit
    await request(app).post("/api/auth/staff/send-otp").send({ email: "admin@bitbasket.in" }).expect(204);
    const second = codeIn(inbox.at(-1)!.raw);
    assert.equal(inbox.at(-1)!.to, "admin@bitbasket.in");
    await request(app).post("/api/auth/staff/verify").send({ email: "admin@bitbasket.in", otp: first }).expect(first === second ? 200 : 401);
    await request(app).post("/api/auth/staff/verify").send({ email: "admin@bitbasket.in", otp: second }).expect(first === second ? 401 : 200);
  });

  test("if the email can't be sent, the user is told and can retry straight away", async () => {
    const r = await request(brokenApp).post("/api/auth/student/send-otp").send({ email: "24ece0088@bitmesra.ac.in" }).expect(502);
    assert.match(r.body.error, /Couldn't send the email/);
    // No 30-second wait, because no code was stored.
    await request(app).post("/api/auth/student/send-otp").send({ email: "24ece0088@bitmesra.ac.in" }).expect(204);
  });
});

describe("login codes via Brevo's HTTPS API (for hosts that block SMTP)", () => {
  test("sends the code with the API key, sender and recipient; the code logs in", async () => {
    await c.otps.deleteMany({});
    await request(brevoApp).post("/api/auth/student/send-otp").send({ email: "api.user@example.com" }).expect(204);
    const call = brevoCalls.at(-1)!;
    assert.equal(call.key, "good-key");
    assert.deepEqual(call.body.sender, { name: "BIT-Basket", email: "codes@bitbasket.test" });
    assert.deepEqual(call.body.to, [{ email: "api.user@example.com" }]);
    const code = call.body.subject.match(/^(\d{6}) is your BIT Basket login code$/)?.[1];
    assert.ok(code && call.body.textContent.includes(code));
    await request(brevoApp).post("/api/auth/student/verify").send({ email: "api.user@example.com", otp: code }).expect(200);
  });

  test("a rejected API key tells the user to retry and stores no code", async () => {
    const r = await request(brevoBadKeyApp).post("/api/auth/student/send-otp").send({ email: "api.user2@example.com" }).expect(502);
    assert.match(r.body.error, /Couldn't send the email/);
    assert.equal(await c.otps.countDocuments({ _id: "student:api.user2@example.com" }), 0);
  });

  test("MAIL_FROM formats are understood", () => {
    assert.deepEqual(parseFrom('"BIT-Basket <a@b.in>"'), { name: "BIT-Basket", email: "a@b.in" });
    assert.deepEqual(parseFrom("BIT Basket <a@b.in>"), { name: "BIT Basket", email: "a@b.in" });
    assert.deepEqual(parseFrom("a@b.in"), { name: undefined, email: "a@b.in" });
  });
});
