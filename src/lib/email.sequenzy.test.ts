import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { sendViaSequenzy } from "./sequenzy";

describe("sendViaSequenzy", () => {
  const originalFetch = globalThis.fetch;

  afterEach(() => {
    globalThis.fetch = originalFetch;
  });

  it("posts HTML payload to Sequenzy transactional endpoint", async () => {
    let url = "";
    let init: RequestInit | undefined;
    globalThis.fetch = (async (input: string | URL | Request, opts?: RequestInit) => {
      url = String(input);
      init = opts;
      return new Response(JSON.stringify({ success: true, emailSendId: "send_1" }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    await sendViaSequenzy({
      apiKey: "seq_live_test",
      from: "App <noreply@example.com>",
      to: "user@example.com",
      subject: "Verify",
      html: "<p>Hello</p>",
    });

    assert.equal(url, "https://api.sequenzy.com/api/v1/transactional/send");
    assert.equal((init?.headers as Record<string, string> | undefined)?.Authorization, "Bearer seq_live_test");
    assert.deepEqual(JSON.parse(String(init?.body)), {
      from: "App <noreply@example.com>",
      to: "user@example.com",
      subject: "Verify",
      body: "<p>Hello</p>",
    });
  });

  it("escapes plain text fallback and throws without leaking key on error", async () => {
    let capturedBody = "";
    globalThis.fetch = (async (_input: string | URL | Request, opts?: RequestInit) => {
      capturedBody = String(opts?.body ?? "");
      return new Response(JSON.stringify({ success: false, error: "Invalid API key" }), {
        status: 401,
        headers: { "Content-Type": "application/json" },
      });
    }) as typeof fetch;

    await assert.rejects(
      () =>
        sendViaSequenzy({
          apiKey: "seq_live_secret_value",
          from: "noreply@example.com",
          to: "user@example.com",
          subject: "Verify",
          text: "A < B",
        }),
      (err: Error) => {
        assert.match(err.message, /401/);
        assert.ok(!err.message.includes("seq_live_secret_value"));
        return true;
      },
    );
    assert.equal(JSON.parse(capturedBody).body, "<pre>A &lt; B</pre>");
  });
});
