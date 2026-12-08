import test from "node:test";
import assert from "node:assert/strict";
import {
  KSAC_SOCIETIES,
  getSocietyWing,
  getSocietiesForWing,
} from "../lib/ksacSocieties";
import {
  canDeanAccessSociety,
  getUserDeanWing,
  getUserDesignation,
  createBlankDepartmentDirectoryEntries,
  syncDirectoryEmailToProposalMails,
} from "../lib/eventProposalPresets";
import {
  encryptSmtpSecret,
  decryptSmtpSecret,
  maskSmtpSecret,
} from "../lib/mailerCrypto";

test("Every society in KSAC_SOCIETIES is assigned a TECHNICAL or NON_TECHNICAL wing", () => {
  assert.ok(KSAC_SOCIETIES.length >= 31);
  for (const soc of KSAC_SOCIETIES) {
    assert.ok(
      soc.wing === "TECHNICAL" || soc.wing === "NON_TECHNICAL",
      `Missing valid wing on society ${soc.name}`
    );
  }
  assert.equal(getSocietyWing("Kalliope"), "NON_TECHNICAL");
  assert.equal(getSocietyWing("KIIT Film Society"), "NON_TECHNICAL");
  assert.equal(getSocietyWing("IOT"), "TECHNICAL");
  assert.equal(getSocietyWing("KIIT Robotics Society"), "TECHNICAL");

  const techList = getSocietiesForWing("TECHNICAL");
  const nonTechList = getSocietiesForWing("NON_TECHNICAL");
  assert.ok(techList.includes("IOT"));
  assert.ok(!techList.includes("Kalliope"));
  assert.ok(nonTechList.includes("Kalliope"));
  assert.equal(techList.length + nonTechList.length, KSAC_SOCIETIES.length);
});

test("Dean wing isolation strictly restricts Technical vs Non-Technical access", () => {
  const techDean = { role: "dean", deanWing: "TECHNICAL" as const };
  const nonTechDean = { role: "dean", deanWing: "NON_TECHNICAL" as const };
  const superAdmin = { role: "superadmin" };

  assert.equal(getUserDeanWing(techDean), "TECHNICAL");
  assert.equal(getUserDeanWing(nonTechDean), "NON_TECHNICAL");
  assert.equal(getUserDeanWing(superAdmin), "ALL");

  assert.equal(canDeanAccessSociety(techDean, "IOT"), true);
  assert.equal(canDeanAccessSociety(techDean, "Kalliope"), false);

  assert.equal(canDeanAccessSociety(nonTechDean, "Kalliope"), true);
  assert.equal(canDeanAccessSociety(nonTechDean, "IOT"), false);

  assert.equal(canDeanAccessSociety(superAdmin, "Kalliope"), true);
  assert.equal(canDeanAccessSociety(superAdmin, "IOT"), true);

  assert.equal(getUserDesignation(techDean), "Dean KSAC (Technical)");
  assert.equal(getUserDesignation(nonTechDean), "Dean KSAC (Non-Technical)");
});

test("Per-login Department Directory skeletons initialize blank with no pre-filled emails", () => {
  const blanks = createBlankDepartmentDirectoryEntries("deantech@kiit.ac.in");
  assert.equal(blanks.length, 7);
  for (const row of blanks) {
    assert.equal(row.ownerEmail, "deantech@kiit.ac.in");
    assert.equal(row.primaryEmail, "");
    assert.deepEqual(row.ccEmails, []);
    assert.ok(row.categoryKey);
    assert.ok(row.name);
  }
});

test("Saving a default department email syncs unsent mails without touching SENT mails", () => {
  const mails = [
    { categoryKey: "FOOD", recipientEmail: "", ccEmails: [], status: "PENDING" },
    { categoryKey: "VENUE", recipientEmail: "old@kiit.ac.in", ccEmails: [], status: "SENT" },
    { categoryKey: "TECHNICAL", recipientEmail: "", ccEmails: [], status: "FAILED" },
  ];

  const syncedFood = syncDirectoryEmailToProposalMails(
    mails,
    "FOOD",
    "hospitality.new@kiit.ac.in",
    ["catering@kiit.ac.in"]
  );
  assert.equal(syncedFood.updatedCount, 1);
  assert.equal(mails[0].recipientEmail, "hospitality.new@kiit.ac.in");
  assert.deepEqual(mails[0].ccEmails, ["catering@kiit.ac.in"]);

  const syncedVenue = syncDirectoryEmailToProposalMails(
    mails,
    "VENUE",
    "venue.new@kiit.ac.in",
    []
  );
  assert.equal(syncedVenue.updatedCount, 0);
  assert.equal(mails[1].recipientEmail, "old@kiit.ac.in");

  const syncedTech = syncDirectoryEmailToProposalMails(
    mails,
    "TECHNICAL",
    "tech.new@kiit.ac.in",
    []
  );
  assert.equal(syncedTech.updatedCount, 1);
  assert.equal(mails[2].recipientEmail, "tech.new@kiit.ac.in");
});

test("AES-256-GCM SMTP secret encryption round-trips cleanly and masks plaintext", () => {
  const secret = "ucafdviwwvxalxdc";
  const encrypted = encryptSmtpSecret(secret);
  assert.ok(encrypted.includes(":"));
  assert.ok(!encrypted.includes(secret));
  assert.equal(decryptSmtpSecret(encrypted), secret);
  assert.equal(decryptSmtpSecret("tampered:data:payload"), null);
  assert.equal(maskSmtpSecret(secret), "•••• •••• •••• lxdc");
});
