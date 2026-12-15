const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../.env') });
const createApp = require('./app');
const connectDatabase = require('./config/database');
const Ticket = require('./models/Ticket');

// Validate required secrets before accepting requests so authentication cannot start insecurely.
async function startServer() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }

  await connectDatabase();
  await Ticket.ensureTicketIndexes();

  const port = Number(process.env.PORT) || 4000;
  const app = createApp();
  app.listen(port, () => {
    console.log(`ResolveNow API listening on port ${port}`);
  });
}

startServer().catch((error) => {
  console.error('Unable to start ResolveNow API:', error.message);
  process.exitCode = 1;
});
