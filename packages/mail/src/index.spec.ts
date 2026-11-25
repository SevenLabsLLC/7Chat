import { createServer } from "node:net";
import { describe, expect, it } from "vitest";
import { SMTPServer } from "smtp-server";
import {
  createSmtpTransport,
  deliverMail,
  passwordResetMessage,
  verificationMessage,
  type MailStore,
  type OutboundMail,
} from "./index";

function memoryStore(rows: OutboundMail[]): MailStore & { rows: OutboundMail[] } {
  return {
    rows,
    async take(id) {
      return rows.find((row) => row.id === id) ?? null;
    },
    async markSent(id, sentAt) {
      const row = rows.find((item) => item.id === id);
      if (row) row.sentAt = sentAt;
    },
  };
}

describe("deliverMail", () => {
  it("sends once and skips a row that was already sent", async () => {
    const sent: string[] = [];
    const store = memoryStore([
      { id: "m1", toAddress: "a@example.com", subject: "Hi", textBody: "body", sentAt: null },
    ]);
    const transport = {
      async send(mail: OutboundMail) {
        sent.push(mail.id);
      },
    };
    expect(await deliverMail(store, transport, "missing")).toBe("missing");
    expect(await deliverMail(store, transport, "m1")).toBe("sent");
    expect(await deliverMail(store, transport, "m1")).toBe("already");
    expect(sent).toEqual(["m1"]);
    expect(store.rows[0]?.sentAt).toBeInstanceOf(Date);
  });
});

describe("message copy", () => {
  it("includes the link and does not claim the message is encrypted", () => {
    const verify = verificationMessage("http://localhost:5173/verify?token=abc");
    const reset = passwordResetMessage("http://localhost:5173/reset?token=abc");
    expect(verify.text).toContain("/verify?token=abc");
    expect(reset.text).toContain("/reset?token=abc");
    expect(verify.text.toLowerCase()).not.toContain("end-to-end");
  });
});

describe("smtp transport", () => {
  it("delivers a message to a local SMTP server", async () => {
    const port = await freePort();
    const received: string[] = [];
    const server = new SMTPServer({
      authOptional: true,
      disabledCommands: ["AUTH", "STARTTLS"],
      onData(stream, _session, callback) {
        const chunks: Buffer[] = [];
        stream.on("data", (chunk: Buffer) => chunks.push(chunk));
        stream.on("end", () => {
          received.push(Buffer.concat(chunks).toString("utf8"));
          callback();
        });
      },
    });
    await new Promise<void>((resolve) => server.listen(port, "127.0.0.1", resolve));
    try {
      const transport = createSmtpTransport({
        host: "127.0.0.1",
        port,
        from: "7Chat <noreply@localhost>",
      });
      await transport.send({
        id: "m2",
        toAddress: "person@example.com",
        subject: "Verify your 7Chat email",
        textBody: "Open http://localhost:5173/verify?token=abc",
        sentAt: null,
      });
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
    expect(received.join("\n")).toContain("person@example.com");
    expect(received.join("\n")).toContain("token=abc");
  });
});

function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const address = probe.address();
      const port = typeof address === "object" && address ? address.port : 0;
      probe.close(() => resolve(port));
    });
  });
}
