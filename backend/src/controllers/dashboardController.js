const dashboardService = require('../services/dashboardService');

async function getDashboard(req, res) {
  return res.status(200).json({
    success: true,
    data: await dashboardService.getDashboard(req.user),
    error: null
  });
}

module.exports = { getDashboard };
