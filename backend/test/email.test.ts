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
import { createOtpMailer } from "../src/mailer";
import { seed } from "../src/seed";

const inbox: { to: string; raw: string }[] = [];
let smtp: SMTPServer;
let port = 0;
let app: Express;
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

  const conn = await connect(env.mongoUri, env.testDbName);
  client = conn.client;
  await seed(conn.db);
  c = collections(conn.db);
  const good = createOtpMailer({ host: "127.0.0.1", port, secure: false, user: "mailer", pass: "secret", from: "BIT Basket <codes@bitbasket.test>" });
  const bad = createOtpMailer({ host: "127.0.0.1", port: 1, secure: false, from: "x@y.z" }); // nothing listens on port 1
  mailers.push(good, bad);
  // No otpDevCode: every code is random, like production.
  app = createApp(c, { jwtSecret: "t", sendOtp: good.sendOtp });
  brokenApp = createApp(c, { jwtSecret: "t", sendOtp: bad.sendOtp });
});
after(async () => {
  mailers.forEach(m => m.close());
  await new Promise<void>(r => smtp.close(() => r()));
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
