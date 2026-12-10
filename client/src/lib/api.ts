import { auth } from './firebase';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '/api';

export class ApiClientError extends Error {
  status: number;
  code: string;
  details?: unknown;

  constructor(status: number, message: string, code = 'API_ERROR', details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function getAuthHeaders(): Promise<Record<string, string>> {
  const currentUser = auth?.currentUser;
  if (!currentUser) return {};
  const token = await currentUser.getIdToken();
  return { Authorization: `Bearer ${token}` };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit & { isFormData?: boolean } = {}
): Promise<T> {
  const authHeaders = await getAuthHeaders();
  const headers: Record<string, string> = {
    ...authHeaders,
    ...((options.headers as Record<string, string>) ?? {})
  };
  if (!options.isFormData && !headers['Content-Type']) {
    headers['Content-Type'] = 'application/json';
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });

  const payload = await res.json().catch(() => null);
  if (!res.ok || !payload?.success) {
    const message =
      payload?.error?.message ?? `Request failed with status ${res.status}`;
    const code = payload?.error?.code ?? 'API_ERROR';
    throw new ApiClientError(res.status, message, code, payload?.error?.details);
  }

  return payload.data as T;
}
