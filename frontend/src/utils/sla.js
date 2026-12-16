function isDue(deadlineAt, now) {
  return deadlineAt && new Date(deadlineAt).getTime() <= new Date(now).getTime();
}

export function getSlaIndicators(sla, status, now = new Date()) {
  if (!sla) {
    return { available: false, response: null, resolution: null, escalated: false };
  }

  const response = sla.responseBreach
    ? 'breached'
    : sla.firstResponseAt
      ? 'met'
      : isDue(sla.responseDeadlineAt, now) ? 'overdue' : 'on_track';

  const cycles = sla.resolutionCycles || [];
  const currentCycle = cycles.at(-1);
  const resolution = !currentCycle
    ? 'unavailable'
    : currentCycle.breach
      ? 'breached'
      : currentCycle.resolvedAt || ['resolved', 'closed'].includes(status)
        ? 'met'
        : isDue(currentCycle.deadlineAt, now) ? 'overdue' : 'on_track';

  return {
    available: true,
    response,
    resolution,
    escalated: (sla.escalations || []).length > 0
  };
}

export function formatSlaState(state) {
  const labels = {
    breached: 'Breached',
    overdue: 'Overdue',
    met: 'Met',
    on_track: 'On track',
    unavailable: 'Unavailable'
  };
  return labels[state] || 'Unavailable';
}
