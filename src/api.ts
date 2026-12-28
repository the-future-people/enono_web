const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";
const TIMEOUT = 15_000;

/** The server answered and said no. */
export class Refused extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }

  /** Worth sending again later, unlike a request the server understood and rejected. */
  get isTemporary() {
    return this.status >= 500 || this.status === 408 || this.status === 429;
  }
}

/** The server could not be reached. */
export class Offline extends Error {
  constructor() {
    super("No connection. Check the internet and try again.");
  }
}

function firstMessage(data: unknown): string | null {
  if (typeof data === "string") return data;
  if (data && typeof data === "object") {
    for (const value of Object.values(data)) {
      const message = firstMessage(value);
      if (message) return message;
    }
  }
  return null;
}

/** "auth" is who is asking: "Bearer" and a sign-in's token, or "Device" and the device's. */
export async function request<T>(path: string, auth?: string, body?: unknown): Promise<T> {
  let response: Response;
  let text: string;
  try {
    response = await fetch(`${BASE}/api/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: {
        ...(auth && { Authorization: auth }),
        ...(body !== undefined && { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT),
    });
    text = await response.text();
  } catch {
    throw new Offline();
  }
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    // An error page from in front of the server, not from the server itself.
    if (response.ok) throw new Offline();
  }
  if (!response.ok) {
    const message = response.status < 500 && firstMessage(data);
    throw new Refused(response.status, message || "The server had a problem. Try again shortly.");
  }
  return data as T;
}

export function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : "Something went wrong.";
}
