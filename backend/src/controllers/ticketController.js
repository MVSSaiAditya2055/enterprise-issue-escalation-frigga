const AppError = require('../utils/AppError');
const {
  validateTicketCreation,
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
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 25 : Number(req.query.limit);
  return res.status(200).json({
    success: true,
    data: await ticketService.listTickets(req.user, { page, limit }),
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
  return res.status(200).json({
    success: true,
    data: { ticket: await ticketService.updateTicket(ticketId, req.body, req.user) },
    error: null
  });
}

async function updateTicketStatus(req, res) {
  const validationError = validateTicketStatusUpdate(req.body);
  if (validationError) throw new AppError(400, validationError);
  const ticketId = validatedTicketId(req.params.ticketId);
  return res.status(200).json({
    success: true,
    data: { ticket: await ticketService.updateTicketStatus(ticketId, req.body.status, req.user) },
    error: null
  });
}

module.exports = { createTicket, getTicket, listTickets, updateTicket, updateTicketStatus };
