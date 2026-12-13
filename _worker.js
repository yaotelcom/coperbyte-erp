/**
 * Petroleum Filling Station ERP v6.3 — Expenses Management + Module Manuals + Cron Backups + Support (Cloudflare D1 SQL)
 *   - Executive Management & Super Admin: Generate Reports for All Branches or Any Branch
 *   - Branch Manager: Strictly Scoped Report Generation for Assigned Branch Only
 *   - Per-user 16-byte random salt + PBKDF2-SHA256 (100k) + Server Pepper + Constant-Time Verify
 *   - Brute-force lockout (5 attempts -> 15 min lock) & Hashed OTP storage
 *   - Real OTP delivery via Email (Resend) & Phone SMS (Termii Nigeria / Twilio)
 *   - Admin Password Reset (with optional forced change + session revocation)
 *   - User Self-Service Forgot Password (Email or Phone OTP) & Profile Password Change
 * Features:
 *   - User Profile-Based Roles (RBAC Profiles with module & capability scopes)
 *   - Admin can create users with Email, Phone Number, or Both
 *   - Users can sign in with either Email or Phone Number + Server-Side MFA
 *   - Auto-migrates existing D1 `users` table safely (adds `phone` & `job_title`)
 * Developed by Coperbyte Technologies (Ibeju Lekki, Lagos)
 */

const FUEL_PRICES = { PMS: 950, AGO: 1180, DPK: 1050, LPG: 1250 };

const ROLE_PROFILES = {
  SUPER_ADMIN: {
    label: 'Super Admin (HQ)',
    scope: 'ALL',
    description: 'Full HQ control across all branches, reports, auto-backups, staff escalations, payroll, users, MFA, and licensing.',
    tabs: ['dashboard', 'reports', 'branches', 'inventory', 'pumps', 'cement', 'expenses', 'hr', 'attendance', 'payroll', 'support', 'backups', 'security'],
    capabilities: ['switch_branch', 'manage_branches', 'manage_users', 'manage_license', 'process_payroll', 'log_shifts', 'manage_cement', 'generate_reports', 'report_all_branches', 'manage_backups', 'manage_all_support', 'approve_expenses'],
  },
  EXECUTIVE: {
    label: 'Executive Management',
    scope: 'ALL',
    description: 'Executive oversight across all branches with consolidated reports, backup downloads, and escalated staff reporting line.',
    tabs: ['dashboard', 'reports', 'branches', 'inventory', 'pumps', 'cement', 'expenses', 'hr', 'attendance', 'payroll', 'support', 'backups'],
    capabilities: ['switch_branch', 'generate_reports', 'report_all_branches', 'view_backups', 'manage_all_support', 'approve_expenses'],
  },
  BRANCH_MANAGER: {
    label: 'Branch Manager',
    scope: 'BRANCH',
    description: 'Full operational oversight, branch-only reports, and Level-1 staff support & reporting line for assigned branch.',
    tabs: ['dashboard', 'reports', 'inventory', 'pumps', 'cement', 'expenses', 'hr', 'attendance', 'support'],
    capabilities: ['log_shifts', 'manage_cement', 'manage_branch_hr', 'generate_reports', 'manage_branch_support'],
  },
  PUMP_SUPERVISOR: {
    label: 'Pump Supervisor',
    scope: 'BRANCH',
    description: 'Forecourt operations for assigned branch: pump shift closing, tanker deliveries, attendance, and staff support reporting.',
    tabs: ['dashboard', 'inventory', 'pumps', 'attendance', 'support'],
    capabilities: ['log_shifts'],
  },
  CEMENT_OFFICER: {
    label: 'Cement Depot Officer',
    scope: 'BRANCH',
    description: 'Cement wholesale & retail sales, trailer offloads, credit settlements, invoicing, and staff support reporting.',
    tabs: ['dashboard', 'cement', 'support'],
    capabilities: ['manage_cement'],
  },
  ACCOUNTANT: {
    label: 'Accounts / Accountant',
    scope: 'ALL',
    description: 'Financial oversight across all branches: revenue reconciliation, cement settlements, payroll, reports, and financial support tickets.',
    tabs: ['dashboard', 'reports', 'pumps', 'cement', 'expenses', 'payroll', 'support'],
    capabilities: ['switch_branch', 'generate_reports', 'report_all_branches', 'process_payroll', 'manage_cement', 'approve_expenses'],
  },
  HR_PAYROLL: {
    label: 'HR & Payroll Officer',
    scope: 'ALL',
    description: 'Multi-branch staff onboarding, daily attendance tracking, monthly payroll processing, payslips, and HR support queries.',
    tabs: ['hr', 'attendance', 'payroll', 'support'],
    capabilities: ['switch_branch', 'process_payroll', 'manage_branch_hr'],
  },
};

const BACKUP_TABLES = [
  'licenses', 'license_payments', 'branches', 'tanks', 'shifts', 'deliveries',
  'cement_stock', 'cement_sales', 'cement_restocks', 'expenses', 'employees', 'attendance',
  'payroll', 'support_tickets', 'support_comments', 'audit_logs'
];

const BUILTIN_LICENSES = {
  'CBYTE-ENT-2026-9X4K': { tier: 'Enterprise', maxBranches: 50, expiresAt: '2027-12-31' },
  'CBYTE-STD-2026-4M8P': { tier: 'Standard Multi-Branch', maxBranches: 5, expiresAt: '2027-06-30' },
  'CBYTE-TRL-2026-7Q2W': { tier: '30-Day Trial', maxBranches: 2, expiresAt: '2027-01-31' },
};

const INTERNAL_PHONE_SUFFIX = '@phone.petroflow.local';

function normalizePhone(raw) {
  const digits = String(raw || '').replace(/[^\d+]/g, '').trim();
  if (!digits) return '';
  // Normalize Nigerian 080... / +234... cleanly while preserving international numbers
  const onlyDigits = digits.replace(/\D/g, '');
  if (onlyDigits.length === 11 && onlyDigits.startsWith('0')) {
    return '0' + onlyDigits.slice(1);
  }
  if (onlyDigits.length === 13 && onlyDigits.startsWith('234')) {
    return '0' + onlyDigits.slice(3);
  }
  return onlyDigits;
}

function cleanDisplayEmail(email) {
  if (!email || email.endsWith(INTERNAL_PHONE_SUFFIX)) return '';
  return email;
}

function toHex(buf) {
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}

function randomToken(bytes = 24) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return toHex(arr);
}

// Cryptographically secure 6-digit OTP (no Math.random)
function generateSecureOtp() {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

// Constant-time string comparison (prevents timing attacks)
function timingSafeEqual(a, b) {
  const s1 = String(a || '');
  const s2 = String(b || '');
  if (s1.length !== s2.length) return false;
  let diff = 0;
  for (let i = 0; i < s1.length; i++) {
    diff |= s1.charCodeAt(i) ^ s2.charCodeAt(i);
  }
  return diff === 0;
}

function validatePasswordStrength(password) {
  const p = String(password || '');
  if (p.length < 8) return 'Password must be at least 8 characters long.';
  if (!/[A-Z]/.test(p) || !/[a-z]/.test(p) || !/\d/.test(p)) {
    return 'Password must include uppercase, lowercase, and a number.';
  }
  return null;
}

async function derivePbkdf2(password, saltStr, iterations = 100000, pepper = '') {
  const enc = new TextEncoder();
  const material = pepper ? `${password}|${pepper}` : password;
  const key = await crypto.subtle.importKey('raw', enc.encode(material), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: enc.encode(saltStr), iterations, hash: 'SHA-256' },
    key,
    256
  );
  return toHex(bits);
}

// Hardened per-user random-salted + server-peppered PBKDF2-SHA256
async function hashPassword(password, env = {}) {
  const salt = randomToken(16); // 128-bit unique random salt per user
  const pepper = (env.PASSWORD_PEPPER || env.SESSION_SECRET || '').trim();
  const iterations = 100000;
  const derived = await derivePbkdf2(password, salt, iterations, pepper);
  const scheme = pepper ? 'pbkdf2_v3' : 'pbkdf2_v2';
  return `${scheme}$${iterations}$${salt}$${derived}`;
}

// Verifies hardened v3/v2 hashes AND seamlessly verifies legacy v5.0-v5.2 static-salt hashes
async function verifyPassword(password, storedHash, env = {}) {
  if (!storedHash) return { valid: false, needsUpgrade: false };
  const pepper = (env.PASSWORD_PEPPER || env.SESSION_SECRET || '').trim();

  if (storedHash.startsWith('pbkdf2_v3$') || storedHash.startsWith('pbkdf2_v2$')) {
    const [scheme, iterStr, salt, expected] = storedHash.split('$');
    const iterations = Number(iterStr) || 100000;
    const usePepper = scheme === 'pbkdf2_v3' ? pepper : '';
    const actual = await derivePbkdf2(password, salt, iterations, usePepper);
    const valid = timingSafeEqual(actual, expected);
    const needsUpgrade = valid && scheme === 'pbkdf2_v2' && Boolean(pepper);
    return { valid, needsUpgrade };
  }

  // Legacy static-salt fallback (auto-upgraded on next successful login)
  const legacyActual = await derivePbkdf2(password, 'coperbyte-v5', 100000, '');
  const valid = timingSafeEqual(legacyActual, storedHash);
  return { valid, needsUpgrade: valid };
}

// Salted SHA-256 hash for OTP storage in D1 (never store plaintext OTPs)
async function hashOtp(otp, challengeId) {
  const enc = new TextEncoder();
  const digest = await crypto.subtle.digest('SHA-256', enc.encode(`${challengeId}:${otp}`));
  return `sha256$${toHex(digest)}`;
}

async function verifyOtpHash(otp, challengeId, stored) {
  if (!stored) return false;
  if (stored.startsWith('sha256$')) {
    const actual = await hashOtp(otp, challengeId);
    return timingSafeEqual(actual, stored);
  }
  return timingSafeEqual(otp, stored);
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return '';
  const [local, domain] = email.split('@');
  const visible = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visible}***@${domain}`;
}

function maskPhone(phone) {
  if (!phone) return '';
  const clean = String(phone);
  if (clean.length <= 6) return '***' + clean.slice(-2);
  return `${clean.slice(0, 3)}****${clean.slice(-4)}`;
}

function toInternationalPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (digits.length === 11 && digits.startsWith('0')) return '234' + digits.slice(1);
  return digits;
}

// Live OTP Dispatch: Email (Resend) & Phone SMS (Termii Nigeria / Twilio Global)
async function dispatchOtp(env, userRow, otp, purpose, preferredChannel = 'auto') {
  const email = cleanDisplayEmail(userRow.email);
  const phone = userRow.phone || '';
  const hasEmailProvider = Boolean(env.RESEND_API_KEY);
  const hasSmsProvider = Boolean(env.TERMII_API_KEY || (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM));

  let channel = preferredChannel;
  if (channel === 'auto') {
    if (phone && hasSmsProvider) channel = 'sms';
    else if (email && hasEmailProvider) channel = 'email';
    else if (phone) channel = 'sms';
    else channel = 'email';
  }
  if (channel === 'sms' && !phone && email) channel = 'email';
  if (channel === 'email' && !email && phone) channel = 'sms';

  const label = purpose === 'reset' ? 'Password Reset' : (purpose === 'device_registration' ? 'New Device Registration' : 'Login Verification (MFA)');
  const textMsg = `Petroleum Filling Station ERP ${label} code: ${otp}. Valid for 5 minutes. Do not share this code. - Coperbyte Technologies`;

  // 1. Try SMS via Termii (Nigeria/Africa) or Twilio (Global)
  if (channel === 'sms' && phone) {
    const intlPhone = toInternationalPhone(phone);
    if (env.TERMII_API_KEY) {
      const resp = await fetch('https://v3.api.termii.com/api/sms/send', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          to: intlPhone,
          from: env.TERMII_SENDER_ID || 'PFS-ERP',
          sms: textMsg,
          type: 'plain',
          channel: env.TERMII_CHANNEL || 'generic',
          api_key: env.TERMII_API_KEY,
        }),
      });
      if (resp.ok) {
        return { delivered: true, channel: 'sms', provider: 'Termii SMS', maskedTarget: maskPhone(phone) };
      }
      const errTxt = await resp.text();
      console.error('Termii SMS error:', errTxt);
    } else if (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM) {
      const creds = btoa(`${env.TWILIO_ACCOUNT_SID}:${env.TWILIO_AUTH_TOKEN}`);
      const form = new URLSearchParams({ To: `+${intlPhone}`, From: env.TWILIO_FROM, Body: textMsg });
      const resp = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${env.TWILIO_ACCOUNT_SID}/Messages.json`, {
        method: 'POST',
        headers: { Authorization: `Basic ${creds}`, 'Content-Type': 'application/x-www-form-urlencoded' },
        body: form.toString(),
      });
      if (resp.ok) {
        return { delivered: true, channel: 'sms', provider: 'Twilio SMS', maskedTarget: maskPhone(phone) };
      }
      const errTxt = await resp.text();
      console.error('Twilio SMS error:', errTxt);
    }
  }

  // 2. Try Email via Resend
  if (channel === 'email' && email && env.RESEND_API_KEY) {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: env.OTP_FROM_EMAIL || 'Petroleum Filling Station ERP <onboarding@resend.dev>',
        to: [email],
        subject: `Petroleum Filling Station ERP — Your ${label} Code: ${otp}`,
        html: `<div style="font-family:Inter,Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:12px;">
          <h2 style="color:#0f172a;margin:0 0 8px;">Petroleum Filling Station ERP — ${label}</h2>
          <p style="color:#475569;font-size:14px;">Use the 6-digit security code below to continue:</p>
          <div style="background:#0f172a;color:#fbbf24;font-size:28px;font-weight:800;letter-spacing:8px;text-align:center;padding:16px;border-radius:10px;margin:16px 0;">${otp}</div>
          <p style="color:#64748b;font-size:12px;">This code expires in 5 minutes. If you did not request it, ignore this email.</p>
          <hr style="border:none;border-top:1px solid #e2e8f0;margin:16px 0;" />
          <p style="color:#94a3b8;font-size:11px;margin:0;">Coperbyte Technologies • Ibeju Lekki, Lagos</p>
        </div>`,
      }),
    });
    if (resp.ok) {
      return { delivered: true, channel: 'email', provider: 'Resend Email', maskedTarget: maskEmail(email) };
    }
    const errTxt = await resp.text();
    console.error('Resend Email error:', errTxt);
  }

  // 3. Fallback when SMS/Email provider secrets are not configured yet
  const demoAllowed = String(env.OTP_DEMO_MODE || 'true').toLowerCase() !== 'false';
  const fallbackTarget = channel === 'sms' ? maskPhone(phone) : maskEmail(email);
  return {
    delivered: false,
    channel,
    provider: 'Not Configured',
    maskedTarget: fallbackTarget || maskPhone(phone) || maskEmail(email),
    demoAllowed,
  };
}

function computeLicenseChecksum(coreStr, secret) {
  let hash = 2166136261;
  const input = `${coreStr}|${secret}`;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(4, '0').slice(-4);
}

function isLicenseExpired(lic) {
  if (!lic || !lic.expires_at) return true;
  const exp = new Date(`${lic.expires_at}T23:59:59Z`);
  return exp < new Date();
}

function generateSignedKey(tierCode, expiryYM, licSecret) {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const rndBytes = new Uint8Array(4);
  crypto.getRandomValues(rndBytes);
  let rand = '';
  for (let i = 0; i < 4; i++) rand += chars[rndBytes[i] % chars.length];
  const core = `CBYTE-${tierCode}-${expiryYM}-${rand}`;
  return `${core}-${computeLicenseChecksum(core, licSecret)}`;
}

function validateLicense(rawKey, secret) {
  const clean = (rawKey || '').trim().toUpperCase();
  if (BUILTIN_LICENSES[clean]) return { valid: true, key: clean, ...BUILTIN_LICENSES[clean] };
  const parts = clean.split('-');
  if (parts.length !== 5 || parts[0] !== 'CBYTE') return { valid: false, error: 'Invalid license key format.' };
  const [, tierCode, ym, rand, chk] = parts;
  if (!['TRL', 'STD', 'ENT'].includes(tierCode) || !/^\d{6}$/.test(ym)) return { valid: false, error: 'Invalid tier or expiry.' };
  const expected = computeLicenseChecksum(`CBYTE-${tierCode}-${ym}-${rand}`, secret);
  if (chk !== expected) return { valid: false, error: 'Invalid license signature.' };
  const expDate = new Date(Number(ym.slice(0, 4)), Number(ym.slice(4, 6)), 0);
  if (expDate < new Date()) return { valid: false, error: 'License expired. Contact Coperbyte Technologies.' };
  const tiers = { TRL: ['Trial', 2], STD: ['Standard Multi-Branch', 5], ENT: ['Enterprise', 50] };
  return { valid: true, key: clean, tier: tiers[tierCode][0], maxBranches: tiers[tierCode][1], expiresAt: expDate.toISOString().slice(0, 10) };
}

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });
}

function formatUserProfile(row) {
  const profile = ROLE_PROFILES[row.role] || ROLE_PROFILES.PUMP_SUPERVISOR;
  return {
    id: row.id,
    name: row.name,
    email: cleanDisplayEmail(row.email),
    phone: row.phone || '',
    jobTitle: row.job_title || profile.label,
    role: row.role,
    roleLabel: profile.label,
    roleDescription: profile.description,
    branchId: row.branch_id,
    mfaEnabled: Boolean(row.mfa_enabled),
    mustChangePassword: Boolean(row.must_change_password),
    status: row.status,
    allowedTabs: profile.tabs,
    capabilities: profile.capabilities,
  };
}

let schemaChecked = false;
async function ensureSchemaAndAdmin(db, env) {
  if (!schemaChecked) {
    try { await db.prepare('ALTER TABLE users ADD COLUMN phone TEXT').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE users ADD COLUMN job_title TEXT').run(); } catch (_) {}
    try { await db.prepare("CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL AND phone != ''").run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE users ADD COLUMN failed_attempts INTEGER NOT NULL DEFAULT 0').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE users ADD COLUMN locked_until TEXT').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE mfa_challenges ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE mfa_challenges ADD COLUMN channel TEXT').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE mfa_challenges ADD COLUMN device_id TEXT').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE mfa_challenges ADD COLUMN device_name TEXT').run(); } catch (_) {}
    try { await db.prepare("ALTER TABLE mfa_challenges ADD COLUMN purpose TEXT DEFAULT 'login'").run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE sessions ADD COLUMN device_id TEXT').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE licenses ADD COLUMN trial_used INTEGER NOT NULL DEFAULT 0').run(); } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS license_payments (
          id TEXT PRIMARY KEY,
          company_name TEXT NOT NULL,
          tier TEXT NOT NULL,
          duration_months INTEGER NOT NULL DEFAULT 12,
          amount_ngn REAL NOT NULL,
          bank_name TEXT NOT NULL,
          transfer_reference TEXT NOT NULL,
          payer_name TEXT NOT NULL,
          payment_date TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Pending',
          submitted_by TEXT,
          verified_at TEXT,
          verified_note TEXT,
          generated_key TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`
      ).run();
    } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS user_devices (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          device_id TEXT NOT NULL,
          device_name TEXT NOT NULL,
          user_agent TEXT,
          ip_address TEXT,
          status TEXT NOT NULL DEFAULT 'Pending',
          registered_at TEXT NOT NULL DEFAULT (datetime('now')),
          last_seen TEXT NOT NULL DEFAULT (datetime('now')),
          UNIQUE(user_id, device_id),
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`
      ).run();
    } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS password_resets (
          reset_id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          otp_code TEXT NOT NULL,
          attempts INTEGER NOT NULL DEFAULT 0,
          channel TEXT,
          expires_at TEXT NOT NULL,
          FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
        )`
      ).run();
    } catch (_) {}
    try { await db.prepare('ALTER TABLE password_resets ADD COLUMN attempts INTEGER NOT NULL DEFAULT 0').run(); } catch (_) {}
    try { await db.prepare('ALTER TABLE password_resets ADD COLUMN channel TEXT').run(); } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS backup_settings (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          auto_enabled INTEGER NOT NULL DEFAULT 1,
          retention_count INTEGER NOT NULL DEFAULT 14,
          schedule_label TEXT NOT NULL DEFAULT 'Daily at 02:00 UTC (03:00 WAT)',
          last_backup_at TEXT,
          updated_by TEXT
        )`
      ).run();
      await db.prepare("INSERT OR IGNORE INTO backup_settings (id, auto_enabled, retention_count, schedule_label) VALUES (1, 1, 14, 'Daily at 02:00 UTC (03:00 WAT)')").run();
    } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS system_backups (
          id TEXT PRIMARY KEY,
          backup_type TEXT NOT NULL DEFAULT 'Manual',
          created_by TEXT NOT NULL,
          tables_count INTEGER NOT NULL DEFAULT 0,
          total_rows INTEGER NOT NULL DEFAULT 0,
          size_bytes INTEGER NOT NULL DEFAULT 0,
          summary_json TEXT NOT NULL,
          payload_json TEXT NOT NULL,
          r2_key TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`
      ).run();
    } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS support_tickets (
          id TEXT PRIMARY KEY,
          ticket_no TEXT UNIQUE NOT NULL,
          branch_id TEXT NOT NULL,
          category TEXT NOT NULL,
          priority TEXT NOT NULL DEFAULT 'Medium',
          subject TEXT NOT NULL,
          description TEXT NOT NULL,
          reporting_to_role TEXT NOT NULL DEFAULT 'BRANCH_MANAGER',
          created_by_id TEXT NOT NULL,
          created_by_name TEXT NOT NULL,
          created_by_role TEXT NOT NULL,
          status TEXT NOT NULL DEFAULT 'Open',
          resolution_note TEXT,
          resolved_by TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          updated_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`
      ).run();
    } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS support_comments (
          id TEXT PRIMARY KEY,
          ticket_id TEXT NOT NULL,
          author_id TEXT NOT NULL,
          author_name TEXT NOT NULL,
          author_role TEXT NOT NULL,
          message TEXT NOT NULL,
          is_escalation INTEGER NOT NULL DEFAULT 0,
          created_at TEXT NOT NULL DEFAULT (datetime('now')),
          FOREIGN KEY (ticket_id) REFERENCES support_tickets(id) ON DELETE CASCADE
        )`
      ).run();
    } catch (_) {}
    try {
      await db.prepare(
        `CREATE TABLE IF NOT EXISTS expenses (
          id TEXT PRIMARY KEY,
          expense_no TEXT UNIQUE NOT NULL,
          date TEXT NOT NULL,
          branch_id TEXT NOT NULL,
          category TEXT NOT NULL,
          description TEXT NOT NULL,
          vendor_payee TEXT NOT NULL,
          amount REAL NOT NULL,
          payment_method TEXT NOT NULL DEFAULT 'Cash',
          receipt_ref TEXT,
          status TEXT NOT NULL DEFAULT 'Pending',
          recorded_by_id TEXT NOT NULL,
          recorded_by_name TEXT NOT NULL,
          approved_by TEXT,
          approved_at TEXT,
          created_at TEXT NOT NULL DEFAULT (datetime('now'))
        )`
      ).run();
    } catch (_) {}
    schemaChecked = true;
  }

  const existing = await db.prepare('SELECT id FROM users LIMIT 1').first();
  if (!existing) {
    const hash = await hashPassword('Admin@2026', env);
    await db.prepare(
      'INSERT INTO users (id, name, email, phone, job_title, password_hash, role, branch_id, mfa_enabled, mfa_secret, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind('usr-1', 'HQ Administrator', 'admin@petroflow.ng', '08062852371', 'Managing Director', hash, 'SUPER_ADMIN', 'ALL', 1, 'JBSWY3DPEHPK3PXP', 'Active').run();
  }
}

async function getSessionUser(request, db) {
  const auth = request.headers.get('Authorization') || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) return null;
  const row = await db.prepare(
    `SELECT u.id, u.name, u.email, u.phone, u.job_title, u.role, u.branch_id, u.mfa_enabled, u.must_change_password, u.password_hash, u.status
     FROM sessions s JOIN users u ON s.user_id = u.id
     WHERE s.token = ? AND s.expires_at > datetime('now') AND u.status = 'Active'`
  ).bind(token).first();
  return row || null;
}

async function logAudit(db, user, action, details) {
  try {
    await db.prepare(
      'INSERT INTO audit_logs (id, actor, role, action, details) VALUES (?, ?, ?, ?, ?)'
    ).bind(`log-${Date.now()}-${Math.floor(Math.random() * 999)}`, user?.name || 'System', user?.role || 'SYSTEM', action, details).run();
  } catch (_) {}
}

async function runDatabaseBackup(db, env, backupType = 'Manual', actorName = 'System') {
  const snapshot = {};
  const summary = {};
  let totalRows = 0;

  for (const tbl of BACKUP_TABLES) {
    try {
      const rows = (await db.prepare(`SELECT * FROM ${tbl}`).all()).results || [];
      snapshot[tbl] = rows;
      summary[tbl] = rows.length;
      totalRows += rows.length;
    } catch (_) {
      snapshot[tbl] = [];
      summary[tbl] = 0;
    }
  }

  const backupId = `BKP-${new Date().toISOString().replace(/[-:T.Z]/g, '').slice(0, 14)}-${Math.floor(100 + Math.random() * 900)}`;
  const payloadObj = {
    backupId,
    app: 'Petroleum Filling Station ERP v6.3',
    vendor: 'Coperbyte Technologies',
    backupType,
    createdBy: actorName,
    createdAt: new Date().toISOString(),
    summary,
    tables: snapshot,
  };
  const payloadJson = JSON.stringify(payloadObj);
  const sizeBytes = new TextEncoder().encode(payloadJson).length;
  let r2Key = null;

  // Optional Cloudflare R2 Offload if R2_BACKUPS binding is attached
  if (env.R2_BACKUPS && typeof env.R2_BACKUPS.put === 'function') {
    try {
      r2Key = `petroflow-backups/${backupId}.json`;
      await env.R2_BACKUPS.put(r2Key, payloadJson, {
        httpMetadata: { contentType: 'application/json' },
      });
    } catch (e) {
      console.error('R2 backup upload failed:', e.message);
      r2Key = null;
    }
  }

  await db.batch([
    db.prepare(
      `INSERT INTO system_backups (id, backup_type, created_by, tables_count, total_rows, size_bytes, summary_json, payload_json, r2_key)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).bind(backupId, backupType, actorName, BACKUP_TABLES.length, totalRows, sizeBytes, JSON.stringify(summary), payloadJson, r2Key),
    db.prepare("UPDATE backup_settings SET last_backup_at = datetime('now') WHERE id = 1"),
  ]);

  // Enforce retention count
  const settings = await db.prepare('SELECT retention_count FROM backup_settings WHERE id = 1').first();
  const keep = Math.max(3, Math.min(60, Number(settings?.retention_count) || 14));
  await db.prepare(
    `DELETE FROM system_backups WHERE id NOT IN (SELECT id FROM system_backups ORDER BY created_at DESC LIMIT ?)`
  ).bind(keep).run();

  await logAudit(db, { name: actorName, role: backupType === 'Scheduled' ? 'SYSTEM' : 'SUPER_ADMIN' }, `${backupType} Backup Created`, `${backupId} (${totalRows} rows, ${Math.round(sizeBytes / 1024)} KB${r2Key ? ', R2 synced' : ''})`);
  return { id: backupId, backupType, createdBy: actorName, tablesCount: BACKUP_TABLES.length, totalRows, sizeBytes, r2Key, summary };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    if (!path.startsWith('/api/')) {
      return env.ASSETS.fetch(request);
    }

    if (!env.DB) {
      return json({ ok: false, error: 'Cloudflare D1 database binding "DB" is not connected.' }, 500);
    }

    const db = env.DB;
    const licSecret = env.LICENSE_SECRET || 'COPERBYTE-LIVE-PROD-SECRET-2026';

    try {
      await ensureSchemaAndAdmin(db, env);

      // --- PUBLIC: License Status + Payment Verification Status ---
      if (path === '/api/license' && request.method === 'GET') {
        const lic = await db.prepare('SELECT * FROM licenses WHERE id = 1').first();
        const payments = (await db.prepare('SELECT id, company_name, tier, duration_months, amount_ngn, bank_name, transfer_reference, payer_name, payment_date, status, verified_at, verified_note, generated_key, created_at FROM license_payments ORDER BY created_at DESC LIMIT 10').all()).results;
        return json({
          ok: true,
          license: lic || null,
          licenseExpired: lic ? isLicenseExpired(lic) : false,
          trialUsed: Boolean(lic && lic.trial_used),
          payments,
        });
      }

      // --- PUBLIC: Client Self-Service 30-Day Trial License Generation ---
      if (path === '/api/license/trial' && request.method === 'POST') {
        const existingLic = await db.prepare('SELECT * FROM licenses WHERE id = 1').first();
        if (existingLic && (existingLic.trial_used || !isLicenseExpired(existingLic))) {
          return json({ ok: false, error: 'A trial license has already been used on this deployment. Please submit bank payment for a paid license.' }, 403);
        }
        const body = await request.json();
        const companyName = String(body.companyName || 'PetroFlow Energy Ltd').trim();
        const now = new Date();
        const exp = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
        const expiryYM = `${exp.getUTCFullYear()}${String(exp.getUTCMonth() + 1).padStart(2, '0')}`;
        const key = generateSignedKey('TRL', expiryYM, licSecret);
        const expiresAt = exp.toISOString().slice(0, 10);
        const activatedAt = now.toISOString().slice(0, 10);

        await db.prepare(
          `INSERT INTO licenses (id, license_key, licensed_to, tier, max_branches, expires_at, activated_at, trial_used)
           VALUES (1, ?, ?, '30-Day Trial', 2, ?, ?, 1)
           ON CONFLICT(id) DO UPDATE SET license_key=excluded.license_key, licensed_to=excluded.licensed_to,
           tier=excluded.tier, max_branches=excluded.max_branches, expires_at=excluded.expires_at, activated_at=excluded.activated_at, trial_used=1`
        ).bind(key, companyName, expiresAt, activatedAt).run();

        await logAudit(db, null, 'Trial License Generated', `Client generated 30-day trial (${key}) for ${companyName}`);
        const lic = await db.prepare('SELECT * FROM licenses WHERE id = 1').first();
        return json({ ok: true, key, license: lic });
      }

      // --- CLIENT ADMIN: Submit Bank Transfer Payment Claim for Developer Verification ---
      if (path === '/api/license/payment-claim' && request.method === 'POST') {
        const body = await request.json();
        const tier = String(body.tier || 'STD').trim().toUpperCase();
        if (!['STD', 'ENT'].includes(tier)) {
          return json({ ok: false, error: 'Select Standard (STD) or Enterprise (ENT) tier.' }, 400);
        }
        const companyName = String(body.companyName || '').trim();
        const bankName = String(body.bankName || '').trim();
        const transferReference = String(body.transferReference || '').trim();
        const payerName = String(body.payerName || '').trim();
        const amountNgn = Number(body.amountNgn || 0);
        const durationMonths = Math.max(1, Math.min(36, Number(body.durationMonths) || 12));
        const paymentDate = String(body.paymentDate || new Date().toISOString().slice(0, 10)).trim();

        if (!companyName || !bankName || !transferReference || !payerName || amountNgn <= 0) {
          return json({ ok: false, error: 'All bank transfer details (company, bank, reference, payer, amount) are required.' }, 400);
        }

        const sessionUser = await getSessionUser(request, db);
        const submittedBy = sessionUser ? `${sessionUser.name} (${sessionUser.role})` : 'Client Admin (Activation Gate)';
        const id = `pay-${Date.now()}-${Math.floor(Math.random() * 999)}`;

        await db.prepare(
          `INSERT INTO license_payments (id, company_name, tier, duration_months, amount_ngn, bank_name, transfer_reference, payer_name, payment_date, status, submitted_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Pending', ?)`
        ).bind(id, companyName, tier, durationMonths, amountNgn, bankName, transferReference, payerName, paymentDate, submittedBy).run();

        await logAudit(db, sessionUser, 'Bank Payment Submitted', `${companyName} submitted ${tier} transfer ref ${transferReference} (NGN ${amountNgn})`);
        return json({ ok: true, paymentId: id });
      }

      // --- CLIENT ADMIN: Generate & Activate Paid License Key (ONLY AFTER Developer Bank Verification) ---
      if (path === '/api/license/generate-paid' && request.method === 'POST') {
        const { paymentId } = await request.json();
        const pay = await db.prepare('SELECT * FROM license_payments WHERE id = ?').bind(String(paymentId || '').trim()).first();
        if (!pay) return json({ ok: false, error: 'Payment record not found.' }, 404);
        if (pay.status === 'Claimed') {
          return json({ ok: false, error: 'A license key has already been generated for this payment.' }, 400);
        }
        if (pay.status !== 'Verified') {
          return json({ ok: false, error: 'Payment has not been verified by Coperbyte Technologies yet. Please wait for bank confirmation.' }, 403);
        }

        const now = new Date();
        const exp = new Date(now.getFullYear(), now.getMonth() + Number(pay.duration_months || 12), now.getDate());
        const expiryYM = `${exp.getFullYear()}${String(exp.getMonth() + 1).padStart(2, '0')}`;
        const key = generateSignedKey(pay.tier, expiryYM, licSecret);
        const tierMeta = pay.tier === 'ENT' ? { label: 'Enterprise', maxBranches: 50 } : { label: 'Standard Multi-Branch', maxBranches: 5 };
        const expiresAt = exp.toISOString().slice(0, 10);
        const activatedAt = now.toISOString().slice(0, 10);

        await db.batch([
          db.prepare(
            `INSERT INTO licenses (id, license_key, licensed_to, tier, max_branches, expires_at, activated_at, trial_used)
             VALUES (1, ?, ?, ?, ?, ?, ?, 1)
             ON CONFLICT(id) DO UPDATE SET license_key=excluded.license_key, licensed_to=excluded.licensed_to,
             tier=excluded.tier, max_branches=excluded.max_branches, expires_at=excluded.expires_at, activated_at=excluded.activated_at, trial_used=1`
          ).bind(key, pay.company_name, tierMeta.label, tierMeta.maxBranches, expiresAt, activatedAt),
          db.prepare("UPDATE license_payments SET status = 'Claimed', generated_key = ? WHERE id = ?").bind(key, pay.id),
        ]);

        const sessionUser = await getSessionUser(request, db);
        await logAudit(db, sessionUser, 'Paid License Generated', `Generated ${tierMeta.label} key (${key}) after verified bank payment ${pay.transfer_reference}`);
        const lic = await db.prepare('SELECT * FROM licenses WHERE id = 1').first();
        return json({ ok: true, key, license: lic });
      }

      // --- DEVELOPER ONLY: List Client Bank Payment Claims ---
      if (path === '/api/developer/payments/list' && request.method === 'POST') {
        const devSecret = (env.DEVELOPER_KEY || '').trim();
        if (!devSecret) return json({ ok: false, error: 'DEVELOPER_KEY secret is not configured in Cloudflare.' }, 503);
        const providedKey = String(request.headers.get('X-Developer-Key') || '').trim();
        if (!providedKey || !timingSafeEqual(providedKey, devSecret)) {
          return json({ ok: false, error: 'Unauthorized: Valid Coperbyte Developer Key required.' }, 403);
        }
        const payments = (await db.prepare('SELECT * FROM license_payments ORDER BY created_at DESC LIMIT 50').all()).results;
        return json({ ok: true, payments });
      }

      // --- DEVELOPER ONLY: Verify or Reject Bank Payment (Unlocks Client Admin Key Generation) ---
      if (path === '/api/developer/payments/verify' && request.method === 'POST') {
        const devSecret = (env.DEVELOPER_KEY || '').trim();
        if (!devSecret) return json({ ok: false, error: 'DEVELOPER_KEY secret is not configured in Cloudflare.' }, 503);
        const providedKey = String(request.headers.get('X-Developer-Key') || '').trim();
        if (!providedKey || !timingSafeEqual(providedKey, devSecret)) {
          return json({ ok: false, error: 'Unauthorized: Valid Coperbyte Developer Key required.' }, 403);
        }
        const body = await request.json();
        const status = body.action === 'verify' ? 'Verified' : 'Rejected';
        const note = String(body.note || '').trim();
        const pay = await db.prepare('SELECT * FROM license_payments WHERE id = ?').bind(String(body.paymentId || '')).first();
        if (!pay) return json({ ok: false, error: 'Payment record not found.' }, 404);

        await db.prepare("UPDATE license_payments SET status = ?, verified_at = datetime('now'), verified_note = ? WHERE id = ?")
          .bind(status, note || (status === 'Verified' ? 'Bank payment confirmed by Coperbyte Technologies' : 'Payment not found in bank statement'), pay.id).run();
        await logAudit(db, { name: 'Coperbyte Developer', role: 'DEVELOPER' }, `Bank Payment ${status}`, `${pay.company_name} (Ref: ${pay.transfer_reference})`);
        return json({ ok: true, status });
      }

      // --- PUBLIC: Activate License ---
      if (path === '/api/license/activate' && request.method === 'POST') {
        const body = await request.json();
        const check = validateLicense(body.licenseKey, licSecret);
        if (!check.valid) return json({ ok: false, error: check.error }, 400);
        const now = new Date().toISOString().slice(0, 10);
        await db.prepare(
          `INSERT INTO licenses (id, license_key, licensed_to, tier, max_branches, expires_at, activated_at)
           VALUES (1, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET license_key=excluded.license_key, licensed_to=excluded.licensed_to,
           tier=excluded.tier, max_branches=excluded.max_branches, expires_at=excluded.expires_at, activated_at=excluded.activated_at`
        ).bind(check.key, (body.companyName || 'PetroFlow Energy Ltd').trim(), check.tier, check.maxBranches, check.expiresAt, now).run();
        await logAudit(db, null, 'License Activated', `${check.tier} (${check.key})`);
        const lic = await db.prepare('SELECT * FROM licenses WHERE id = 1').first();
        return json({ ok: true, license: lic });
      }

      // --- DEVELOPER ONLY: ISSUE SIGNED CLIENT LICENSE KEY ---
      if (path === '/api/developer/license/issue' && request.method === 'POST') {
        const devSecret = (env.DEVELOPER_KEY || '').trim();
        if (!devSecret) {
          return json({
            ok: false,
            error: 'DEVELOPER_KEY secret is not configured in Cloudflare Workers Settings -> Variables and Secrets.',
          }, 503);
        }
        const body = await request.json();
        const providedKey = String(request.headers.get('X-Developer-Key') || body.developerKey || '').trim();
        if (!providedKey || !timingSafeEqual(providedKey, devSecret)) {
          await logAudit(db, null, 'Unauthorized License Attempt', 'Blocked invalid Developer Key attempt');
          return json({ ok: false, error: 'Unauthorized: Valid Coperbyte Developer Key required.' }, 403);
        }

        const tier = String(body.tier || 'ENT').trim().toUpperCase();
        const expiryYM = String(body.expiryYM || '').trim();
        const clientName = String(body.clientName || 'Client').trim();
        if (!['TRL', 'STD', 'ENT'].includes(tier)) {
          return json({ ok: false, error: 'Invalid tier. Choose TRL, STD, or ENT.' }, 400);
        }
        if (!/^\d{6}$/.test(expiryYM)) {
          return json({ ok: false, error: 'Invalid expiry format. Use YYYYMM (e.g. 202712).' }, 400);
        }

        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        const rndBytes = new Uint8Array(4);
        crypto.getRandomValues(rndBytes);
        let rand = '';
        for (let i = 0; i < 4; i++) rand += chars[rndBytes[i] % chars.length];

        const core = `CBYTE-${tier}-${expiryYM}-${rand}`;
        const key = `${core}-${computeLicenseChecksum(core, licSecret)}`;
        await logAudit(db, { name: 'Coperbyte Developer', role: 'DEVELOPER' }, 'Developer License Issued', `Issued ${tier} key (${expiryYM}) for ${clientName} ending in ${key.slice(-4)}`);
        return json({ ok: true, key, tier, expiryYM, clientName });
      }

      // --- AUTH Step 1: Login with Email OR Phone + Hardened Verify + Lockout + Live OTP ---
      if (path === '/api/auth/login' && request.method === 'POST') {
        const body = await request.json();
        const identifierRaw = String(body.identifier || body.email || '').trim();
        const password = body.password || '';
        const otpChannel = body.otpChannel || 'auto'; // auto | sms | email
        if (!identifierRaw) return json({ ok: false, error: 'Enter your email address or phone number.' }, 400);

        const normPhone = normalizePhone(identifierRaw);
        const user = await db.prepare(
          `SELECT * FROM users WHERE lower(email) = lower(?) OR (phone IS NOT NULL AND phone != '' AND phone = ?)`
        ).bind(identifierRaw, normPhone || '__NONE__').first();

        if (!user || user.status !== 'Active') {
          return json({ ok: false, error: 'Invalid email/phone or disabled account.' }, 401);
        }

        // Check brute-force lockout
        if (user.locked_until && new Date(user.locked_until.replace(' ', 'T') + 'Z') > new Date()) {
          return json({ ok: false, error: 'Account temporarily locked after 5 failed attempts. Try again in 15 minutes or ask Super Admin to reset.' }, 429);
        }

        const check = await verifyPassword(password, user.password_hash, env);
        if (!check.valid) {
          const nextAttempts = (Number(user.failed_attempts) || 0) + 1;
          if (nextAttempts >= 5) {
            await db.prepare("UPDATE users SET failed_attempts = ?, locked_until = datetime('now', '+15 minutes') WHERE id = ?").bind(nextAttempts, user.id).run();
            await logAudit(db, user, 'Account Locked', '5 consecutive failed login attempts');
            return json({ ok: false, error: 'Too many failed attempts. Account locked for 15 minutes.' }, 429);
          }
          await db.prepare('UPDATE users SET failed_attempts = ? WHERE id = ?').bind(nextAttempts, user.id).run();
          return json({ ok: false, error: `Invalid password (${5 - nextAttempts} attempts remaining).` }, 401);
        }

        // Reset failed attempts & transparently upgrade legacy password hashes to salted+peppered PBKDF2
        if (check.needsUpgrade) {
          const upgradedHash = await hashPassword(password, env);
          await db.prepare('UPDATE users SET password_hash = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?').bind(upgradedHash, user.id).run();
        } else if (user.failed_attempts > 0 || user.locked_until) {
          await db.prepare('UPDATE users SET failed_attempts = 0, locked_until = NULL WHERE id = ?').bind(user.id).run();
        }

        // --- DEVICE REGISTRATION CHECK ---
        const deviceId = String(body.deviceId || '').trim() || `dev-${randomToken(8)}`;
        const deviceName = String(body.deviceName || 'Web Browser').trim().slice(0, 120);
        const userAgent = String(request.headers.get('User-Agent') || '').slice(0, 250);
        const ipAddress = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'Unknown';

        const existingDevice = await db.prepare(
          'SELECT * FROM user_devices WHERE user_id = ? AND device_id = ?'
        ).bind(user.id, deviceId).first();

        if (existingDevice && existingDevice.status === 'Revoked') {
          await logAudit(db, user, 'Blocked Revoked Device', `Denied login from revoked device ${deviceName} (${ipAddress})`);
          return json({ ok: false, error: 'This device has been revoked. Contact Super Admin to restore access.' }, 403);
        }

        const isNewDevice = !existingDevice || existingDevice.status !== 'Trusted';

        if (isNewDevice) {
          await db.prepare(
            `INSERT INTO user_devices (id, user_id, device_id, device_name, user_agent, ip_address, status, registered_at, last_seen)
             VALUES (?, ?, ?, ?, ?, ?, 'Pending', datetime('now'), datetime('now'))
             ON CONFLICT(user_id, device_id) DO UPDATE SET device_name=excluded.device_name, user_agent=excluded.user_agent, ip_address=excluded.ip_address, last_seen=datetime('now')`
          ).bind(`ud-${Date.now()}-${Math.floor(Math.random() * 999)}`, user.id, deviceId, deviceName, userAgent, ipAddress).run();
        } else {
          await db.prepare("UPDATE user_devices SET last_seen = datetime('now'), ip_address = ?, device_name = ? WHERE id = ?")
            .bind(ipAddress, deviceName, existingDevice.id).run();
        }

        // Require OTP if this is a new/unconfirmed device OR if user has MFA enabled
        if (isNewDevice || user.mfa_enabled) {
          const challengeId = randomToken(16);
          const otp = generateSecureOtp();
          const otpHash = await hashOtp(otp, challengeId);
          const purpose = isNewDevice ? 'device_registration' : 'login';
          const inferredChannel = otpChannel !== 'auto' ? otpChannel : (identifierRaw.includes('@') ? 'email' : 'sms');
          const delivery = await dispatchOtp(env, user, otp, purpose, inferredChannel);

          if (!delivery.delivered && !delivery.demoAllowed) {
            return json({ ok: false, error: 'OTP delivery provider is not configured. Contact your Super Admin.' }, 503);
          }

          await db.prepare('DELETE FROM mfa_challenges WHERE user_id = ?').bind(user.id).run();
          await db.prepare(
            "INSERT INTO mfa_challenges (challenge_id, user_id, otp_code, attempts, channel, device_id, device_name, purpose, expires_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?, datetime('now', '+5 minutes'))"
          ).bind(challengeId, user.id, otpHash, delivery.channel, deviceId, deviceName, purpose).run();

          const resPayload = {
            ok: true,
            mfaRequired: true,
            isNewDevice,
            deviceName,
            challengeId,
            contactTarget: delivery.maskedTarget,
            deliveryChannel: delivery.channel,
            delivered: delivery.delivered,
            provider: delivery.provider,
            availableChannels: {
              email: Boolean(cleanDisplayEmail(user.email)),
              sms: Boolean(user.phone),
            },
          };
          if (!delivery.delivered && delivery.demoAllowed) {
            resPayload.devOtp = otp;
          }
          return json(resPayload);
        }

        const token = randomToken(24);
        await db.prepare("INSERT INTO sessions (token, user_id, device_id, expires_at) VALUES (?, ?, ?, datetime('now', '+12 hours'))").bind(token, user.id, deviceId).run();
        await logAudit(db, user, 'User Login', `Signed in from trusted device ${deviceName}`);
        return json({ ok: true, mfaRequired: false, token, user: formatUserProfile(user) });
      }

      // --- AUTH Step 2: Verify Hashed MFA Code (Max 5 Attempts) ---
      if (path === '/api/auth/mfa' && request.method === 'POST') {
        const { challengeId, code } = await request.json();
        const ch = await db.prepare(
          "SELECT * FROM mfa_challenges WHERE challenge_id = ? AND expires_at > datetime('now')"
        ).bind(String(challengeId || '').trim()).first();
        if (!ch) {
          return json({ ok: false, error: 'MFA code expired. Please sign in again.' }, 401);
        }
        const okOtp = await verifyOtpHash(String(code || '').trim(), ch.challenge_id, ch.otp_code);
        if (!okOtp) {
          const nextAtt = (Number(ch.attempts) || 0) + 1;
          if (nextAtt >= 5) {
            await db.prepare('DELETE FROM mfa_challenges WHERE challenge_id = ?').bind(ch.challenge_id).run();
            return json({ ok: false, error: 'Too many invalid OTP attempts. Please request a new code.' }, 429);
          }
          await db.prepare('UPDATE mfa_challenges SET attempts = ? WHERE challenge_id = ?').bind(nextAtt, ch.challenge_id).run();
          return json({ ok: false, error: `Invalid 6-digit MFA code (${5 - nextAtt} tries left).` }, 401);
        }
        await db.prepare('DELETE FROM mfa_challenges WHERE challenge_id = ?').bind(ch.challenge_id).run();
        const user = await db.prepare('SELECT * FROM users WHERE id = ?').bind(ch.user_id).first();
        if (ch.device_id) {
          await db.prepare("UPDATE user_devices SET status = 'Trusted', last_seen = datetime('now') WHERE user_id = ? AND device_id = ?")
            .bind(user.id, ch.device_id).run();
        }
        const token = randomToken(24);
        await db.prepare("INSERT INTO sessions (token, user_id, device_id, expires_at) VALUES (?, ?, ?, datetime('now', '+12 hours'))")
          .bind(token, user.id, ch.device_id || null).run();
        const actionLabel = ch.purpose === 'device_registration' ? 'Device Registered' : 'MFA Login';
        const actionDetails = ch.purpose === 'device_registration'
          ? `Confirmed new device "${ch.device_name || 'Browser'}" via ${ch.channel || 'otp'}`
          : `Verified 6-digit OTP via ${ch.channel || 'mfa'}`;
        await logAudit(db, user, actionLabel, actionDetails);
        return json({ ok: true, token, deviceRegistered: ch.purpose === 'device_registration', user: formatUserProfile(user) });
      }

      // --- AUTH: Resend MFA OTP (Supports switching between SMS & Email) ---
      if (path === '/api/auth/resend-mfa' && request.method === 'POST') {
        const { challengeId, channel } = await request.json();
        const ch = await db.prepare('SELECT * FROM mfa_challenges WHERE challenge_id = ?').bind(String(challengeId || '').trim()).first();
        if (!ch) return json({ ok: false, error: 'Session expired. Please log in again.' }, 401);
        const user = await db.prepare('SELECT * FROM users WHERE id = ? AND status = "Active"').bind(ch.user_id).first();
        if (!user) return json({ ok: false, error: 'Account not found.' }, 404);

        const newChallengeId = randomToken(16);
        const otp = generateSecureOtp();
        const otpHash = await hashOtp(otp, newChallengeId);
        const purpose = ch.purpose || 'login';
        const delivery = await dispatchOtp(env, user, otp, purpose, channel || ch.channel || 'auto');

        await db.batch([
          db.prepare('DELETE FROM mfa_challenges WHERE challenge_id = ?').bind(ch.challenge_id),
          db.prepare("INSERT INTO mfa_challenges (challenge_id, user_id, otp_code, attempts, channel, device_id, device_name, purpose, expires_at) VALUES (?, ?, ?, 0, ?, ?, ?, ?, datetime('now', '+5 minutes'))")
            .bind(newChallengeId, user.id, otpHash, delivery.channel, ch.device_id || null, ch.device_name || null, purpose),
        ]);

        const payload = {
          ok: true,
          isNewDevice: purpose === 'device_registration',
          deviceName: ch.device_name || '',
          challengeId: newChallengeId,
          contactTarget: delivery.maskedTarget,
          deliveryChannel: delivery.channel,
          delivered: delivery.delivered,
          provider: delivery.provider,
          availableChannels: { email: Boolean(cleanDisplayEmail(user.email)), sms: Boolean(user.phone) },
        };
        if (!delivery.delivered && delivery.demoAllowed) payload.devOtp = otp;
        return json(payload);
      }

      // --- PUBLIC AUTH: Self-Service Forgot Password Step 1 (Send Live SMS/Email OTP) ---
      if (path === '/api/auth/forgot-password' && request.method === 'POST') {
        const body = await request.json();
        const identifierRaw = String(body.identifier || '').trim();
        const preferredChannel = body.otpChannel || 'auto';
        if (!identifierRaw) return json({ ok: false, error: 'Enter your registered email address or phone number.' }, 400);

        const normPhone = normalizePhone(identifierRaw);
        const target = await db.prepare(
          `SELECT * FROM users WHERE lower(email) = lower(?) OR (phone IS NOT NULL AND phone != '' AND phone = ?)`
        ).bind(identifierRaw, normPhone || '__NONE__').first();

        if (!target || target.status !== 'Active') {
          return json({ ok: false, error: 'No active account found with that email or phone number.' }, 404);
        }

        const resetId = randomToken(16);
        const otp = generateSecureOtp();
        const otpHash = await hashOtp(otp, resetId);
        const inferredChannel = preferredChannel !== 'auto' ? preferredChannel : (identifierRaw.includes('@') ? 'email' : 'sms');
        const delivery = await dispatchOtp(env, target, otp, 'reset', inferredChannel);

        if (!delivery.delivered && !delivery.demoAllowed) {
          return json({ ok: false, error: 'OTP delivery provider is not configured. Contact Super Admin.' }, 503);
        }

        await db.prepare('DELETE FROM password_resets WHERE user_id = ?').bind(target.id).run();
        await db.prepare(
          "INSERT INTO password_resets (reset_id, user_id, otp_code, attempts, channel, expires_at) VALUES (?, ?, ?, 0, ?, datetime('now', '+10 minutes'))"
        ).bind(resetId, target.id, otpHash, delivery.channel).run();

        await logAudit(db, target, 'Password Reset Requested', `OTP sent via ${delivery.channel} (${delivery.provider})`);
        const payload = {
          ok: true,
          resetId,
          contactTarget: delivery.maskedTarget,
          deliveryChannel: delivery.channel,
          delivered: delivery.delivered,
          provider: delivery.provider,
        };
        if (!delivery.delivered && delivery.demoAllowed) payload.devOtp = otp;
        return json(payload);
      }

      // --- PUBLIC AUTH: Self-Service Forgot Password Step 2 (Verify Hashed OTP & Set Strong Password) ---
      if (path === '/api/auth/reset-password' && request.method === 'POST') {
        const { resetId, code, newPassword } = await request.json();
        const strengthErr = validatePasswordStrength(String(newPassword || '').trim());
        if (strengthErr) return json({ ok: false, error: strengthErr }, 400);

        const rec = await db.prepare(
          "SELECT * FROM password_resets WHERE reset_id = ? AND expires_at > datetime('now')"
        ).bind(String(resetId || '').trim()).first();
        if (!rec) {
          return json({ ok: false, error: 'Reset code expired. Please request a new code.' }, 401);
        }

        const okOtp = await verifyOtpHash(String(code || '').trim(), rec.reset_id, rec.otp_code);
        if (!okOtp) {
          const nextAtt = (Number(rec.attempts) || 0) + 1;
          if (nextAtt >= 5) {
            await db.prepare('DELETE FROM password_resets WHERE reset_id = ?').bind(rec.reset_id).run();
            return json({ ok: false, error: 'Too many invalid attempts. Request a new reset code.' }, 429);
          }
          await db.prepare('UPDATE password_resets SET attempts = ? WHERE reset_id = ?').bind(nextAtt, rec.reset_id).run();
          return json({ ok: false, error: `Invalid 6-digit reset code (${5 - nextAtt} tries left).` }, 401);
        }

        const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(rec.user_id).first();
        if (!target || target.status !== 'Active') {
          return json({ ok: false, error: 'Account is disabled or no longer exists.' }, 403);
        }

        const newHash = await hashPassword(String(newPassword).trim(), env);
        await db.batch([
          db.prepare('UPDATE users SET password_hash = ?, must_change_password = 0, failed_attempts = 0, locked_until = NULL WHERE id = ?').bind(newHash, target.id),
          db.prepare('DELETE FROM password_resets WHERE reset_id = ?').bind(rec.reset_id),
          db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id),
        ]);
        await logAudit(db, target, 'Self Password Reset', 'User reset own password via verified OTP');
        return json({ ok: true });
      }

      // --- AUTHENTICATED ROUTES ---
      const user = await getSessionUser(request, db);
      if (!user) return json({ ok: false, error: 'Unauthorized. Please sign in.' }, 401);

      const userProfile = formatUserProfile(user);
      const allowedTabs = userProfile.allowedTabs;
      const scopedBranch = user.branch_id === 'ALL' ? null : user.branch_id;

      // --- BOOTSTRAP ---
      if (path === '/api/bootstrap' && request.method === 'GET') {
        const whereBranch = scopedBranch ? ' WHERE branch_id = ?' : '';
        const bindArgs = scopedBranch ? [scopedBranch] : [];

        const branches = (await db.prepare(scopedBranch ? 'SELECT * FROM branches WHERE id = ?' : 'SELECT * FROM branches').bind(...bindArgs).all()).results;
        const tanks = (await db.prepare(`SELECT * FROM tanks${whereBranch}`).bind(...bindArgs).all()).results;
        const shifts = (await db.prepare(`SELECT * FROM shifts${whereBranch} ORDER BY date DESC, id DESC LIMIT 100`).bind(...bindArgs).all()).results;
        const deliveries = (await db.prepare(`SELECT * FROM deliveries${whereBranch} ORDER BY date DESC, id DESC LIMIT 50`).bind(...bindArgs).all()).results;
        const cementStock = (await db.prepare(`SELECT * FROM cement_stock${whereBranch}`).bind(...bindArgs).all()).results;
        const cementSales = (await db.prepare(`SELECT * FROM cement_sales${whereBranch} ORDER BY date DESC, id DESC LIMIT 100`).bind(...bindArgs).all()).results;
        const cementRestocks = (await db.prepare(`SELECT * FROM cement_restocks${whereBranch} ORDER BY date DESC, id DESC LIMIT 50`).bind(...bindArgs).all()).results;
        const expenses = (await db.prepare(`SELECT * FROM expenses${whereBranch} ORDER BY date DESC, id DESC LIMIT 150`).bind(...bindArgs).all()).results;
        const employees = (await db.prepare(`SELECT * FROM employees${whereBranch}`).bind(...bindArgs).all()).results;
        const attendance = (await db.prepare('SELECT * FROM attendance').all()).results;
        const payroll = (await db.prepare('SELECT * FROM payroll').all()).results;
        const license = await db.prepare('SELECT * FROM licenses WHERE id = 1').first();
        const licensePayments = user.role === 'SUPER_ADMIN'
          ? (await db.prepare('SELECT * FROM license_payments ORDER BY created_at DESC LIMIT 20').all()).results
          : [];

        // Role-Scoped Staff Support / Reporting Line Tickets
        let supportTickets = [];
        if (user.role === 'SUPER_ADMIN' || user.role === 'EXECUTIVE') {
          supportTickets = (await db.prepare('SELECT * FROM support_tickets ORDER BY updated_at DESC, created_at DESC LIMIT 100').all()).results;
        } else if (user.role === 'BRANCH_MANAGER') {
          supportTickets = (await db.prepare('SELECT * FROM support_tickets WHERE branch_id = ? OR created_by_id = ? ORDER BY updated_at DESC, created_at DESC LIMIT 100').bind(user.branch_id, user.id).all()).results;
        } else if (user.role === 'ACCOUNTANT' || user.role === 'HR_PAYROLL') {
          supportTickets = (await db.prepare('SELECT * FROM support_tickets WHERE reporting_to_role = ? OR created_by_id = ? ORDER BY updated_at DESC, created_at DESC LIMIT 100').bind(user.role, user.id).all()).results;
        } else {
          supportTickets = (await db.prepare('SELECT * FROM support_tickets WHERE created_by_id = ? ORDER BY updated_at DESC, created_at DESC LIMIT 100').bind(user.id).all()).results;
        }
        const supportComments = (await db.prepare('SELECT * FROM support_comments ORDER BY created_at ASC LIMIT 300').all()).results;

        // Automatic Backup Metadata (Super Admin & Executive)
        let backups = [];
        let backupSettings = null;
        if (user.role === 'SUPER_ADMIN' || user.role === 'EXECUTIVE') {
          backups = (await db.prepare('SELECT id, backup_type, created_by, tables_count, total_rows, size_bytes, summary_json, r2_key, created_at FROM system_backups ORDER BY created_at DESC LIMIT 50').all()).results;
          backupSettings = await db.prepare('SELECT * FROM backup_settings WHERE id = 1').first();
          if (backupSettings) backupSettings.r2Connected = Boolean(env.R2_BACKUPS);
        }

        const myDevices = (await db.prepare('SELECT id, device_id, device_name, ip_address, status, registered_at, last_seen FROM user_devices WHERE user_id = ? ORDER BY last_seen DESC').bind(user.id).all()).results;
        let users = [];
        let auditLogs = [];
        let allDevices = [];
        if (user.role === 'SUPER_ADMIN') {
          const rawUsers = (await db.prepare('SELECT id, name, email, phone, job_title, role, branch_id, mfa_enabled, must_change_password, status FROM users ORDER BY created_at DESC').all()).results;
          users = rawUsers.map(formatUserProfile);
          auditLogs = (await db.prepare('SELECT * FROM audit_logs ORDER BY timestamp DESC LIMIT 50').all()).results;
          allDevices = (await db.prepare(
            `SELECT d.id, d.user_id, d.device_id, d.device_name, d.ip_address, d.status, d.registered_at, d.last_seen, u.name as user_name, u.role as user_role
             FROM user_devices d JOIN users u ON d.user_id = u.id ORDER BY d.last_seen DESC LIMIT 100`
          ).all()).results;
        }

        const securityStatus = {
          encryption: (env.PASSWORD_PEPPER || env.SESSION_SECRET) ? 'PBKDF2-SHA256 (100k, 128-bit Salt + Server Pepper)' : 'PBKDF2-SHA256 (100k, 128-bit Per-User Salt)',
          emailOtpReady: Boolean(env.RESEND_API_KEY),
          smsOtpReady: Boolean(env.TERMII_API_KEY || (env.TWILIO_ACCOUNT_SID && env.TWILIO_AUTH_TOKEN && env.TWILIO_FROM)),
          smsProvider: env.TERMII_API_KEY ? 'Termii SMS' : (env.TWILIO_ACCOUNT_SID ? 'Twilio SMS' : 'Not Configured'),
        };
        return json({
          ok: true,
          user: userProfile,
          roleProfiles: ROLE_PROFILES,
          securityStatus,
          license,
          licenseExpired: license ? isLicenseExpired(license) : false,
          data: { branches, tanks, shifts, deliveries, cementStock, cementSales, cementRestocks, expenses, employees, attendance, payroll, users, auditLogs, myDevices, allDevices, licensePayments, supportTickets, supportComments, backups, backupSettings },
        });
      }

      // --- SELF PROFILE UPDATE (Update own name/phone/email/password) ---
      if (path === '/api/profile' && request.method === 'POST') {
        const b = await request.json();
        const newName = (b.name || user.name).trim();
        const newJobTitle = (b.jobTitle || user.job_title || userProfile.roleLabel).trim();
        const rawEmail = (b.email || '').trim().toLowerCase();
        const normPhone = normalizePhone(b.phone || '');

        if (!rawEmail && !normPhone) {
          return json({ ok: false, error: 'Profile must keep at least an email address or a phone number.' }, 400);
        }
        const storedEmail = rawEmail || `phone-${normPhone}${INTERNAL_PHONE_SUFFIX}`;

        const wantsPasswordChange = Boolean(b.newPassword && b.newPassword.trim().length > 0);
        if (wantsPasswordChange) {
          const strengthErr = validatePasswordStrength(b.newPassword.trim());
          if (strengthErr) return json({ ok: false, error: strengthErr }, 400);
          if (!user.must_change_password) {
            if (!b.currentPassword) {
              return json({ ok: false, error: 'Please enter your current password to set a new password.' }, 400);
            }
            const curCheck = await verifyPassword(b.currentPassword, user.password_hash, env);
            if (!curCheck.valid) {
              return json({ ok: false, error: 'Current password is incorrect.' }, 401);
            }
          }
          const newHash = await hashPassword(b.newPassword.trim(), env);
          await db.prepare('UPDATE users SET name = ?, job_title = ?, email = ?, phone = ?, password_hash = ?, must_change_password = 0 WHERE id = ?')
            .bind(newName, newJobTitle, storedEmail, normPhone || null, newHash, user.id).run();
          await logAudit(db, user, 'Password Changed', 'User updated own password from profile');
        } else {
          await db.prepare('UPDATE users SET name = ?, job_title = ?, email = ?, phone = ? WHERE id = ?')
            .bind(newName, newJobTitle, storedEmail, normPhone || null, user.id).run();
          await logAudit(db, user, 'Profile Updated', `Updated own profile (${rawEmail || normPhone})`);
        }
        return json({ ok: true });
      }

      // --- SUPER ADMIN: CREATE USER WITH EMAIL OR PHONE NUMBER (OR BOTH) ---
      if (path === '/api/users' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        const name = (b.name || '').trim();
        const rawEmail = (b.email || '').trim().toLowerCase();
        const normPhone = normalizePhone(b.phone || '');
        const role = b.role;

        if (!name) return json({ ok: false, error: 'Full name is required.' }, 400);
        if (!rawEmail && !normPhone) {
          return json({ ok: false, error: 'Please provide either an Email Address or a Phone Number (or both).' }, 400);
        }
        if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          return json({ ok: false, error: 'Invalid email address format.' }, 400);
        }
        if (normPhone && normPhone.length < 7) {
          return json({ ok: false, error: 'Phone number is too short.' }, 400);
        }
        if (!ROLE_PROFILES[role]) {
          return json({ ok: false, error: 'Invalid role profile selected.' }, 400);
        }

        // Check duplicates
        if (rawEmail) {
          const dupEmail = await db.prepare('SELECT id FROM users WHERE lower(email) = lower(?)').bind(rawEmail).first();
          if (dupEmail) return json({ ok: false, error: 'A user with this email already exists.' }, 409);
        }
        if (normPhone) {
          const dupPhone = await db.prepare('SELECT id FROM users WHERE phone = ?').bind(normPhone).first();
          if (dupPhone) return json({ ok: false, error: 'A user with this phone number already exists.' }, 409);
        }

        const storedEmail = rawEmail || `phone-${normPhone}${INTERNAL_PHONE_SUFFIX}`;
        const branchId = ROLE_PROFILES[role].scope === 'ALL' ? 'ALL' : (b.branchId || 'br-vi');
        const jobTitle = (b.jobTitle || '').trim() || ROLE_PROFILES[role].label;
        const hash = await hashPassword(b.password || 'Petro@2026', env);

        await db.prepare(
          'INSERT INTO users (id, name, email, phone, job_title, password_hash, role, branch_id, mfa_enabled, mfa_secret, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)'
        ).bind(`usr-${Date.now()}`, name, storedEmail, normPhone || null, jobTitle, hash, role, branchId, b.mfaEnabled ? 1 : 0, 'JBSWY3DPEHPK3PXP', 'Active').run();

        await logAudit(db, user, 'User Created', `${name} (${rawEmail || normPhone}) as ${ROLE_PROFILES[role].label}`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: UPDATE USER PROFILE / CONTACT / ROLE / MFA / STATUS ---
      if (path === '/api/users/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(b.userId).first();
        if (!target) return json({ ok: false, error: 'User not found.' }, 404);

        const name = (b.name !== undefined && b.name.trim()) ? b.name.trim() : target.name;
        const role = b.role && ROLE_PROFILES[b.role] ? b.role : target.role;
        const branchId = ROLE_PROFILES[role].scope === 'ALL' ? 'ALL' : (b.branchId || target.branch_id);
        const mfaEnabled = b.mfaEnabled !== undefined ? (b.mfaEnabled ? 1 : 0) : target.mfa_enabled;
        const status = b.status || target.status;
        const jobTitle = b.jobTitle !== undefined ? b.jobTitle.trim() : target.job_title;

        const rawEmail = b.email !== undefined ? String(b.email || '').trim().toLowerCase() : cleanDisplayEmail(target.email);
        const normPhone = b.phone !== undefined ? normalizePhone(b.phone || '') : (target.phone || '');
        if (!rawEmail && !normPhone) {
          return json({ ok: false, error: 'User must have at least an email address or a phone number.' }, 400);
        }
        if (rawEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawEmail)) {
          return json({ ok: false, error: 'Invalid email address format.' }, 400);
        }
        if (rawEmail) {
          const dup = await db.prepare('SELECT id FROM users WHERE lower(email) = lower(?) AND id != ?').bind(rawEmail, target.id).first();
          if (dup) return json({ ok: false, error: 'Another user already uses that email.' }, 409);
        }
        if (normPhone) {
          const dupP = await db.prepare('SELECT id FROM users WHERE phone = ? AND id != ?').bind(normPhone, target.id).first();
          if (dupP) return json({ ok: false, error: 'Another user already uses that phone number.' }, 409);
        }
        const storedEmail = rawEmail || `phone-${normPhone}${INTERNAL_PHONE_SUFFIX}`;

        if (target.id === user.id && status !== 'Active') {
          return json({ ok: false, error: 'You cannot disable your own active Super Admin account.' }, 400);
        }

        await db.prepare('UPDATE users SET name = ?, email = ?, phone = ?, role = ?, branch_id = ?, mfa_enabled = ?, status = ?, job_title = ? WHERE id = ?')
          .bind(name, storedEmail, normPhone || null, role, branchId, mfaEnabled, status, jobTitle, target.id).run();

        await logAudit(db, user, 'User Profile Updated', `${name} -> ${ROLE_PROFILES[role].label} (${status}, MFA: ${mfaEnabled ? 'On' : 'Off'})`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: RESET ANY USER'S PASSWORD ---
      if (path === '/api/users/reset-password' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        const target = await db.prepare('SELECT * FROM users WHERE id = ?').bind(b.userId).first();
        if (!target) return json({ ok: false, error: 'User not found.' }, 404);
        const newPass = String(b.newPassword || '').trim();
        const strengthErr = validatePasswordStrength(newPass);
        if (strengthErr) return json({ ok: false, error: strengthErr }, 400);
        const forceChange = b.forceChange ? 1 : 0;
        const newHash = await hashPassword(newPass, env);

        const stmts = [
          db.prepare('UPDATE users SET password_hash = ?, must_change_password = ?, failed_attempts = 0, locked_until = NULL WHERE id = ?').bind(newHash, forceChange, target.id),
        ];
        // Revoke active sessions for the target user (unless admin is resetting self)
        if (target.id !== user.id) {
          stmts.push(db.prepare('DELETE FROM sessions WHERE user_id = ?').bind(target.id));
        }
        await db.batch(stmts);
        await logAudit(db, user, 'Admin Password Reset', `Reset password for ${target.name} (${cleanDisplayEmail(target.email) || target.phone})${forceChange ? ' [Force Change]' : ''}`);
        return json({ ok: true });
      }

      // --- ADD BRANCH ---
      if (path === '/api/branches' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const lic = await db.prepare('SELECT max_branches, tier FROM licenses WHERE id = 1').first();
        const countRow = await db.prepare('SELECT COUNT(*) as cnt FROM branches').first();
        if (lic && countRow.cnt >= lic.max_branches) {
          return json({ ok: false, error: `License limit reached (${lic.max_branches} branches for ${lic.tier}). Contact Coperbyte Technologies.` }, 403);
        }
        const b = await request.json();
        const id = `br-${Date.now()}`;
        const prefix = (b.name || 'Branch').split(' ')[0];
        await db.batch([
          db.prepare('INSERT INTO branches (id, name, code, city, address, manager, phone, status, pumps_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
            .bind(id, b.name, b.code, b.city, b.address, b.manager, b.phone, 'Operational', Number(b.pumpsCount) || 6),
          db.prepare("INSERT INTO tanks (id, branch_id, label, fuel_type, capacity, current_level, min_threshold, last_delivery) VALUES (?, ?, ?, 'PMS', 45000, 30000, 10000, date('now'))")
            .bind(`tk-${Date.now()}-1`, id, `${prefix} Tank A (PMS)`),
          db.prepare("INSERT INTO tanks (id, branch_id, label, fuel_type, capacity, current_level, min_threshold, last_delivery) VALUES (?, ?, ?, 'AGO', 45000, 25000, 10000, date('now'))")
            .bind(`tk-${Date.now()}-2`, id, `${prefix} Tank B (AGO)`),
          db.prepare("INSERT INTO cement_stock (id, branch_id, brand, bags_in_stock, min_bags, warehouse, last_restock) VALUES (?, ?, 'DANGOTE_3X', 600, 250, ?, date('now'))")
            .bind(`cm-${Date.now()}-1`, id, `${prefix} Cement Shed`),
        ]);
        await logAudit(db, user, 'Branch Created', `${b.name} (${b.code})`);
        return json({ ok: true, id });
      }

      // --- LOG PUMP SHIFT ---
      if (path === '/api/shifts' && request.method === 'POST') {
        if (!allowedTabs.includes('pumps')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const b = await request.json();
        const branchId = scopedBranch || b.branchId;
        const litersSold = Number(b.closingMeter) - Number(b.openingMeter);
        if (litersSold <= 0) return json({ ok: false, error: 'Closing meter must exceed opening meter.' }, 400);
        const unitPrice = FUEL_PRICES[b.fuelType] || 950;
        const revenue = litersSold * unitPrice;
        const shortage = Math.max(0, revenue - (Number(b.cashCollected) + Number(b.posTransfer)));
        const id = `sh-${Date.now()}`;

        const stmts = [
          db.prepare(
            `INSERT INTO shifts (id, date, shift_name, branch_id, pump, fuel_type, attendant_id, attendant_name, opening_meter, closing_meter, liters_sold, unit_price, revenue, cash_collected, pos_transfer, shortage, created_by)
             VALUES (?, date('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(id, b.shift, branchId, b.pump, b.fuelType, b.attendantId || '', b.attendantName || 'Staff', b.openingMeter, b.closingMeter, litersSold, unitPrice, revenue, b.cashCollected, b.posTransfer, shortage, userProfile.email || userProfile.phone),
          db.prepare('UPDATE tanks SET current_level = MAX(0, current_level - ?) WHERE branch_id = ? AND fuel_type = ?').bind(litersSold, branchId, b.fuelType),
        ];
        if (shortage > 0 && b.attendantId) {
          stmts.push(db.prepare('UPDATE payroll SET shortage_deduction = shortage_deduction + ? WHERE employee_id = ?').bind(shortage, b.attendantId));
        }
        await db.batch(stmts);
        await logAudit(db, user, 'Pump Shift', `${litersSold}L ${b.fuelType} at ${branchId} (Shortage: ${shortage})`);
        return json({ ok: true, id, revenue, shortage });
      }

      // --- RECORD FUEL TANKER DELIVERY ---
      if (path === '/api/deliveries' && request.method === 'POST') {
        if (!allowedTabs.includes('inventory')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const b = await request.json();
        const tank = await db.prepare('SELECT * FROM tanks WHERE id = ?').bind(b.tankId).first();
        if (!tank) return json({ ok: false, error: 'Tank not found.' }, 404);
        const vol = Number(b.volume);
        const cost = Number(b.costPerLiter);
        await db.batch([
          db.prepare("INSERT INTO deliveries (id, date, branch_id, tank_id, fuel_type, supplier, waybill_no, truck_plate, volume, cost_per_liter, total_cost) VALUES (?, date('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(`del-${Date.now()}`, tank.branch_id, tank.id, tank.fuel_type, b.supplier, b.waybillNo, b.truckPlate, vol, cost, vol * cost),
          db.prepare("UPDATE tanks SET current_level = MIN(capacity, current_level + ?), last_delivery = date('now') WHERE id = ?").bind(vol, tank.id),
        ]);
        await logAudit(db, user, 'Fuel Delivery', `+${vol}L to ${tank.label}`);
        return json({ ok: true });
      }

      // --- RECORD CEMENT SALE ---
      if (path === '/api/cement/sales' && request.method === 'POST') {
        if (!allowedTabs.includes('cement')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const b = await request.json();
        const branchId = scopedBranch || b.branchId;
        const bags = Number(b.bags);
        const unitPrice = Number(b.unitPrice);
        const total = bags * unitPrice;
        const paid = Math.min(total, Math.max(0, Number(b.amountPaid)));
        const balance = Math.max(0, total - paid);
        const status = balance === 0 ? 'Paid' : paid === 0 ? 'Credit' : 'Part-Paid';
        const inv = `INV-CM-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        await db.batch([
          db.prepare(
            `INSERT INTO cement_sales (id, invoice_no, date, branch_id, sale_type, customer_name, customer_phone, brand, bags, unit_price, total_amount, amount_paid, balance_due, payment_method, status, delivery_address)
             VALUES (?, ?, date('now'), ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).bind(`cs-${Date.now()}`, inv, branchId, b.saleType, b.customerName, b.customerPhone || '', b.brand, bags, unitPrice, total, paid, balance, b.paymentMethod, status, b.deliveryAddress || 'Self Pickup'),
          db.prepare('UPDATE cement_stock SET bags_in_stock = MAX(0, bags_in_stock - ?) WHERE branch_id = ? AND brand = ?').bind(bags, branchId, b.brand),
        ]);
        await logAudit(db, user, 'Cement Sale', `${inv} (${bags} bags ${b.saleType})`);
        return json({ ok: true, invoiceNo: inv });
      }

      // --- SETTLE CEMENT CREDIT ---
      if (path === '/api/cement/settle' && request.method === 'POST') {
        if (!allowedTabs.includes('cement')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const { saleId } = await request.json();
        await db.prepare("UPDATE cement_sales SET amount_paid = total_amount, balance_due = 0, status = 'Paid' WHERE id = ?").bind(saleId).run();
        await logAudit(db, user, 'Cement Settled', `Settled balance for ${saleId}`);
        return json({ ok: true });
      }

      // --- OFFLOAD CEMENT TRAILER ---
      if (path === '/api/cement/restock' && request.method === 'POST') {
        if (!allowedTabs.includes('cement')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const b = await request.json();
        const branchId = scopedBranch || b.branchId;
        const bags = Number(b.bags);
        const cost = Number(b.costPerBag);
        await db.batch([
          db.prepare("INSERT INTO cement_restocks (id, date, branch_id, brand, supplier, waybill_no, truck_plate, bags, cost_per_bag, total_cost) VALUES (?, date('now'), ?, ?, ?, ?, ?, ?, ?, ?)")
            .bind(`cr-${Date.now()}`, branchId, b.brand, b.supplier, b.waybillNo, b.truckPlate, bags, cost, bags * cost),
          db.prepare(
            `INSERT INTO cement_stock (id, branch_id, brand, bags_in_stock, min_bags, warehouse, last_restock)
             VALUES (?, ?, ?, ?, 250, 'Main Cement Shed', date('now'))
             ON CONFLICT(branch_id, brand) DO UPDATE SET bags_in_stock = bags_in_stock + excluded.bags_in_stock, last_restock = date('now')`
          ).bind(`cm-${Date.now()}`, branchId, b.brand, bags),
        ]);
        await logAudit(db, user, 'Cement Restock', `+${bags} bags ${b.brand} at ${branchId}`);
        return json({ ok: true });
      }

      // --- ONBOARD EMPLOYEE ---
      if (path === '/api/employees' && request.method === 'POST') {
        if (!allowedTabs.includes('hr')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const b = await request.json();
        const branchId = scopedBranch || b.branchId;
        const id = `emp-${Date.now()}`;
        const code = `PF-${Math.floor(100 + Math.random() * 900)}`;
        await db.batch([
          db.prepare("INSERT INTO employees (id, emp_code, name, role, department, branch_id, base_salary, allowance, bank, status, hire_date) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'Active', date('now'))")
            .bind(id, code, b.name, b.role, b.department, branchId, Number(b.baseSalary), Number(b.allowance), b.bank),
          db.prepare("INSERT INTO attendance (employee_id, status) VALUES (?, 'Present')").bind(id),
          db.prepare('INSERT INTO payroll (employee_id, overtime, shortage_deduction, paid) VALUES (?, 0, 0, 0)').bind(id),
        ]);
        await logAudit(db, user, 'Employee Onboarded', `${b.name} (${b.role})`);
        return json({ ok: true, id });
      }

      // --- UPDATE ATTENDANCE ---
      if (path === '/api/attendance' && request.method === 'POST') {
        if (!allowedTabs.includes('attendance')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const { employeeId, status } = await request.json();
        await db.prepare("INSERT INTO attendance (employee_id, status, updated_at) VALUES (?, ?, datetime('now')) ON CONFLICT(employee_id) DO UPDATE SET status=excluded.status, updated_at=datetime('now')")
          .bind(employeeId, status).run();
        return json({ ok: true });
      }

      // --- UPDATE PAYROLL / MARK PAID ---
      if (path === '/api/payroll' && request.method === 'POST') {
        if (!allowedTabs.includes('payroll')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const b = await request.json();
        if (b.markAllPaid) {
          await db.prepare('UPDATE payroll SET paid = 1').run();
          await logAudit(db, user, 'Payroll Processed', 'Marked all payroll records Paid');
          return json({ ok: true });
        }
        if (b.paid !== undefined) {
          await db.prepare('INSERT INTO payroll (employee_id, overtime, shortage_deduction, paid) VALUES (?, ?, ?, ?) ON CONFLICT(employee_id) DO UPDATE SET overtime=excluded.overtime, shortage_deduction=excluded.shortage_deduction, paid=excluded.paid')
            .bind(b.employeeId, Number(b.overtime) || 0, Number(b.shortageDeduction) || 0, b.paid ? 1 : 0).run();
        } else {
          await db.prepare('UPDATE payroll SET overtime = ?, shortage_deduction = ? WHERE employee_id = ?')
            .bind(Number(b.overtime) || 0, Number(b.shortageDeduction) || 0, b.employeeId).run();
        }
        await logAudit(db, user, 'Payroll Updated', `Updated payroll record for ${b.employeeId}`);
        return json({ ok: true });
      }

      // --- BLOCKED FOR CLIENTS: Only Coperbyte Developer can issue licenses ---
      if (path === '/api/license/generate' && request.method === 'POST') {
        return json({ ok: false, error: 'License issuance is restricted to Coperbyte Technologies (Developer Only).' }, 403);
      }

      // --- SUPER ADMIN: EDIT BRANCH ---
      if (path === '/api/branches/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        await db.prepare(
          'UPDATE branches SET name = ?, code = ?, city = ?, address = ?, manager = ?, phone = ?, status = ?, pumps_count = ? WHERE id = ?'
        ).bind(b.name, b.code, b.city, b.address, b.manager, b.phone, b.status || 'Operational', Number(b.pumpsCount) || 6, b.id).run();
        await logAudit(db, user, 'Branch Edited', `Updated branch ${b.name} (${b.code})`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: EDIT FUEL TANK ---
      if (path === '/api/tanks/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        await db.prepare(
          'UPDATE tanks SET label = ?, branch_id = ?, fuel_type = ?, capacity = ?, current_level = ?, min_threshold = ?, last_delivery = ? WHERE id = ?'
        ).bind(b.label, b.branchId, b.fuelType, Number(b.capacity), Number(b.currentLevel), Number(b.minThreshold), b.lastDelivery || '', b.id).run();
        await logAudit(db, user, 'Fuel Tank Edited', `Updated ${b.label} (${b.currentLevel}/${b.capacity}L)`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: EDIT PUMP SHIFT ---
      if (path === '/api/shifts/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        const openM = Number(b.openingMeter);
        const closeM = Number(b.closingMeter);
        const liters = Math.max(0, closeM - openM);
        const unitPrice = Number(b.unitPrice) || FUEL_PRICES[b.fuelType] || 950;
        const revenue = liters * unitPrice;
        const cash = Number(b.cashCollected) || 0;
        const pos = Number(b.posTransfer) || 0;
        const shortage = Math.max(0, revenue - (cash + pos));
        await db.prepare(
          'UPDATE shifts SET date = ?, shift_name = ?, branch_id = ?, pump = ?, fuel_type = ?, attendant_name = ?, opening_meter = ?, closing_meter = ?, liters_sold = ?, unit_price = ?, revenue = ?, cash_collected = ?, pos_transfer = ?, shortage = ? WHERE id = ?'
        ).bind(b.date, b.shiftName, b.branchId, b.pump, b.fuelType, b.attendantName, openM, closeM, liters, unitPrice, revenue, cash, pos, shortage, b.id).run();
        await logAudit(db, user, 'Pump Shift Edited', `Edited shift ${b.id} (${liters}L ${b.fuelType})`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: DELETE PUMP SHIFT ---
      if (path === '/api/shifts/delete' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const { id } = await request.json();
        await db.prepare('DELETE FROM shifts WHERE id = ?').bind(id).run();
        await logAudit(db, user, 'Pump Shift Deleted', `Deleted shift ${id}`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: EDIT CEMENT STOCK ---
      if (path === '/api/cement/stock/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        await db.prepare(
          'UPDATE cement_stock SET branch_id = ?, brand = ?, bags_in_stock = ?, min_bags = ?, warehouse = ?, last_restock = ? WHERE id = ?'
        ).bind(b.branchId, b.brand, Number(b.bagsInStock), Number(b.minBags), b.warehouse, b.lastRestock || '', b.id).run();
        await logAudit(db, user, 'Cement Stock Edited', `Updated ${b.brand} at ${b.warehouse} (${b.bagsInStock} bags)`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: EDIT CEMENT SALE ---
      if (path === '/api/cement/sales/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        const bags = Number(b.bags);
        const unitPrice = Number(b.unitPrice);
        const total = bags * unitPrice;
        const paid = Math.min(total, Math.max(0, Number(b.amountPaid)));
        const balance = Math.max(0, total - paid);
        const status = balance === 0 ? 'Paid' : paid === 0 ? 'Credit' : 'Part-Paid';
        await db.prepare(
          'UPDATE cement_sales SET date = ?, branch_id = ?, sale_type = ?, customer_name = ?, customer_phone = ?, brand = ?, bags = ?, unit_price = ?, total_amount = ?, amount_paid = ?, balance_due = ?, payment_method = ?, status = ?, delivery_address = ? WHERE id = ?'
        ).bind(b.date, b.branchId, b.saleType, b.customerName, b.customerPhone || '', b.brand, bags, unitPrice, total, paid, balance, b.paymentMethod, status, b.deliveryAddress || 'Self Pickup', b.id).run();
        await logAudit(db, user, 'Cement Sale Edited', `Edited sale ${b.id} (${bags} bags, ${status})`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: DELETE CEMENT SALE ---
      if (path === '/api/cement/sales/delete' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const { id } = await request.json();
        await db.prepare('DELETE FROM cement_sales WHERE id = ?').bind(id).run();
        await logAudit(db, user, 'Cement Sale Deleted', `Deleted cement sale ${id}`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: EDIT EMPLOYEE ---
      if (path === '/api/employees/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        await db.prepare(
          'UPDATE employees SET emp_code = ?, name = ?, role = ?, department = ?, branch_id = ?, base_salary = ?, allowance = ?, bank = ?, status = ?, hire_date = ? WHERE id = ?'
        ).bind(b.empCode, b.name, b.role, b.department, b.branchId, Number(b.baseSalary), Number(b.allowance), b.bank, b.status || 'Active', b.hireDate, b.id).run();
        await logAudit(db, user, 'Employee Edited', `Updated employee ${b.name} (${b.empCode})`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: DELETE EMPLOYEE ---
      if (path === '/api/employees/delete' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const { id } = await request.json();
        await db.prepare('DELETE FROM employees WHERE id = ?').bind(id).run();
        await logAudit(db, user, 'Employee Deleted', `Removed employee ${id}`);
        return json({ ok: true });
      }

      // --- DEVICES: Revoke or Restore Registered Device ---
      if (path === '/api/devices/status' && request.method === 'POST') {
        const { recordId, status } = await request.json();
        if (!['Trusted', 'Revoked'].includes(status)) return json({ ok: false, error: 'Invalid device status.' }, 400);
        const dev = await db.prepare('SELECT * FROM user_devices WHERE id = ?').bind(recordId).first();
        if (!dev) return json({ ok: false, error: 'Device not found.' }, 404);
        if (user.role !== 'SUPER_ADMIN' && dev.user_id !== user.id) {
          return json({ ok: false, error: 'You can only manage your own devices.' }, 403);
        }
        // Non-admins can only revoke their own device (re-trusting requires OTP or Super Admin)
        if (user.role !== 'SUPER_ADMIN' && status === 'Trusted') {
          return json({ ok: false, error: 'Only Super Admin can restore a revoked device.' }, 403);
        }
        const stmts = [db.prepare('UPDATE user_devices SET status = ? WHERE id = ?').bind(status, dev.id)];
        if (status === 'Revoked') {
          stmts.push(db.prepare('DELETE FROM sessions WHERE user_id = ? AND device_id = ?').bind(dev.user_id, dev.device_id));
        }
        await db.batch(stmts);
        await logAudit(db, user, `Device ${status}`, `${dev.device_name} (${dev.ip_address})`);
        return json({ ok: true });
      }

      // --- EXPENSES: RECORD NEW OPERATING EXPENSE ---
      if (path === '/api/expenses' && request.method === 'POST') {
        if (!allowedTabs.includes('expenses')) return json({ ok: false, error: 'Forbidden.' }, 403);
        const b = await request.json();
        const branchId = scopedBranch || b.branchId || 'ALL';
        const amount = Number(b.amount || 0);
        const category = String(b.category || 'Miscellaneous').trim();
        const description = String(b.description || '').trim();
        const vendorPayee = String(b.vendorPayee || '').trim();
        const paymentMethod = String(b.paymentMethod || 'Cash').trim();
        const receiptRef = String(b.receiptRef || '').trim();
        const date = String(b.date || new Date().toISOString().slice(0, 10)).trim();

        if (!description || !vendorPayee || amount <= 0) {
          return json({ ok: false, error: 'Description, vendor/payee, and a valid amount (> 0) are required.' }, 400);
        }

        const canAutoApprove = userProfile.capabilities.includes('approve_expenses');
        const initialStatus = canAutoApprove && ['Approved', 'Paid'].includes(b.status) ? b.status : 'Pending';
        const approvedBy = initialStatus !== 'Pending' ? `${user.name} (${userProfile.roleLabel})` : null;
        const approvedAt = initialStatus !== 'Pending' ? new Date().toISOString().slice(0, 19).replace('T', ' ') : null;
        const id = `exp-${Date.now()}-${Math.floor(Math.random() * 999)}`;
        const expenseNo = `EXP-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        await db.prepare(
          `INSERT INTO expenses (id, expense_no, date, branch_id, category, description, vendor_payee, amount, payment_method, receipt_ref, status, recorded_by_id, recorded_by_name, approved_by, approved_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
        ).bind(id, expenseNo, date, branchId, category, description, vendorPayee, amount, paymentMethod, receiptRef, initialStatus, user.id, user.name, approvedBy, approvedAt).run();

        await logAudit(db, user, 'Expense Recorded', `${expenseNo} (${category} • NGN ${amount}) at ${branchId} [${initialStatus}]`);
        return json({ ok: true, id, expenseNo });
      }

      // --- EXPENSES: APPROVE, REJECT, OR MARK PAID (Super Admin, Executive, Accountant) ---
      if (path === '/api/expenses/status' && request.method === 'POST') {
        if (!userProfile.capabilities.includes('approve_expenses')) {
          return json({ ok: false, error: 'Only Super Admin, Executive Management, or Accounts can approve/pay expenses.' }, 403);
        }
        const { id, status } = await request.json();
        if (!['Pending', 'Approved', 'Paid', 'Rejected'].includes(status)) {
          return json({ ok: false, error: 'Invalid expense status.' }, 400);
        }
        const exp = await db.prepare('SELECT * FROM expenses WHERE id = ?').bind(String(id || '')).first();
        if (!exp) return json({ ok: false, error: 'Expense not found.' }, 404);

        await db.prepare(
          "UPDATE expenses SET status = ?, approved_by = ?, approved_at = datetime('now') WHERE id = ?"
        ).bind(status, `${user.name} (${userProfile.roleLabel})`, exp.id).run();

        await logAudit(db, user, `Expense ${status}`, `${exp.expense_no} (NGN ${exp.amount}) marked ${status}`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: EDIT EXPENSE ---
      if (path === '/api/expenses/update' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        await db.prepare(
          'UPDATE expenses SET date = ?, branch_id = ?, category = ?, description = ?, vendor_payee = ?, amount = ?, payment_method = ?, receipt_ref = ?, status = ? WHERE id = ?'
        ).bind(b.date, b.branchId, b.category, b.description, b.vendorPayee, Number(b.amount), b.paymentMethod, b.receiptRef || '', b.status || 'Pending', b.id).run();
        await logAudit(db, user, 'Expense Edited', `Edited expense ${b.id} (NGN ${b.amount})`);
        return json({ ok: true });
      }

      // --- SUPER ADMIN: DELETE EXPENSE ---
      if (path === '/api/expenses/delete' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const { id } = await request.json();
        await db.prepare('DELETE FROM expenses WHERE id = ?').bind(String(id || '')).run();
        await logAudit(db, user, 'Expense Deleted', `Deleted expense ${id}`);
        return json({ ok: true });
      }

      // --- REPORTS: Role-Scoped Report Generation (Executive/Admin = All or Single Branch; Branch Manager = Own Branch ONLY) ---
      if (path === '/api/reports/generate' && request.method === 'POST') {
        if (!allowedTabs.includes('reports')) {
          return json({ ok: false, error: 'Your role is not authorized to generate reports.' }, 403);
        }

        const body = await request.json();
        const reportType = ['full', 'fuel', 'cement', 'expenses', 'hr_payroll'].includes(body.reportType) ? body.reportType : 'full';
        const startDate = String(body.startDate || '').trim();
        const endDate = String(body.endDate || '').trim();

        // STRICT SERVER-SIDE BRANCH ENFORCEMENT:
        // Branch Managers (or any non-ALL user) are ALWAYS locked to their own assigned branch_id.
        const canReportAll = userProfile.capabilities.includes('report_all_branches') && user.branch_id === 'ALL';
        const requestedBranchId = String(body.branchId || 'ALL').trim();
        const targetBranchId = canReportAll ? requestedBranchId : user.branch_id;
        const isAllBranches = targetBranchId === 'ALL';

        const allBranches = (await db.prepare('SELECT * FROM branches ORDER BY name ASC').all()).results;
        const branchNameMap = Object.fromEntries(allBranches.map((b) => [b.id, b.name]));

        if (!isAllBranches && !branchNameMap[targetBranchId]) {
          return json({ ok: false, error: 'Selected branch not found.' }, 404);
        }

        const targetBranches = isAllBranches ? allBranches : allBranches.filter((b) => b.id === targetBranchId);

        // Helper for branch + date SQL filtering
        const buildFilter = (hasDateCol) => {
          const clauses = [];
          const params = [];
          if (!isAllBranches) {
            clauses.push('branch_id = ?');
            params.push(targetBranchId);
          }
          if (hasDateCol && startDate) {
            clauses.push('date >= ?');
            params.push(startDate);
          }
          if (hasDateCol && endDate) {
            clauses.push('date <= ?');
            params.push(endDate);
          }
          const where = clauses.length ? ' WHERE ' + clauses.join(' AND ') : '';
          return { where, params };
        };

        const brOnly = buildFilter(false);
        const brDate = buildFilter(true);

        const tanks = (await db.prepare(`SELECT * FROM tanks${brOnly.where}`).bind(...brOnly.params).all()).results;
        const shifts = (await db.prepare(`SELECT * FROM shifts${brDate.where} ORDER BY date DESC, id DESC`).bind(...brDate.params).all()).results;
        const deliveries = (await db.prepare(`SELECT * FROM deliveries${brDate.where} ORDER BY date DESC, id DESC`).bind(...brDate.params).all()).results;
        const cementStock = (await db.prepare(`SELECT * FROM cement_stock${brOnly.where}`).bind(...brOnly.params).all()).results;
        const cementSales = (await db.prepare(`SELECT * FROM cement_sales${brDate.where} ORDER BY date DESC, id DESC`).bind(...brDate.params).all()).results;
        const cementRestocks = (await db.prepare(`SELECT * FROM cement_restocks${brDate.where} ORDER BY date DESC, id DESC`).bind(...brDate.params).all()).results;
        const expenses = (await db.prepare(`SELECT * FROM expenses${brDate.where} ORDER BY date DESC, id DESC`).bind(...brDate.params).all()).results;
        const employees = (await db.prepare(`SELECT * FROM employees${brOnly.where}`).bind(...brOnly.params).all()).results;
        const attendanceRows = (await db.prepare('SELECT * FROM attendance').all()).results;
        const payrollRows = (await db.prepare('SELECT * FROM payroll').all()).results;
        const license = await db.prepare('SELECT * FROM licenses WHERE id = 1').first();

        const attMap = Object.fromEntries(attendanceRows.map((a) => [a.employee_id, a.status]));
        const payMap = Object.fromEntries(payrollRows.map((p) => [p.employee_id, p]));

        // Compute Fuel Metrics
        const fuelRevenue = shifts.reduce((s, r) => s + Number(r.revenue || 0), 0);
        const fuelLitersSold = shifts.reduce((s, r) => s + Number(r.liters_sold || 0), 0);
        const fuelShortages = shifts.reduce((s, r) => s + Number(r.shortage || 0), 0);
        const fuelCash = shifts.reduce((s, r) => s + Number(r.cash_collected || 0), 0);
        const fuelPos = shifts.reduce((s, r) => s + Number(r.pos_transfer || 0), 0);
        const fuelDeliveryCost = deliveries.reduce((s, r) => s + Number(r.total_cost || 0), 0);
        const lowTanks = tanks.filter((t) => Number(t.current_level) <= Number(t.min_threshold));

        // Compute Cement Metrics
        const cementRevenue = cementSales.reduce((s, r) => s + Number(r.total_amount || 0), 0);
        const cementWholesaleRev = cementSales.filter((r) => r.sale_type === 'Wholesale').reduce((s, r) => s + Number(r.total_amount || 0), 0);
        const cementRetailRev = cementSales.filter((r) => r.sale_type === 'Retail').reduce((s, r) => s + Number(r.total_amount || 0), 0);
        const cementBagsSold = cementSales.reduce((s, r) => s + Number(r.bags || 0), 0);
        const cementReceivables = cementSales.reduce((s, r) => s + Number(r.balance_due || 0), 0);
        const cementRestockCost = cementRestocks.reduce((s, r) => s + Number(r.total_cost || 0), 0);
        const cementBagsInStock = cementStock.reduce((s, r) => s + Number(r.bags_in_stock || 0), 0);
        const lowCement = cementStock.filter((c) => Number(c.bags_in_stock) <= Number(c.min_bags));

        // Compute Operating Expenses Metrics
        const approvedExpenses = expenses.filter((e) => e.status === 'Approved' || e.status === 'Paid');
        const totalExpenses = approvedExpenses.reduce((s, r) => s + Number(r.amount || 0), 0);
        const pendingExpenses = expenses.filter((e) => e.status === 'Pending').reduce((s, r) => s + Number(r.amount || 0), 0);

        // Compute HR & Payroll Metrics
        const staffPayroll = employees.map((emp) => {
          const adj = payMap[emp.id] || { overtime: 0, shortage_deduction: 0, paid: 0 };
          const base = Number(emp.base_salary || 0);
          const allowance = Number(emp.allowance || 0);
          const overtime = Number(adj.overtime || 0);
          const gross = base + allowance + overtime;
          const pension = Math.round(base * 0.08);
          const payeTax = Math.round(gross * 0.07);
          const shortage = Number(adj.shortage_deduction || 0);
          const netPay = Math.max(0, gross - pension - payeTax - shortage);
          return {
            empCode: emp.emp_code,
            name: emp.name,
            role: emp.role,
            department: emp.department,
            branchId: emp.branch_id,
            branchName: branchNameMap[emp.branch_id] || emp.branch_id,
            attendance: attMap[emp.id] || 'Present',
            gross,
            pension,
            payeTax,
            shortage,
            netPay,
            paid: Boolean(adj.paid),
          };
        });

        const totalGrossPayroll = staffPayroll.reduce((s, r) => s + r.gross, 0);
        const totalNetPayroll = staffPayroll.reduce((s, r) => s + r.netPay, 0);
        const attendanceSummary = { Present: 0, Late: 0, Absent: 0, 'On Leave': 0 };
        staffPayroll.forEach((r) => {
          attendanceSummary[r.attendance] = (attendanceSummary[r.attendance] || 0) + 1;
        });

        // Per-Branch Consolidated Breakdown (for Executive / Super Admin ALL-branch reports)
        const branchBreakdown = targetBranches.map((br) => {
          const bShifts = shifts.filter((s) => s.branch_id === br.id);
          const bSales = cementSales.filter((s) => s.branch_id === br.id);
          const bStock = cementStock.filter((c) => c.branch_id === br.id);
          const bStaff = staffPayroll.filter((e) => e.branchId === br.id);
          const bExpenses = approvedExpenses.filter((e) => e.branch_id === br.id).reduce((s, r) => s + Number(r.amount || 0), 0);
          const bFuelRev = bShifts.reduce((s, r) => s + Number(r.revenue || 0), 0);
          const bCemRev = bSales.reduce((s, r) => s + Number(r.total_amount || 0), 0);
          return {
            branchId: br.id,
            code: br.code,
            name: br.name,
            city: br.city,
            manager: br.manager,
            fuelRevenue: bFuelRev,
            litersSold: bShifts.reduce((s, r) => s + Number(r.liters_sold || 0), 0),
            shortages: bShifts.reduce((s, r) => s + Number(r.shortage || 0), 0),
            cementRevenue: bCemRev,
            bagsSold: bSales.reduce((s, r) => s + Number(r.bags || 0), 0),
            cementReceivables: bSales.reduce((s, r) => s + Number(r.balance_due || 0), 0),
            bagsInStock: bStock.reduce((s, r) => s + Number(r.bags_in_stock || 0), 0),
            combinedRevenue: bFuelRev + bCemRev,
            expenses: bExpenses,
            staffCount: bStaff.length,
            netPayroll: bStaff.reduce((s, r) => s + r.netPay, 0),
          };
        });

        const scopeLabel = isAllBranches ? `All Branches (${targetBranches.length} Stations)` : branchNameMap[targetBranchId];
        const reportId = `RPT-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`;

        await logAudit(
          db,
          user,
          'Report Generated',
          `${reportType.toUpperCase()} report (${reportId}) for ${scopeLabel}${startDate || endDate ? ` [${startDate || 'Start'} to ${endDate || 'Now'}]` : ''}`
        );

        return json({
          ok: true,
          report: {
            reportId,
            reportType,
            generatedAt: new Date().toISOString(),
            generatedBy: { name: user.name, role: userProfile.roleLabel, contact: userProfile.email || userProfile.phone },
            companyName: license?.licensed_to || 'PetroFlow Energy Ltd',
            scope: {
              branchId: targetBranchId,
              isAllBranches,
              label: scopeLabel,
              canReportAll,
              startDate: startDate || 'All Time',
              endDate: endDate || 'Present',
            },
            summary: {
              combinedRevenue: fuelRevenue + cementRevenue,
              fuelRevenue,
              fuelLitersSold,
              fuelShortages,
              fuelCash,
              fuelPos,
              fuelDeliveryCost,
              lowTanksCount: lowTanks.length,
              cementRevenue,
              cementWholesaleRev,
              cementRetailRev,
              cementBagsSold,
              cementReceivables,
              cementRestockCost,
              cementBagsInStock,
              lowCementCount: lowCement.length,
              staffCount: staffPayroll.length,
              totalExpenses,
              pendingExpenses,
              netOperatingProfit: (fuelRevenue + cementRevenue) - totalExpenses - totalNetPayroll,
              totalGrossPayroll,
              totalNetPayroll,
              attendanceSummary,
            },
            branchBreakdown,
            tanks: tanks.map((t) => ({ ...t, branchName: branchNameMap[t.branch_id] || t.branch_id })),
            shifts: shifts.map((s) => ({ ...s, branchName: branchNameMap[s.branch_id] || s.branch_id })),
            deliveries: deliveries.map((d) => ({ ...d, branchName: branchNameMap[d.branch_id] || d.branch_id })),
            cementStock: cementStock.map((c) => ({ ...c, branchName: branchNameMap[c.branch_id] || c.branch_id })),
            cementSales: cementSales.map((s) => ({ ...s, branchName: branchNameMap[s.branch_id] || s.branch_id })),
            expenses: expenses.map((e) => ({ ...e, branchName: e.branch_id === 'ALL' ? 'HQ / All Branches' : (branchNameMap[e.branch_id] || e.branch_id) })),
            staffPayroll,
          },
        });
      }

      // --- STAFF SUPPORT & REPORTING LINE: CREATE TICKET / REPORT ---
      if (path === '/api/support/tickets' && request.method === 'POST') {
        const b = await request.json();
        const subject = String(b.subject || '').trim();
        const description = String(b.description || '').trim();
        const category = String(b.category || 'General Escalation').trim();
        const priority = ['Low', 'Medium', 'High', 'Critical'].includes(b.priority) ? b.priority : 'Medium';
        const validTargets = ['BRANCH_MANAGER', 'ACCOUNTANT', 'HR_PAYROLL', 'EXECUTIVE', 'SUPER_ADMIN'];
        const reportingToRole = validTargets.includes(b.reportingToRole) ? b.reportingToRole : 'BRANCH_MANAGER';
        const branchId = scopedBranch || b.branchId || 'ALL';

        if (!subject || !description) {
          return json({ ok: false, error: 'Subject and description are required.' }, 400);
        }

        const id = `tkt-${Date.now()}-${Math.floor(Math.random() * 999)}`;
        const ticketNo = `TKT-${new Date().getFullYear()}-${Math.floor(1000 + Math.random() * 9000)}`;

        await db.prepare(
          `INSERT INTO support_tickets (id, ticket_no, branch_id, category, priority, subject, description, reporting_to_role, created_by_id, created_by_name, created_by_role, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'Open')`
        ).bind(id, ticketNo, branchId, category, priority, subject, description, reportingToRole, user.id, user.name, user.role).run();

        await logAudit(db, user, 'Support Ticket Created', `${ticketNo} [${priority}] -> ${reportingToRole}: ${subject}`);
        return json({ ok: true, id, ticketNo });
      }

      // --- STAFF SUPPORT: UPDATE STATUS, RESOLVE OR ESCALATE UP REPORTING LINE ---
      if (path === '/api/support/tickets/update' && request.method === 'POST') {
        const b = await request.json();
        const ticket = await db.prepare('SELECT * FROM support_tickets WHERE id = ?').bind(String(b.ticketId || '')).first();
        if (!ticket) return json({ ok: false, error: 'Support ticket not found.' }, 404);

        const canManage =
          user.role === 'SUPER_ADMIN' ||
          user.role === 'EXECUTIVE' ||
          (user.role === 'BRANCH_MANAGER' && ticket.branch_id === user.branch_id) ||
          ticket.reporting_to_role === user.role ||
          ticket.created_by_id === user.id;

        if (!canManage) return json({ ok: false, error: 'Not authorized to update this ticket.' }, 403);

        const validStatuses = ['Open', 'In Progress', 'Escalated', 'Resolved', 'Closed'];
        const nextStatus = validStatuses.includes(b.status) ? b.status : ticket.status;
        const validTargets = ['BRANCH_MANAGER', 'ACCOUNTANT', 'HR_PAYROLL', 'EXECUTIVE', 'SUPER_ADMIN'];
        const nextTarget = validTargets.includes(b.reportingToRole) ? b.reportingToRole : ticket.reporting_to_role;
        const resolutionNote = b.resolutionNote !== undefined ? String(b.resolutionNote).trim() : (ticket.resolution_note || '');
        const resolvedBy = (nextStatus === 'Resolved' || nextStatus === 'Closed') ? `${user.name} (${userProfile.roleLabel})` : (ticket.resolved_by || null);

        const stmts = [
          db.prepare(
            "UPDATE support_tickets SET status = ?, reporting_to_role = ?, resolution_note = ?, resolved_by = ?, updated_at = datetime('now') WHERE id = ?"
          ).bind(nextStatus, nextTarget, resolutionNote, resolvedBy, ticket.id),
        ];

        if (nextTarget !== ticket.reporting_to_role || nextStatus === 'Escalated') {
          stmts.push(
            db.prepare(
              'INSERT INTO support_comments (id, ticket_id, author_id, author_name, author_role, message, is_escalation) VALUES (?, ?, ?, ?, ?, ?, 1)'
            ).bind(
              `cmt-${Date.now()}-${Math.floor(Math.random() * 999)}`,
              ticket.id,
              user.id,
              user.name,
              user.role,
              `Escalated / Routed to ${ROLE_PROFILES[nextTarget]?.label || nextTarget}${resolutionNote ? ': ' + resolutionNote : ''}`
            )
          );
        }

        await db.batch(stmts);
        await logAudit(db, user, 'Support Ticket Updated', `${ticket.ticket_no} -> ${nextStatus} (Assigned: ${nextTarget})`);
        return json({ ok: true });
      }

      // --- STAFF SUPPORT: POST COMMENT / FOLLOW-UP ON TICKET ---
      if (path === '/api/support/comments' && request.method === 'POST') {
        const { ticketId, message } = await request.json();
        const msg = String(message || '').trim();
        if (!msg) return json({ ok: false, error: 'Comment message cannot be empty.' }, 400);
        const ticket = await db.prepare('SELECT * FROM support_tickets WHERE id = ?').bind(String(ticketId || '')).first();
        if (!ticket) return json({ ok: false, error: 'Ticket not found.' }, 404);

        await db.batch([
          db.prepare(
            'INSERT INTO support_comments (id, ticket_id, author_id, author_name, author_role, message, is_escalation) VALUES (?, ?, ?, ?, ?, ?, 0)'
          ).bind(`cmt-${Date.now()}-${Math.floor(Math.random() * 999)}`, ticket.id, user.id, user.name, user.role, msg),
          db.prepare("UPDATE support_tickets SET updated_at = datetime('now') WHERE id = ?").bind(ticket.id),
        ]);
        return json({ ok: true });
      }

      // --- BACKUPS: RUN INSTANT MANUAL BACKUP (Super Admin Only) ---
      if (path === '/api/backups/run' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const result = await runDatabaseBackup(db, env, 'Manual', user.name);
        return json({ ok: true, backup: result });
      }

      // --- BACKUPS: UPDATE AUTOMATIC BACKUP SETTINGS (Super Admin Only) ---
      if (path === '/api/backups/settings' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const b = await request.json();
        const autoEnabled = b.autoEnabled ? 1 : 0;
        const retentionCount = Math.max(3, Math.min(60, Number(b.retentionCount) || 14));
        await db.prepare(
          'UPDATE backup_settings SET auto_enabled = ?, retention_count = ?, updated_by = ? WHERE id = 1'
        ).bind(autoEnabled, retentionCount, user.name).run();
        await logAudit(db, user, 'Backup Settings Updated', `Auto-Backup: ${autoEnabled ? 'Enabled' : 'Paused'}, Retention: ${retentionCount} snapshots`);
        return json({ ok: true });
      }

      // --- BACKUPS: DOWNLOAD SNAPSHOT JSON (Super Admin & Executive) ---
      if (path === '/api/backups/download' && request.method === 'GET') {
        if (user.role !== 'SUPER_ADMIN' && user.role !== 'EXECUTIVE') {
          return json({ ok: false, error: 'Authorized for Super Admin and Executive Management only.' }, 403);
        }
        const id = url.searchParams.get('id') || '';
        const row = await db.prepare('SELECT id, payload_json FROM system_backups WHERE id = ?').bind(id).first();
        if (!row) return json({ ok: false, error: 'Backup snapshot not found.' }, 404);
        await logAudit(db, user, 'Backup Downloaded', `Downloaded snapshot ${row.id}`);
        return new Response(row.payload_json, {
          status: 200,
          headers: {
            'Content-Type': 'application/json',
            'Content-Disposition': `attachment; filename="Petroleum_Filling_Station_ERP_${row.id}.json"`,
            'Cache-Control': 'no-store',
          },
        });
      }

      // --- BACKUPS: DELETE SNAPSHOT (Super Admin Only) ---
      if (path === '/api/backups/delete' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const { id } = await request.json();
        await db.prepare('DELETE FROM system_backups WHERE id = ?').bind(String(id || '')).run();
        await logAudit(db, user, 'Backup Deleted', `Deleted snapshot ${id}`);
        return json({ ok: true });
      }

      // --- BACKUPS: RESTORE OPERATIONAL DATA FROM SNAPSHOT (Super Admin Only) ---
      if (path === '/api/backups/restore' && request.method === 'POST') {
        if (user.role !== 'SUPER_ADMIN') return json({ ok: false, error: 'Super Admin only.' }, 403);
        const { id } = await request.json();
        const row = await db.prepare('SELECT id, payload_json FROM system_backups WHERE id = ?').bind(String(id || '')).first();
        if (!row) return json({ ok: false, error: 'Backup snapshot not found.' }, 404);

        const parsed = JSON.parse(row.payload_json);
        const tables = parsed.tables || {};
        const restoreOrder = ['branches', 'tanks', 'shifts', 'deliveries', 'cement_stock', 'cement_sales', 'cement_restocks', 'expenses', 'employees', 'attendance', 'payroll', 'support_tickets', 'support_comments'];
        let restoredRows = 0;

        for (const tbl of restoreOrder) {
          const rows = Array.isArray(tables[tbl]) ? tables[tbl] : null;
          if (!rows) continue;
          await db.prepare(`DELETE FROM ${tbl}`).run();
          for (const rec of rows) {
            const cols = Object.keys(rec);
            if (!cols.length) continue;
            const placeholders = cols.map(() => '?').join(', ');
            const vals = cols.map((c) => rec[c]);
            await db.prepare(`INSERT OR REPLACE INTO ${tbl} (${cols.join(', ')}) VALUES (${placeholders})`).bind(...vals).run();
            restoredRows++;
          }
        }

        await logAudit(db, user, 'Database Restored', `Restored ${restoredRows} operational rows from snapshot ${row.id}`);
        return json({ ok: true, restoredRows });
      }

      return json({ ok: false, error: 'API route not found.' }, 404);
    } catch (err) {
      return json({ ok: false, error: err.message }, 500);
    }
  },

  // --- CLOUDFLARE CRON TRIGGER: AUTOMATIC SCHEDULED BACKUP (Daily 02:00 UTC / 03:00 WAT) ---
  async scheduled(event, env, ctx) {
    if (!env.DB) return;
    ctx.waitUntil((async () => {
      try {
        await ensureSchemaAndAdmin(env.DB, env);
        const settings = await env.DB.prepare('SELECT auto_enabled FROM backup_settings WHERE id = 1').first();
        if (settings && !settings.auto_enabled) return;
        await runDatabaseBackup(env.DB, env, 'Scheduled', 'Cloudflare Auto-Backup');
      } catch (err) {
        console.error('Scheduled backup failed:', err.message);
      }
    })());
  },
};
