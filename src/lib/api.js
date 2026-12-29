import { API_URL } from '../config.js';

export const AUTH_EXPIRED_EVENT = 'threaded:auth-expired';

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.data = data;
  }
}

async function parseResponse(res) {
  if (res.status === 204 || res.status === 205) {
    return null;
  }

  const contentType = (res.headers && typeof res.headers.get === 'function' && res.headers.get('content-type')) || '';
  const hasJsonMethod = res && typeof res.json === 'function';
  const hasTextMethod = res && typeof res.text === 'function';
  const isJson =
    contentType.includes('application/json') ||
    (!contentType && hasJsonMethod && !hasTextMethod);
  const data = isJson ? await res.json() : await res.text();

  if (!res.ok) {
    const message =
      (data && typeof data === 'object' && (data.error || data.message)) ||
      (typeof data === 'string' && data.trim()) ||
      res.statusText ||
      'Request failed';

    throw new ApiError(message, res.status, data);
  }

  return data;
}

export async function apiRequest(path, options = {}) {
  const { token, body, headers, ...rest } = options;
  const requestHeaders = { ...(headers || {}) };

  if (token) {
    requestHeaders['Authorization'] = `Bearer ${token}`;
  }

  let requestBody = body;

  if (body instanceof FormData) {
    requestBody = body;
  } else if (body !== undefined && body !== null && typeof body === 'object') {
    requestHeaders['Content-Type'] = 'application/json';
    requestBody = JSON.stringify(body);
  }

  const res = await fetch(`${API_URL}${path}`, {
    ...rest,
    headers: requestHeaders,
    body: requestBody,
  });

  if (res.status === 401 && token && typeof window !== 'undefined') {
    window.dispatchEvent(new Event(AUTH_EXPIRED_EVENT));
  }

  return parseResponse(res);
}