const SAFE_FIELDS = new Set([
  'action',
  'component',
  'commentId',
  'cycleNumber',
  'eventKey',
  'failed',
  'processed',
  'outcome',
  'port',
  'resourceId',
  'resourceType',
  'source',
  'signal',
  'statusCode',
  'ticketId'
]);

function safeFields(fields = {}) {
  return Object.fromEntries(
    Object.entries(fields).filter(([key, value]) => (
      SAFE_FIELDS.has(key)
      && (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null)
    ))
  );
}

function safeError(error) {
  const details = {};
  if (typeof error?.name === 'string') details.name = error.name;
  if (typeof error?.code === 'string' || typeof error?.code === 'number') details.code = error.code;
  if (Number.isSafeInteger(error?.statusCode)) details.statusCode = error.statusCode;
  return details;
}

function write(level, event, fields = {}, error = null) {
  const entry = {
    timestamp: new Date().toISOString(),
    level,
    event,
    ...safeFields(fields)
  };
  if (error) entry.error = safeError(error);
  const output = JSON.stringify(entry);
  if (level === 'error' && event === 'comment_notification_delivery_deferred') {
    // Keep the established notification warning prefix while attaching structured safe details.
    console.error('Comment notification delivery deferred:', output);
  } else if (level === 'error') console.error(output);
  else if (level === 'warn') console.warn(output);
  else console.log(output);
}

const operationalLogger = Object.freeze({
  info: (event, fields) => write('info', event, fields),
  warn: (event, fields) => write('warn', event, fields),
  error: (event, error, fields) => write('error', event, fields, error)
});

module.exports = { operationalLogger };
