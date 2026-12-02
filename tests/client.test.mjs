import assert from "node:assert/strict";
import test from "node:test";
import { api, ApiError } from "../lib/client.ts";

test("the client handles Access redirects and preserves status on non-JSON failures", async (context) => {
  const fetch = context.mock.method(globalThis, "fetch", async () => new Response());
  for (const [response, expected] of [
    [Response.redirect("https://staging.cloudflareaccess.com/cdn-cgi/access/login"), 401],
    [new Response("<html>Sign in</html>", { status: 401 }), 401],
    [new Response("<html>Denied</html>", { status: 403 }), 403],
    [new Response("<html>Gateway down</html>", { status: 503 }), 503],
    [new Response("<html>An unexpected page</html>"), 200],
  ]) {
    fetch.mock.mockImplementationOnce(async (_url, options) => {
      assert.equal(options.redirect, "manual");
      return response;
    });
    await assert.rejects(
      () => api("/state"),
      (error) => {
        return error instanceof ApiError && error.status === expected;
      },
    );
  }

  fetch.mock.mockImplementationOnce(async () =>
    Response.json({ error: "Refresh the project" }, { status: 409 }),
  );
  await assert.rejects(() => api("/projects/test/feedback", {}), {
    status: 409,
    message: "Refresh the project",
  });
  fetch.mock.mockImplementationOnce(async () => {
    throw new TypeError("network error");
  });
  await assert.rejects(() => api("/state"), { status: 0 });
  fetch.mock.mockImplementationOnce(async () => Response.json({ projects: [] }));
  assert.deepEqual(await api("/state"), { projects: [] });
});
