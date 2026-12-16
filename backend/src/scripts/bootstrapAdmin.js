const path = require('node:path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });
const readline = require('node:readline/promises');
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const AuditLog = require('../models/AuditLog');
const User = require('../models/User');
const connectDatabase = require('../config/database');
const { validateRegistration } = require('../utils/validation');
const { createAuditIntent, dispatchUserAuditIntents } = require('../services/auditService');
const { operationalLogger } = require('../utils/operationalLogger');

// Read the initial password from raw terminal input so it is neither echoed nor accepted as an argument.
async function promptHidden(promptText) {
  if (!process.stdin.isTTY || typeof process.stdin.setRawMode !== 'function') {
    throw new Error('Hidden password input requires an interactive terminal.');
  }
  process.stdout.write(promptText);
  process.stdin.setRawMode(true);
  process.stdin.setEncoding('utf8');
  process.stdin.resume();

  return new Promise((resolve, reject) => {
    let password = '';
    const cleanup = () => {
      process.stdin.setRawMode(false);
      process.stdin.pause();
      process.stdin.removeListener('data', onData);
    };
    const onData = (chunk) => {
      for (const character of chunk.toString('utf8')) {
        if (character === '\u0003' || character === '\u0004') {
          cleanup();
          process.stdout.write('\n');
          reject(new Error('Administrator setup cancelled.'));
          return;
        }
        if (character === '\r' || character === '\n') {
          cleanup();
          process.stdout.write('\n');
          resolve(password);
          return;
        }
        if (character === '\u007f' || character === '\b') {
          password = password.slice(0, -1);
        } else {
          password += character;
        }
      }
    };
    process.stdin.on('data', onData);
  });
}

// Create the sole initial admin interactively, ensuring MongoDB's unique marker index exists first.
async function main() {
  if (process.argv.length !== 2) {
    throw new Error('This command accepts no command-line arguments.');
  }

  const prompt = readline.createInterface({ input: process.stdin, output: process.stdout });
  try {
    const name = await prompt.question('Administrator name: ');
    const email = await prompt.question('Administrator email: ');
    prompt.close();
    const password = await promptHidden('Administrator password (hidden): ');
    const validationError = validateRegistration({ name, email, password });
    if (validationError) throw new Error(validationError);

    await connectDatabase();
    await User.ensureBootstrapAdminIndex();
    await User.ensureAuditIntentIndexes();
    await AuditLog.ensureAuditIndexes();
    if (await User.exists({ role: 'administrator' })) {
      throw new Error('An administrator already exists; bootstrap is only for initial setup.');
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userId = new mongoose.Types.ObjectId();
    const user = await User.create({
      _id: userId,
      name: name.trim(),
      email: email.trim().toLowerCase(),
      passwordHash,
      role: 'administrator',
      isActive: true,
      bootstrapAdmin: true,
      auditIntents: [createAuditIntent({
        eventKey: `user:${userId.toString()}:bootstrap`,
        action: 'admin.bootstrap_provisioned',
        actorType: 'unauthenticated_actor',
        resourceType: 'user',
        resourceId: userId,
        source: 'bootstrap',
        changes: [
          { field: 'role', previous: null, next: 'administrator' },
          { field: 'isActive', previous: null, next: true }
        ]
      })]
    });
    try {
      await dispatchUserAuditIntents(user._id);
    } catch (error) {
      operationalLogger.error('bootstrap_audit_persistence_deferred', error, {
        resourceType: 'user',
        resourceId: user._id.toString()
      });
    }
    console.log('Initial administrator provisioned successfully.');
  } finally {
    prompt.close();
    await mongoose.disconnect();
  }
}

main().catch((error) => {
  operationalLogger.error('administrator_bootstrap_failed', error, { component: 'bootstrap_admin' });
  process.exitCode = 1;
});
