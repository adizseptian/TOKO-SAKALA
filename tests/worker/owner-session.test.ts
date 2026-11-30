import { describe, expect, it } from "vitest";
import worker, { type Env } from "../../worker/index";

const sessionUrl = "https://preview.toko-sakala.test/api/auth/session";

function previewEnv(secret?: string): Env {
  return {
    TOKO_OWNER_API_KEY: secret,
    ASSETS: { fetch: async () => new Response("asset") },
  } as unknown as Env;
}

async function postOwnerKey(key: string, env: Env): Promise<Response> {
  return worker.fetch(new Request(sessionUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ apiKey: key }),
  }), env);
}

describe("Worker Preview owner authentication", () => {
  it("accepts the intended key when the Preview secret has surrounding whitespace", async () => {
    const env = previewEnv(" \r\npreview-owner-key-123 \t\n");
    const login = await postOwnerKey("preview-owner-key-123", env);

    expect(login.status).toBe(200);
    const setCookie = login.headers.get("set-cookie");
    expect(setCookie).toContain("__Host-toko_sakala_session=");

    const cookie = setCookie?.split(";")[0];
    expect(cookie).toBeTruthy();
    const session = await worker.fetch(new Request(sessionUrl, {
      method: "GET",
      headers: { cookie: cookie! },
    }), env);
    expect(session.status).toBe(200);
    await expect(session.json()).resolves.toEqual({ ok: true });
  });

  it("rejects a genuinely different owner key", async () => {
    const response = await postOwnerKey("not-the-preview-key", previewEnv("preview-owner-key-123"));
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toEqual({ ok: false, error: "INVALID_OWNER_CREDENTIALS" });
  });

  it("reports missing or whitespace-only Preview secrets as not configured", async () => {
    const missing = await postOwnerKey("anything", previewEnv(undefined));
    const blank = await postOwnerKey("anything", previewEnv(" \r\n \t "));
    expect(missing.status).toBe(503);
    expect(blank.status).toBe(503);
  });
});
