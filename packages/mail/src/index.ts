import nodemailer from "nodemailer";

export const MAIL_QUEUE = "7chat-mail";

export interface OutboundMail {
  id: string;
  toAddress: string;
  subject: string;
  textBody: string;
  sentAt: Date | null;
}

export interface MailStore {
  take(id: string): Promise<OutboundMail | null>;
  markSent(id: string, sentAt: Date): Promise<void>;
}

export interface MailTransport {
  send(mail: OutboundMail): Promise<void>;
}

/** Records delivery on the outbox row and does not contact an inbox. */
export const outboxTransport: MailTransport = {
  async send() {
    return undefined;
  },
};

export async function deliverMail(
  store: MailStore,
  transport: MailTransport,
  id: string,
): Promise<"missing" | "already" | "sent"> {
  const mail = await store.take(id);
  if (!mail) return "missing";
  if (mail.sentAt) return "already";
  await transport.send(mail);
  await store.markSent(id, new Date());
  return "sent";
}

export function verificationMessage(link: string): { subject: string; text: string } {
  return {
    subject: "Verify your 7Chat email",
    text: `Verify your email for 7Chat by opening this link:\n${link}\n\nIf you did not create this account, ignore this message.`,
  };
}

export function passwordResetMessage(link: string): { subject: string; text: string } {
  return {
    subject: "Reset your 7Chat password",
    text: `Reset your 7Chat password by opening this link:\n${link}\n\nIf you did not ask for a reset, ignore this message. The link expires in one hour.`,
  };
}

export function createSmtpTransport(input: {
  host: string;
  port: number;
  from: string;
  secure?: boolean;
}): MailTransport {
  const transport = nodemailer.createTransport({
    host: input.host,
    port: input.port,
    secure: input.secure ?? false,
    ignoreTLS: !input.secure,
    tls: { rejectUnauthorized: false },
  });
  return {
    async send(mail) {
      await transport.sendMail({
        from: input.from,
        to: mail.toAddress,
        subject: mail.subject,
        text: mail.textBody,
      });
    },
  };
}

export function createSmtpTransportFromUrl(url: string, from: string): MailTransport {
  const parsed = new URL(url);
  const secure = parsed.protocol === "smtps:";
  const port = parsed.port ? Number(parsed.port) : secure ? 465 : 587;
  return createSmtpTransport({ host: parsed.hostname, port, from, secure });
}
