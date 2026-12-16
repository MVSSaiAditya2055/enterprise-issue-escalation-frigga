const AuditLog = require('../models/AuditLog');
const Ticket = require('../models/Ticket');
const TicketComment = require('../models/TicketComment');
const User = require('../models/User');
const SlaPolicy = require('../models/SlaPolicy');
const { createAuditIntent } = require('../utils/auditEvents');
const { operationalLogger } = require('../utils/operationalLogger');

const AUDIT_BATCH_SIZE = 100;
const MAX_AUDIT_OFFSET = 10_000;

async function insertAuditRecord(intent) {
  try {
    await AuditLog.create(intent);
  } catch (error) {
    if (error.code !== 11000) throw error;
    const alreadyPersisted = await AuditLog.exists({ eventKey: intent.eventKey });
    if (!alreadyPersisted) throw error;
  }
}

async function recordAuthenticationEvent({
  succeeded,
  userId = null,
  reason = null,
  logger = operationalLogger
}) {
  const intent = createAuditIntent({
    action: succeeded ? 'auth.login.succeeded' : 'auth.login.failed',
    actorType: succeeded ? 'authenticated_user' : 'unauthenticated_actor',
    actorId: succeeded ? userId : null,
    resourceType: 'authentication',
    resourceId: null,
    outcome: succeeded ? 'success' : 'failure',
    source: 'api',
    reason: succeeded ? null : reason
  });
  try {
    await insertAuditRecord(intent);
  } catch (error) {
    // Login responses must remain authoritative; failed auth logging is explicitly best-effort.
    logger.error('audit_authentication_persistence_failed', error, {
      action: intent.action,
      outcome: intent.outcome
    });
  }
}

function toPublicAuditRecord(record) {
  return {
    id: record.id || record._id.toString(),
    action: record.action,
    actorType: record.actorType,
    actorId: record.actorId || null,
    resourceType: record.resourceType,
    resourceId: record.resourceId || null,
    occurredAt: record.occurredAt,
    outcome: record.outcome,
    changes: (record.changes || []).map((item) => {
      const change = typeof item?.toObject === 'function' ? item.toObject() : item;
      const { field, previous, next } = change;
      const safeChange = { field };
      if (Object.hasOwn(change, 'previous')) safeChange.previous = previous;
      if (Object.hasOwn(change, 'next')) safeChange.next = next;
      return safeChange;
    }),
    changedFields: record.changedFields || [],
    context: {
      source: record.context?.source,
      reason: record.context?.reason || null,
      cycleNumber: record.context?.cycleNumber ?? null,
      deadlineAt: record.context?.deadlineAt || null,
      detectedAt: record.context?.detectedAt || null,
      parentResourceType: record.context?.parentResourceType || null,
      parentResourceId: record.context?.parentResourceId || null
    }
  };
}

function auditLogFilter(query) {
  const filter = {};
  if (query.action) filter.action = query.action;
  if (query.resourceType) filter.resourceType = query.resourceType;
  if (query.actorId) filter.actorId = query.actorId.toLowerCase();
  if (query.resourceId) filter.resourceId = query.resourceId;
  if (query.from || query.to) {
    filter.occurredAt = {};
    if (query.from) filter.occurredAt.$gte = new Date(`${query.from}T00:00:00.000Z`);
    if (query.to) {
      const exclusiveEnd = new Date(`${query.to}T00:00:00.000Z`);
      exclusiveEnd.setUTCDate(exclusiveEnd.getUTCDate() + 1);
      filter.occurredAt.$lt = exclusiveEnd;
    }
  }
  return filter;
}

async function listAuditRecords(query) {
  const page = Number(query.page || 1);
  const limit = Number(query.limit || 25);
  const filter = auditLogFilter(query);
  if ((page - 1) * limit > MAX_AUDIT_OFFSET) {
    const error = new RangeError('The requested audit-log offset is too large.');
    error.statusCode = 400;
    throw error;
  }
  const [records, total] = await Promise.all([
    AuditLog.find(filter)
      .sort({ occurredAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    AuditLog.countDocuments(filter)
  ]);
  return {
    auditRecords: records.map(toPublicAuditRecord),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

function asPlainIntent(intent) {
  return typeof intent?.toObject === 'function'
    ? intent.toObject({ depopulate: true })
    : intent;
}

async function persistIntent(intent, clearIntent) {
  await insertAuditRecord(asPlainIntent(intent));
  await clearIntent();
}

async function processTicketIntent(ticket, activity) {
  const intent = activity.auditIntent;
  if (!intent) return;
  const eventKey = intent.eventKey;
  await persistIntent(intent, () => Ticket.updateOne(
    {
      _id: ticket._id,
      activities: { $elemMatch: { 'auditIntent.eventKey': eventKey } }
    },
    { $unset: { 'activities.$[activity].auditIntent': '' } },
    { arrayFilters: [{ 'activity.auditIntent.eventKey': eventKey }] }
  ));
}

async function processCommentIntent(comment) {
  const intent = comment.auditIntent;
  if (!intent) return;
  const eventKey = intent.eventKey;
  await persistIntent(intent, () => TicketComment.updateOne(
    { _id: comment._id, 'auditIntent.eventKey': eventKey },
    { $unset: { auditIntent: '' } }
  ));
}

async function processArrayIntent(Model, record, intent) {
  const eventKey = intent.eventKey;
  await persistIntent(intent, () => Model.updateOne(
    { _id: record._id, 'auditIntents.eventKey': eventKey },
    { $pull: { auditIntents: { eventKey } } }
  ));
}

async function scanIntentSource({
  Model,
  filter,
  projection,
  getPendingItems,
  processIntent,
  counters,
  logger,
  context
}) {
  const cursor = Model.find(filter).select(projection).limit(AUDIT_BATCH_SIZE).cursor();
  for await (const record of cursor) {
    for (const item of getPendingItems(record) || []) {
      if (counters.processed + counters.failed >= AUDIT_BATCH_SIZE) return;
      const intent = item?.auditIntent || item;
      if (!intent) continue;
      try {
        await processIntent(record, item);
        counters.processed += 1;
      } catch (error) {
        counters.failed += 1;
        logger.error('audit_intent_persistence_deferred', error, {
          ...context(record, intent)
        });
      }
    }
  }
}

async function scanPendingAuditIntents(logger = operationalLogger) {
  const counters = { processed: 0, failed: 0 };
  await scanIntentSource({
    Model: Ticket,
    filter: { 'activities.auditIntent.eventKey': { $type: 'string' } },
    projection: '_id activities',
    getPendingItems: (ticket) => (ticket.activities || []).filter((activity) => activity.auditIntent),
    processIntent: processTicketIntent,
    counters,
    logger,
    context: (ticket, intent) => ({ resourceType: 'ticket', resourceId: intent.resourceId || ticket._id.toString() })
  });
  if (counters.processed + counters.failed < AUDIT_BATCH_SIZE) {
    await scanIntentSource({
      Model: TicketComment,
      filter: { 'auditIntent.eventKey': { $type: 'string' } },
      projection: '_id auditIntent',
      getPendingItems: (comment) => (comment.auditIntent ? [comment] : []),
      processIntent: (_record, comment) => processCommentIntent(comment),
      counters,
      logger,
      context: (comment, intent) => ({ resourceType: 'comment', resourceId: intent.resourceId || comment._id.toString() })
    });
  }
  for (const Model of [User, SlaPolicy]) {
    if (counters.processed + counters.failed >= AUDIT_BATCH_SIZE) break;
    await scanIntentSource({
      Model,
      filter: { 'auditIntents.eventKey': { $type: 'string' } },
      projection: '_id auditIntents',
      getPendingItems: (record) => record.auditIntents || [],
      processIntent: (record, intent) => processArrayIntent(Model, record, intent),
      counters,
      logger,
      context: (record, intent) => ({ resourceType: intent.resourceType, resourceId: intent.resourceId || record._id.toString() })
    });
  }
  return counters;
}

function safeSourceEvent(source, intent) {
  return { eventKey: intent.eventKey, source };
}

async function dispatchTicketAuditIntents(ticketId, logger = operationalLogger) {
  const ticket = await Ticket.findById(ticketId).select('_id activities');
  if (!ticket) return;
  for (const activity of ticket.activities || []) {
    if (!activity.auditIntent) continue;
    try {
      await processTicketIntent(ticket, activity);
    } catch (error) {
      logger.error('audit_intent_persistence_deferred', error, {
        ...safeSourceEvent('ticket', activity.auditIntent)
      });
    }
  }
}

async function dispatchCommentAuditIntent(commentId, logger = operationalLogger) {
  const comment = await TicketComment.findById(commentId).select('_id auditIntent');
  if (!comment?.auditIntent) return;
  try {
    await processCommentIntent(comment);
  } catch (error) {
    logger.error('audit_intent_persistence_deferred', error, {
      ...safeSourceEvent('comment', comment.auditIntent)
    });
  }
}

async function dispatchUserAuditIntents(userId, logger = operationalLogger) {
  const user = await User.findById(userId).select('_id auditIntents');
  if (!user) return;
  for (const intent of user.auditIntents || []) {
    try {
      await processArrayIntent(User, user, intent);
    } catch (error) {
      logger.error('audit_intent_persistence_deferred', error, {
        ...safeSourceEvent('user', intent)
      });
    }
  }
}

async function dispatchPolicyAuditIntents(policyId, logger = operationalLogger) {
  const policy = await SlaPolicy.findById(policyId).select('_id auditIntents');
  if (!policy) return;
  for (const intent of policy.auditIntents || []) {
    try {
      await processArrayIntent(SlaPolicy, policy, intent);
    } catch (error) {
      logger.error('audit_intent_persistence_deferred', error, {
        ...safeSourceEvent('sla_policy', intent)
      });
    }
  }
}

module.exports = {
  AUDIT_BATCH_SIZE,
  MAX_AUDIT_OFFSET,
  createAuditIntent,
  dispatchCommentAuditIntent,
  dispatchPolicyAuditIntents,
  dispatchTicketAuditIntents,
  dispatchUserAuditIntents,
  listAuditRecords,
  recordAuthenticationEvent,
  scanPendingAuditIntents,
  toPublicAuditRecord
};
