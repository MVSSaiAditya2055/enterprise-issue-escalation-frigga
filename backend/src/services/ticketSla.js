const MINUTE_MS = 60_000;
const { createAuditIntent } = require('../utils/auditEvents');

function addMinutes(date, minutes) {
  // SLA minutes are elapsed UTC time, not business hours or local wall-clock periods.
  return new Date(date.getTime() + minutes * MINUTE_MS);
}

function createSlaTracking(policy, createdAt) {
  // Pin both clocks to the policy read at creation so later policy/priority edits cannot rewrite commitments.
  const startedAt = new Date(createdAt);
  return {
    policySnapshot: {
      priority: policy.priority,
      responseTimeMinutes: policy.responseTimeMinutes,
      resolutionTimeMinutes: policy.resolutionTimeMinutes,
      policyVersion: Number.isSafeInteger(policy.__v) ? policy.__v : 0,
      capturedAt: startedAt
    },
    responseDeadlineAt: addMinutes(startedAt, policy.responseTimeMinutes),
    firstResponseAt: null,
    responseBreach: null,
    resolutionCycles: [{
      cycleNumber: 1,
      startedAt,
      deadlineAt: addMinutes(startedAt, policy.resolutionTimeMinutes),
      resolvedAt: null,
      breach: null
    }],
    escalations: []
  };
}

function activeResolutionCycle(sla) {
  // A reopen appends a cycle; only the newest unresolved cycle is eligible for resolution monitoring.
  const cycles = sla?.resolutionCycles || [];
  const current = cycles.at(-1);
  return current && !current.resolvedAt ? current : null;
}

function dueResponseBreach(sla, now) {
  if (!sla || sla.firstResponseAt || sla.responseBreach) return null;
  if (new Date(sla.responseDeadlineAt).getTime() > now.getTime()) return null;
  // Preserve the contractual deadline separately from when a request or scan notices the miss.
  return {
    reason: 'response',
    cycleNumber: null,
    deadlineAt: new Date(sla.responseDeadlineAt),
    detectedAt: new Date(now)
  };
}

function dueResolutionBreach(sla, now) {
  const cycle = activeResolutionCycle(sla);
  if (!cycle || cycle.breach) return null;
  if (new Date(cycle.deadlineAt).getTime() > now.getTime()) return null;
  // Cycle identity lets a reopened ticket breach a new deadline without duplicating an older breach.
  return {
    reason: 'resolution',
    cycleNumber: cycle.cycleNumber,
    deadlineAt: new Date(cycle.deadlineAt),
    detectedAt: new Date(now)
  };
}

function makeSystemActivity(eventType, breach, occurredAt) {
  const field = eventType === 'ticket_escalated'
    ? 'escalation'
    : breach.reason === 'response' ? 'responseSlaBreach' : 'resolutionSlaBreach';
  return {
    eventType,
    actorType: 'system',
    actor: null,
    occurredAt: new Date(occurredAt),
    changes: [{
      field,
      previous: null,
      next: {
        cycleNumber: breach.cycleNumber,
        deadlineAt: breach.deadlineAt,
        detectedAt: breach.detectedAt
      }
    }]
  };
}

function escalationRecord(breach) {
  return {
    reason: breach.reason,
    cycleNumber: breach.cycleNumber,
    deadlineAt: breach.deadlineAt,
    detectedAt: breach.detectedAt,
    escalatedAt: breach.detectedAt
  };
}

function activitiesForBreach(breach) {
  return [
    makeSystemActivity(
      breach.reason === 'response' ? 'response_sla_breached' : 'resolution_sla_breached',
      breach,
      breach.detectedAt
    ),
    makeSystemActivity('ticket_escalated', breach, breach.detectedAt)
  ];
}

function addAuditIntentsToBreachActivities(activities, ticket, breach, source = 'sla_monitor') {
  if (!ticket) return activities;
  const cycleKey = breach.cycleNumber === null ? 'response' : `resolution-${breach.cycleNumber}`;
  const common = {
    actorType: 'system',
    actorId: null,
    resourceType: 'ticket',
    resourceId: ticket.ticketId,
    occurredAt: breach.detectedAt,
    source,
    reason: breach.reason,
    cycleNumber: breach.cycleNumber,
    deadlineAt: breach.deadlineAt,
    detectedAt: breach.detectedAt
  };
  activities[0].auditIntent = createAuditIntent({
    ...common,
    eventKey: `ticket:${ticket._id}:sla:${cycleKey}:breach`,
    action: breach.reason === 'response' ? 'sla.response_breached' : 'sla.resolution_breached'
  });
  activities[1].auditIntent = createAuditIntent({
    ...common,
    eventKey: `ticket:${ticket._id}:sla:${cycleKey}:escalated`,
    action: 'sla.escalated'
  });
  return activities;
}

function publicSla(sla) {
  if (!sla) return null;
  const snapshot = sla.policySnapshot;
  return {
    policySnapshot: {
      priority: snapshot.priority,
      responseTimeMinutes: snapshot.responseTimeMinutes,
      resolutionTimeMinutes: snapshot.resolutionTimeMinutes,
      policyVersion: snapshot.policyVersion,
      capturedAt: snapshot.capturedAt
    },
    responseDeadlineAt: sla.responseDeadlineAt,
    firstResponseAt: sla.firstResponseAt || null,
    responseBreach: sla.responseBreach ? {
      deadlineAt: sla.responseBreach.deadlineAt,
      detectedAt: sla.responseBreach.detectedAt
    } : null,
    resolutionCycles: (sla.resolutionCycles || []).map((cycle) => ({
      cycleNumber: cycle.cycleNumber,
      startedAt: cycle.startedAt,
      deadlineAt: cycle.deadlineAt,
      resolvedAt: cycle.resolvedAt || null,
      breach: cycle.breach ? {
        deadlineAt: cycle.breach.deadlineAt,
        detectedAt: cycle.breach.detectedAt
      } : null
    })),
    escalations: (sla.escalations || []).map((record) => ({
      reason: record.reason,
      cycleNumber: record.cycleNumber,
      deadlineAt: record.deadlineAt,
      detectedAt: record.detectedAt,
      escalatedAt: record.escalatedAt
    }))
  };
}

module.exports = {
  activeResolutionCycle,
  activitiesForBreach,
  addAuditIntentsToBreachActivities,
  createSlaTracking,
  dueResolutionBreach,
  dueResponseBreach,
  escalationRecord,
  publicSla
};
