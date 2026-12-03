/** Parse a fetch Response as JSON, with a clear error when HTML/auth pages come back. */

export async function readResponseJson<T>(res: Response): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(
      res.ok
        ? "Empty response from server."
        : `Request failed (${res.status}). Empty response.`
    );
  }

  try {
    return JSON.parse(trimmed) as T;
  } catch {
    if (trimmed.startsWith("<!doctype") || trimmed.startsWith("<html")) {
      if (res.status === 401 || res.status === 403) {
        throw new Error(
          "Unlock generate (top right): access password or your own fal key."
        );
      }
      throw new Error(
        `Server returned a web page instead of JSON (${res.status}). Unlock generate, refresh, and try again.`
      );
    }
    throw new Error(
      `Could not read server response (${res.status}). ${trimmed.slice(0, 120)}`
    );
  }
}
