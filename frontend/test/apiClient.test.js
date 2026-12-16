import assert from 'node:assert/strict';
import test from 'node:test';
import { apiRequest } from '../src/api/client.js';

const originalFetch = globalThis.fetch;

test.afterEach(() => {
  globalThis.fetch = originalFetch;
});

test('apiRequest returns data from a successful JSON response', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    success: true,
    data: { status: 'ok' },
    error: null
  }), { status: 200, headers: { 'Content-Type': 'application/json' } });

  assert.deepEqual(await apiRequest('/health'), { status: 'ok' });
});

test('apiRequest sends the supplied bearer token to administrator endpoints', async () => {
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestOptions = { url, options };
    return new Response(JSON.stringify({
      success: true,
      data: { users: [] },
      error: null
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await apiRequest('/admin/users', { token: 'admin-session-token' });

  assert.equal(requestOptions.options.headers.Authorization, 'Bearer admin-session-token');
});

test('apiRequest sends the supplied bearer token to the role-specific dashboard endpoint', async () => {
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestOptions = { url, options };
    return new Response(JSON.stringify({
      success: true,
      data: { role: 'support_agent' },
      error: null
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await apiRequest('/dashboard', { token: 'dashboard-session-token' });

  assert.equal(requestOptions.url.endsWith('/dashboard'), true);
  assert.equal(requestOptions.options.headers.Authorization, 'Bearer dashboard-session-token');
});

test('apiRequest sends the supplied bearer token to SLA policy endpoints', async () => {
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestOptions = { url, options };
    return new Response(JSON.stringify({
      success: true,
      data: { policies: [] },
      error: null
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await apiRequest('/admin/sla-policies', { token: 'sla-admin-token' });

  assert.equal(requestOptions.options.headers.Authorization, 'Bearer sla-admin-token');
});

test('apiRequest sends the supplied bearer token to ticket endpoints', async () => {
  let requestOptions;
  globalThis.fetch = async (url, options) => {
    requestOptions = { url, options };
    return new Response(JSON.stringify({
      success: true,
      data: { tickets: [] },
      error: null
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await apiRequest('/tickets?page=1&limit=25', { token: 'ticket-session-token' });

  assert.equal(requestOptions.options.headers.Authorization, 'Bearer ticket-session-token');
});

test('apiRequest sends the supplied bearer token to comment and notification endpoints', async () => {
  const requests = [];
  globalThis.fetch = async (url, options) => {
    requests.push({ url, options });
    return new Response(JSON.stringify({
      success: true,
      data: {},
      error: null
    }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };

  await apiRequest('/tickets/RN-0123456789ABCDEF/comments', {
    token: 'comment-session-token',
    method: 'POST',
    body: JSON.stringify({ content: 'Public update', visibility: 'public' })
  });
  await apiRequest('/notifications?page=1&limit=25', { token: 'notification-session-token' });
  await apiRequest('/notifications/65f012345678901234567890/read', {
    token: 'notification-session-token',
    method: 'PATCH'
  });

  assert.equal(requests.length, 3);
  assert.equal(requests[0].options.headers.Authorization, 'Bearer comment-session-token');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer notification-session-token');
  assert.equal(requests[2].options.headers.Authorization, 'Bearer notification-session-token');
});

test('apiRequest preserves a JSON API error message', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({
    success: false,
    data: null,
    error: { message: 'Not authorized.' }
  }), { status: 401, headers: { 'Content-Type': 'application/json' } });

  await assert.rejects(apiRequest('/auth/me'), {
    message: 'Not authorized.',
    status: 401
  });
});

test('apiRequest handles JSON error responses without an error object', async () => {
  globalThis.fetch = async () => new Response('null', {
    status: 500,
    headers: { 'Content-Type': 'application/json' }
  });

  await assert.rejects(apiRequest('/health'), {
    message: 'The request could not be completed.',
    status: 500
  });
});

test('apiRequest reports network failures without exposing a low-level fetch error', async () => {
  globalThis.fetch = async () => {
    throw new TypeError('socket details');
  };

  await assert.rejects(apiRequest('/health'), (error) => {
    assert.equal(error.message, 'Unable to reach the server. Check your connection and try again.');
    assert.equal(error.status, undefined);
    return true;
  });
});

test('apiRequest reports non-JSON error responses with a safe fallback', async () => {
  globalThis.fetch = async () => new Response('<html>proxy failure</html>', {
    status: 502,
    headers: { 'Content-Type': 'text/html' }
  });

  await assert.rejects(apiRequest('/health'), {
    message: 'The server returned an unexpected response (502).',
    status: 502
  });
});

test('apiRequest reports malformed JSON success responses with a safe fallback', async () => {
  globalThis.fetch = async () => new Response('{not json', {
    status: 200,
    headers: { 'Content-Type': 'application/json' }
  });

  await assert.rejects(apiRequest('/health'), {
    message: 'The server returned an invalid response. Please try again.',
    status: 200
  });
});
