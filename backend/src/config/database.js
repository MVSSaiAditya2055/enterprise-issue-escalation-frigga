const mongoose = require('mongoose');
const { operationalLogger } = require('../utils/operationalLogger');

// Keep MongoDB connection setup in one place so startup and database errors are explicit.
async function connectDatabase(environment = process.env) {
  const { MONGODB_URI } = environment;
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured.');
  }

  await mongoose.connect(MONGODB_URI);
  operationalLogger.info('mongodb_connected', { component: 'database' });
}

module.exports = connectDatabase;
