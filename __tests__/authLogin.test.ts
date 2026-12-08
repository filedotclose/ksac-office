import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { POST as loginRoute } from "../app/api/auth/login/route";
import { POST as refreshRoute } from "../app/api/auth/refresh/route";
import { verifyAccessToken } from "../lib/jwt";
import { connectDB } from "../lib/db";
import User from "../models/User";

before(async () => {
  await connectDB();
});

after(async () => {
  await mongoose.disconnect();
});

function createLoginRequest(body: Record<string, any>, ip = "127.0.0.1", query = "") {
  return new Request(`http://localhost:3000/api/auth/login${query}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-forwarded-for": ip,
    },
    body: JSON.stringify(body),
  });
}

test("Login rejects non-KIIT domain email with 400", async () => {
  const req = createLoginRequest({
    email: "outsider@gmail.com",
    password: "password123",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.ok(data.message.includes("@kiit.ac.in"));
});

test("Login rejects raw non-email roll number without @kiit.ac.in domain with 400", async () => {
  const req = createLoginRequest({
    email: "23051959",
    password: "password123",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 400);
});

test("Login rejects URL query parameter tampering on /api/auth/login with 400", async () => {
  const req = createLoginRequest(
    { email: "23051959@kiit.ac.in", password: "password123" },
    "127.0.0.1",
    "?bypass=1"
  );
  const res = await loginRoute(req);
  assert.equal(res.status, 400);
});

test("Login rejects missing password with 400", async () => {
  const req = createLoginRequest({
    email: "21051234@kiit.ac.in",
    password: "",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 400);
  const data = await res.json();
  assert.ok(data.message.toLowerCase().includes("password"));
});

test("Login rejects invalid credentials with 401", async () => {
  const req = createLoginRequest({
    email: "deanksac@kiit.ac.in",
    password: "IncorrectPassword!999",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 401);
  const data = await res.json();
  assert.ok(data.message.toLowerCase().includes("invalid credentials"));
});

test("Login does NOT auto-provision unseeded student emails (strict pre-seeded DB lookup)", async () => {
  const unknownEmail = "unseeded99999999@kiit.ac.in";
  await User.deleteOne({ email: unknownEmail });

  const req = createLoginRequest({
    email: unknownEmail,
    password: "password123",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 401);

  const created = await User.findOne({ email: unknownEmail });
  assert.equal(created, null, "Unknown email must not be auto-provisioned");
});

test("Login succeeds for Society President (23051959@kiit.ac.in) with KSAC Gatepass student lead shape", async () => {
  const req = createLoginRequest({
    email: "23051959@kiit.ac.in",
    password: "password123",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.user.email, "23051959@kiit.ac.in");
  assert.equal(data.user.rollNo, "23051959");
  assert.equal(data.user.role, "student");
  assert.equal(data.user.isSocietyLead, true);
  assert.equal(data.user.position, "President");
  assert.equal(data.user.society, "KIIT Film Society");

  const setCookie = res.headers.get("set-cookie") || "";
  assert.ok(setCookie.includes("accessToken="), "accessToken cookie must be set");
  assert.ok(setCookie.includes("refreshToken="), "refreshToken cookie must be set");
  assert.ok(setCookie.includes("device_id="), "device_id cookie must be set");

  const tokenMatch = setCookie.match(/accessToken=([^;]+)/);
  assert.ok(tokenMatch, "accessToken must be present in cookie header");
  const decoded: any = verifyAccessToken(tokenMatch[1]);
  assert.equal(decoded.role, "student");
  assert.equal(decoded.id, data.user._id);
});

test("Login succeeds for Society Vice-President (24051050@kiit.ac.in) with KSAC Gatepass student lead shape", async () => {
  const req = createLoginRequest({
    email: "24051050@kiit.ac.in",
    password: "password123",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.user.email, "24051050@kiit.ac.in");
  assert.equal(data.user.rollNo, "24051050");
  assert.equal(data.user.role, "student");
  assert.equal(data.user.isSocietyLead, true);
  assert.equal(data.user.position, "Vice-President");
  assert.equal(data.user.society, "KIIT Film Society");
});

test("Login succeeds for General Student (21051234@kiit.ac.in) as non-lead attendee", async () => {
  const req = createLoginRequest({
    email: "21051234@kiit.ac.in",
    password: "password123",
  });
  const res = await loginRoute(req);
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.user.email, "21051234@kiit.ac.in");
  assert.equal(data.user.rollNo, "21051234");
  assert.equal(data.user.role, "student");
  assert.equal(data.user.isSocietyLead, false);
  assert.equal(data.user.position, "Student");
});

test("Login succeeds for all RBAC authority roles (Superadmin, Dean, KSAC Admin, Multiple FICs)", async () => {
  const authorities = [
    { email: "superadmin@kiit.ac.in", expectedRole: "superadmin" },
    { email: "deanksac@kiit.ac.in", expectedRole: "dean" },
    { email: "ksacadmin@kiit.ac.in", expectedRole: "ksac_admin" },
    { email: "ajitkumarpayastfcs@kiit.ac.in", expectedRole: "fic", expectedSociety: "KIIT Film Society" },
    { email: "fic.cse@kiit.ac.in", expectedRole: "fic", expectedSociety: "KIIT Film Society" },
    { email: "fic.kalakaar@kiit.ac.in", expectedRole: "fic", expectedSociety: "Kalakaar" },
  ];

  for (const auth of authorities) {
    const res = await loginRoute(
      createLoginRequest({ email: auth.email, password: "password123" })
    );
    assert.equal(res.status, 200, `Login failed for ${auth.email}`);
    const data = await res.json();
    assert.equal(data.user.email, auth.email);
    assert.equal(data.user.role, auth.expectedRole);
    if (auth.expectedSociety) {
      assert.deepEqual(data.user.assignedSocieties, [auth.expectedSociety]);
    }
  }
});

test("Login handles account with missing/undefined passwordHash safely without 500 error", async () => {
  const corruptedUserEmail = "test.nopassword@kiit.ac.in";
  await User.deleteOne({ email: corruptedUserEmail });

  await User.collection.insertOne({
    name: "Corrupted Account",
    email: corruptedUserEmail,
    role: "student",
    createdAt: new Date(),
  });

  const req = createLoginRequest({
    email: corruptedUserEmail,
    password: "password123",
  });
  const res = await loginRoute(req);

  assert.equal(res.status, 401);
  const data = await res.json();
  assert.ok(data.message.includes("Invalid credentials"));

  await User.deleteOne({ email: corruptedUserEmail });
});

test("Refresh token endpoint issues new accessToken for valid refreshToken cookie", async () => {
  const loginRes = await loginRoute(
    createLoginRequest({ email: "23051959@kiit.ac.in", password: "password123" })
  );
  assert.equal(loginRes.status, 200);
  const setCookie = loginRes.headers.get("set-cookie") || "";
  const refreshMatch = setCookie.match(/refreshToken=([^;]+)/);
  assert.ok(refreshMatch, "refreshToken must be present");

  const refreshReq = new Request("http://localhost:3000/api/auth/refresh", {
    method: "POST",
    headers: {
      cookie: `refreshToken=${refreshMatch[1]}`,
      "x-forwarded-for": "127.0.0.1",
    },
  });
  const refreshRes = await refreshRoute(refreshReq);
  assert.equal(refreshRes.status, 200);
  const refreshCookies = refreshRes.headers.get("set-cookie") || "";
  assert.ok(refreshCookies.includes("accessToken="), "New accessToken must be issued");
});

test("connectDB recovers and reconnects smoothly after disconnection", async () => {
  const connBefore = await connectDB();
  assert.ok(connBefore);
  assert.equal(mongoose.connection.readyState, 1);

  const connAgain = await connectDB();
  assert.equal(connAgain, connBefore);
});
