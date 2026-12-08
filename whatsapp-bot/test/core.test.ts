import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test } from "node:test";
import { normalizePhone } from "../lib/config.js";
import { formatLocal, parseLocal, toLocalString } from "../lib/time.js";
import { verifyMetaSignature } from "../lib/whatsapp.js";

test("Lagos local time converts to UTC (UTC+1, no daylight saving)", () => {
  assert.equal(parseLocal("2026-12-08 14:30", "Africa/Lagos").toISOString(), "2026-12-08T13:30:00.000Z");
  assert.equal(parseLocal("2026-07-01T00:15", "Africa/Lagos").toISOString(), "2026-06-30T23:15:00.000Z");
});

test("daylight-saving zones still convert correctly", () => {
  assert.equal(parseLocal("2026-07-01 09:00", "Europe/London").toISOString(), "2026-07-01T08:00:00.000Z");
  assert.equal(parseLocal("2026-12-01 09:00", "Europe/London").toISOString(), "2026-12-01T09:00:00.000Z");
});

test("local formatting round-trips", () => {
  const instant = parseLocal("2026-12-08 07:05", "Africa/Lagos");
  assert.equal(toLocalString(instant, "Africa/Lagos"), "2026-12-08 07:05");
  assert.match(formatLocal(instant, "Africa/Lagos"), /Tue,? 8 Dec 2026.*07:05/);
});

test("bad times are rejected", () => {
  assert.throws(() => parseLocal("tomorrow 9am", "Africa/Lagos"));
  assert.throws(() => parseLocal("2026-13-01 09:00", "Africa/Lagos"));
});

test("phone numbers normalise to E.164", () => {
  assert.equal(normalizePhone("whatsapp:+234 803 123 4567"), "+2348031234567");
  assert.equal(normalizePhone("+1 (415) 523-8886"), "+14155238886");
  assert.equal(normalizePhone("0813 679 3904"), "+2348136793904");
  assert.equal(normalizePhone("002348136793904"), "+2348136793904");
  assert.throws(() => normalizePhone("12345"));
});

test("Meta webhook signatures are verified and tampering is caught", () => {
  const body = JSON.stringify({ entry: [{ changes: [{ value: { messages: [{ from: "2348136793904", id: "wamid.1" }] } }] }] });
  const signature = "sha256=" + createHmac("sha256", "app-secret").update(body).digest("hex");
  assert.equal(verifyMetaSignature(body, signature, "app-secret"), true);
  assert.equal(verifyMetaSignature(body.replace("2348", "2349"), signature, "app-secret"), false);
  assert.equal(verifyMetaSignature(body, signature, "wrong-secret"), false);
  assert.equal(verifyMetaSignature(body, null, "app-secret"), false);
});
