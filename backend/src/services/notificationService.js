const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');
const Notification = require('../models/Notification');
const Ticket = require('../models/Ticket');
const TicketComment = require('../models/TicketComment');
const User = require('../models/User');
const AppError = require('../utils/AppError');
const { canAccessTicket } = require('../utils/ticketAccess');
const { NOTIFICATION_TYPES, SUPPORT_ROLES } = require('../utils/notificationTypes');
const { operationalLogger } = require('../utils/operationalLogger');

function normalizedIds(values = []) {
  return [...new Set(values.filter(Boolean).map((value) => (
    (value._id || value).toString()
  )))];
}

function createNotificationIntent({
  eventKey = `event:${randomUUID()}`,
  type,
  message,
  recipientIds = [],
  audienceRoles = [],
  excludedUserId = null,
  createdAt = new Date()
}) {
  if (!NOTIFICATION_TYPES.includes(type)) throw new TypeError('Unknown notification event type.');
  return {
    eventKey,
    type,
    message,
    recipientIds: normalizedIds(recipientIds),
    audienceRoles: [...new Set(audienceRoles)],
    excludedUserId: excludedUserId ? (excludedUserId._id || excludedUserId).toString() : null,
    createdAt: new Date(createdAt)
  };
}

function createSlaNotificationIntent(ticket, breach) {
  const reason = breach.reason === 'response' ? 'Response' : 'Resolution';
  const cycleSuffix = breach.cycleNumber === null ? '' : `:${breach.cycleNumber}`;
  const eventKey = `ticket:${ticket._id}:sla:${breach.reason}${cycleSuffix}`;
  return createNotificationIntent({
    eventKey,
    type: 'sla_escalated',
    message: `${reason} SLA was breached and ticket ${ticket.ticketId} was escalated.`,
    recipientIds: [ticket.createdBy, ticket.assignee],
    audienceRoles: ['administrator', 'support_manager'],
    createdAt: breach.detectedAt
  });
}

function ticketVisibilityStages(user) {
  const userId = new mongoose.Types.ObjectId((user._id || user.id).toString());
  const stages = [
    {
      $lookup: {
        from: Ticket.collection.name,
        localField: 'ticket',
        foreignField: '_id',
        as: 'relatedTicket'
      }
    },
    { $unwind: '$relatedTicket' }
  ];

  if (user.role === 'employee') {
    stages.push(
      { $match: { 'relatedTicket.createdBy': userId, type: { $ne: 'internal_note' } } }
    );
  } else if (user.role === 'support_agent') {
    stages.push({
      $match: {
        $or: [
          { 'relatedTicket.assignee': userId },
          { 'relatedTicket.createdBy': userId }
        ]
      }
    });
  } else if (!['administrator', 'support_manager'].includes(user.role)) {
    stages.push({ $match: { _id: null } });
  }
  return stages;
}

function notificationPipeline(user, match, tail = []) {
  return [
    { $match: { recipient: user._id, ...match } },
    ...ticketVisibilityStages(user),
    ...tail
  ];
}

function safeNotification(row) {
  return {
    id: row._id.toString(),
    type: row.type,
    message: row.message,
    ticketId: row.relatedTicket?.ticketId || row.ticketId,
    createdAt: row.createdAt,
    readAt: row.readAt || null,
    isRead: Boolean(row.readAt)
  };
}

async function insertNotificationOnce(notification) {
  try {
    await Notification.updateOne(
      { recipient: notification.recipient, eventKey: notification.eventKey },
      { $setOnInsert: notification },
      { upsert: true, runValidators: true }
    );
  } catch (error) {
    if (error.code !== 11000) throw error;
    const alreadyCreated = await Notification.exists({
      recipient: notification.recipient,
      eventKey: notification.eventKey
    });
    if (!alreadyCreated) throw error;
  }
}

async function deliverIntent(intent, ticket, authorId = null) {
  if (!intent || !ticket) return;
  const roles = [...new Set(intent.audienceRoles || [])];
  if (roles.some((role) => !SUPPORT_ROLES.includes(role))) {
    throw new TypeError('Notification intent contains an invalid recipient role.');
  }
  const recipientIds = normalizedIds(intent.recipientIds);
  const audience = roles.length
    ? await User.find({ role: { $in: roles }, isActive: true }).select('_id role isActive')
    : [];
  const candidates = new Map();
  for (const id of recipientIds) {
    candidates.set(id, null);
  }
  for (const user of audience) {
    candidates.set(user._id.toString(), user);
  }

  const missingUsers = [...candidates.entries()]
    .filter(([, user]) => !user)
    .map(([id]) => id);
  if (missingUsers.length) {
    const users = await User.find({ _id: { $in: missingUsers }, isActive: true })
      .select('_id role isActive');
    for (const user of users) candidates.set(user._id.toString(), user);
  }

  const excluded = intent.excludedUserId?.toString() || authorId?.toString();
  for (const [recipientId, recipient] of candidates) {
    if (!recipient || recipient.isActive !== true || recipientId === excluded) continue;
    if (!canAccessTicket(ticket, recipient)) continue;
    if (intent.type === 'internal_note' && !SUPPORT_ROLES.includes(recipient.role)) continue;
    await insertNotificationOnce({
      recipient: recipient._id,
      eventKey: intent.eventKey,
      type: intent.type,
      message: intent.message,
      ticket: ticket._id,
      createdAt: intent.createdAt
    });
  }
}

async function removeTicketIntent(ticketId, eventKey) {
  await Ticket.updateOne(
    {
      _id: ticketId,
      activities: { $elemMatch: { 'notificationIntent.eventKey': eventKey } }
    },
    { $unset: { 'activities.$[activity].notificationIntent': '' } },
    { arrayFilters: [{ 'activity.notificationIntent.eventKey': eventKey }] }
  );
}

async function processTicketIntent(ticket, activity) {
  const intent = activity.notificationIntent;
  if (!intent) return;
  // Re-read the ticket immediately before dispatch so stale assignees or role changes cannot retain access.
  const currentTicket = await Ticket.findOne({
    _id: ticket._id,
    activities: { $elemMatch: { 'notificationIntent.eventKey': intent.eventKey } }
  }).select('_id ticketId createdBy assignee');
  if (!currentTicket) return;
  await deliverIntent(intent, currentTicket);
  // Remove completed delivery metadata; the activity and unique notification keys remain durable.
  await removeTicketIntent(currentTicket._id, intent.eventKey);
}

async function processCommentIntent(comment) {
  const intent = comment.notificationIntent;
  if (!intent) return;
  // Re-read source and ticket state so delayed notes are delivered only to currently authorized users.
  const currentComment = await TicketComment.findOne({
    _id: comment._id,
    'notificationIntent.eventKey': intent.eventKey
  }).select('_id ticket author notificationIntent');
  if (!currentComment) return;
  const ticket = await Ticket.findById(currentComment.ticket)
    .select('_id ticketId createdBy assignee');
  if (ticket) {
    await deliverIntent(currentComment.notificationIntent, ticket, currentComment.author);
  }
  await TicketComment.updateOne(
    { _id: currentComment._id, 'notificationIntent.eventKey': intent.eventKey },
    { $unset: { notificationIntent: '' } }
  );
}

async function scanPendingNotifications(logger = operationalLogger) {
  let processed = 0;
  let failed = 0;
  const tickets = Ticket.find({ 'activities.notificationIntent.eventKey': { $type: 'string' } })
    .select('_id ticketId createdBy assignee activities')
    .cursor();
  for await (const ticket of tickets) {
    for (const activity of ticket.activities || []) {
      if (!activity.notificationIntent) continue;
      try {
        await processTicketIntent(ticket, activity);
        processed += 1;
      } catch (error) {
        failed += 1;
        logger.error('ticket_notification_delivery_deferred', error, {
          ticketId: ticket.ticketId,
          eventKey: activity.notificationIntent.eventKey
        });
      }
    }
  }

  const comments = TicketComment.find({ 'notificationIntent.eventKey': { $type: 'string' } })
    .select('_id ticket author notificationIntent')
    .cursor();
  for await (const comment of comments) {
    try {
      await processCommentIntent(comment);
      processed += 1;
    } catch (error) {
      failed += 1;
      logger.error('comment_notification_delivery_deferred', error, {
        commentId: comment.id,
        eventKey: comment.notificationIntent?.eventKey
      });
    }
  }
  return { processed, failed };
}

async function dispatchTicketIntents(ticketId, logger = operationalLogger) {
  const ticket = await Ticket.findById(ticketId).select('_id ticketId createdBy assignee activities');
  if (!ticket) return;
  for (const activity of ticket.activities || []) {
    if (!activity.notificationIntent) continue;
    try {
      await processTicketIntent(ticket, activity);
    } catch (error) {
      logger.error('ticket_notification_delivery_deferred', error, {
        ticketId: ticket.ticketId,
        eventKey: activity.notificationIntent.eventKey
      });
    }
  }
}

async function dispatchCommentIntent(commentId, logger = operationalLogger) {
  try {
    const comment = await TicketComment.findById(commentId)
      .select('_id ticket author notificationIntent');
    if (comment?.notificationIntent) await processCommentIntent(comment);
  } catch (error) {
    logger.error('comment_notification_delivery_deferred', error, { commentId: commentId.toString() });
  }
}

async function listNotifications(user, { page, limit }) {
  const [result = { notifications: [], total: [] }] = await Notification.aggregate(
    notificationPipeline(user, {}, [
      { $sort: { createdAt: -1, _id: -1 } },
      {
        $facet: {
          notifications: [
            { $skip: (page - 1) * limit },
            { $limit: limit },
            {
              $project: {
                type: 1,
                message: 1,
                createdAt: 1,
                readAt: 1,
                'relatedTicket.ticketId': 1
              }
            }
          ],
          total: [{ $count: 'count' }]
        }
      }
    ])
  );
  return {
    notifications: result.notifications.map(safeNotification),
    pagination: {
      page,
      limit,
      total: result.total[0]?.count || 0,
      pages: Math.ceil((result.total[0]?.count || 0) / limit)
    }
  };
}

async function unreadCount(user) {
  const [result] = await Notification.aggregate(
    notificationPipeline(user, { readAt: null }, [{ $count: 'count' }])
  );
  return result?.count || 0;
}

async function visibleNotification(user, notificationId) {
  const [row] = await Notification.aggregate(
    notificationPipeline(user, { _id: new mongoose.Types.ObjectId(notificationId) }, [
      {
        $project: {
          type: 1,
          message: 1,
          createdAt: 1,
          readAt: 1,
          'relatedTicket.ticketId': 1
        }
      },
      { $limit: 1 }
    ])
  );
  return row || null;
}

async function markNotificationRead(user, notificationId, now = new Date()) {
  const current = await visibleNotification(user, notificationId);
  if (!current) throw new AppError(404, 'Notification not found.');
  if (!current.readAt) {
    await Notification.updateOne(
      { _id: notificationId, recipient: user._id, readAt: null },
      { $set: { readAt: now } }
    );
  }
  const updated = await visibleNotification(user, notificationId);
  if (!updated) throw new AppError(404, 'Notification not found.');
  return safeNotification(updated);
}

async function markAllNotificationsRead(user, now = new Date()) {
  const cursor = Notification.aggregate(
    notificationPipeline(user, { readAt: null }, [{ $project: { _id: 1 } }])
  ).cursor({ batchSize: 500 });
  let batch = [];
  let modifiedCount = 0;
  for await (const notification of cursor) {
    batch.push(notification._id);
    if (batch.length === 500) {
      const result = await Notification.updateMany(
        { recipient: user._id, readAt: null, _id: { $in: batch } },
        { $set: { readAt: now } }
      );
      modifiedCount += result.modifiedCount;
      batch = [];
    }
  }
  if (batch.length) {
    const result = await Notification.updateMany(
      { recipient: user._id, readAt: null, _id: { $in: batch } },
      { $set: { readAt: now } }
    );
    modifiedCount += result.modifiedCount;
  }
  return { modifiedCount };
}

module.exports = {
  createNotificationIntent,
  createSlaNotificationIntent,
  dispatchCommentIntent,
  dispatchTicketIntents,
  listNotifications,
  markAllNotificationsRead,
  markNotificationRead,
  scanPendingNotifications,
  unreadCount
};
