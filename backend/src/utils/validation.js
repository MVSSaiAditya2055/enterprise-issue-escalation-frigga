const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Keep request validation explicit and dependency-free for the initial authentication endpoints.
function validateRegistration({ name, email, password } = {}) {
  if (typeof name !== 'string' || name.trim().length === 0 || name.trim().length > 100) {
    return 'Name is required and must be 100 characters or fewer.';
  }
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    return 'A valid email address is required.';
  }
  if (typeof password !== 'string' || password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters.';
  }
  return null;
}

// Login accepts only the credentials needed to authenticate an existing account.
function validateLogin({ email, password } = {}) {
  if (typeof email !== 'string' || !EMAIL_PATTERN.test(email.trim())) {
    return 'A valid email address is required.';
  }
  if (typeof password !== 'string' || password.length === 0) {
    return 'Password is required.';
  }
  return null;
}

module.exports = { validateLogin, validateRegistration };
