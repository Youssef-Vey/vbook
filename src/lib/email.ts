/**
 * Email service for password resets (and, historically, verification
 * codes — sign-up no longer sends a code; new accounts wait for admin
 * approval. The code helpers below are kept as tested utilities).
 *
 * Transport selection (in order):
 *  1. Resend — when `RESEND_API_KEY` is set (recommended; see .env.example).
 *  2. SMTP — when `SMTP_HOST` (+ `SMTP_USER` / `SMTP_PASS`) is set. A small
 *     built-in client over Node `net`/`tls` is used because no SMTP library
 *     is installed in this phase; it supports STARTTLS (port 587, the
 *     default) and implicit TLS (`SMTP_SECURE=true`, port 465), AUTH LOGIN.
 *  3. Neither configured — the send is NOT faked: the functions log a clear
 *     dev-only warning and return `{ ok: false, reason: "email-not-configured" }`
 *     so callers can tell the user the email could not be sent.
 *
 * Secrets are never logged and never leave the server.
 */
import { createHmac, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { connect, type TLSSocket } from "node:tls";
import { connect as connectPlain, type Socket } from "node:net";
import { Resend } from "resend";
import { env } from "@/lib/env";

export type EmailResult =
  | { ok: true; id?: string }
  | { ok: false; reason: string };

// ---------------------------------------------------------------------------
// Pure helpers (unit-tested, no I/O)
// ---------------------------------------------------------------------------

/** Cryptographically random 6-digit verification code, zero-padded. */
export function generateVerificationCode(): string {
  return String(randomInt(0, 1_000_000)).padStart(6, "0");
}

/** High-entropy token for password-reset links (64 hex chars). */
export function generateResetToken(): string {
  return randomBytes(32).toString("hex");
}

/**
 * HMAC-SHA256 hash of a code/token, peppered with NEXTAUTH_SECRET when set.
 * Only the hash is ever stored in the database — a leaked row cannot be
 * used to verify a code or reset a password.
 */
export function hashSecret(value: string, pepper?: string): string {
  const key = pepper ?? env.nextAuthSecret ?? "vbook-dev-pepper-do-not-use-in-prod";
  return createHmac("sha256", key).update(value).digest("hex");
}

/** Constant-time comparison of a value against a stored hash. */
export function verifySecretHash(value: string, hash: string, pepper?: string): boolean {
  const candidate = hashSecret(value, pepper);
  const a = Buffer.from(candidate);
  const b = Buffer.from(hash);
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export interface CodeRecord {
  codeHash: string;
  expiresAt: Date;
  attempts: number;
  used: boolean;
}

export type CodeCheckError =
  | "already-used"
  | "expired"
  | "too-many-attempts"
  | "invalid-code";

/** Max verification attempts before the code is invalidated. */
export const MAX_CODE_ATTEMPTS = 5;

/** Verification codes live for 5 minutes. */
export const VERIFICATION_CODE_TTL_MS = 5 * 60 * 1000;

/** Password-reset tokens live for 1 hour. */
export const RESET_TOKEN_TTL_MS = 60 * 60 * 1000;

/**
 * Pure check of a stored verification code against a user-supplied code.
 * The caller owns persistence (increment attempts / mark used on failure).
 */
export function checkVerificationCode(
  record: CodeRecord,
  code: string,
  now: Date = new Date(),
): { ok: true } | { ok: false; error: CodeCheckError } {
  if (record.used) return { ok: false, error: "already-used" };
  if (now > record.expiresAt) return { ok: false, error: "expired" };
  if (record.attempts >= MAX_CODE_ATTEMPTS)
    return { ok: false, error: "too-many-attempts" };
  if (!verifySecretHash(code, record.codeHash))
    return { ok: false, error: "invalid-code" };
  return { ok: true };
}

export interface ResetTokenRecord {
  tokenHash: string;
  expiresAt: Date;
  used: boolean;
}

/** Pure check of a stored password-reset token. */
export function checkResetToken(
  record: ResetTokenRecord,
  token: string,
  now: Date = new Date(),
): { ok: true } | { ok: false; error: "already-used" | "expired" | "invalid-token" } {
  if (record.used) return { ok: false, error: "already-used" };
  if (now > record.expiresAt) return { ok: false, error: "expired" };
  if (!verifySecretHash(token, record.tokenHash))
    return { ok: false, error: "invalid-token" };
  return { ok: true };
}

// ---------------------------------------------------------------------------
// Transports
// ---------------------------------------------------------------------------

function verificationHtml(code: string): string {
  return `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
      <h1 style="font-size:20px">Verify your VeeBook account</h1>
      <p>Your verification code is:</p>
      <p style="font-size:32px;font-weight:bold;letter-spacing:6px">${code}</p>
      <p style="color:#666">This code expires in 5 minutes. If you did not
      create a VeeBook account, you can ignore this email.</p>
    </div>`;
}

function resetHtml(link: string): string {
  return `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto">
      <h1 style="font-size:20px">Reset your VeeBook password</h1>
      <p>Click the link below to choose a new password. It expires in 1 hour.</p>
      <p><a href="${link}">Reset password</a></p>
      <p style="color:#666">If you did not request this, you can ignore this email.</p>
    </div>`;
}

async function sendViaResend(
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<EmailResult> {
  try {
    const resend = new Resend(env.resendApiKey!);
    const { data, error } = await resend.emails.send({
      from: env.emailFrom,
      to,
      subject,
      html,
      text,
    });
    if (error) {
      console.error("[email] Resend error:", error.message);
      return { ok: false, reason: "resend-error" };
    }
    return { ok: true, id: data?.id };
  } catch (err) {
    console.error("[email] Resend failed:", err);
    return { ok: false, reason: "resend-error" };
  }
}

// --- Minimal SMTP client (STARTTLS / implicit TLS, AUTH LOGIN) -------------

function readSmtpLine(socket: Socket, timeoutMs = 15_000): Promise<string> {
  return new Promise((resolve, reject) => {
    let buf = "";
    const timer = setTimeout(() => {
      socket.removeAllListeners("data");
      reject(new Error("SMTP timeout"));
    }, timeoutMs);
    const onData = (chunk: Buffer) => {
      buf += chunk.toString("utf8");
      // Multi-line replies end with "NNN " (space after the code).
      const lines = buf.split("\r\n");
      const last = lines[lines.length - 2] ?? "";
      if (/^\d{3} /.test(last)) {
        clearTimeout(timer);
        socket.removeListener("data", onData);
        resolve(buf);
      }
    };
    socket.on("data", onData);
    socket.once("error", (err) => {
      clearTimeout(timer);
      reject(err);
    });
  });
}

function smtpCommand(socket: Socket, command: string): Promise<string> {
  const p = readSmtpLine(socket);
  socket.write(`${command}\r\n`);
  return p;
}

async function sendViaSmtp(
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<EmailResult> {
  const host = env.smtpHost!;
  const port = env.smtpPort;
  try {
    let socket: Socket = env.smtpSecure
      ? connect({ host, port, servername: host })
      : connectPlain({ host, port });
    await readSmtpLine(socket); // server greeting
    await smtpCommand(socket, `EHLO ${host}`);
    if (!env.smtpSecure) {
      // STARTTLS upgrade, then re-EHLO over the encrypted channel.
      const startTls = await smtpCommand(socket, "STARTTLS");
      if (!startTls.startsWith("220")) throw new Error("STARTTLS rejected");
      socket = await new Promise<TLSSocket>((resolve, reject) => {
        const tlsSocket = connect(
          { socket, host, servername: host },
          () => resolve(tlsSocket),
        );
        tlsSocket.once("error", reject);
      });
      await smtpCommand(socket, `EHLO ${host}`);
    }
    if (env.smtpUser && env.smtpPass) {
      const auth = await smtpCommand(socket, "AUTH LOGIN");
      if (!auth.startsWith("334")) throw new Error("SMTP AUTH rejected");
      await smtpCommand(socket, Buffer.from(env.smtpUser).toString("base64"));
      const pass = await smtpCommand(
        socket,
        Buffer.from(env.smtpPass).toString("base64"),
      );
      if (!pass.startsWith("235")) throw new Error("SMTP credentials rejected");
    }
    const fromAddr = env.emailFrom.match(/<([^>]+)>/)?.[1] ?? env.emailFrom;
    await smtpCommand(socket, `MAIL FROM:<${fromAddr}>`);
    await smtpCommand(socket, `RCPT TO:<${to}>`);
    await smtpCommand(socket, "DATA");
    const message = [
      `From: ${env.emailFrom}`,
      `To: ${to}`,
      `Subject: ${subject}`,
      "MIME-Version: 1.0",
      'Content-Type: text/html; charset="utf-8"',
      "",
      html || text,
      ".",
    ].join("\r\n");
    const dataRes = await smtpCommand(socket, message);
    await smtpCommand(socket, "QUIT").catch(() => undefined);
    socket.destroy();
    if (!dataRes.startsWith("250")) throw new Error("SMTP DATA rejected");
    return { ok: true };
  } catch (err) {
    console.error("[email] SMTP failed:", err);
    return { ok: false, reason: "smtp-error" };
  }
}

async function sendMail(
  to: string,
  subject: string,
  html: string,
  text: string,
): Promise<EmailResult> {
  if (env.resendApiKey) return sendViaResend(to, subject, html, text);
  if (env.smtpHost) return sendViaSmtp(to, subject, html, text);
  if (env.nodeEnv !== "production") {
    console.warn(
      "[email] No email provider configured (set RESEND_API_KEY or SMTP_HOST). " +
        `Not sending email to ${to} — returning email-not-configured.`,
    );
  }
  return { ok: false, reason: "email-not-configured" };
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Send a 6-digit verification code to `email`. */
export async function sendVerificationCode(
  email: string,
  code: string,
): Promise<EmailResult> {
  return sendMail(
    email,
    "Your VeeBook verification code",
    verificationHtml(code),
    `Your VeeBook verification code is ${code}. It expires in 5 minutes.`,
  );
}

/** Send a password-reset link to `email`. */
export async function sendPasswordReset(
  email: string,
  resetLink: string,
): Promise<EmailResult> {
  return sendMail(
    email,
    "Reset your VeeBook password",
    resetHtml(resetLink),
    `Reset your VeeBook password (expires in 1 hour): ${resetLink}`,
  );
}
