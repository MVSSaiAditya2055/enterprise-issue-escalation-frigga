export function buildTicketQuery({
  page,
  limit,
  search,
  status,
  priority,
  category,
  assignee,
  sortBy,
  sortOrder
}) {
  const query = new URLSearchParams({ page: String(page), limit: String(limit) });
  for (const [key, value] of Object.entries({
    search: search?.trim(),
    status,
    priority,
    category,
    assignee,
    sortBy,
    sortOrder
  })) {
    if (value) query.set(key, value);
  }
  return `/tickets?${query.toString()}`;
}
