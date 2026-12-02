export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, data?: unknown, signal?: AbortSignal): Promise<T> {
  const timeout = AbortSignal.timeout(data === undefined ? 15_000 : 45_000);
  let response: Response;
  try {
    response = await fetch(`/api/mobius${path}`, {
      method: data === undefined ? "GET" : "POST",
      headers: data === undefined ? {} : { "Content-Type": "application/json" },
      body: data === undefined ? undefined : JSON.stringify(data),
      cache: "no-store",
      redirect: "manual",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(
      0,
      data === undefined
        ? "Could not reach Mobius. Check your connection and retry."
        : "Mobius did not confirm the action. Check the project before trying again.",
    );
  }

  // The API never redirects. In a browser, an Access login redirect is opaque.
  if (response.type === "opaqueredirect" || (response.status >= 300 && response.status < 400))
    throw new ApiError(401, "Your session has expired. Sign in to continue.");

  let result: unknown;
  if (response.headers.get("content-type")?.includes("application/json"))
    result = await response.json().catch(() => undefined);

  if (!response.ok) {
    const message = result && typeof result === "object" && "error" in result ? result.error : null;
    const fallback =
      response.status === 401
        ? "Your session has expired. Sign in to continue."
        : response.status === 403
          ? "Your account does not have access to this action."
          : "Mobius could not complete the request. Please try again.";
    throw new ApiError(
      response.status,
      typeof message === "string" && message ? message : fallback,
    );
  }
  if (result === undefined)
    throw new ApiError(
      response.status,
      "Mobius returned an unexpected response. Please try again.",
    );
  return result as T;
}
