const AppError = require('../utils/AppError');
const {
  validateCommentCreation,
  validateCommentListQuery,
  validateTicketId
} = require('../utils/validation');
const ticketCommentService = require('../services/ticketCommentService');

function validatedTicketId(value) {
  const validationError = validateTicketId(value);
  if (validationError) throw new AppError(400, validationError);
  return value;
}

async function listComments(req, res) {
  const ticketId = validatedTicketId(req.params.ticketId);
  const validationError = validateCommentListQuery(req.query);
  if (validationError) throw new AppError(400, validationError);
  const page = req.query.page === undefined ? 1 : Number(req.query.page);
  const limit = req.query.limit === undefined ? 25 : Number(req.query.limit);
  return res.status(200).json({
    success: true,
    data: await ticketCommentService.listComments(req.params.ticketId, req.user, { page, limit }),
    error: null
  });
}

async function createComment(req, res) {
  const ticketId = validatedTicketId(req.params.ticketId);
  const validationError = validateCommentCreation(req.body);
  if (validationError) throw new AppError(400, validationError);
  return res.status(201).json({
    success: true,
    data: {
      comment: await ticketCommentService.createComment(ticketId, req.user, req.body)
    },
    error: null
  });
}

module.exports = { createComment, listComments };
