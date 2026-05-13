import { fetchAuthSession } from 'aws-amplify/auth';

/**
 * Base URL for API requests.
 * Defaults to '/api' for local development with Vite proxy.
 */
const BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api';

/**
 * Custom error class for API responses with non-2xx status codes.
 */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

/**
 * Retrieves the current user's access token from the Cognito session.
 * Returns null if no valid session exists.
 */
async function getAuthToken(): Promise<string | null> {
  try {
    const session = await fetchAuthSession();
    return session.tokens?.accessToken?.toString() ?? null;
  } catch {
    return null;
  }
}

/**
 * Builds request headers with auth token injection and optional content-type.
 */
async function buildHeaders(hasBody: boolean): Promise<HeadersInit> {
  const headers: Record<string, string> = {};

  const token = await getAuthToken();
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }

  return headers;
}

/**
 * Processes the fetch response — throws ApiError for non-2xx, parses JSON for success.
 */
async function handleResponse<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = response.statusText;
    try {
      const body = await response.json();
      if (body.message) {
        message = body.message;
      }
    } catch {
      // Use statusText if body isn't parseable JSON
    }
    throw new ApiError(response.status, message);
  }

  // Handle 204 No Content
  if (response.status === 204) {
    return undefined as T;
  }

  return response.json() as Promise<T>;
}

/**
 * Base API client with typed helper methods.
 * Automatically injects Cognito auth tokens and handles errors.
 */
export const api = {
  async get<T>(path: string): Promise<T> {
    const headers = await buildHeaders(false);
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'GET',
      headers,
    });
    return handleResponse<T>(response);
  },

  async post<T>(path: string, body?: unknown): Promise<T> {
    const headers = await buildHeaders(body !== undefined);
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'POST',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return handleResponse<T>(response);
  },

  async put<T>(path: string, body?: unknown): Promise<T> {
    const headers = await buildHeaders(body !== undefined);
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'PUT',
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    return handleResponse<T>(response);
  },

  async delete<T>(path: string): Promise<T> {
    const headers = await buildHeaders(false);
    const response = await fetch(`${BASE_URL}${path}`, {
      method: 'DELETE',
      headers,
    });
    return handleResponse<T>(response);
  },
};
