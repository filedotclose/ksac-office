import nodemailer from "nodemailer";

export interface DepartmentEmailAttachment {
  filename: string;
  content: string | Buffer;
  contentType?: string;
}

export interface SmtpTransportCredentials {
  user: string;
  pass: string;
  host?: string;
  port?: number;
  secure?: boolean;
}

export interface SendDepartmentEmailInput {
  recipientEmail: string;
  ccEmails?: string[];
  subject: string;
  bodyText: string;
  bodyHtml: string;
  attachments?: DepartmentEmailAttachment[];
  /**
   * Display name shown in email clients (defaults to "Office of the Dean, KSAC")
   */
  senderDisplayName?: string;
  /**
   * Institutional address representing the authority (defaults to KSAC_OFFICIAL_SMTP_EMAIL or "ksac.office@kiit.ac.in")
   */
  officialSenderEmail?: string;
  /**
   * Direct reply-to destination for department responses (defaults to Dean's institutional address)
   */
  replyToEmail?: string;
  /**
   * Per-login SMTP credentials (decrypted from UserMailerConfig).
   */
  smtpCredentials?: SmtpTransportCredentials;
  /**
   * If true, disables fallback to global env SMTP credentials so logins stay strictly isolated.
   */
  requirePerLoginCredentials?: boolean;
}

export interface ResolvedMailerHeaders {
  from: string;
  replyTo: string;
  to: string;
  cc: string[];
  subject: string;
}

/**
 * Normalizes, strips CRLF injection attempts (CWE-93), and resolves authoritative
 * institutional headers for Dean KSAC communications.
 */
export function resolveMailerHeaders(input: SendDepartmentEmailInput): ResolvedMailerHeaders {
  const sanitizeHeaderVal = (val: string, stripChars = /[\r\n]/g): string =>
    (val || "").replace(stripChars, " ").replace(/\s+/g, " ").trim();

  // Strip CRLF and angle brackets from display name to prevent boundary breakage
  const rawDisplayName =
    input.senderDisplayName ||
    process.env.KSAC_SMTP_DISPLAY_NAME ||
    "Office of the Dean, KSAC";
  const safeDisplayName = rawDisplayName.replace(/[\r\n"<>]/g, " ").replace(/\s+/g, " ").trim();

  // Strip CRLF and angle brackets from email addresses
  const rawOfficialSender =
    input.officialSenderEmail ||
    process.env.KSAC_OFFICIAL_SMTP_EMAIL ||
    "ksac.office@kiit.ac.in";
  const safeOfficialSender = rawOfficialSender.replace(/[\r\n"<>]/g, "").trim();

  const rawReplyTo =
    input.replyToEmail ||
    process.env.DEAN_REPLYTO_EMAIL ||
    "deanksac@kiit.ac.in";
  const safeReplyTo = rawReplyTo.replace(/[\r\n"<>]/g, "").trim();

  const safeRecipient = (input.recipientEmail || "").replace(/[\r\n]/g, "").trim();
  const safeSubject = sanitizeHeaderVal(input.subject);
  const safeCc = (input.ccEmails || [])
    .map((e) => e.replace(/[\r\n]/g, "").trim())
    .filter(Boolean);

  return {
    from: `"${safeDisplayName}" <${safeOfficialSender}>`,
    replyTo: safeReplyTo,
    to: safeRecipient,
    cc: safeCc,
    subject: safeSubject,
  };
}

function createSmtpTransporter(creds: SmtpTransportCredentials) {
  return creds.host
    ? nodemailer.createTransport({
        host: creds.host,
        port: Number(creds.port) || 587,
        secure: Boolean(creds.secure),
        auth: {
          user: creds.user,
          pass: creds.pass,
        },
      })
    : nodemailer.createTransport({
        service: "gmail",
        auth: {
          user: creds.user,
          pass: creds.pass,
        },
      });
}

/**
 * Verifies SMTP authentication for per-login credentials before saving.
 */
export async function verifySmtpCredentials(
  creds: SmtpTransportCredentials
): Promise<{ ok: boolean; error?: string }> {
  try {
    const transporter = createSmtpTransporter(creds);
    await transporter.verify();
    return { ok: true };
  } catch (err: any) {
    return { ok: false, error: err?.message || "SMTP authentication failed" };
  }
}

/**
 * Dispatches a department requirement email via SMTP (Nodemailer) representing
 * the institutional authority of the Office of the Dean, KSAC.
 *
 * SMTP transport authentication is completely decoupled from the visible From/Reply-To
 * headers:
 * - Transport Auth: KSAC_SMTP_USER || SMTP_EMAIL
 * - Transport Pass: KSAC_SMTP_PASSWORD || SMTP_PASSWORD
 * - Header From: "Office of the Dean, KSAC" <ksac.office@kiit.ac.in> (or configured)
 * - Header Reply-To: deanksac@kiit.ac.in (or active Dean session email)
 */
export async function sendDepartmentRequirementEmail(
  input: SendDepartmentEmailInput
): Promise<{
  sent: boolean;
  simulated?: boolean;
  from?: string;
  replyTo?: string;
  attachmentNames?: string[];
  error?: string;
}> {
  const headers = resolveMailerHeaders(input);
  const attachmentNames = (input.attachments || []).map((a) => a.filename);

  if (!headers.to || !headers.to.includes("@")) {
    return {
      sent: false,
      from: headers.from,
      replyTo: headers.replyTo,
      attachmentNames,
      error: "Invalid recipient email address.",
    };
  }

  // Decoupled per-login SMTP credentials (fallback to env only when per-login strict mode is off)
  const smtpUser = input.smtpCredentials?.user
    ? input.smtpCredentials.user.trim()
    : input.requirePerLoginCredentials
    ? ""
    : process.env.KSAC_SMTP_USER || process.env.SMTP_EMAIL || "";
  const smtpPass = input.smtpCredentials?.pass
    ? input.smtpCredentials.pass.replace(/\s+/g, "")
    : input.requirePerLoginCredentials
    ? ""
    : process.env.KSAC_SMTP_PASSWORD || process.env.SMTP_PASSWORD || "";
  const smtpHost = input.smtpCredentials?.host
    ? input.smtpCredentials.host.trim()
    : input.requirePerLoginCredentials
    ? ""
    : process.env.SMTP_HOST || "";
  const smtpPort = input.smtpCredentials?.port || Number(process.env.SMTP_PORT) || 587;
  const smtpSecure =
    input.smtpCredentials?.host
      ? Boolean(input.smtpCredentials.secure)
      : process.env.SMTP_SECURE === "true";

  if (!smtpUser || !smtpPass) {
    if (input.requirePerLoginCredentials) {
      return {
        sent: false,
        from: headers.from,
        replyTo: headers.replyTo,
        attachmentNames,
        error:
          "SMTP credentials are not saved for this login. Open Mailer Settings to configure your Gmail & App Password.",
      };
    }
    console.warn(
      `[KSAC Mailer] SMTP credentials not configured; simulated email dispatch from ${headers.from} (Reply-To: ${headers.replyTo}) to ${headers.to} with ${attachmentNames.length} attachment(s): ${attachmentNames.join(", ") || "none"}`
    );
    return {
      sent: true,
      simulated: true,
      from: headers.from,
      replyTo: headers.replyTo,
      attachmentNames,
    };
  }

  try {
    const transporter = createSmtpTransporter({
      user: smtpUser,
      pass: smtpPass,
      host: smtpHost || undefined,
      port: smtpPort,
      secure: smtpSecure,
    });

    await transporter.sendMail({
      from: headers.from,
      replyTo: headers.replyTo,
      to: headers.to,
      cc: headers.cc.length > 0 ? headers.cc.join(", ") : undefined,
      subject: headers.subject,
      text: input.bodyText,
      html: input.bodyHtml,
      attachments: (input.attachments || []).map((att) => ({
        filename: att.filename,
        content: att.content,
        contentType: att.contentType,
      })),
    });

    return {
      sent: true,
      simulated: false,
      from: headers.from,
      replyTo: headers.replyTo,
      attachmentNames,
    };
  } catch (err: any) {
    console.error("[KSAC Mailer] Error sending department email:", err);
    return {
      sent: false,
      from: headers.from,
      replyTo: headers.replyTo,
      attachmentNames,
      error: err?.message || "SMTP delivery failed",
    };
  }
}
