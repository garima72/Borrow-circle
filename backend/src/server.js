require('dotenv').config();
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const session = require('express-session');
const PgSession = require('connect-pg-simple')(session);
const rateLimit = require('express-rate-limit');
const bcrypt = require('bcryptjs');
const pool = require('./db');

const app = express();
const port = Number(process.env.PORT || 3000);
const emailDomain = (process.env.COLLEGE_EMAIL_DOMAIN || '').trim().toLowerCase();

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET must be set to at least 32 characters.');
}
if (!emailDomain) throw new Error('COLLEGE_EMAIL_DOMAIN must be configured.');

app.disable('x-powered-by');
app.use(helmet());
app.use(express.json({ limit: '20kb' }));
app.use(express.urlencoded({ extended: false, limit: '20kb' }));
app.use(session({
  store: new PgSession({ pool, tableName: 'session', createTableIfMissing: true }),
  name: 'borrowcircle.sid',
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 1000 * 60 * 60 * 12 }
}));
app.use(express.static(path.join(__dirname, '../../frontend')));

const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false });
const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function requireUser(req, res, next) {
  if (!req.session.user) return res.status(401).json({ error: 'Sign in to continue.' });
  next();
}
function requireAdmin(req, res, next) {
  if (req.session.user?.role !== 'admin') return res.status(403).json({ error: 'Admin access required.' });
  next();
}

app.get('/api/session', (req, res) => res.json({ user: req.session.user || null }));

app.post('/api/register', authLimiter, async (req, res, next) => {
  try {
    const fullName = clean(req.body.fullName, 100);
    const department = clean(req.body.department, 100);
    const email = clean(req.body.email, 254).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const studyYear = Number(req.body.studyYear);
    if (!fullName || !department || !emailPattern.test(email) || !Number.isInteger(studyYear) || studyYear < 1 || studyYear > 10) {
      return res.status(400).json({ error: 'Enter valid name, college email, department, and study year.' });
    }
    if (!email.endsWith(`@${emailDomain}`)) return res.status(400).json({ error: `Use your ${emailDomain} college email address.` });
    if (password.length < 12 || password.length > 128) return res.status(400).json({ error: 'Password must be 12 to 128 characters.' });

    const passwordHash = await bcrypt.hash(password, 12);
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, full_name, department, study_year, role)
       VALUES ($1, $2, $3, $4, $5, 'student')
       RETURNING id, email, full_name, department, study_year, role, verification_status`,
      [email, passwordHash, fullName, department, studyYear]
    );
    const user = result.rows[0];
    req.session.user = user;
    res.status(201).json({ user });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with that email already exists.' });
    next(error);
  }
});

app.post('/api/login', authLimiter, async (req, res, next) => {
  try {
    const email = clean(req.body.email, 254).toLowerCase();
    const password = typeof req.body.password === 'string' ? req.body.password : '';
    const result = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    const user = result.rows[0];
    if (!user || !(await bcrypt.compare(password, user.password_hash))) return res.status(401).json({ error: 'Email or password is incorrect.' });
    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.user = {
        id: user.id, email: user.email, full_name: user.full_name, department: user.department,
        study_year: user.study_year, role: user.role, verification_status: user.verification_status
      };
      res.json({ user: req.session.user });
    });
  } catch (error) { next(error); }
});

app.post('/api/logout', requireUser, (req, res, next) => {
  req.session.destroy((error) => error ? next(error) : res.clearCookie('borrowcircle.sid').status(204).end());
});

app.get('/api/admin/verifications', requireUser, requireAdmin, async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, email, full_name, department, study_year, created_at
       FROM users WHERE role = 'student' AND verification_status = 'pending' ORDER BY created_at ASC`
    );
    res.json({ users: result.rows });
  } catch (error) { next(error); }
});

app.patch('/api/admin/verifications/:id', requireUser, requireAdmin, async (req, res, next) => {
  try {
    const decision = req.body.decision;
    if (!['verified', 'rejected'].includes(decision)) return res.status(400).json({ error: 'Decision must be verified or rejected.' });
    const result = await pool.query(
      `UPDATE users SET verification_status = $1, updated_at = NOW()
       WHERE id = $2 AND role = 'student' AND verification_status = 'pending'
       RETURNING id, email, full_name, verification_status`, [decision, req.params.id]
    );
    if (!result.rowCount) return res.status(404).json({ error: 'Pending student account not found.' });
    res.json({ user: result.rows[0] });
  } catch (error) { next(error); }
});

app.get('/api/marketplace', requireUser, (req, res) => {
  const user = req.session.user;
  if (user.role !== 'admin' && user.verification_status !== 'verified') {
    return res.status(403).json({ error: 'Your account must be verified before using the marketplace.', verificationStatus: user.verification_status });
  }
  res.json({ message: 'Marketplace is ready for the listings phase.' });
});

app.use('/api', (error, req, res, next) => {
  console.error(error);
  res.status(500).json({ error: 'Something went wrong. Please try again.' });
});

app.listen(port, () => console.log(`BorrowCircle running at http://localhost:${port}`));
