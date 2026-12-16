export function buildAuditLogQuery({ page = 1, limit = 25, filters = {} }) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  for (const field of ['action', 'resourceType', 'actorId', 'resourceId', 'from', 'to']) {
    const value = filters[field]?.trim();
    if (value) params.set(field, value);
  }
  return `/admin/audit-logs?${params}`;
}

export function formatAuditLabel(value) {
  return value.replaceAll('.', ' ').replaceAll('_', ' ');
}
