const AppError = require('../utils/AppError');
const { validateAuditLogQuery } = require('../utils/validation');
const auditService = require('../services/auditService');

async function listAuditRecords(req, res) {
  const validationError = validateAuditLogQuery(req.query);
  if (validationError) throw new AppError(400, validationError);
  return res.status(200).json({
    success: true,
    data: await auditService.listAuditRecords(req.query),
    error: null
  });
}

module.exports = { listAuditRecords };
