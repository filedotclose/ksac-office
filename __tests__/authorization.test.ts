import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isAuthorizedForEventProposal,
  isSocietyLeadUser,
  isSuperAdminRole,
  isDeanOrSuperAdmin,
  isKsacAdminRole,
  isFicRole,
  isDocumentApprovedForPrint,
  canUserDownloadProposal,
  getUserDesignation,
  getUserAuthorizedSocieties,
  isUserAuthorizedForSociety,
  getUserRoleInSociety,
  standardizeSignatoryPosition,
} from "../lib/eventProposalPresets";

test("isAuthorizedForEventProposal allows Superadmin, Dean, KSAC Admin, FIC, Presidents, and Vice-Presidents", () => {
  // Superadmin
  assert.equal(isAuthorizedForEventProposal({ role: "superadmin" }), true);

  // Dean KSAC
  assert.equal(isAuthorizedForEventProposal({ role: "dean" }), true);

  // KSAC Admin
  assert.equal(isAuthorizedForEventProposal({ role: "ksac_admin" }), true);

  // FIC (Faculty In-Charge)
  assert.equal(isAuthorizedForEventProposal({ role: "fic" }), true);

  // Legacy Admin & KSAC aliases
  assert.equal(isAuthorizedForEventProposal({ role: "admin" }), true);
  assert.equal(isAuthorizedForEventProposal({ role: "ksac" }), true);

  // President (explicit role or student with President position or isSocietyLead)
  assert.equal(isAuthorizedForEventProposal({ role: "student", position: "President" }), true);
  assert.equal(isAuthorizedForEventProposal({ role: "president" }), true);
  assert.equal(isAuthorizedForEventProposal({ role: "student", isSocietyLead: true }), true);

  // Vice President (explicit role or student with Vice-President position)
  assert.equal(isAuthorizedForEventProposal({ role: "student", position: "Vice-President" }), true);
  assert.equal(isAuthorizedForEventProposal({ role: "student", position: "vice president" }), true);
  assert.equal(isAuthorizedForEventProposal({ role: "vice_president" }), true);

  // Multi-society position with President/VP
  assert.equal(
    isAuthorizedForEventProposal({
      role: "student",
      societyPositions: [{ society: "Robotics", position: "President" }],
    }),
    true
  );
  assert.equal(
    isAuthorizedForEventProposal({
      role: "student",
      societyPositions: [{ society: "KIIT Film Society", position: "Vice-President" }],
    }),
    true
  );

  // General student / member without lead position (Attendee privileges only)
  assert.equal(
    isAuthorizedForEventProposal({
      role: "student",
      isSocietyLead: false,
      position: "Student",
      society: "General Student Body",
    }),
    false
  );
  assert.equal(isAuthorizedForEventProposal({ role: "student", position: "Member" }), false);
  assert.equal(isAuthorizedForEventProposal({ role: "student" }), false);
  assert.equal(isAuthorizedForEventProposal(null), false);
  assert.equal(isAuthorizedForEventProposal(undefined), false);
});

test("isSocietyLeadUser accurately identifies Presidents and Vice-Presidents vs normal students", () => {
  // President & Vice-President leads
  assert.equal(isSocietyLeadUser({ role: "president" }), true);
  assert.equal(isSocietyLeadUser({ role: "vice_president" }), true);
  assert.equal(isSocietyLeadUser({ role: "student", position: "President" }), true);
  assert.equal(isSocietyLeadUser({ role: "student", position: "Vice-President" }), true);
  assert.equal(isSocietyLeadUser({ role: "student", isSocietyLead: true }), true);
  assert.equal(
    isSocietyLeadUser({
      role: "student",
      societyPositions: [{ society: "Kalakaar", position: "Vice-President" }],
    }),
    true
  );

  // Normal students
  assert.equal(
    isSocietyLeadUser({
      role: "student",
      isSocietyLead: false,
      position: "Student",
    }),
    false
  );
  assert.equal(isSocietyLeadUser({ role: "student" }), false);
  assert.equal(isSocietyLeadUser(null), false);
});

test("getUserDesignation returns correct labels for all 6 RBAC roles and positions", () => {
  assert.equal(getUserDesignation({ role: "superadmin" }), "Superadmin");
  assert.equal(getUserDesignation({ role: "dean" }), "Dean KSAC");
  assert.equal(getUserDesignation({ role: "ksac_admin" }), "KSAC Admin");
  assert.equal(getUserDesignation({ role: "admin" }), "KSAC Admin");
  assert.equal(getUserDesignation({ role: "fic" }), "Faculty In-Charge");
  assert.equal(getUserDesignation({ role: "president" }), "Society President");
  assert.equal(getUserDesignation({ role: "vice_president" }), "Vice-President");
  assert.equal(getUserDesignation({ role: "student", position: "President" }), "Society President");
  assert.equal(getUserDesignation({ role: "student", position: "Vice-President" }), "Vice-President");
  assert.equal(getUserDesignation({ role: "student", isSocietyLead: true, position: "Lead" }), "Lead");
  assert.equal(getUserDesignation({ role: "student", position: "Student" }), "Student (Attendee)");
  assert.equal(getUserDesignation({ role: "student" }), "Student (Attendee)");
  assert.equal(getUserDesignation(null), "Guest");
});

test("getUserAuthorizedSocieties correctly resolves society scopes", () => {
  // Superadmin, Dean KSAC, and KSAC Admin have global wildcard scope
  assert.deepEqual(getUserAuthorizedSocieties({ role: "superadmin" }), ["*"]);
  assert.deepEqual(getUserAuthorizedSocieties({ role: "dean" }), ["*"]);
  assert.deepEqual(getUserAuthorizedSocieties({ role: "ksac_admin" }), ["*"]);
  assert.deepEqual(getUserAuthorizedSocieties({ role: "admin" }), ["*"]);

  // FIC strictly capped at 1 assigned society (max 1 society per FIC)
  assert.deepEqual(
    getUserAuthorizedSocieties({
      role: "fic",
      assignedSocieties: ["KIIT Film Society"],
    }),
    ["KIIT Film Society"]
  );
  assert.deepEqual(
    getUserAuthorizedSocieties({
      role: "fic",
      assignedSocieties: ["KIIT Film Society", "Kalakaar"],
    }),
    ["KIIT Film Society"]
  );

  // Single society President
  assert.deepEqual(
    getUserAuthorizedSocieties({
      role: "president",
      society: "KIIT Film Society",
      isSocietyLead: true,
    }),
    ["KIIT Film Society"]
  );

  // Multi-society Vice-President & President
  assert.deepEqual(
    getUserAuthorizedSocieties({
      role: "student",
      isSocietyLead: true,
      society: "KIIT Film Society",
      societyPositions: [
        { society: "KIIT Film Society", position: "Vice-President" },
        { society: "KORUS", position: "President" },
      ],
    }),
    ["KIIT Film Society", "KORUS"]
  );

  // Normal Student / Attendee has no authorized societies
  assert.deepEqual(
    getUserAuthorizedSocieties({
      role: "student",
      isSocietyLead: false,
      society: "General Student Body",
      position: "Student",
    }),
    []
  );
  assert.deepEqual(getUserAuthorizedSocieties(null), []);
});

test("isUserAuthorizedForSociety enforces strict society boundaries", () => {
  const filmVP = {
    role: "vice_president",
    society: "KIIT Film Society",
    isSocietyLead: true,
    position: "Vice-President",
  };

  // Film VP authorized for Film Society
  assert.equal(isUserAuthorizedForSociety(filmVP, "KIIT Film Society"), true);
  assert.equal(isUserAuthorizedForSociety(filmVP, "kiit film society"), true);

  // Film VP NOT authorized for Kalakaar or KORUS
  assert.equal(isUserAuthorizedForSociety(filmVP, "Kalakaar"), false);
  assert.equal(isUserAuthorizedForSociety(filmVP, "KORUS"), false);

  // Superadmin, Dean & KSAC Admin have global authority
  assert.equal(isUserAuthorizedForSociety({ role: "superadmin" }, "Kalakaar"), true);
  assert.equal(isUserAuthorizedForSociety({ role: "dean" }, "Kalakaar"), true);
  assert.equal(isUserAuthorizedForSociety({ role: "ksac_admin" }, "Any New Society"), true);

  // FIC authorized strictly for their single assigned society (max 1)
  const fic = {
    role: "fic",
    assignedSocieties: ["Codex", "KIIT Film Society"],
  };
  assert.equal(isUserAuthorizedForSociety(fic, "Codex"), true);
  assert.equal(isUserAuthorizedForSociety(fic, "KIIT Film Society"), false);
  assert.equal(isUserAuthorizedForSociety(fic, "Kalakaar"), false);

  // Normal Student not authorized for any society
  const normalStudent = {
    role: "student",
    isSocietyLead: false,
    position: "Student",
    society: "General Student Body",
  };
  assert.equal(isUserAuthorizedForSociety(normalStudent, "KIIT Film Society"), false);
  assert.equal(isUserAuthorizedForSociety(normalStudent, "General Student Body"), false);
});

test("getUserRoleInSociety resolves exact title in multi-society roles", () => {
  const multiLead = {
    role: "student",
    isSocietyLead: true,
    society: "KIIT Film Society",
    position: "Vice-President",
    societyPositions: [
      { society: "KIIT Film Society", position: "Vice-President" },
      { society: "Kalakaar", position: "President" },
    ],
  };

  assert.equal(getUserRoleInSociety(multiLead, "KIIT Film Society"), "Vice-President");
  assert.equal(getUserRoleInSociety(multiLead, "Kalakaar"), "President");
  assert.equal(getUserRoleInSociety({ role: "dean" }, "KIIT Film Society"), "Dean KSAC");
  assert.equal(getUserRoleInSociety({ role: "fic" }, "KIIT Film Society"), "Faculty In-Charge");
  assert.equal(getUserRoleInSociety({ role: "student", position: "Student" }), "Student");
});

test("standardizeSignatoryPosition formats designations uniformly", () => {
  assert.equal(standardizeSignatoryPosition("vice-president"), "Vice-President");
  assert.equal(standardizeSignatoryPosition("vice president"), "Vice-President");
  assert.equal(standardizeSignatoryPosition("VP"), "Vice-President");
  assert.equal(standardizeSignatoryPosition("president"), "President");
  assert.equal(standardizeSignatoryPosition("fic"), "Faculty In-Charge");
  assert.equal(standardizeSignatoryPosition("dean"), "Dean KSAC");
  assert.equal(standardizeSignatoryPosition("ksac_admin"), "KSAC Admin");
  assert.equal(standardizeSignatoryPosition("superadmin"), "Superadmin");
  assert.equal(standardizeSignatoryPosition("attendee"), "Student");
});

test("RBAC role helpers and document download/print gates behave accurately", () => {
  assert.equal(isSuperAdminRole({ role: "superadmin" }), true);
  assert.equal(isSuperAdminRole({ role: "dean" }), false);

  assert.equal(isDeanOrSuperAdmin({ role: "dean" }), true);
  assert.equal(isDeanOrSuperAdmin({ role: "superadmin" }), true);
  assert.equal(isDeanOrSuperAdmin({ role: "ksac_admin" }), false);

  assert.equal(isKsacAdminRole({ role: "ksac_admin" }), true);
  assert.equal(isKsacAdminRole({ role: "dean" }), false);

  assert.equal(isFicRole({ role: "fic" }), true);
  assert.equal(isFicRole({ role: "dean" }), false);

  // Print/Download gate: FIC and Student Leads can print/download ONLY after approval
  assert.equal(isDocumentApprovedForPrint("PENDING_FIC"), false);
  assert.equal(isDocumentApprovedForPrint("PENDING_DEAN"), false);
  assert.equal(isDocumentApprovedForPrint("REVISION_REQUESTED_FIC"), false);
  assert.equal(isDocumentApprovedForPrint("APPROVED"), true);
  assert.equal(isDocumentApprovedForPrint("SIGNED_SOFTCOPY_SUBMITTED"), true);
  assert.equal(isDocumentApprovedForPrint("COMPLETED"), true);

  assert.equal(canUserDownloadProposal({ role: "fic" }, "PENDING_FIC"), false);
  assert.equal(canUserDownloadProposal({ role: "fic" }, "PENDING_DEAN"), false);
  assert.equal(canUserDownloadProposal({ role: "fic" }, "APPROVED"), true);
  assert.equal(canUserDownloadProposal({ role: "dean" }, "PENDING_FIC"), true);
  assert.equal(canUserDownloadProposal({ role: "superadmin" }, "DRAFT"), true);
});

