import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import EventProposal from "../models/EventProposal";
import { generateProposalDocumentHtml } from "../lib/proposalDocumentTemplate";
import {
  resolveDepartmentAttachmentCatalog,
  getDefaultAttachmentIdsForDept,
  buildDepartmentMailHtmlWithNote,
  isProposalLockedFromEditing,
  canArchiveProposal,
} from "../lib/eventProposalPresets";

test("EventProposal schema validates all 12 module payloads including felicitation, sponsors, and security", async () => {
  const doc = new EventProposal({
    studentId: new mongoose.Types.ObjectId(),
    studentName: "Umang Kedia",
    studentRollNo: "2360194",
    society: "Kalliope",
    position: "President",
    eventName: "Krack the Ksace",
    eventMode: "HYBRID",
    startDate: "2027-01-05",
    endDate: "2027-01-05",
    dateDisplay: "5th January 2027",
    submissionDate: "08 December 2026",
    venueCampus: "Campus 6 Auditorium & Campus 25 KSAC",
    expectedParticipants: 300,
    academicYear: "2026-2027",
    background: "Flagship cryptic case-cracking competition.",
    venueRequirements: [
      { date: "5th January 2027", campus: "Campus 6", timings: "09:00 AM - 06:00 PM", venueType: "Auditorium", quantity: "1", details: "Main hall" },
    ],
    technicalRequirements: [
      { date: "5th January 2027", campus: "Campus 6", venue: "Campus 6 Auditorium", timings: "09:00 AM", item: "Cordless Microphone", quantity: "4", details: "Tested" },
    ],
    foodRequirements: [
      { date: "5th January 2027", item: "Water Bottles", quantity: "350", details: "Stage + audience" },
    ],
    marketingRequirements: [
      { startDate: "2027-01-02", endDate: "2027-01-05", item: "Standees (5ft x 2ft)", campus: "Campus 6", details: "Foyer" },
    ],
    securityRequirements: [
      { date: "5th January 2027", timings: "09:00 AM - 06:00 PM", campus: "Campus 6", securityType: "Campus Security Guards", quantity: 4, details: "ID check" },
    ],
    felicitationRequirements: [
      { slNo: 1, date: "5th January 2027", item: "Traditional Sambalpuri Handloom Shawl", quantity: 2, recipientDignitary: "Chief Guest", details: "KSAC protocol" },
    ],
    sponsors: [
      { slNo: 1, name: "Lexicon Publishing House", tier: "Title Sponsor", contributionAmount: 25000, mouSigned: true, mouFileName: "mou.pdf", contactPerson: "R. Sen", contactEmail: "r@lexicon.in" },
    ],
  });

  await doc.validate();

  assert.equal(doc.expectedParticipants, 300);
  assert.equal(doc.felicitationRequirements[0].item, "Traditional Sambalpuri Handloom Shawl");
  assert.equal(doc.felicitationRequirements[0].recipientDignitary, "Chief Guest");
  assert.equal(doc.sponsors[0].name, "Lexicon Publishing House");
  assert.equal(doc.sponsors[0].contributionAmount, 25000);
  assert.equal(doc.securityRequirements[0].securityType, "Campus Security Guards");
  assert.equal(doc.marketingRequirements[0].startDate, "2027-01-02");
});

test("generateProposalDocumentHtml uses correct indefinite article for HYBRID vs OFFLINE mode", () => {
  const hybridHtml = generateProposalDocumentHtml({
    eventName: "Krack the Ksace",
    society: "Kalliope",
    eventMode: "HYBRID",
    startDate: "2027-01-05",
    dateDisplay: "5th January 2027",
    background: "Flagship event.",
  });
  assert.ok(hybridHtml.includes("a <strong>hybrid</strong> event"));

  const offlineHtml = generateProposalDocumentHtml({
    eventName: "Krack the Ksace",
    society: "Kalliope",
    eventMode: "OFFLINE",
    startDate: "2027-01-05",
    dateDisplay: "5th January 2027",
    background: "Flagship event.",
  });
  assert.ok(offlineHtml.includes("an <strong>offline</strong> event"));
});

test("resolveDepartmentAttachmentCatalog and getDefaultAttachmentIdsForDept route attachments per department", () => {
  const sampleProposal = {
    eventName: "Krack the Ksace",
    signedSoftcopy: { fileName: "signed.pdf", mimeType: "application/pdf", dataUrl: "data:application/pdf;base64,AA==" },
    bannerDetails: { fileName: "banner.png", mimeType: "image/png", dataUrl: "data:image/png;base64,AA==", dimensions: "12x8 ft" },
    posterDetails: { fileName: "poster.png", mimeType: "image/png", dataUrl: "data:image/png;base64,AA==", format: "A3" },
    sponsors: [{ name: "Lexicon", mouFileName: "mou.pdf", mouMimeType: "application/pdf", mouDataUrl: "data:application/pdf;base64,AA==" }],
  };

  const venueIds = getDefaultAttachmentIdsForDept(sampleProposal, "VENUE");
  assert.deepEqual(venueIds, ["PROPOSAL_HTML", "SIGNED_COPY"]);

  const mktIds = getDefaultAttachmentIdsForDept(sampleProposal, "MARKETING");
  assert.deepEqual(mktIds, ["PROPOSAL_HTML", "SIGNED_COPY", "BANNER", "POSTER"]);

  const finIds = getDefaultAttachmentIdsForDept(sampleProposal, "FINANCE");
  assert.deepEqual(finIds, ["PROPOSAL_HTML", "SIGNED_COPY", "BANNER", "POSTER", "MOU_0"]);

  assert.equal(resolveDepartmentAttachmentCatalog(sampleProposal, "FINANCE").length, 5);
});

test("buildDepartmentMailHtmlWithNote idempotently injects and updates Dean custom remarks", () => {
  const baseHtml = '<div><p>Body</p><p style="margin-top:24px;">Warm Regards,</p></div>';
  const withNote = buildDepartmentMailHtmlWithNote(baseHtml, "Prioritize cordless mics.");
  assert.ok(withNote.includes("Prioritize cordless mics."));
  assert.ok(withNote.indexOf("Prioritize cordless mics.") < withNote.indexOf("Warm Regards,"));

  const updated = buildDepartmentMailHtmlWithNote(withNote, "Updated: 4 cordless mics.");
  assert.equal(updated.includes("Prioritize cordless mics."), false);
  assert.ok(updated.includes("Updated: 4 cordless mics."));
});

test("Final stage proposals lock editing and allow archiving cleanly", () => {
  assert.equal(isProposalLockedFromEditing({ status: "PENDING_DEAN", isArchived: false }), false);
  assert.equal(isProposalLockedFromEditing({ status: "APPROVED", isArchived: false }), false);
  assert.equal(isProposalLockedFromEditing({ status: "COMPLETED", isArchived: false }), true);
  assert.equal(isProposalLockedFromEditing({ status: "APPROVED", isArchived: true }), true);

  assert.equal(canArchiveProposal({ status: "PENDING_DEAN", isArchived: false }), false);
  assert.equal(canArchiveProposal({ status: "COMPLETED", isArchived: false }), true);
  assert.equal(canArchiveProposal({ status: "REJECTED", isArchived: false }), true);
  assert.equal(canArchiveProposal({ status: "COMPLETED", isArchived: true }), false);
});
