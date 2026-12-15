const API_URL = import.meta.env?.VITE_API_URL || 'http://localhost:4000/api';

// Attach status only for HTTP responses so callers can distinguish auth failures from network errors.
function apiError(message, status) {
  const error = new Error(message);
  if (status !== undefined) error.status = status;
  return error;
}

// Centralize JSON and bearer-token handling so screens use a consistent API contract.
// Normalize fetch and parse failures while preserving useful JSON errors from the API.
export async function apiRequest(path, { token, ...options } = {}) {
  let response;
  try {
    response = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...options.headers
      }
    });
  } catch {
    throw apiError('Unable to reach the server. Check your connection and try again.');
  }

  let result;
  try {
    result = await response.json();
  } catch {
    const message = response.ok
      ? 'The server returned an invalid response. Please try again.'
      : `The server returned an unexpected response (${response.status}).`;
    throw apiError(message, response.status);
  }

  if (!response.ok || !result?.success) {
    throw apiError(result?.error?.message || 'The request could not be completed.', response.status);
  }
  return result.data;
}
