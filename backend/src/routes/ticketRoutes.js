const express = require('express');
const ticketController = require('../controllers/ticketController');
const ticketCommentController = require('../controllers/ticketCommentController');
const { requireAuthentication } = require('../middleware/auth');
const authorizeRoles = require('../middleware/authorizeRoles');
const asyncHandler = require('../utils/asyncHandler');

const router = express.Router();

router.use(asyncHandler(requireAuthentication));
router.get('/', asyncHandler(ticketController.listTickets));
router.post('/', asyncHandler(ticketController.createTicket));
router.get(
  '/eligible-assignees',
  authorizeRoles('administrator', 'support_manager'),
  asyncHandler(ticketController.listEligibleAssignees)
);
router.get('/filter-options', asyncHandler(ticketController.getTicketFilterOptions));
router.patch(
  '/:ticketId/assignee',
  authorizeRoles('administrator', 'support_manager'),
  asyncHandler(ticketController.assignTicket)
);
router.get('/:ticketId/comments', asyncHandler(ticketCommentController.listComments));
router.post('/:ticketId/comments', asyncHandler(ticketCommentController.createComment));
router.get('/:ticketId', asyncHandler(ticketController.getTicket));
router.patch('/:ticketId/status', authorizeRoles('support_agent', 'support_manager', 'administrator'), asyncHandler(ticketController.updateTicketStatus));
router.patch('/:ticketId', asyncHandler(ticketController.updateTicket));

module.exports = router;
