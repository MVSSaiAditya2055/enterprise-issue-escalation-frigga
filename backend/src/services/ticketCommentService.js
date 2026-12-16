const mongoose = require('mongoose');
const Ticket = require('../models/Ticket');
const TicketComment = require('../models/TicketComment');
const AppError = require('../utils/AppError');
const { ticketFilter } = require('../utils/ticketAccess');
const notificationService = require('./notificationService');
const { SUPPORT_ROLES } = require('../utils/notificationTypes');
const { createAuditIntent } = require('../utils/auditEvents');
const { dispatchCommentAuditIntent } = require('./auditService');
const { operationalLogger } = require('../utils/operationalLogger');

function publicComment(comment) {
  return {
    id: comment.id || comment._id.toString(),
    ticketId: comment.ticketId,
    author: comment.author ? {
      id: comment.author.id || comment.author._id.toString(),
      name: comment.author.name,
      role: comment.author.role
    } : null,
    content: comment.content,
    visibility: comment.visibility,
    createdAt: comment.createdAt
  };
}

async function getVisibleTicket(ticketId, user) {
  const ticket = await Ticket.findOne(ticketFilter(ticketId, user))
    .select('_id ticketId status createdBy assignee');
  if (!ticket) throw new AppError(404, 'Ticket not found.');
  return ticket;
}

async function listComments(ticketId, user, { page, limit }) {
  const ticket = await getVisibleTicket(ticketId, user);
  const filter = { ticket: ticket._id };
  if (user.role === 'employee') filter.visibility = 'public';
  const [comments, total] = await Promise.all([
    TicketComment.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('author', 'name role'),
    TicketComment.countDocuments(filter)
  ]);
  return {
    comments: comments.map((comment) => publicComment({ ...comment.toObject(), ticketId: ticket.ticketId })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

async function createComment(ticketId, user, { content, visibility }) {
  const ticket = await getVisibleTicket(ticketId, user);
  if (ticket.status === 'closed') {
    throw new AppError(409, 'Closed tickets are read-only and do not accept new comments.');
  }
  if (visibility === 'internal' && !SUPPORT_ROLES.includes(user.role)) {
    throw new AppError(403, 'Only authorized support staff can create internal notes.');
  }

  const commentId = new mongoose.Types.ObjectId();
  const createdAt = new Date();
  const recipientIds = visibility === 'public'
    ? [ticket.createdBy, ticket.assignee]
    : [];
  const intent = notificationService.createNotificationIntent({
    eventKey: `comment:${commentId.toString()}`,
    type: visibility === 'internal' ? 'internal_note' : 'public_comment',
    message: visibility === 'internal'
      ? `An internal note was added to ticket ${ticket.ticketId}.`
      : `A public comment was added to ticket ${ticket.ticketId}.`,
    recipientIds,
    audienceRoles: visibility === 'internal' ? SUPPORT_ROLES : [],
    excludedUserId: user._id,
    createdAt: new Date()
  });
  const comment = await TicketComment.create({
    _id: commentId,
    ticket: ticket._id,
    author: user._id,
    content,
    visibility,
    createdAt,
    notificationIntent: intent,
    auditIntent: createAuditIntent({
      eventKey: `comment:${commentId.toString()}:audit`,
      action: visibility === 'internal' ? 'comment.internal_note_created' : 'comment.public_created',
      actorType: 'authenticated_user',
      actorId: user._id,
      resourceType: 'comment',
      resourceId: commentId,
      occurredAt: createdAt,
      source: 'api',
      parentResourceId: ticket.ticketId
    })
  });

  try {
    await dispatchCommentAuditIntent(comment._id);
  } catch (error) {
    operationalLogger.error('comment_audit_persistence_deferred', error, {
      commentId: comment._id.toString()
    });
  }
  await notificationService.dispatchCommentIntent(comment._id);
  return publicComment({
    _id: comment._id,
    ticketId: ticket.ticketId,
    author: user,
    content: comment.content,
    visibility: comment.visibility,
    createdAt: comment.createdAt
  });
}

module.exports = { createComment, listComments, publicComment };
