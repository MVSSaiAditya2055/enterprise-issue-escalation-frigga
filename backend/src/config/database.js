const mongoose = require('mongoose');

// Keep MongoDB connection setup in one place so startup and database errors are explicit.
async function connectDatabase() {
  const { MONGODB_URI } = process.env;
  if (!MONGODB_URI) {
    throw new Error('MONGODB_URI must be configured.');
  }

  await mongoose.connect(MONGODB_URI);
  console.log('Connected to MongoDB');
}

module.exports = connectDatabase;
