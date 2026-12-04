import type { Message } from '../types/message';

const API_BASE = '/api';
const API_VERSION = '2026-03-30';
const MIN_REQUEST_INTERVAL_MS = 110;

let lastRequestStartedAt = 0;
let rateLimitQueue: Promise<void> = Promise.resolve();

function waitForRequestSlot(): Promise<void> {
  const request = rateLimitQueue.then(async () => {
    const delay = Math.max(
      0,
      MIN_REQUEST_INTERVAL_MS - (Date.now() - lastRequestStartedAt),
    );
    if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
    lastRequestStartedAt = Date.now();
  });
  rateLimitQueue = request.catch(() => undefined);
  return request;
}

async function fetchWithRetry(url: string, options: RequestInit): Promise<Response> {
  const isRead = (options.method ?? 'GET').toUpperCase() === 'GET';

  for (let attempt = 0; ; attempt += 1) {
    await waitForRequestSlot();
    const response = await fetch(url, options);
    if (
      !isRead
      || (response.status !== 429 && response.status < 500)
      || attempt >= 2
    ) {
      return response;
    }

    const retryAfter = response.headers.get('Retry-After');
    const retryAfterSeconds = retryAfter === null ? Number.NaN : Number(retryAfter);
    const retryAfterDate = retryAfter === null ? Number.NaN : Date.parse(retryAfter);
    const retryDelay = Number.isFinite(retryAfterSeconds)
      ? Math.max(0, retryAfterSeconds * 1000)
      : Number.isFinite(retryAfterDate)
        ? Math.max(0, retryAfterDate - Date.now())
        : 1000 * (2 ** attempt);
    const jitter = Math.floor(Math.random() * 250);
    await new Promise((resolve) => setTimeout(resolve, retryDelay + jitter));
  }
}

async function fetchApi<T>(
  endpoint: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers);
  headers.set('Quo-Api-Version', API_VERSION);
  if (options.body) headers.set('Content-Type', 'application/json');

  if (keySelection?.type === 'env') {
    headers.set('X-Selected-Key-Id', keySelection.id);
  } else if (keySelection?.type === 'custom') {
    headers.set('X-Quo-API-Key', keySelection.key);
  }

  const response = await fetchWithRetry(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });
  const responseText = await response.text();
  let payload: unknown;

  if (responseText) {
    try {
      payload = JSON.parse(responseText);
    } catch {
      payload = responseText;
    }
  }

  if (!response.ok) {
    const errorPayload = payload && typeof payload === 'object'
      ? payload as {
        message?: string;
        error?: string;
        title?: string;
        trace?: string;
        errors?: { path?: string; message?: string }[];
      }
      : undefined;
    const detail = errorPayload?.message ?? errorPayload?.error ?? (
      typeof payload === 'string' ? payload : undefined
    );
    const fieldErrors = errorPayload?.errors
      ?.map((item) => `${item.path ? `${item.path}: ` : ''}${item.message ?? 'Invalid value'}`)
      .join('; ');
    const trace = errorPayload?.trace ? ` (trace: ${errorPayload.trace})` : '';
    const title = errorPayload?.title ? `${errorPayload.title}: ` : '';
    throw new Error(
      `${title}${detail ?? `Request failed (${response.status})`}`
      + `${fieldErrors ? ` — ${fieldErrors}` : ''}${trace}`,
    );
  }

  if (response.status === 204 || payload === undefined) return undefined as T;
  return payload as T;
}

export interface MessagesResponse {
  data: Message[];
  nextCursor: string | null;
}

export interface Conversation {
  id: string;
  phoneNumberId: string;
  participants: string[];
  createdAt: string | null;
  lastActivityAt: string | null;
  name: string | null;
}

export interface PhoneNumber {
  id: string;
  name: string | null;
  number: string;
}

export interface Contact {
  id: string;
  externalId?: string | null;
  source?: string | null;
  sourceUrl?: string | null;
  firstName?: string | null;
  lastName?: string | null;
  company?: string | null;
  role?: string | null;
  createdAt: string;
  updatedAt: string;
  actorId: string;
}

export interface ApiStatus {
  configured: boolean;
  configurationError?: string;
  keySource?: string | null;
}

export type KeySelection =
  | { type: 'env'; id: string }
  | { type: 'custom'; key: string }
  | null;

let keySelection: KeySelection = null;

export function setKeySelection(selection: KeySelection) {
  keySelection = selection;
}

export function getKeySelection(): KeySelection {
  return keySelection;
}

export const api = {
  status: () => fetchApi<ApiStatus>('/status'),

  configure: (apiKey: string) => fetchApi<{ message: string }>('/configure', {
    method: 'POST',
    body: JSON.stringify({ apiKey }),
  }),

  signout: () => fetchApi<{ message: string }>('/signout', {
    method: 'POST',
  }),

  messages: {
    list: (params: {
      phoneNumberId: string;
      limit?: number;
      after?: string;
      direction?: 'incoming' | 'outgoing';
      from?: string;
      to?: string;
      toAll?: string[];
      createdAt?: { gt?: string; lt?: string };
    }) => {
      const searchParams = new URLSearchParams();
      Object.entries(params).forEach(([key, value]) => {
        if (value === undefined) return;
        if (key === 'toAll' && Array.isArray(value)) {
          searchParams.set('to[all]', value.join(','));
        } else if (typeof value === 'object') {
          Object.entries(value).forEach(([nestedKey, nestedValue]) => {
            if (nestedValue !== undefined) {
              searchParams.set(`${key}[${nestedKey}]`, String(nestedValue));
            }
          });
        } else {
          searchParams.set(key, String(value));
        }
      });
      return fetchApi<MessagesResponse>(`/messages?${searchParams}`);
    },

    send: (data: {
      content: string;
      from: string;
      to: string[];
    }) => fetchApi<{ data: Message }>('/messages', {
      method: 'POST',
      body: JSON.stringify(data),
    }),

    retry: (messageId: string) => fetchApi<{ data: Message }>(
      `/messages/${encodeURIComponent(messageId)}/retry`,
      { method: 'POST' },
    ),
  },

  conversations: {
    list: (params?: {
      phoneNumberId?: string;
      limit?: number;
      after?: string;
      sort?: 'createdAt:asc' | 'createdAt:desc' | 'updatedAt:asc' | 'updatedAt:desc';
      updatedAt?: { gte?: string; lte?: string };
    }) => {
      const searchParams = new URLSearchParams();
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          if (value === undefined) return;
          if (typeof value === 'object') {
            Object.entries(value).forEach(([nestedKey, nestedValue]) => {
              if (nestedValue !== undefined) {
                searchParams.set(`${key}[${nestedKey}]`, String(nestedValue));
              }
            });
          } else {
            searchParams.set(key, String(value));
          }
        });
      }
      return fetchApi<{ data: Conversation[]; nextCursor: string | null }>(
        `/conversations?${searchParams}`,
      );
    },
  },

  phoneNumbers: {
    list: (params?: { limit?: number; after?: string }) => {
      const searchParams = new URLSearchParams();
      if (params?.limit !== undefined) searchParams.set('limit', String(params.limit));
      if (params?.after) searchParams.set('after', params.after);
      return fetchApi<{ data: PhoneNumber[]; nextCursor: string | null }>(
        `/phone-numbers?${searchParams}`,
      );
    },
  },

  contacts: {
    list: (params?: {
      limit?: number;
      after?: string;
      externalId?: string | string[];
      source?: string | string[];
    }) => {
      const searchParams = new URLSearchParams();
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          if (value === undefined) return;
          if (Array.isArray(value)) value.forEach((item) => searchParams.append(key, item));
          else searchParams.set(key, String(value));
        });
      }
      return fetchApi<{ data: Contact[]; nextCursor: string | null }>(
        `/contacts?${searchParams}`,
      );
    },
  },

  calls: {
    list: (params?: {
      phoneNumberId?: string;
      actorId?: string;
      participant?: string | string[];
      direction?: 'incoming' | 'outgoing';
      status?: string | string[];
      limit?: number;
      after?: string;
      createdAt?: { gte?: string; lte?: string };
      include?: ('summary' | 'voicemail')[];
    }) => {
      const searchParams = new URLSearchParams();
      if (params) {
        Object.entries(params).forEach(([key, value]) => {
          if (value === undefined) return;
          if (Array.isArray(value)) value.forEach((item) => searchParams.append(key, item));
          else if (typeof value === 'object') {
            Object.entries(value).forEach(([nestedKey, nestedValue]) => {
              if (nestedValue !== undefined) {
                searchParams.set(`${key}[${nestedKey}]`, String(nestedValue));
              }
            });
          } else searchParams.set(key, String(value));
        });
      }
      return fetchApi<{ data: unknown[]; nextCursor: string | null }>(
        `/calls?${searchParams}`,
      );
    },
  },

  webhooks: {
    list: () => fetchApi<{ data: unknown[] }>('/webhooks'),
    create: (data: {
      url: string;
      events: string[];
      resourceIds?: string[];
      status?: 'enabled' | 'disabled';
      label?: string;
    }) => fetchApi<{ data: unknown }>('/webhooks', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
    delete: (id: string) => fetchApi<void>(
      `/webhooks/${encodeURIComponent(id)}`,
      { method: 'DELETE' },
    ),
  },
};
