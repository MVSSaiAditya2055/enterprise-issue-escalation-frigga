const Ticket = require('../models/Ticket');
const User = require('../models/User');
const { toPublicTicket } = require('./ticketService');
const {
  aggregationVisibilityFilter,
  userObjectId,
  visibilityFilter
} = require('../utils/ticketAccess');

const ACTIVE_STATUSES = ['open', 'assigned', 'in_progress', 'pending'];
const PRIORITIES = ['low', 'medium', 'high', 'urgent'];
const STATUSES = ['open', 'assigned', 'in_progress', 'pending', 'resolved', 'closed'];
const CATEGORIES = ['account_access', 'hardware', 'software', 'network', 'other'];
const MAX_APPROACHING_MS = 24 * 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const RECENT_TICKET_LIMIT = 5;
const ATTENTION_TICKET_LIMIT = 10;

function notNull(expression) {
  return { $ne: [{ $ifNull: [expression, null] }, null] };
}

function responseStateExpression(now) {
  // Match the monitor's due boundary: a response at the deadline is already late.
  const completed = notNull('$sla.firstResponseAt');
  const hasBreach = notNull('$sla.responseBreach');
  return {
    $switch: {
      branches: [
        {
          case: completed,
          then: {
            $cond: [
              { $or: [hasBreach, { $gte: ['$sla.firstResponseAt', '$sla.responseDeadlineAt'] }] },
              'completed-late',
              'completed-on-time'
            ]
          }
        },
        {
          case: { $or: [hasBreach, { $lte: ['$sla.responseDeadlineAt', now] }] },
          then: 'outstanding-overdue'
        }
      ],
      default: 'outstanding-pending'
    }
  };
}

function responseApproachingExpression(now) {
  // Use the captured policy duration, not a later policy edit, and cap the window at 24 hours.
  const windowMs = {
    $min: [
      { $multiply: ['$sla.policySnapshot.responseTimeMinutes', MINUTE_MS, 0.25] },
      MAX_APPROACHING_MS
    ]
  };
  return {
    $and: [
      { $eq: ['$_obligationState', 'outstanding-pending'] },
      { $lte: ['$sla.responseDeadlineAt', { $add: [now, windowMs] }] }
    ]
  };
}

function resolutionStateExpression(now) {
  // Every reopened cycle is classified independently so prior misses remain visible.
  const cycle = '$sla.resolutionCycles';
  const resolvedAt = `${cycle}.resolvedAt`;
  const breach = `${cycle}.breach`;
  const deadlineAt = `${cycle}.deadlineAt`;
  return {
    $switch: {
      branches: [
        {
          case: notNull(resolvedAt),
          then: {
            $cond: [
              {
                $or: [
                  notNull(breach),
                  { $gte: [resolvedAt, deadlineAt] }
                ]
              },
              'completed-late',
              'completed-on-time'
            ]
          }
        },
        {
          case: { $or: [notNull(breach), { $lte: [deadlineAt, now] }] },
          then: 'outstanding-overdue'
        }
      ],
      default: 'outstanding-pending'
    }
  };
}

function resolutionApproachingExpression(now) {
  const windowMs = {
    $min: [
      { $multiply: ['$sla.policySnapshot.resolutionTimeMinutes', MINUTE_MS, 0.25] },
      MAX_APPROACHING_MS
    ]
  };
  return {
    $and: [
      { $eq: ['$_obligationState', 'outstanding-pending'] },
      {
        $lte: [
          '$sla.resolutionCycles.deadlineAt',
          { $add: [now, windowMs] }
        ]
      }
    ]
  };
}

function resolutionHasBreachExpression(now) {
  return {
    $anyElementTrue: [{
      $map: {
        input: { $ifNull: ['$sla.resolutionCycles', []] },
        as: 'cycle',
        in: {
          $or: [
            notNull('$$cycle.breach'),
            {
              $and: [
                { $eq: [{ $ifNull: ['$$cycle.resolvedAt', null] }, null] },
                { $lte: ['$$cycle.deadlineAt', now] }
              ]
            },
            {
              $and: [
                notNull('$$cycle.resolvedAt'),
                { $gte: ['$$cycle.resolvedAt', '$$cycle.deadlineAt'] }
              ]
            }
          ]
        }
      }
    }]
  };
}

function obligationSummary(rows = []) {
  const counts = {
    'completed-on-time': 0,
    'completed-late': 0,
    'outstanding-pending': 0,
    'outstanding-overdue': 0
  };
  let approaching = 0;
  for (const row of rows) {
    if (Object.hasOwn(counts, row._id)) counts[row._id] = row.count;
    approaching += row.approaching || 0;
  }
  const completed = counts['completed-on-time'] + counts['completed-late'];
  return {
    completedOnTime: counts['completed-on-time'],
    completedLate: counts['completed-late'],
    completed,
    outstandingPending: counts['outstanding-pending'],
    outstandingOverdue: counts['outstanding-overdue'],
    approaching,
    complianceRate: completed === 0 ? null : counts['completed-on-time'] / completed
  };
}

function groupedCounts(rows = [], values) {
  const counts = Object.fromEntries(values.map((value) => [value, 0]));
  for (const row of rows) {
    if (Object.hasOwn(counts, row._id)) counts[row._id] = row.count;
  }
  return counts;
}

function groupedCountPipeline(field) {
  return [
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { _id: 1 } }
  ];
}

function totalsPipeline() {
  return [{
    $group: {
      _id: null,
      total: { $sum: 1 },
      open: { $sum: { $cond: [{ $eq: ['$status', 'open'] }, 1, 0] } },
      active: { $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] } },
      pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
      resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } },
      closed: { $sum: { $cond: [{ $eq: ['$status', 'closed'] }, 1, 0] } },
      unassignedActive: {
        $sum: {
          $cond: [
            {
              $and: [
                { $in: ['$status', ACTIVE_STATUSES] },
                { $eq: [{ $ifNull: ['$assignee', null] }, null] }
              ]
            },
            1,
            0
          ]
        }
      }
    }
  }];
}

function recentTicketIdsPipeline(limit = RECENT_TICKET_LIMIT, sort = { createdAt: -1, _id: -1 }) {
  return [
    { $sort: sort },
    { $limit: limit },
    { $project: { _id: 1 } }
  ];
}

function activityPipeline() {
  // Bound event expansion and expose metadata only; comment bodies and change payloads stay private.
  return [
    { $sort: { updatedAt: -1, createdAt: -1, _id: -1 } },
    { $limit: 50 },
    {
      $project: {
        ticketId: 1,
        title: 1,
        activities: { $slice: [{ $ifNull: ['$activities', []] }, -10] }
      }
    },
    { $unwind: '$activities' },
    { $sort: { 'activities.occurredAt': -1, 'activities._id': -1 } },
    { $limit: 10 },
    {
      $lookup: {
        from: User.collection.name,
        localField: 'activities.actor',
        foreignField: '_id',
        pipeline: [{ $project: { name: 1, role: 1 } }],
        as: '_actor'
      }
    },
    { $unwind: { path: '$_actor', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        ticketId: 1,
        title: 1,
        eventType: '$activities.eventType',
        actorType: '$activities.actorType',
        occurredAt: '$activities.occurredAt',
        actor: {
          $cond: [
            { $eq: [{ $ifNull: ['$_actor._id', null] }, null] },
            null,
            { id: '$_actor._id', name: '$_actor.name', role: '$_actor.role' }
          ]
        }
      }
    }
  ];
}

function slaMetricPipelines(now) {
  const response = [
    {
      $match: {
        'sla.policySnapshot.responseTimeMinutes': { $type: 'number' },
        'sla.responseDeadlineAt': { $type: 'date' }
      }
    },
    { $addFields: { _obligationState: responseStateExpression(now) } },
    { $addFields: { _approaching: responseApproachingExpression(now) } },
    {
      $group: {
        _id: '$_obligationState',
        count: { $sum: 1 },
        approaching: { $sum: { $cond: ['$_approaching', 1, 0] } }
      }
    }
  ];
  const resolution = [
    {
      $match: {
        'sla.policySnapshot.resolutionTimeMinutes': { $type: 'number' },
        'sla.resolutionCycles.0': { $exists: true }
      }
    },
    { $unwind: '$sla.resolutionCycles' },
    { $addFields: { _obligationState: resolutionStateExpression(now) } },
    { $addFields: { _approaching: resolutionApproachingExpression(now) } },
    {
      $group: {
        _id: '$_obligationState',
        count: { $sum: 1 },
        approaching: { $sum: { $cond: ['$_approaching', 1, 0] } }
      }
    }
  ];
  const tickets = [
    {
      $addFields: {
        _tracked: { $ne: [{ $ifNull: ['$sla.policySnapshot', null] }, null] },
        _responseLate: {
          $and: [
            { $ne: [{ $ifNull: ['$sla.policySnapshot', null] }, null] },
            {
              $or: [
                notNull('$sla.responseBreach'),
                {
                  $and: [
                    notNull('$sla.firstResponseAt'),
                    { $gte: ['$sla.firstResponseAt', '$sla.responseDeadlineAt'] }
                  ]
                },
                {
                  $and: [
                    { $eq: [{ $ifNull: ['$sla.firstResponseAt', null] }, null] },
                    { $lte: ['$sla.responseDeadlineAt', now] }
                  ]
                }
              ]
            }
          ]
        },
        _resolutionLate: {
          $and: [
            { $ne: [{ $ifNull: ['$sla.policySnapshot', null] }, null] },
            resolutionHasBreachExpression(now)
          ]
        },
        _escalationCount: { $size: { $ifNull: ['$sla.escalations', []] } }
      }
    },
    {
      $group: {
        _id: null,
        trackedTickets: { $sum: { $cond: ['$_tracked', 1, 0] } },
        withoutSla: { $sum: { $cond: ['$_tracked', 0, 1] } },
        responseBreachTickets: { $sum: { $cond: ['$_responseLate', 1, 0] } },
        resolutionBreachTickets: { $sum: { $cond: ['$_resolutionLate', 1, 0] } },
        breachedTickets: {
          $sum: { $cond: [{ $or: ['$_responseLate', '$_resolutionLate'] }, 1, 0] }
        },
        escalatedTickets: { $sum: { $cond: [{ $gt: ['$_escalationCount', 0] }, 1, 0] } },
        escalationEvents: { $sum: '$_escalationCount' }
      }
    }
  ];
  return { slaResponse: response, slaResolution: resolution, slaTickets: tickets };
}

function priorityRankExpression() {
  return {
    $switch: {
      branches: [
        { case: { $eq: ['$priority', 'low'] }, then: 0 },
        { case: { $eq: ['$priority', 'medium'] }, then: 1 },
        { case: { $eq: ['$priority', 'high'] }, then: 2 },
        { case: { $eq: ['$priority', 'urgent'] }, then: 3 }
      ],
      default: -1
    }
  };
}

function attentionPipeline(now) {
  const currentCycle = { $arrayElemAt: [{ $ifNull: ['$sla.resolutionCycles', []] }, -1] };
  const responseWindow = {
    $min: [
      { $multiply: ['$sla.policySnapshot.responseTimeMinutes', MINUTE_MS, 0.25] },
      MAX_APPROACHING_MS
    ]
  };
  const resolutionWindow = {
    $min: [
      { $multiply: ['$sla.policySnapshot.resolutionTimeMinutes', MINUTE_MS, 0.25] },
      MAX_APPROACHING_MS
    ]
  };
  const responseBreach = notNull('$sla.responseBreach');
  const hasResponsePolicy = {
    $and: [
      notNull('$sla.policySnapshot.responseTimeMinutes'),
      notNull('$sla.responseDeadlineAt')
    ]
  };
  const responsePending = { $eq: [{ $ifNull: ['$sla.firstResponseAt', null] }, null] };
  const responseDueAt = '$sla.responseDeadlineAt';
  const resolutionBreach = resolutionHasBreachExpression(now);
  const hasResolutionPolicy = {
    $and: [
      notNull('$sla.policySnapshot.resolutionTimeMinutes'),
      notNull('$_currentCycle.deadlineAt')
    ]
  };
  const resolutionPending = { $eq: [{ $ifNull: ['$_currentCycle.resolvedAt', null] }, null] };
  const resolutionDueAt = '$_currentCycle.deadlineAt';

  return [
    { $match: { status: { $in: ACTIVE_STATUSES } } },
    { $addFields: { _currentCycle: currentCycle } },
    {
      $addFields: {
        _responseOverdue: {
          $or: [
            responseBreach,
            {
              $and: [
                hasResponsePolicy,
                responsePending,
                { $lte: [responseDueAt, now] }
              ]
            }
          ]
        },
        _responseApproaching: {
          $and: [
            hasResponsePolicy,
            responsePending,
            { $gt: [responseDueAt, now] },
            { $lte: [responseDueAt, { $add: [now, responseWindow] }] }
          ]
        },
        _resolutionOverdue: {
          $or: [
            resolutionBreach,
            {
              $and: [
                hasResolutionPolicy,
                resolutionPending,
                { $lte: [resolutionDueAt, now] }
              ]
            }
          ]
        },
        _resolutionApproaching: {
          $and: [
            hasResolutionPolicy,
            resolutionPending,
            { $gt: [resolutionDueAt, now] },
            { $lte: [resolutionDueAt, { $add: [now, resolutionWindow] }] }
          ]
        },
        _unassignedUrgent: {
          $and: [
            { $eq: [{ $ifNull: ['$assignee', null] }, null] },
            { $in: ['$priority', ['high', 'urgent']] }
          ]
        },
        _priorityRank: priorityRankExpression()
      }
    },
    {
      $addFields: {
        _slaOverdue: { $or: ['$_responseOverdue', '$_resolutionOverdue'] },
        _slaApproaching: { $or: ['$_responseApproaching', '$_resolutionApproaching'] }
      }
    },
    {
      $match: {
        $expr: {
          $or: ['$_slaOverdue', '$_slaApproaching', '$_unassignedUrgent']
        }
      }
    },
    {
      $sort: {
        _slaOverdue: -1,
        _slaApproaching: -1,
        _priorityRank: -1,
        updatedAt: -1,
        _id: -1
      }
    },
    { $limit: ATTENTION_TICKET_LIMIT },
    { $project: { _id: 1, _slaOverdue: 1, _slaApproaching: 1, _unassignedUrgent: 1 } }
  ];
}

function workloadPipeline() {
  return [
    {
      $group: {
        _id: '$assignee',
        assignedTotal: { $sum: 1 },
        active: { $sum: { $cond: [{ $in: ['$status', ACTIVE_STATUSES] }, 1, 0] } },
        pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } },
        resolved: { $sum: { $cond: [{ $eq: ['$status', 'resolved'] }, 1, 0] } }
      }
    },
    {
      $lookup: {
        from: User.collection.name,
        localField: '_id',
        foreignField: '_id',
        pipeline: [
          { $match: { role: 'support_agent' } },
          { $project: { name: 1, role: 1, isActive: 1 } }
        ],
        as: '_agent'
      }
    },
    { $unwind: { path: '$_agent', preserveNullAndEmptyArrays: true } },
    {
      $project: {
        _id: 0,
        agentId: '$_id',
        name: {
          $cond: [
            { $eq: ['$_id', null] },
            'Unassigned',
            { $ifNull: ['$_agent.name', 'Unavailable assignee'] }
          ]
        },
        isActive: {
          $cond: [
            { $eq: ['$_id', null] },
            null,
            { $ifNull: ['$_agent.isActive', null] }
          ]
        },
        assignedTotal: 1,
        active: 1,
        pending: 1,
        resolved: 1
      }
    },
    { $sort: { active: -1, name: 1, agentId: 1 } }
  ];
}

function overallFacets(now) {
  return {
    totals: totalsPipeline(),
    byStatus: groupedCountPipeline('status'),
    byPriority: groupedCountPipeline('priority'),
    byCategory: groupedCountPipeline('category'),
    workload: workloadPipeline(),
    ...slaMetricPipelines(now),
    attention: attentionPipeline(now),
    activities: activityPipeline()
  };
}

function employeeFacets() {
  return {
    totals: totalsPipeline(),
    byStatus: groupedCountPipeline('status'),
    byPriority: groupedCountPipeline('priority'),
    recent: recentTicketIdsPipeline(),
    activities: activityPipeline()
  };
}

function agentFacets(userId, now) {
  return {
    assignedTotals: [
      { $match: { assignee: userId } },
      ...totalsPipeline()
    ],
    assignedByStatus: [
      { $match: { assignee: userId } },
      ...groupedCountPipeline('status')
    ],
    assignedByPriority: [
      { $match: { assignee: userId } },
      ...groupedCountPipeline('priority')
    ],
    assignedRecent: [
      { $match: { assignee: userId } },
      ...recentTicketIdsPipeline(RECENT_TICKET_LIMIT, {
        updatedAt: -1,
        createdAt: -1,
        _id: -1
      })
    ],
    assignedSlaResponse: [
      { $match: { assignee: userId } },
      ...slaMetricPipelines(now).slaResponse
    ],
    assignedSlaResolution: [
      { $match: { assignee: userId } },
      ...slaMetricPipelines(now).slaResolution
    ],
    assignedSlaTickets: [
      { $match: { assignee: userId } },
      ...slaMetricPipelines(now).slaTickets
    ],
    personallyCreated: [
      { $match: { createdBy: userId } },
      { $count: 'total' }
    ],
    activities: activityPipeline()
  };
}

function normalizeSla(raw = {}) {
  const ticketSummary = raw.tickets?.[0] || {};
  return {
    response: obligationSummary(raw.response),
    resolution: obligationSummary(raw.resolution),
    tickets: {
      tracked: ticketSummary.trackedTickets || 0,
      withoutSla: ticketSummary.withoutSla || 0,
      responseBreach: ticketSummary.responseBreachTickets || 0,
      resolutionBreach: ticketSummary.resolutionBreachTickets || 0,
      anyBreach: ticketSummary.breachedTickets || 0,
      escalated: ticketSummary.escalatedTickets || 0,
      escalationEvents: ticketSummary.escalationEvents || 0
    }
  };
}

function normalizeTotals(rows) {
  return rows?.[0] || {
    total: 0,
    open: 0,
    active: 0,
    pending: 0,
    resolved: 0,
    closed: 0,
    unassignedActive: 0
  };
}

async function loadRecentTickets(rows, user, extraById = new Map()) {
  const ids = rows.map((row) => row._id);
  if (ids.length === 0) return [];
  const clauses = [{ _id: { $in: ids } }];
  const currentScope = visibilityFilter(user);
  if (Object.keys(currentScope).length > 0) clauses.push(currentScope);
  const tickets = await Ticket.find(clauses.length === 1 ? clauses[0] : { $and: clauses })
    .select('-activities')
    .populate('createdBy', 'name email role')
    .populate('assignee', 'name email role isActive');
  const byId = new Map(tickets.map((ticket) => [ticket._id.toString(), ticket]));
  return ids.flatMap((id) => {
    const ticket = byId.get(id.toString());
    if (!ticket) return [];
    return [{
      ...toPublicTicket(ticket, { includeActivities: false }),
      ...(extraById.get(id.toString()) || {})
    }];
  });
}

async function activityRows(rows) {
  return rows.map((row) => ({
    ticketId: row.ticketId,
    title: row.title,
    eventType: row.eventType,
    actorType: row.actorType,
    occurredAt: row.occurredAt,
    actor: row.actor ? {
      id: row.actor.id.toString(),
      name: row.actor.name,
      role: row.actor.role
    } : null
  }));
}

function normalizeWorkload(rows) {
  return rows.map((row) => ({
    agentId: row.agentId ? row.agentId.toString() : null,
    name: row.name,
    isActive: row.isActive,
    assignedTotal: row.assignedTotal,
    active: row.active,
    pending: row.pending,
    resolved: row.resolved
  }));
}

function attentionExtras(rows) {
  return new Map(rows.map((row) => [row._id.toString(), {
    attention: {
      overdue: row._slaOverdue,
      approaching: row._slaApproaching,
      unassignedUrgent: row._unassignedUrgent
    }
  }]));
}

async function userRoleCounts() {
  const counts = await User.aggregate([
    {
      $group: {
        _id: { role: '$role', isActive: '$isActive' },
        count: { $sum: 1 }
      }
    }
  ]);
  return Object.fromEntries(
    ['administrator', 'support_manager', 'support_agent', 'employee'].map((role) => [
      role,
      {
        active: counts.find((row) => row._id.role === role && row._id.isActive)?.count || 0,
        inactive: counts.find((row) => row._id.role === role && !row._id.isActive)?.count || 0
      }
    ])
  );
}

async function getDashboard(user, now = new Date()) {
  // Aggregation never relies on Mongoose casting; this scope already contains explicit ObjectIds.
  const scope = aggregationVisibilityFilter(user);
  const userId = userObjectId(user);
  const facets = user.role === 'employee'
    ? employeeFacets()
    : user.role === 'support_agent'
      ? agentFacets(userId, now)
      : overallFacets(now);
  const [result = {}] = await Ticket.aggregate([
    { $match: scope },
    { $facet: facets }
  ]).allowDiskUse(true);
  const activities = await activityRows(result.activities || []);

  if (user.role === 'employee') {
    const totals = normalizeTotals(result.totals);
    return {
      role: user.role,
      tickets: {
        total: totals.total,
        open: totals.open,
        active: totals.active,
        pending: totals.pending,
        resolved: totals.resolved,
        closed: totals.closed
      },
      byStatus: groupedCounts(result.byStatus, STATUSES),
      byPriority: groupedCounts(result.byPriority, PRIORITIES),
      recentTickets: await loadRecentTickets(result.recent || [], user),
      recentActivity: activities
    };
  }

  if (user.role === 'support_agent') {
    const totals = normalizeTotals(result.assignedTotals);
    return {
      role: user.role,
      assigned: {
        total: totals.total,
        active: totals.active,
        pending: totals.pending,
        resolved: totals.resolved,
        byStatus: groupedCounts(result.assignedByStatus, STATUSES),
        byPriority: groupedCounts(result.assignedByPriority, PRIORITIES),
        sla: normalizeSla({
          response: result.assignedSlaResponse,
          resolution: result.assignedSlaResolution,
          tickets: result.assignedSlaTickets
        }),
        recentTickets: await loadRecentTickets(result.assignedRecent || [], user)
      },
      personallyCreated: { total: result.personallyCreated?.[0]?.total || 0 },
      recentActivity: activities
    };
  }

  const totals = normalizeTotals(result.totals);
  const dashboard = {
    role: user.role,
    tickets: {
      total: totals.total,
      active: totals.active,
      pending: totals.pending,
      unassignedActive: totals.unassignedActive
    },
    byStatus: groupedCounts(result.byStatus, STATUSES),
    byPriority: groupedCounts(result.byPriority, PRIORITIES),
    byCategory: groupedCounts(result.byCategory, CATEGORIES),
    workloadByAgent: normalizeWorkload(result.workload || []),
    sla: normalizeSla({
      response: result.slaResponse,
      resolution: result.slaResolution,
      tickets: result.slaTickets
    }),
    attentionTickets: await loadRecentTickets(
      result.attention || [],
      user,
      attentionExtras(result.attention || [])
    ),
    recentActivity: activities
  };
  if (user.role === 'administrator') dashboard.usersByRole = await userRoleCounts();
  return dashboard;
}

module.exports = {
  ACTIVE_STATUSES,
  MAX_APPROACHING_MS,
  getDashboard,
  obligationSummary,
  responseStateExpression,
  resolutionStateExpression
};
