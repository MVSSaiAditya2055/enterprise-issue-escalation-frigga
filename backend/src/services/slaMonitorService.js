const Ticket = require('../models/Ticket');
const notificationService = require('./notificationService');
const {
  activeResolutionCycle,
  activitiesForBreach,
  dueResolutionBreach,
  dueResponseBreach,
  escalationRecord
} = require('./ticketSla');
const { currentTicketVersion, ticketVersionFilter } = require('../utils/ticketVersion');
const { addAuditIntentsToBreachActivities } = require('./ticketSla');
const { operationalLogger } = require('../utils/operationalLogger');

const RESPONSE_STATUSES = ['open', 'assigned'];
const RESOLUTION_STATUSES = ['open', 'assigned', 'in_progress', 'pending'];

async function persistResponseBreach(ticket, breach) {
  // Compare version, status, deadline, and unset breach together so a concurrent response wins cleanly.
  const activities = addAuditIntentsToBreachActivities(
    activitiesForBreach(breach),
    ticket,
    breach
  );
  activities[0].notificationIntent = notificationService.createSlaNotificationIntent(ticket, breach);
  const updated = await Ticket.findOneAndUpdate(
    {
      $and: [
        { _id: ticket._id },
        ticketVersionFilter(currentTicketVersion(ticket)),
        { status: ticket.status },
        { status: { $in: RESPONSE_STATUSES } },
        { 'sla.responseDeadlineAt': breach.deadlineAt },
        { 'sla.firstResponseAt': null },
        { 'sla.responseBreach': null }
      ]
    },
    {
      $set: {
        'sla.responseBreach': {
          deadlineAt: breach.deadlineAt,
          detectedAt: breach.detectedAt
        }
      },
      $push: {
        activities: { $each: activities },
        'sla.escalations': { $each: [escalationRecord(breach)] }
      },
      $inc: { __v: 1 }
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (updated) await attemptNotificationDispatch(ticket._id);
  return Boolean(updated);
}

async function persistResolutionBreach(ticket, cycle, breach) {
  // Match the exact still-active cycle; an update/reopen racing this scan invalidates its snapshot.
  const activities = addAuditIntentsToBreachActivities(
    activitiesForBreach(breach),
    ticket,
    breach
  );
  activities[0].notificationIntent = notificationService.createSlaNotificationIntent(ticket, breach);
  const updated = await Ticket.findOneAndUpdate(
    {
      $and: [
        { _id: ticket._id },
        ticketVersionFilter(currentTicketVersion(ticket)),
        { status: ticket.status },
        { status: { $in: RESOLUTION_STATUSES } },
        {
          'sla.resolutionCycles': {
            $elemMatch: {
              cycleNumber: cycle.cycleNumber,
              deadlineAt: cycle.deadlineAt,
              resolvedAt: null,
              breach: null
            }
          }
        }
      ]
    },
    {
      $set: {
        'sla.resolutionCycles.$.breach': {
          deadlineAt: breach.deadlineAt,
          detectedAt: breach.detectedAt
        }
      },
      $push: {
        activities: { $each: activities },
        'sla.escalations': { $each: [escalationRecord(breach)] }
      },
      $inc: { __v: 1 }
    },
    { returnDocument: 'after', runValidators: true }
  );
  if (updated) await attemptNotificationDispatch(ticket._id);
  return Boolean(updated);
}

async function attemptNotificationDispatch(ticketId) {
  try {
    await notificationService.dispatchTicketIntents(ticketId);
  } catch (error) {
    // Breach persistence is authoritative; the pending activity intent remains retryable.
    operationalLogger.error('sla_notification_delivery_deferred', error, { ticketId: ticketId.toString() });
  }
}

async function scanDueTickets(now) {
  let responseBreaches = 0;
  let resolutionBreaches = 0;

  // Indexed cursors bound memory use even when a backlog contains many overdue tickets.
  const responseCandidates = Ticket.find({
    status: { $in: RESPONSE_STATUSES },
    'sla.responseDeadlineAt': { $lte: now },
    'sla.firstResponseAt': null,
    'sla.responseBreach': null
  }).select('_id __v status sla ticketId createdBy assignee').cursor();

  for await (const ticket of responseCandidates) {
    const breach = dueResponseBreach(ticket.sla, now);
    if (breach && await persistResponseBreach(ticket, breach)) responseBreaches += 1;
  }

  const resolutionCandidates = Ticket.find({
    status: { $in: RESOLUTION_STATUSES },
    'sla.resolutionCycles': {
      $elemMatch: { deadlineAt: { $lte: now }, resolvedAt: null, breach: null }
    }
  }).select('_id __v status sla ticketId createdBy assignee').cursor();

  for await (const ticket of resolutionCandidates) {
    const cycle = activeResolutionCycle(ticket.sla);
    const breach = dueResolutionBreach(ticket.sla, now);
    if (cycle && breach && await persistResolutionBreach(ticket, cycle, breach)) {
      resolutionBreaches += 1;
    }
  }
  return { responseBreaches, resolutionBreaches };
}

// Expose the scanner and timer lifecycle separately so tests can inject time and scheduling.
function createSlaMonitor({
  intervalMs,
  clock = () => new Date(),
  logger = operationalLogger,
  scan = scanDueTickets,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval
}) {
  if (!Number.isSafeInteger(intervalMs) || intervalMs < 1) {
    throw new TypeError('A positive integer SLA monitor interval is required.');
  }
  let timer = null;
  let inFlight = null;
  let stopped = false;

  function runOnce() {
    if (stopped) return Promise.resolve({ stopped: true });
    // Share one promise across timer/manual triggers so this process never overlaps scans.
    if (inFlight) return inFlight;

    inFlight = Promise.resolve()
      .then(() => scan(new Date(clock())))
      .catch((error) => {
        logger.error('sla_monitor_run_failed', error, { component: 'sla_monitor' });
        return { error };
      })
      .finally(() => { inFlight = null; });
    return inFlight;
  }

  function start() {
    if (timer) return;
    stopped = false;
    timer = setIntervalFn(() => { void runOnce(); }, intervalMs);
    timer.unref?.();
    void runOnce();
  }

  async function stop() {
    stopped = true;
    if (timer) clearIntervalFn(timer);
    timer = null;
    // Let an active cursor/update finish before the caller disconnects MongoDB.
    if (inFlight) await inFlight;
  }

  return { runOnce, start, stop };
}

module.exports = { createSlaMonitor, scanDueTickets };
