const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

// Centralize JSON and bearer-token handling so screens use a consistent API contract.
export async function apiRequest(path, { token, ...options } = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers
    }
  });
  const result = await response.json();

  if (!response.ok || !result.success) {
    throw new Error(result.error?.message || 'The request could not be completed.');
  }
  return result.data;
}
