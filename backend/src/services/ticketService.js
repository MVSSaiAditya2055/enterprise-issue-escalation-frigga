const { randomBytes } = require('node:crypto');
const Ticket = require('../models/Ticket');
const AppError = require('../utils/AppError');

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

function publicReference(reference) {
  if (!reference) return null;
  const result = { id: reference.id || reference.toString() };
  if (reference.name) result.name = reference.name;
  if (reference.email) result.email = reference.email;
  if (reference.role) result.role = reference.role;
  return result;
}

// Expose the ticket contract without leaking unrelated user fields from populated references.
function toPublicTicket(ticket) {
  return {
    id: ticket.id,
    ticketId: ticket.ticketId,
    title: ticket.title,
    description: ticket.description,
    category: ticket.category,
    priority: ticket.priority,
    status: ticket.status,
    createdBy: publicReference(ticket.createdBy),
    assignee: publicReference(ticket.assignee),
    createdAt: ticket.createdAt,
    updatedAt: ticket.updatedAt
  };
}

function ownershipFilter(user) {
  return user.role === 'employee' ? { createdBy: user._id } : {};
}

function ticketFilter(ticketId, user) {
  return { ticketId: ticketId.toUpperCase(), ...ownershipFilter(user) };
}

// Retry only a ticketId unique-index collision; unrelated database errors remain visible.
async function createTicket(content, user) {
  for (let attempt = 0; attempt < MAX_ID_ATTEMPTS; attempt += 1) {
    try {
      const ticket = await Ticket.create({
        ...content,
        ticketId: generateTicketId(),
        status: 'open',
        createdBy: user._id,
        assignee: null
      });
      await ticket.populate('createdBy', 'name email role');
      return toPublicTicket(ticket);
    } catch (error) {
      if (!isTicketIdDuplicate(error)) throw error;
      if (attempt === MAX_ID_ATTEMPTS - 1) {
        throw new AppError(409, 'A unique ticket ID could not be allocated. Please try again.');
      }
    }
  }
  throw new AppError(409, 'A unique ticket ID could not be allocated. Please try again.');
}

// Scope employee reads in the database; staff roles can see the shared ticket queue.
async function listTickets(user, { page, limit }) {
  const filter = ownershipFilter(user);
  const [tickets, total] = await Promise.all([
    Ticket.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .populate('createdBy', 'name email role')
      .populate('assignee', 'name email role'),
    Ticket.countDocuments(filter)
  ]);
  return {
    tickets: tickets.map(toPublicTicket),
    pagination: { page, limit, total, pages: Math.ceil(total / limit) }
  };
}

async function getTicket(ticketId, user) {
  const ticket = await Ticket.findOne(ticketFilter(ticketId, user))
    .populate('createdBy', 'name email role')
    .populate('assignee', 'name email role');
  if (!ticket) throw new AppError(404, 'Ticket not found.');
  return toPublicTicket(ticket);
}

// Apply only editable ticket content, using the same ownership predicate as detail reads.
async function updateTicket(ticketId, content, user) {
  const ticket = await Ticket.findOneAndUpdate(
    ticketFilter(ticketId, user),
    { $set: content },
    { new: true, runValidators: true }
  )
    .populate('createdBy', 'name email role')
    .populate('assignee', 'name email role');
  if (!ticket) throw new AppError(404, 'Ticket not found.');
  return toPublicTicket(ticket);
}

function permittedPreviousStatuses(user, nextStatus) {
  if (nextStatus === 'in_progress') {
    return user.role === 'support_agent'
      ? ['open']
      : ['open', 'resolved'];
  }
  if (nextStatus === 'resolved') return ['in_progress'];
  if (nextStatus === 'closed' && user.role !== 'support_agent') return ['resolved'];
  return [];
}

// Use a conditional update so concurrent status changes cannot overwrite a stale transition.
async function updateTicketStatus(ticketId, nextStatus, user) {
  const previousStatuses = permittedPreviousStatuses(user, nextStatus);
  const filter = {
    ...ticketFilter(ticketId, user),
    status: { $in: previousStatuses }
  };
  const ticket = await Ticket.findOneAndUpdate(
    filter,
    { $set: { status: nextStatus } },
    { new: true, runValidators: true }
  )
    .populate('createdBy', 'name email role')
    .populate('assignee', 'name email role');
  if (ticket) return toPublicTicket(ticket);

  const existing = await Ticket.findOne(ticketFilter(ticketId, user)).select('_id');
  if (!existing) throw new AppError(404, 'Ticket not found.');
  throw new AppError(409, 'The ticket status changed or this transition is not permitted.');
}

module.exports = {
  createTicket,
  generateTicketId,
  getTicket,
  listTickets,
  toPublicTicket,
  updateTicket,
  updateTicketStatus
};
