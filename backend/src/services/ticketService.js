const { randomBytes, randomUUID } = require('node:crypto');
const Ticket = require('../models/Ticket');
const User = require('../models/User');
const SlaPolicy = require('../models/SlaPolicy');
const AppError = require('../utils/AppError');
const {
  activeResolutionCycle,
  activitiesForBreach,
  createSlaTracking,
  dueResolutionBreach,
  dueResponseBreach,
  escalationRecord,
  publicSla
} = require('./ticketSla');
const notificationService = require('./notificationService');
const {
  accessFilter,
  isCurrentAssignee,
  ticketFilter,
  visibilityFilter
} = require('../utils/ticketAccess');
const { currentTicketVersion, ticketVersionFilter } = require('../utils/ticketVersion');

const BASE32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const MAX_ID_ATTEMPTS = 5;

// Encode 80 random bits as sixteen Crockford-base32 characters for a readable public ID.
function generateTicketId() {
  const bytes = randomBytes(10);
  let accumulator = 0;
  let bitCount = 0;
  let encoded = '';

  for (const byte of bytes) {
    accumulator = (accumulator << 8) | byte;
    bitCount += 8;
    while (bitCount >= 5) {
      bitCount -= 5;
      encoded += BASE32[(accumulator >> bitCount) & 31];
      accumulator &= (1 << bitCount) - 1;
    }
  }
  return `RN-${encoded}`;
}

function isTicketIdDuplicate(error) {
  return error.code === 11000
    && (error.keyPattern?.ticketId === 1 || /ticketId_unique|ticketId_1/.test(error.message));
}

function publicReference(reference, includeActive = false) {
  if (!reference) return null;
  const result = { id: reference.id || reference.toString() };
  if (reference.name) result.name = reference.name;
  if (reference.email) result.email = reference.email;
  if (reference.role) result.role = reference.role;
  if (includeActive && typeof reference.isActive === 'boolean') result.isActive = reference.isActive;
  return result;
}

function publicActivity(activity) {
  return {
    id: activity.id || activity._id?.toString(),
    eventType: activity.eventType,
    actorType: activity.actorType || (activity.actor ? 'user' : 'system'),
    actor: publicReference(activity.actor),
    occurredAt: activity.occurredAt,
    changes: (activity.changes || []).map((change) => ({
      field: change.field,
      previous: change.previous,
      next: change.next
    }))
  };
}

// Serialize only the ticket contract and safe user fields; legacy records expose an empty history.
function toPublicTicket(ticket, { includeActivities = true } = {}) {
  const result = {
    id: ticket.id,
    ticketId: ticket.ticketId,
    title: ticket.title,
    description: ticket.description,
    category: ticket.category,
    priority: ticket.priority,
    status: ticket.status,
    createdBy: publicReference(ticket.createdBy),
    assignee: publicReference(ticket.assignee, true),
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt,
    version: currentTicketVersion(ticket),
    sla: publicSla(ticket.sla)
  };
  if (includeActivities) result.activities = (ticket.activities || []).map(publicActivity);
  return result;
}

function makeActivity(eventType, actor, changes = [], occurredAt = new Date()) {
  return { eventType, actorType: 'user', actor: actor._id, occurredAt, changes };
}

function addNotificationIntent(activity, ticket, {
  type,
  message,
  recipientIds = [],
  audienceRoles = [],
  actorId = null
}) {
  activity.notificationIntent = notificationService.createNotificationIntent({
    eventKey: `ticket:${ticket._id}:activity:${randomUUID()}`,
    type,
    message,
    recipientIds,
    audienceRoles,
    excludedUserId: actorId,
    createdAt: activity.occurredAt
  });
  return activity;
}

async function attemptTicketNotificationDispatch(ticketId) {
  try {
    await notificationService.dispatchTicketIntents(ticketId);
  } catch (error) {
    // The ticket mutation already committed; leave its intent pending for the dispatcher retry.
    console.error('Ticket notification delivery deferred:', { ticketId, error });
  }
}

function populatedTicketQuery(query) {
  return query
    .populate('createdBy', 'name email role')
    .populate('assignee', 'name email role isActive')
    .populate('activities.actor', 'name role');
}

// Retry only a ticketId unique-index collision; unrelated database errors remain visible.
async function createTicket(content, user, now = new Date()) {
  const policy = await SlaPolicy.findOne({ priority: content.priority });
  if (!policy) throw new AppError(503, 'The SLA policy for this priority is unavailable.');
  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt += 1) {
    try {
      const ticket = await Ticket.create({
        ...content,
        ticketId: generateTicketId(),
        status: 'open',
        createdBy: user._id,
        assignee: null,
        sla: createSlaTracking(policy, now),
        activities: [makeActivity('ticket_created', user, [
          { field: 'title', previous: null, next: content.title },
          { field: 'description', previous: null, next: content.description },
          { field: 'category', previous: null, next: content.category },
          { field: 'priority', previous: null, next: content.priority },
          { field: 'status', previous: null, next: 'open' }
        ], now)]
      });
      const populated = await populatedTicketQuery(Ticket.findById(ticket._id));
      return toPublicTicket(populated);
    } catch (error) {
      if (!isTicketIdDuplicate(error)) throw error;
      if (attempt === MAX_ID_ATTEMPTS - 1) {
        throw new AppError(409, 'A unique ticket ID could not be allocated. Please try again.');
      }
    }
  }
  throw new AppError(409, 'A unique ticket ID could not be allocated. Please try again.');
}

async function listEligibleAssignees({ page, limit }) {
  const filter = { role: 'support_agent', isActive: true };
  const [agents, total] = await Promise.all([
    User.find(filter)
      .select('name email role isActive')
      .sort({ name: 1, _id: 1 })
      .skip((page - 1) * limit)
      .limit(limit),
    User.countDocuments(filter)
  ]);
  return {
    agents: agents.map((agent) => publicReference(agent, true)),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

// Use database-side role scopes: employees see owned tickets, agents see assigned or self-created tickets.
async function listTickets(user, { page, limit }) {
  const filter = visibilityFilter(user);
  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .select('-activities')
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('createdBy', 'name email role')
      .populate('assignee', 'name email role isActive'),
    Ticket.countDocuments(filter)
  ]);
  return {
    tickets: tickets.map((ticket) => toPublicTicket(ticket, { includeActivities: false })),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

async function getTicket(ticketId, user) {
  const ticket = await populatedTicketQuery(Ticket.findOne(ticketFilter(ticketId, user)));
  if (!ticket) throw new AppError(404, 'Ticket not found.');
  return toPublicTicket(ticket);
}

async function readTicketForMutation(ticketId, user) {
  const ticket = await populatedTicketQuery(Ticket.findOne(ticketFilter(ticketId, user)));
  if (!ticket) throw new AppError(404, 'Ticket not found.');
  return ticket;
}

function checkExpectedVersion(ticket, expectedVersion) {
  const currentVersion = currentTicketVersion(ticket);
  if (currentVersion !== expectedVersion) {
    throw new AppError(409, 'This ticket has changed. Reload it and retry your update.');
  }
}

// Commit business fields and their history entries together under an optimistic version check.
async function commitTicketMutation(
  ticket,
  user,
  expectedVersion,
  { set = {}, events = [], append = {}, arrayFilters = [] }
) {
  // The ticket version is the compare-and-swap boundary for both client mutations and monitor races.
  const clauses = [
    { _id: ticket._id },
    accessFilter(user),
    ticketVersionFilter(expectedVersion)
  ];
  const push = { activities: { $each: events } };
  for (const [field, values] of Object.entries(append)) {
    push[field] = { $each: Array.isArray(values) ? values : [values] };
  }
  const updateOptions = { returnDocument: 'after', runValidators: true };
  if (arrayFilters.length > 0) updateOptions.arrayFilters = arrayFilters;
  const updated = await populatedTicketQuery(Ticket.findOneAndUpdate(
    { $and: clauses },
    {
      $set: set,
      $push: push,
      $inc: { __v: 1 }
    },
    updateOptions
  ));
  if (!updated) {
    throw new AppError(409, 'This ticket has changed. Reload it and retry your update.');
  }
  return updated;
}

// Content updates accept only validated fields and log only actual field changes.
async function updateTicket(ticketId, content, user, expectedVersion) {
  const ticket = await readTicketForMutation(ticketId, user);
  checkExpectedVersion(ticket, expectedVersion);

  const editableFields = ['title', 'description', 'category', 'priority'];
  const changes = editableFields
    .filter((field) => Object.hasOwn(content, field) && content[field] !== ticket[field])
    .map((field) => ({ field, previous: ticket[field], next: content[field] }));
  if (changes.length === 0) return toPublicTicket(ticket);

  // SLA commitments stay bound to the creation-time snapshot even if displayed priority changes.
  const updated = await commitTicketMutation(ticket, user, expectedVersion, {
    set: Object.fromEntries(changes.map(({ field, next }) => [field, next])),
    events: [makeActivity('content_updated', user, changes)]
  });
  return toPublicTicket(updated);
}

function eligibleStatusTargets(user, ticket) {
  const currentStatus = ticket.status;
  const assignedToAgent = user.role === 'support_agent' && isCurrentAssignee(ticket, user);
  if (user.role === 'support_agent' && !assignedToAgent) return [];

  if (currentStatus === 'assigned') return ['in_progress'];
  if (currentStatus === 'in_progress') return ['pending', 'resolved'];
  if (currentStatus === 'pending') return ['in_progress', 'resolved'];
  if (currentStatus === 'resolved' && user.role !== 'support_agent') {
    return ['in_progress', 'closed'];
  }
  return [];
}

function statusEventType(previous, next) {
  if (previous === 'resolved' && next === 'in_progress') return 'reopened';
  if (next === 'closed') return 'closed';
  return 'status_changed';
}

async function updateTicketStatus(ticketId, nextStatus, user, expectedVersion, now = new Date()) {
  const ticket = await readTicketForMutation(ticketId, user);
  if (user.role === 'support_agent' && !isCurrentAssignee(ticket, user)) {
    throw new AppError(403, 'Only the assigned support agent can change this ticket status.');
  }
  checkExpectedVersion(ticket, expectedVersion);
  if (!eligibleStatusTargets(user, ticket).includes(nextStatus)) {
    throw new AppError(409, 'The ticket status transition is not permitted.');
  }

  // Late first responses and resolutions record their SLA breach with the user transition,
  // so a monitor tick cannot miss a breach that happens between scheduled scans.
  const events = [makeActivity(statusEventType(ticket.status, nextStatus), user, [
    { field: 'status', previous: ticket.status, next: nextStatus }
  ], now)];
  addNotificationIntent(events[0], ticket, {
    type: 'ticket_status_changed',
    message: `Ticket ${ticket.ticketId} status changed to ${nextStatus.replaceAll('_', ' ')}.`,
    recipientIds: [ticket.createdBy, ticket.assignee],
    actorId: user._id
  });
  const set = { status: nextStatus };
  const append = {};
  const arrayFilters = [];
  const escalations = [];

  if (ticket.sla && ticket.status === 'assigned' && nextStatus === 'in_progress') {
    set['sla.firstResponseAt'] = ticket.sla.firstResponseAt || now;
    const responseBreach = dueResponseBreach(ticket.sla, now);
    if (responseBreach) {
      set['sla.responseBreach'] = {
        deadlineAt: responseBreach.deadlineAt,
        detectedAt: responseBreach.detectedAt
      };
      escalations.push(escalationRecord(responseBreach));
      const breachEvents = activitiesForBreach(responseBreach);
      breachEvents[0].notificationIntent = notificationService.createSlaNotificationIntent(
        ticket,
        responseBreach
      );
      events.push(...breachEvents);
    }
  }

  if (ticket.sla && nextStatus === 'resolved') {
    const cycle = activeResolutionCycle(ticket.sla);
    if (cycle) {
      const cycleFilter = {
        'slaCycle.cycleNumber': cycle.cycleNumber,
        'slaCycle.resolvedAt': null
      };
      set['sla.resolutionCycles.$[slaCycle].resolvedAt'] = now;
      const resolutionBreach = dueResolutionBreach(ticket.sla, now);
      if (resolutionBreach) {
        set['sla.resolutionCycles.$[slaCycle].breach'] = {
          deadlineAt: resolutionBreach.deadlineAt,
          detectedAt: resolutionBreach.detectedAt
        };
        escalations.push(escalationRecord(resolutionBreach));
        const breachEvents = activitiesForBreach(resolutionBreach);
        breachEvents[0].notificationIntent = notificationService.createSlaNotificationIntent(
          ticket,
          resolutionBreach
        );
        events.push(...breachEvents);
      }
      arrayFilters.push(cycleFilter);
    }
  }

  if (ticket.sla && ticket.status === 'resolved' && nextStatus === 'in_progress') {
    // Reopen only the resolution clock; never reset first-response data or previous cycle history.
    const previousCycle = ticket.sla.resolutionCycles.at(-1);
    const policy = ticket.sla.policySnapshot;
    append['sla.resolutionCycles'] = {
      cycleNumber: (previousCycle?.cycleNumber || 0) + 1,
      startedAt: now,
      deadlineAt: new Date(now.getTime() + policy.resolutionTimeMinutes * 60_000),
      resolvedAt: null,
      breach: null
    };
  }
  if (escalations.length > 0) append['sla.escalations'] = escalations;

  const updated = await commitTicketMutation(ticket, user, expectedVersion, {
    set,
    events,
    append,
    arrayFilters
  });
  await attemptTicketNotificationDispatch(ticket._id);
  return toPublicTicket(updated);
}

function assigneeSnapshot(assignee) {
  return {
    id: assignee.id,
    name: assignee.name,
    email: assignee.email,
    role: assignee.role,
    isActive: assignee.isActive
  };
}

async function assignTicket(ticketId, assigneeId, user, expectedVersion) {
  const ticket = await readTicketForMutation(ticketId, user);
  checkExpectedVersion(ticket, expectedVersion);
  if (ticket.status === 'closed' || ticket.status === 'resolved') {
    throw new AppError(409, 'Reopen a resolved ticket before assigning it; closed tickets cannot be assigned.');
  }

  const assignee = await User.findOne({
    _id: assigneeId,
    role: 'support_agent',
    isActive: true
  }).select('name email role isActive');
  if (!assignee) {
    throw new AppError(409, 'The selected assignee is not an active support agent.');
  }
  if (ticket.assignee?._id?.toString() === assignee._id.toString()) {
    throw new AppError(409, 'The ticket is already assigned to this support agent.');
  }

  const previousAssignee = ticket.assignee ? assigneeSnapshot(ticket.assignee) : null;
  const nextAssignee = assigneeSnapshot(assignee);
  const occurredAt = new Date();
  const assignmentEvent = makeActivity(
    previousAssignee ? 'reassigned' : 'assigned',
    user,
    [{ field: 'assignee', previous: previousAssignee, next: nextAssignee }],
    occurredAt
  );
  addNotificationIntent(assignmentEvent, ticket, {
    type: previousAssignee ? 'ticket_reassigned' : 'ticket_assigned',
    message: previousAssignee
      ? `Ticket ${ticket.ticketId} was reassigned.`
      : `Ticket ${ticket.ticketId} was assigned.`,
    recipientIds: [assignee._id, ticket.createdBy],
    actorId: user._id
  });
  const events = [assignmentEvent];
  const set = { assignee: assignee._id };
  if (ticket.status !== 'assigned') {
    set.status = 'assigned';
    events.push(makeActivity('status_changed', user, [
      { field: 'status', previous: ticket.status, next: 'assigned' }
    ], occurredAt));
  }

  const updated = await commitTicketMutation(ticket, user, expectedVersion, { set, events });
  await attemptTicketNotificationDispatch(ticket._id);
  return toPublicTicket(updated);
}

module.exports = {
  assignTicket,
  createTicket,
  generateTicketId,
  getTicket,
  listEligibleAssignees,
  listTickets,
  toPublicTicket,
  updateTicket,
  updateTicketStatus
};
