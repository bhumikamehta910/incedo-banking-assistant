export type Member = {
  email: string;
  displayName: string;
  city: string;
  role: "Agent" | "Customer";
};
export type Application = {
  id: number;
  product: string;
  customer: string;
  purpose: string;
  status: string;
  reason: string | null;
  created: string;
  document: string | null;
};
export type Product = { id: number; name: string };
export type Notice = { id: number; text: string; created: string };
export type Ticket = {
  id: number;
  subject: string;
  customer: string;
  created: string;
  messages: { id: number; fromAgent: boolean; text: string; created: string }[];
};
export type Analysis = {
  source: string;
  summary: string;
  reply: string;
  sentiment: string;
  action: string;
};

export async function api<T>(path: string, body?: object): Promise<T> {
  const headers: Record<string, string> = { "X-Banking-Request": "1" };
  const form = body instanceof FormData;
  if (body && !form) headers["Content-Type"] = "application/json";
  const response = await fetch("/api/" + path, {
    method: body ? "POST" : "GET",
    headers,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(
      error.error ||
        (response.status === 401
          ? "Please sign in again."
          : response.status >= 500
            ? "Banking service unavailable. Check that the local API is running and try again."
            : "Request failed. Refresh and try again."),
    );
  }
  return response.status === 204 ? (undefined as T) : response.json();
}
export const shortDate = (date: string) =>
  new Intl.DateTimeFormat("en", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(new Date(date));
