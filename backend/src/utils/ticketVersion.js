function currentTicketVersion(ticket) {
  return Number.isSafeInteger(ticket.__v) ? ticket.__v : 0;
}

// Legacy tickets without a version key are equivalent to the initial version.
function ticketVersionFilter(expectedVersion) {
  if (expectedVersion === 0) {
    return { $or: [{ __v: 0 }, { __v: { $exists: false } }] };
  }
  return { __v: expectedVersion };
}

module.exports = { currentTicketVersion, ticketVersionFilter };
