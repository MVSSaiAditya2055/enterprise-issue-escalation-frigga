const AppError = require('../utils/AppError');
const {
  validateTicketCreation,
  validateTicketAssignment,
  validateEligibleAssigneeListQuery,
  validateTicketId,
  validateTicketListQuery,
  validateTicketStatusUpdate,
  validateTicketUpdate
} = require('../utils/validation');
const ticketService = require('../services/ticketService');

function validatedTicketId(value) {
  const validationError = validateTicketId(value);
  if (validationError) throw new AppError(400, validationError);
  return value;
}

// Validate the request boundary before handing authenticated ownership to the ticket service.
async function createTicket(req, res) {
  const validationError = validateTicketCreation(req.body);
  if (validationError) throw new AppError(400, validationError);
  return res.status(201).json({
    success: true,
    data: { ticket: await ticketService.createTicket(req.body, req.user) },
    error: null
  });
}

async function listTickets(req, res) {
  const validationError = validateTicketListQuery(req.query);
  if (validationError) throw new AppError(400, validationError);
  if (req.query.assignee !== undefined
    && !['administrator', 'support_manager'].includes(req.user.role)) {
    throw new AppError(403, 'Assignee filtering is available to managers and administrators only.');
  }
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 25 : Number(req.query.limit);
  return res.status(200).json({
    success: true,
    data: await ticketService.listTickets(req.user, {
      page,
      limit,
      search: req.query.search?.trim() || undefined,
      status: req.query.status,
      priority: req.query.priority,
      category: req.query.category,
      assignee: req.query.assignee,
      sortBy: req.query.sortBy || 'createdAt',
      sortOrder: req.query.sortOrder || 'desc'
    }),
    error: null
  });
}

async function getTicketFilterOptions(req, res) {
  return res.status(200).json({
    success: true,
    data: await ticketService.getTicketFilterOptions(req.user),
    error: null
  });
}

// Restrict assignee discovery to administrators and managers at the route boundary.
async function listEligibleAssignees(req, res) {
  const validationError = validateEligibleAssigneeListQuery(req.query);
  if (validationError) throw new AppError(400, validationError);
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 25 : Number(req.query.limit);
  return res.status(200).json({
    success: true,
    data: await ticketService.listEligibleAssignees({ page, limit }),
    error: null
  });
}

async function getTicket(req, res) {
  const ticketId = validatedTicketId(req.params.ticketId);
  return res.status(200).json({
    success: true,
    data: { ticket: await ticketService.getTicket(ticketId, req.user) },
    error: null
  });
}

async function updateTicket(req, res) {
  const validationError = validateTicketUpdate(req.body);
  if (validationError) throw new AppError(400, validationError);
  const ticketId = validatedTicketId(req.params.ticketId);
  const { expectedVersion, ...content } = req.body;
  return res.status(200).json({
    success: true,
    data: { ticket: await ticketService.updateTicket(ticketId, content, req.user, expectedVersion) },
    error: null
  });
}

async function updateTicketStatus(req, res) {
  const validationError = validateTicketStatusUpdate(req.body);
  if (validationError) throw new AppError(400, validationError);
  const ticketId = validatedTicketId(req.params.ticketId);
  return res.status(200).json({
    success: true,
    data: { ticket: await ticketService.updateTicketStatus(ticketId, req.body.status, req.user, req.body.expectedVersion) },
    error: null
  });
}

async function assignTicket(req, res) {
  const validationError = validateTicketAssignment(req.body);
  if (validationError) throw new AppError(400, validationError);
  const ticketId = validatedTicketId(req.params.ticketId);
  return res.status(200).json({
    success: true,
    data: {
      ticket: await ticketService.assignTicket(
        ticketId,
        req.body.assigneeId,
        req.user,
        req.body.expectedVersion
      )
    },
    error: null
  });
}

module.exports = {
  assignTicket,
  createTicket,
  getTicketFilterOptions,
  getTicket,
  listEligibleAssignees,
  listTickets,
  updateTicket,
  updateTicketStatus
};
