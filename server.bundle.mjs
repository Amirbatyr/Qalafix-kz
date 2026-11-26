// server.ts
import express from "express";
import crypto4 from "crypto";
import fs3 from "fs";
import path3 from "path";
import multer2 from "multer";
import { createServer as createViteServer } from "vite";
import "dotenv/config";

// server/db.ts
import Database from "better-sqlite3";
import fs from "fs";
import path from "path";
var dataDir = path.resolve(process.cwd(), "data");
var dbPath = process.env.QALAFIX_DATABASE_PATH ? path.resolve(process.env.QALAFIX_DATABASE_PATH) : path.join(dataDir, "qalafix.db");
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
var db = new Database(dbPath);
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'citizen' CHECK(role IN ('citizen', 'admin')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      category TEXT NOT NULL CHECK(category IN ('roads', 'lighting', 'sidewalks', 'cleanliness', 'safety', 'public_spaces', 'other')),
      status TEXT NOT NULL DEFAULT 'detected' CHECK(status IN ('detected', 'under_review', 'accepted', 'in_progress', 'resolved', 'rejected')),
      priority TEXT NOT NULL DEFAULT 'medium' CHECK(priority IN ('low', 'medium', 'high', 'critical')),
      city TEXT NOT NULL DEFAULT '\u0410\u043B\u043C\u0430\u0442\u044B',
      district TEXT NOT NULL DEFAULT '\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439',
      address TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_type TEXT NOT NULL DEFAULT 'citizen_map',
      demo_flag INTEGER NOT NULL DEFAULT 0,
      duplicate_of_id INTEGER REFERENCES issues(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS issue_images (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      image_url TEXT NOT NULL,
      image_type TEXT NOT NULL DEFAULT 'initial' CHECK(image_type IN ('initial', 'update')),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS issue_status_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      previous_status TEXT,
      new_status TEXT NOT NULL,
      comment TEXT NOT NULL DEFAULT '',
      changed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS issue_confirmations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(issue_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS issue_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(issue_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE CASCADE,
      text TEXT NOT NULL,
      read_status INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS system_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS companies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 120),
      description TEXT NOT NULL DEFAULT '',
      logo_url TEXT,
      contact_email TEXT,
      contact_phone TEXT,
      website TEXT,
      work_categories TEXT NOT NULL DEFAULT '[]',
      service_districts TEXT NOT NULL DEFAULT '[]',
      verification_status TEXT NOT NULL DEFAULT 'pending'
        CHECK(verification_status IN ('pending', 'verified', 'rejected')),
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      reviewed_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS company_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('owner', 'manager', 'employee')),
      joined_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(company_id, user_id),
      UNIQUE(company_id, id)
    );

    CREATE UNIQUE INDEX IF NOT EXISTS idx_company_single_owner
      ON company_members(company_id) WHERE role = 'owner';
    CREATE INDEX IF NOT EXISTS idx_company_members_user ON company_members(user_id, company_id);
    CREATE INDEX IF NOT EXISTS idx_companies_verification ON companies(verification_status, created_at);

    CREATE TABLE IF NOT EXISTS company_invitations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      email TEXT,
      role TEXT NOT NULL CHECK(role IN ('manager', 'employee')),
      token_hash TEXT NOT NULL UNIQUE,
      invited_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      expires_at TEXT NOT NULL,
      accepted_at TEXT,
      revoked_at TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_company_invites_company ON company_invitations(company_id, expires_at);
    CREATE UNIQUE INDEX IF NOT EXISTS idx_company_active_email_invite
      ON company_invitations(company_id, email)
      WHERE email IS NOT NULL AND accepted_at IS NULL AND revoked_at IS NULL;

    CREATE TABLE IF NOT EXISTS company_teams (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      name TEXT NOT NULL CHECK(length(name) BETWEEN 2 AND 100),
      description TEXT NOT NULL DEFAULT '',
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(id, company_id)
    );
    CREATE INDEX IF NOT EXISTS idx_company_teams_company ON company_teams(company_id, name);

    CREATE TABLE IF NOT EXISTS company_team_members (
      company_id INTEGER NOT NULL,
      team_id INTEGER NOT NULL,
      user_id INTEGER NOT NULL,
      added_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY(team_id, user_id),
      FOREIGN KEY(team_id, company_id) REFERENCES company_teams(id, company_id) ON DELETE CASCADE,
      FOREIGN KEY(company_id, user_id) REFERENCES company_members(company_id, user_id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_company_team_members_company ON company_team_members(company_id, team_id);

    CREATE TABLE IF NOT EXISTS company_issue_access (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      issue_id INTEGER NOT NULL REFERENCES issues(id) ON DELETE RESTRICT,
      granted_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      granted_at TEXT NOT NULL DEFAULT (datetime('now')),
      revoked_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      revoked_at TEXT,
      UNIQUE(company_id, issue_id)
    );
    CREATE INDEX IF NOT EXISTS idx_company_issue_access_active
      ON company_issue_access(company_id, issue_id, revoked_at);

    CREATE TABLE IF NOT EXISTS business_tasks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL UNIQUE REFERENCES issues(id) ON DELETE RESTRICT,
      company_id INTEGER NOT NULL REFERENCES companies(id) ON DELETE CASCADE,
      assigned_user_id INTEGER REFERENCES users(id) ON DELETE RESTRICT,
      team_id INTEGER,
      accepted_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
      category TEXT NOT NULL CHECK(category IN ('roads', 'lighting', 'sidewalks', 'cleanliness', 'safety', 'public_spaces', 'other')),
      description TEXT NOT NULL,
      priority TEXT NOT NULL CHECK(priority IN ('low', 'medium', 'high', 'critical')),
      due_at TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'assigned'
        CHECK(status IN ('assigned', 'accepted', 'in_progress', 'awaiting_review', 'rework', 'completed')),
      created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      CHECK ((assigned_user_id IS NOT NULL AND team_id IS NULL) OR
             (assigned_user_id IS NULL AND team_id IS NOT NULL) OR
             (assigned_user_id IS NULL AND team_id IS NULL AND status = 'completed')),
      FOREIGN KEY(team_id, company_id)
        REFERENCES company_teams(id, company_id) ON DELETE RESTRICT
    );
    CREATE INDEX IF NOT EXISTS idx_business_tasks_company_status
      ON business_tasks(company_id, status, due_at);
    CREATE INDEX IF NOT EXISTS idx_business_tasks_assignee_status
      ON business_tasks(assigned_user_id, status, due_at);
    CREATE INDEX IF NOT EXISTS idx_business_tasks_team_status
      ON business_tasks(team_id, status, due_at);

    CREATE TABLE IF NOT EXISTS business_task_comments (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES business_tasks(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      content TEXT NOT NULL CHECK(length(content) BETWEEN 2 AND 2000),
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_business_task_comments_task
      ON business_task_comments(task_id, created_at);

    CREATE TABLE IF NOT EXISTS business_task_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES business_tasks(id) ON DELETE CASCADE,
      actor_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
      event_type TEXT NOT NULL,
      from_status TEXT,
      to_status TEXT,
      comment TEXT NOT NULL DEFAULT '',
      details_json TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_business_task_events_task
      ON business_task_events(task_id, created_at);

    CREATE TABLE IF NOT EXISTS business_task_photos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      task_id INTEGER NOT NULL REFERENCES business_tasks(id) ON DELETE CASCADE,
      uploaded_by INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
      phase TEXT NOT NULL CHECK(phase IN ('before', 'after')),
      image_url TEXT NOT NULL,
      caption TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
    CREATE INDEX IF NOT EXISTS idx_business_task_photos_task
      ON business_task_photos(task_id, phase, created_at);

    CREATE TABLE IF NOT EXISTS forum_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      content TEXT NOT NULL,
      topic_type TEXT NOT NULL DEFAULT 'discussion' CHECK(topic_type IN ('complaint', 'discussion', 'proposal', 'question')),
      district TEXT NOT NULL DEFAULT '\u0412\u0435\u0441\u044C \u0410\u043B\u043C\u0430\u0442\u044B',
      related_issue_id INTEGER REFERENCES issues(id) ON DELETE SET NULL,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      demo_flag INTEGER NOT NULL DEFAULT 0,
      pinned INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forum_replies (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS forum_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      post_id INTEGER NOT NULL REFERENCES forum_posts(id) ON DELETE CASCADE,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(post_id, user_id)
    );

    CREATE INDEX IF NOT EXISTS idx_issues_category ON issues(category);
    CREATE INDEX IF NOT EXISTS idx_issues_status ON issues(status);
    CREATE INDEX IF NOT EXISTS idx_issues_city ON issues(city);
    CREATE INDEX IF NOT EXISTS idx_issues_district ON issues(district);
    CREATE INDEX IF NOT EXISTS idx_issues_user_id ON issues(user_id);
    CREATE INDEX IF NOT EXISTS idx_issues_coords ON issues(latitude, longitude);
    CREATE INDEX IF NOT EXISTS idx_history_issue_id ON issue_status_history(issue_id);
    CREATE INDEX IF NOT EXISTS idx_images_issue_id ON issue_images(issue_id);
    CREATE INDEX IF NOT EXISTS idx_comments_issue_id ON comments(issue_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user_id ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_forum_posts_topic ON forum_posts(topic_type);
    CREATE INDEX IF NOT EXISTS idx_forum_posts_district ON forum_posts(district);
    CREATE INDEX IF NOT EXISTS idx_forum_posts_related ON forum_posts(related_issue_id);
    CREATE INDEX IF NOT EXISTS idx_forum_replies_post_id ON forum_replies(post_id);
    CREATE INDEX IF NOT EXISTS idx_forum_likes_post_id ON forum_likes(post_id);
  `);
}

// server/business.ts
import crypto2 from "node:crypto";
import { Router } from "express";

// server/auth.ts
import crypto from "crypto";
var cachedSessionSecret = null;
function sessionSecret() {
  if (process.env.SESSION_SECRET?.trim()) return process.env.SESSION_SECRET.trim();
  if (cachedSessionSecret) return cachedSessionSecret;
  const generated = crypto.randomBytes(32).toString("hex");
  db.prepare("INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)").run("session_secret", generated);
  const row = db.prepare("SELECT value FROM system_settings WHERE key = ?").get("session_secret");
  cachedSessionSecret = row.value;
  return cachedSessionSecret;
}
function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}
function verifyPassword(password, stored) {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [salt, originalHash] = parts;
  if (!salt || !originalHash) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const originalBuf = Buffer.from(originalHash, "hex");
  if (derived.length !== originalBuf.length) return false;
  return crypto.timingSafeEqual(derived, originalBuf);
}
function safeCompareSecret(input, secret) {
  const a = crypto.createHash("sha256").update(input).digest();
  const b = crypto.createHash("sha256").update(secret).digest();
  return crypto.timingSafeEqual(a, b);
}
function signSessionToken(user) {
  const payload = {
    uid: user.id,
    role: user.role,
    exp: Date.now() + 1e3 * 60 * 60 * 24 * 7
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  const sig = crypto.createHmac("sha256", sessionSecret()).update(encoded).digest("base64url");
  return `${encoded}.${sig}`;
}
function verifySessionToken(token) {
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  if (!encoded || !sig) return null;
  const expectedSig = crypto.createHmac("sha256", sessionSecret()).update(encoded).digest("base64url");
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;
  try {
    const parsed = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    );
    if (!parsed || typeof parsed.uid !== "number" || parsed.exp < Date.now()) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
function getUserById(id) {
  const row = db.prepare("SELECT id, name, email, role, created_at FROM users WHERE id = ?").get(id);
  return row ?? null;
}
function attachOptionalAuth(req, _res, next) {
  const header = req.headers.authorization;
  if (header && header.startsWith("Bearer ")) {
    const token = header.slice(7).trim();
    const payload = verifySessionToken(token);
    if (payload) {
      const user = getUserById(payload.uid);
      if (user) req.user = user;
    }
  }
  next();
}
function requireAuth(req, res, next) {
  const header = req.headers.authorization;
  if (!header || !header.startsWith("Bearer ")) {
    res.status(401).json({ error: "\u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u0430\u0432\u0442\u043E\u0440\u0438\u0437\u0430\u0446\u0438\u044F" });
    return;
  }
  const token = header.slice(7).trim();
  const payload = verifySessionToken(token);
  if (!payload) {
    res.status(401).json({ error: "\u0421\u0435\u0441\u0441\u0438\u044F \u043D\u0435\u0434\u0435\u0439\u0441\u0442\u0432\u0438\u0442\u0435\u043B\u044C\u043D\u0430 \u0438\u043B\u0438 \u0438\u0441\u0442\u0435\u043A\u043B\u0430" });
    return;
  }
  const user = getUserById(payload.uid);
  if (!user) {
    res.status(401).json({ error: "\u041F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D" });
    return;
  }
  req.user = user;
  next();
}
function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (!req.user || req.user.role !== "admin") {
      res.status(403).json({ error: "\u0414\u043E\u0441\u0442\u0443\u043F \u0440\u0430\u0437\u0440\u0435\u0448\u0451\u043D \u0442\u043E\u043B\u044C\u043A\u043E \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430\u043C" });
      return;
    }
    next();
  });
}
function getAdminSetupState() {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const row = db.prepare("SELECT value FROM system_settings WHERE key = ?").get("admin_passcode_hash");
  return {
    configuredViaEnv: Boolean(envPass),
    claimed: Boolean(row?.value),
    claimEnabled: process.env.NODE_ENV !== "production"
  };
}
function verifyAdminPasscode(passcode) {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    return safeCompareSecret(passcode, envPass);
  }
  const row = db.prepare("SELECT value FROM system_settings WHERE key = ?").get("admin_passcode_hash");
  if (!row?.value) return false;
  return verifyPassword(passcode, row.value);
}
function claimInitialAdminPasscode(passcode, name, email) {
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  if (envPass) {
    throw new Error("\u041F\u0430\u0440\u043E\u043B\u044C \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430 \u0443\u0436\u0435 \u0437\u0430\u0434\u0430\u043D \u0432 \u043A\u043E\u043D\u0444\u0438\u0433\u0443\u0440\u0430\u0446\u0438\u0438 \u0441\u0435\u0440\u0432\u0435\u0440\u0430.");
  }
  const tx = db.transaction(() => {
    const existingClaim = db.prepare("SELECT value FROM system_settings WHERE key = ?").get("admin_passcode_hash");
    if (existingClaim?.value) {
      throw new Error("\u041F\u0435\u0440\u0432\u043E\u043D\u0430\u0447\u0430\u043B\u044C\u043D\u044B\u0439 \u0434\u043E\u0441\u0442\u0443\u043F \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430 \u0443\u0436\u0435 \u0430\u043A\u0442\u0438\u0432\u0438\u0440\u043E\u0432\u0430\u043D.");
    }
    const hash = hashPassword(passcode);
    db.prepare("INSERT INTO system_settings (key, value) VALUES (?, ?)").run(
      "admin_passcode_hash",
      hash
    );
    const existingUser = db.prepare("SELECT id FROM users WHERE email = ?").get(email.toLowerCase());
    if (existingUser) {
      db.prepare("UPDATE users SET role = ?, password_hash = ?, name = ? WHERE id = ?").run(
        "admin",
        hash,
        name,
        existingUser.id
      );
      return getUserById(existingUser.id);
    }
    const result = db.prepare(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)"
    ).run(name, email.toLowerCase(), hash, "admin");
    return getUserById(Number(result.lastInsertRowid));
  });
  return tx();
}

// server/business.ts
var businessRouter = Router();
var VALID_CATEGORIES = /* @__PURE__ */ new Set([
  "roads",
  "lighting",
  "sidewalks",
  "cleanliness",
  "safety",
  "public_spaces",
  "other"
]);
var VALID_MEMBER_ROLES = /* @__PURE__ */ new Set(["owner", "manager", "employee"]);
var VALID_INVITE_ROLES = /* @__PURE__ */ new Set(["manager", "employee"]);
function companyResponse(row) {
  return {
    ...row,
    work_categories: JSON.parse(row.work_categories),
    service_districts: JSON.parse(row.service_districts)
  };
}
function parseCompanyId(raw) {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function invitationTokenHash(raw) {
  if (raw.length !== 43 || !/^[A-Za-z0-9_-]{43}$/.test(raw)) return null;
  return crypto2.createHash("sha256").update(raw).digest("hex");
}
function getMembership(companyId, userId) {
  return db.prepare(
    `SELECT cm.id, cm.company_id, cm.user_id, cm.role, cm.joined_at
       FROM company_members cm WHERE cm.company_id = ? AND cm.user_id = ?`
  ).get(companyId, userId);
}
function requireMember(req, res, companyId) {
  const membership2 = req.user ? getMembership(companyId, req.user.id) : void 0;
  if (!membership2) {
    res.status(404).json({ error: "Company not found." });
    return null;
  }
  return membership2;
}
function requireCompanyRole(membership2, allowed, res) {
  if (!allowed.includes(membership2.role)) {
    res.status(403).json({ error: "You do not have permission for this company action." });
    return false;
  }
  return true;
}
function normalizeCompanyInput(body) {
  const name = String(body.name ?? "").trim();
  const description = String(body.description ?? "").trim();
  const contactEmail = String(body.contact_email ?? "").trim().toLowerCase();
  const contactPhone = String(body.contact_phone ?? "").trim();
  const website = String(body.website ?? "").trim();
  const logoUrl = String(body.logo_url ?? "").trim();
  if (name.length < 2 || name.length > 120) throw new Error("Company name must be 2\u2013120 characters.");
  if (description.length > 2e3) throw new Error("Description must be 2,000 characters or fewer.");
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw new Error("Enter a valid contact email.");
  }
  if (contactPhone.length > 50) throw new Error("Contact phone is too long.");
  if (website && (!/^https:\/\//i.test(website) || website.length > 300)) {
    throw new Error("Website must be an HTTPS URL.");
  }
  if (logoUrl && (!/^https:\/\//i.test(logoUrl) || logoUrl.length > 500)) {
    throw new Error("Logo must be an HTTPS URL.");
  }
  const categories = body.work_categories;
  if (!Array.isArray(categories) || categories.length < 1 || categories.length > VALID_CATEGORIES.size || categories.some((category) => typeof category !== "string" || !VALID_CATEGORIES.has(category))) {
    throw new Error("Choose one or more valid work categories.");
  }
  const districts = body.service_districts;
  if (!Array.isArray(districts) || districts.length < 1 || districts.length > 30 || districts.some(
    (district) => typeof district !== "string" || district.trim().length < 2 || district.trim().length > 100
  )) {
    throw new Error("Choose one or more service districts.");
  }
  return {
    name,
    description,
    contactEmail: contactEmail || null,
    contactPhone: contactPhone || null,
    website: website || null,
    logoUrl: logoUrl || null,
    categories: [...new Set(categories)],
    districts: [...new Set(districts.map((district) => district.trim()))]
  };
}
businessRouter.get("/companies/mine", requireAuth, (req, res) => {
  const rows = db.prepare(
    `SELECT c.*, cm.role AS member_role,
      (SELECT COUNT(*) FROM company_members all_members WHERE all_members.company_id = c.id) AS member_count
     FROM companies c JOIN company_members cm ON cm.company_id = c.id
     WHERE cm.user_id = ? ORDER BY c.created_at DESC`
  ).all(req.user.id);
  res.json({ companies: rows.map(companyResponse) });
});
businessRouter.post("/companies", requireAuth, (req, res) => {
  try {
    const input = normalizeCompanyInput(req.body ?? {});
    const createCompany = db.transaction(() => {
      const result = db.prepare(
        `INSERT INTO companies
          (name, description, logo_url, contact_email, contact_phone, website, work_categories, service_districts, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(
        input.name,
        input.description,
        input.logoUrl,
        input.contactEmail,
        input.contactPhone,
        input.website,
        JSON.stringify(input.categories),
        JSON.stringify(input.districts),
        req.user.id
      );
      const companyId2 = Number(result.lastInsertRowid);
      db.prepare("INSERT INTO company_members (company_id, user_id, role) VALUES (?, ?, ?)").run(companyId2, req.user.id, "owner");
      return companyId2;
    });
    const companyId = createCompany();
    const company = db.prepare("SELECT * FROM companies WHERE id = ?").get(companyId);
    res.status(201).json({ company: companyResponse({ ...company, member_role: "owner", member_count: 1 }) });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not create company." });
  }
});
businessRouter.get("/companies/:companyId", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const membership2 = requireMember(req, res, companyId);
  if (!membership2) return;
  const row = db.prepare(
    `SELECT c.*, cm.role AS member_role,
      (SELECT COUNT(*) FROM company_members all_members WHERE all_members.company_id = c.id) AS member_count
     FROM companies c JOIN company_members cm ON cm.company_id = c.id
     WHERE c.id = ? AND cm.user_id = ?`
  ).get(companyId, req.user.id);
  res.json({ company: companyResponse(row), member_role: membership2.role });
});
businessRouter.patch("/companies/:companyId", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const membership2 = requireMember(req, res, companyId);
  if (!membership2 || !requireCompanyRole(membership2, ["owner"], res)) return;
  try {
    const input = normalizeCompanyInput(req.body ?? {});
    db.prepare(
      `UPDATE companies SET name = ?, description = ?, logo_url = ?, contact_email = ?,
       contact_phone = ?, website = ?, work_categories = ?, service_districts = ?,
       verification_status = CASE WHEN verification_status = 'rejected' THEN 'pending' ELSE verification_status END,
       reviewed_by = CASE WHEN verification_status = 'rejected' THEN NULL ELSE reviewed_by END,
       reviewed_at = CASE WHEN verification_status = 'rejected' THEN NULL ELSE reviewed_at END,
       updated_at = datetime('now') WHERE id = ?`
    ).run(
      input.name,
      input.description,
      input.logoUrl,
      input.contactEmail,
      input.contactPhone,
      input.website,
      JSON.stringify(input.categories),
      JSON.stringify(input.districts),
      companyId
    );
    const row = db.prepare("SELECT * FROM companies WHERE id = ?").get(companyId);
    res.json({ company: companyResponse({ ...row, member_role: "owner" }) });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : "Could not update company." });
  }
});
businessRouter.get("/companies/:companyId/members", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  if (!requireMember(req, res, companyId)) return;
  const members = db.prepare(
    `SELECT cm.id, cm.company_id, cm.user_id, cm.role, cm.joined_at, u.name, u.email
     FROM company_members cm JOIN users u ON u.id = cm.user_id
     WHERE cm.company_id = ? ORDER BY CASE cm.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, u.name`
  ).all(companyId);
  res.json({ members });
});
businessRouter.patch("/companies/:companyId/members/:memberId/role", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const memberId = parseCompanyId(req.params.memberId);
  if (!companyId || !memberId) return res.status(400).json({ error: "Invalid company or member ID." });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ["owner"], res)) return;
  const role = String(req.body?.role ?? "");
  if (!VALID_MEMBER_ROLES.has(role) || role === "owner") {
    return res.status(400).json({ error: "Company roles may only be manager or employee." });
  }
  const target = db.prepare("SELECT id, role FROM company_members WHERE company_id = ? AND id = ?").get(companyId, memberId);
  if (!target) return res.status(404).json({ error: "Company member not found." });
  if (target.role === "owner") return res.status(403).json({ error: "The company owner role cannot be changed here." });
  db.prepare("UPDATE company_members SET role = ? WHERE company_id = ? AND id = ?").run(role, companyId, memberId);
  res.json({ ok: true });
});
businessRouter.delete("/companies/:companyId/members/:memberId", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const memberId = parseCompanyId(req.params.memberId);
  if (!companyId || !memberId) return res.status(400).json({ error: "Invalid company or member ID." });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ["owner"], res)) return;
  const target = db.prepare("SELECT role, user_id FROM company_members WHERE company_id = ? AND id = ?").get(companyId, memberId);
  if (!target) return res.status(404).json({ error: "Company member not found." });
  if (target.role === "owner") return res.status(403).json({ error: "The company owner cannot be removed." });
  const activeWork = db.prepare(`SELECT 1 FROM business_tasks t WHERE t.company_id = ? AND t.status != 'completed'
    AND (t.assigned_user_id = ? OR t.accepted_by = ? OR EXISTS (
      SELECT 1 FROM company_team_members tm WHERE tm.company_id = t.company_id AND tm.team_id = t.team_id AND tm.user_id = ?
    )) LIMIT 1`).get(companyId, target.user_id, target.user_id, target.user_id);
  if (activeWork) return res.status(409).json({ error: "Reassign active tasks before removing this employee." });
  db.prepare("DELETE FROM company_members WHERE company_id = ? AND id = ?").run(companyId, memberId);
  res.json({ ok: true });
});
businessRouter.post("/companies/:companyId/invitations", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ["owner"], res)) return;
  const company = db.prepare("SELECT verification_status FROM companies WHERE id = ?").get(companyId);
  if (company?.verification_status !== "verified") {
    return res.status(409).json({ error: "Invitations are available after QalaFix verifies the company." });
  }
  const rawEmail = String(req.body?.email ?? "").trim().toLowerCase();
  const email = rawEmail || null;
  const role = String(req.body?.role ?? "employee");
  if (!VALID_INVITE_ROLES.has(role)) return res.status(400).json({ error: "Invite role must be manager or employee." });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid email address." });
  if (email) {
    db.prepare(
      `UPDATE company_invitations SET revoked_at = datetime('now')
       WHERE company_id = ? AND lower(email) = ? AND accepted_at IS NULL
         AND revoked_at IS NULL AND expires_at <= datetime('now')`
    ).run(companyId, email);
    const existingMember = db.prepare(
      `SELECT 1 FROM company_members cm JOIN users u ON u.id = cm.user_id
       WHERE cm.company_id = ? AND lower(u.email) = ?`
    ).get(companyId, email);
    if (existingMember) return res.status(409).json({ error: "This user is already a company member." });
    const existingInvite = db.prepare(
      `SELECT 1 FROM company_invitations WHERE company_id = ? AND lower(email) = ?
       AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')`
    ).get(companyId, email);
    if (existingInvite) return res.status(409).json({ error: "An active invitation already exists for this email." });
  }
  const token = crypto2.randomBytes(32).toString("base64url");
  const tokenHash = crypto2.createHash("sha256").update(token).digest("hex");
  const result = db.prepare(
    `INSERT INTO company_invitations (company_id, email, role, token_hash, invited_by, expires_at)
     VALUES (?, ?, ?, ?, ?, datetime('now', '+7 days'))`
  ).run(companyId, email, role, tokenHash, req.user.id);
  const invitation = db.prepare("SELECT expires_at FROM company_invitations WHERE id = ?").get(Number(result.lastInsertRowid));
  res.status(201).json({
    invitation: { token, email, role, expires_at: invitation.expires_at }
  });
});
businessRouter.get("/companies/:companyId/invitations", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const membership2 = requireMember(req, res, companyId);
  if (!membership2 || !requireCompanyRole(membership2, ["owner"], res)) return;
  const invitations = db.prepare(
    `SELECT id, company_id, email, role, expires_at, created_at FROM company_invitations
     WHERE company_id = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')
     ORDER BY created_at DESC`
  ).all(companyId);
  res.json({ invitations });
});
businessRouter.delete("/companies/:companyId/invitations/:invitationId", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const invitationId = parseCompanyId(req.params.invitationId);
  if (!companyId || !invitationId) return res.status(400).json({ error: "Invalid company or invitation ID." });
  const membership2 = requireMember(req, res, companyId);
  if (!membership2 || !requireCompanyRole(membership2, ["owner"], res)) return;
  const result = db.prepare(
    `UPDATE company_invitations SET revoked_at = datetime('now')
     WHERE id = ? AND company_id = ? AND accepted_at IS NULL AND revoked_at IS NULL`
  ).run(invitationId, companyId);
  if (!result.changes) return res.status(404).json({ error: "Invitation not found." });
  res.json({ ok: true });
});
businessRouter.get("/invitations/:token", (req, res) => {
  const tokenHash = invitationTokenHash(String(req.params.token));
  if (!tokenHash) return res.status(404).json({ error: "Invitation not found." });
  const invite = db.prepare(
    `SELECT ci.role, ci.email, ci.expires_at, ci.accepted_at, ci.revoked_at,
       c.id AS company_id, c.name AS company_name, c.verification_status
     FROM company_invitations ci JOIN companies c ON c.id = ci.company_id WHERE ci.token_hash = ?`
  ).get(tokenHash);
  if (!invite) return res.status(404).json({ error: "Invitation not found." });
  const expired = Date.parse(`${invite.expires_at.replace(" ", "T")}Z`) <= Date.now();
  res.json({ invitation: {
    company_id: invite.company_id,
    company_name: invite.company_name,
    role: invite.role,
    email: invite.email,
    expires_at: invite.expires_at,
    expired,
    accepted: Boolean(invite.accepted_at),
    revoked: Boolean(invite.revoked_at),
    company_verified: invite.verification_status === "verified"
  } });
});
businessRouter.post("/invitations/:token/accept", requireAuth, (req, res) => {
  const tokenHash = invitationTokenHash(String(req.params.token));
  if (!tokenHash) return res.status(404).json({ error: "Invitation not found." });
  const accept = db.transaction(() => {
    const invite = db.prepare(
      `SELECT ci.*, c.verification_status FROM company_invitations ci
       JOIN companies c ON c.id = ci.company_id WHERE ci.token_hash = ?`
    ).get(tokenHash);
    if (!invite || invite.accepted_at || invite.revoked_at || Date.parse(`${invite.expires_at.replace(" ", "T")}Z`) <= Date.now()) {
      return { error: "This invitation is invalid, expired, or already used." };
    }
    if (invite.verification_status !== "verified") return { error: "The company has not been verified yet." };
    if (invite.email && invite.email.toLowerCase() !== req.user.email.toLowerCase()) {
      return { error: "Sign in with the email address this invitation was sent to." };
    }
    if (getMembership(invite.company_id, req.user.id)) return { error: "You are already a company member." };
    const claimed = db.prepare(
      `UPDATE company_invitations SET accepted_at = datetime('now')
       WHERE id = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')`
    ).run(invite.id);
    if (claimed.changes !== 1) return { error: "This invitation has already been used." };
    db.prepare("INSERT INTO company_members (company_id, user_id, role) VALUES (?, ?, ?)").run(invite.company_id, req.user.id, invite.role);
    return { company_id: invite.company_id, role: invite.role };
  });
  try {
    const result = accept();
    if ("error" in result) return res.status(409).json({ error: result.error });
    res.json({ ok: true, ...result });
  } catch {
    res.status(409).json({ error: "Could not accept this invitation." });
  }
});
businessRouter.get("/companies/:companyId/teams", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  if (!requireMember(req, res, companyId)) return;
  const teams = db.prepare(
    `SELECT t.* FROM company_teams t WHERE t.company_id = ? ORDER BY t.name`
  ).all(companyId);
  const getMembers = db.prepare(
    `SELECT u.id AS user_id, u.name, u.email, cm.role
     FROM company_team_members tm JOIN company_members cm
       ON cm.company_id = tm.company_id AND cm.user_id = tm.user_id
     JOIN users u ON u.id = tm.user_id WHERE tm.team_id = ? AND tm.company_id = ? ORDER BY u.name`
  );
  res.json({ teams: teams.map((team) => ({ ...team, members: getMembers.all(team.id, companyId) })) });
});
businessRouter.post("/companies/:companyId/teams", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const membership2 = requireMember(req, res, companyId);
  if (!membership2 || !requireCompanyRole(membership2, ["owner", "manager"], res)) return;
  const name = String(req.body?.name ?? "").trim();
  const description = String(req.body?.description ?? "").trim();
  if (name.length < 2 || name.length > 100 || description.length > 500) {
    return res.status(400).json({ error: "Team name must be 2\u2013100 characters and description at most 500." });
  }
  const result = db.prepare(
    "INSERT INTO company_teams (company_id, name, description, created_by) VALUES (?, ?, ?, ?)"
  ).run(companyId, name, description, req.user.id);
  res.status(201).json({ team: db.prepare("SELECT * FROM company_teams WHERE id = ?").get(Number(result.lastInsertRowid)) });
});
businessRouter.delete("/companies/:companyId/teams/:teamId", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const teamId = parseCompanyId(req.params.teamId);
  if (!companyId || !teamId) return res.status(400).json({ error: "Invalid company or team ID." });
  const membership2 = requireMember(req, res, companyId);
  if (!membership2 || !requireCompanyRole(membership2, ["owner", "manager"], res)) return;
  const team = db.prepare("SELECT name FROM company_teams WHERE id = ? AND company_id = ?").get(teamId, companyId);
  if (!team) return res.status(404).json({ error: "Team not found." });
  const activeTasks = db.prepare("SELECT id FROM business_tasks WHERE company_id = ? AND team_id = ? AND status != 'completed' LIMIT 1").get(companyId, teamId);
  if (activeTasks) return res.status(409).json({ error: "Reassign active crew tasks before deleting this crew." });
  db.transaction(() => {
    const completedTasks = db.prepare("SELECT id FROM business_tasks WHERE company_id = ? AND team_id = ? AND status = 'completed'").all(companyId, teamId);
    for (const task of completedTasks) {
      db.prepare("UPDATE business_tasks SET team_id = NULL WHERE id = ?").run(task.id);
      db.prepare(
        `INSERT INTO business_task_events (task_id, actor_user_id, event_type, from_status, to_status, comment, details_json)
         VALUES (?, ?, 'crew_archived', 'completed', 'completed', '', ?)`
      ).run(task.id, req.user.id, JSON.stringify({ previous_team_id: teamId, previous_team_name: team.name }));
    }
    db.prepare("DELETE FROM company_teams WHERE id = ? AND company_id = ?").run(teamId, companyId);
  })();
  res.json({ ok: true });
});
businessRouter.post("/companies/:companyId/teams/:teamId/members", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const teamId = parseCompanyId(req.params.teamId);
  const userId = parseCompanyId(String(req.body?.user_id ?? ""));
  if (!companyId || !teamId || !userId) return res.status(400).json({ error: "Invalid company, team, or member ID." });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ["owner", "manager"], res)) return;
  const target = getMembership(companyId, userId);
  if (!target || target.role === "owner") return res.status(404).json({ error: "Eligible company employee not found." });
  try {
    db.prepare(
      `INSERT INTO company_team_members (company_id, team_id, user_id, added_by)
       VALUES (?, ?, ?, ?)`
    ).run(companyId, teamId, userId, req.user.id);
  } catch {
    return res.status(404).json({ error: "Team not found or employee is already on the team." });
  }
  res.status(201).json({ ok: true });
});
businessRouter.delete("/companies/:companyId/teams/:teamId/members/:userId", requireAuth, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const teamId = parseCompanyId(req.params.teamId);
  const userId = parseCompanyId(req.params.userId);
  if (!companyId || !teamId || !userId) return res.status(400).json({ error: "Invalid company, team, or member ID." });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ["owner", "manager"], res)) return;
  const activeCrewWork = db.prepare("SELECT 1 FROM business_tasks WHERE company_id = ? AND team_id = ? AND status != 'completed' LIMIT 1").get(companyId, teamId);
  if (activeCrewWork) return res.status(409).json({ error: "Reassign active crew tasks before changing this crew." });
  const result = db.prepare(
    "DELETE FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?"
  ).run(companyId, teamId, userId);
  if (!result.changes) return res.status(404).json({ error: "Team member not found." });
  res.json({ ok: true });
});
businessRouter.get("/admin/companies/pending", requireAdmin, (_req, res) => {
  const rows = db.prepare(
    `SELECT c.*, u.name AS applicant_name, u.email AS applicant_email
     FROM companies c JOIN users u ON u.id = c.created_by
     WHERE c.verification_status = 'pending' ORDER BY c.created_at`
  ).all();
  res.json({ companies: rows.map((row) => ({ ...companyResponse(row), applicant_name: row.applicant_name, applicant_email: row.applicant_email })) });
});
businessRouter.patch("/admin/companies/:companyId/review", requireAdmin, (req, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const status = String(req.body?.status ?? "");
  if (!companyId || !["verified", "rejected"].includes(status)) {
    return res.status(400).json({ error: "Provide a valid company ID and review status." });
  }
  const result = db.prepare(
    `UPDATE companies SET verification_status = ?, reviewed_by = ?, reviewed_at = datetime('now'),
      updated_at = datetime('now') WHERE id = ?`
  ).run(status, req.user.id, companyId);
  if (!result.changes) return res.status(404).json({ error: "Company not found." });
  res.json({ ok: true, verification_status: status });
});

// server/businessTasks.ts
import crypto3 from "node:crypto";
import fs2 from "node:fs";
import path2 from "node:path";
import { Router as Router2 } from "express";
import multer from "multer";
var businessTaskRouter = Router2();
var uploadsDir = process.env.QALAFIX_UPLOADS_PATH ? path2.resolve(process.env.QALAFIX_UPLOADS_PATH) : path2.resolve(process.cwd(), "uploads");
fs2.mkdirSync(uploadsDir, { recursive: true });
var upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
var VALID_PRIORITIES = /* @__PURE__ */ new Set(["low", "medium", "high", "critical"]);
var VALID_TASK_STATUSES = /* @__PURE__ */ new Set(["assigned", "accepted", "in_progress", "awaiting_review", "rework", "completed"]);
function parseId(raw) {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}
function membership(companyId, userId) {
  return db.prepare("SELECT company_id, user_id, role FROM company_members WHERE company_id = ? AND user_id = ?").get(companyId, userId);
}
function requireCompanyMember(req, res, companyId) {
  const member = req.user ? membership(companyId, req.user.id) : void 0;
  if (!member) {
    res.status(404).json({ error: "Company not found." });
    return null;
  }
  return member;
}
function canManage(member) {
  return member.role === "owner" || member.role === "manager";
}
function actorCanSeeTask(req, task) {
  if (!req.user) return false;
  if (req.user.role === "admin") return true;
  const member = membership(task.company_id, req.user.id);
  if (!member) return false;
  if (member.role === "owner" || member.role === "manager") return true;
  if (task.assigned_user_id === req.user.id) return true;
  if (task.team_id === null) return false;
  const isOnTeam = db.prepare(
    "SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?"
  ).get(task.company_id, task.team_id, req.user.id);
  return Boolean(isOnTeam && (task.status === "assigned" || task.accepted_by === req.user.id));
}
function getTask(taskId) {
  return db.prepare(
    `SELECT t.*, i.status AS issue_status, i.title AS issue_title,
       i.description AS issue_description, i.address AS issue_address,
       i.latitude AS issue_latitude, i.longitude AS issue_longitude,
       i.district AS issue_district, i.city AS issue_city, i.priority AS issue_priority,
       c.name AS company_name, assignee.name AS assignee_name, assignee.email AS assignee_email,
       crew.name AS team_name
     FROM business_tasks t JOIN issues i ON i.id = t.issue_id
     JOIN companies c ON c.id = t.company_id
     LEFT JOIN users assignee ON assignee.id = t.assigned_user_id
     LEFT JOIN company_teams crew ON crew.id = t.team_id AND crew.company_id = t.company_id
     WHERE t.id = ?`
  ).get(taskId);
}
function taskSummaryQuery(where) {
  return `SELECT t.*, i.status AS issue_status, i.title AS issue_title,
      i.description AS issue_description, i.address AS issue_address,
      i.latitude AS issue_latitude, i.longitude AS issue_longitude,
      i.district AS issue_district, i.city AS issue_city, i.priority AS issue_priority,
      c.name AS company_name, assignee.name AS assignee_name, assignee.email AS assignee_email,
      crew.name AS team_name,
      (SELECT COUNT(*) FROM business_task_photos p WHERE p.task_id = t.id AND p.phase = 'before') AS before_photo_count,
      (SELECT COUNT(*) FROM business_task_photos p WHERE p.task_id = t.id AND p.phase = 'after') AS after_photo_count
    FROM business_tasks t JOIN issues i ON i.id = t.issue_id
    JOIN companies c ON c.id = t.company_id
    LEFT JOIN users assignee ON assignee.id = t.assigned_user_id
    LEFT JOIN company_teams crew ON crew.id = t.team_id AND crew.company_id = t.company_id
    WHERE ${where} ORDER BY CASE t.status WHEN 'awaiting_review' THEN 0 WHEN 'rework' THEN 1 WHEN 'assigned' THEN 2 WHEN 'in_progress' THEN 3 WHEN 'accepted' THEN 4 ELSE 5 END, t.due_at ASC`;
}
function validDueDate(raw) {
  if (typeof raw !== "string" || raw.length > 50) return null;
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) return null;
  return date.toISOString();
}
function categoryMatches(company, issueCategory) {
  try {
    return JSON.parse(company.work_categories).includes(issueCategory);
  } catch {
    return false;
  }
}
function districtMatches(company, issueDistrict) {
  try {
    const areas = JSON.parse(company.service_districts);
    const normalize = (value) => value.trim().normalize("NFKC").toLocaleLowerCase();
    return areas.some((area) => normalize(area) === "*" || normalize(area) === normalize(issueDistrict));
  } catch {
    return false;
  }
}
function notifyUser(userId, issueId, text) {
  db.prepare("INSERT INTO notifications (user_id, issue_id, text) VALUES (?, ?, ?)").run(userId, issueId, text.slice(0, 500));
}
function addTaskEvent(taskId, actorUserId, eventType, fromStatus, toStatus, comment = "", details = {}) {
  db.prepare(
    `INSERT INTO business_task_events (task_id, actor_user_id, event_type, from_status, to_status, comment, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(taskId, actorUserId, eventType, fromStatus, toStatus, comment.slice(0, 2e3), JSON.stringify(details));
}
function addIssueStatusHistory(issueId, nextStatus, actorId, comment) {
  const issue = db.prepare("SELECT status, user_id, title FROM issues WHERE id = ?").get(issueId);
  if (!issue || issue.status === nextStatus) return;
  db.prepare("UPDATE issues SET status = ?, updated_at = datetime('now') WHERE id = ?").run(nextStatus, issueId);
  db.prepare(
    `INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by)
     VALUES (?, ?, ?, ?, ?)`
  ).run(issueId, issue.status, nextStatus, comment, actorId);
  const followers = db.prepare("SELECT user_id FROM issue_subscriptions WHERE issue_id = ?").all(issueId);
  for (const userId of /* @__PURE__ */ new Set([issue.user_id, ...followers.map((follower) => follower.user_id)])) {
    notifyUser(userId, issueId, `Status of city issue "${issue.title}" changed to ${nextStatus}.`);
  }
}
function getCompanyIssueCandidates(companyId, onlyUngrant) {
  const rows = db.prepare(
    `SELECT i.id, i.title, i.description, i.category, i.status, i.priority, i.city, i.district,
       i.address, i.latitude, i.longitude, i.created_at,
       (SELECT json_group_array(json_object('id', im.id, 'image_url', im.image_url))
        FROM issue_images im WHERE im.issue_id = i.id) AS images
     FROM issues i
     WHERE i.status = 'accepted'
       AND (? = 0 OR NOT EXISTS (
         SELECT 1 FROM company_issue_access a WHERE a.company_id = ? AND a.issue_id = i.id AND a.revoked_at IS NULL
       ))
       AND NOT EXISTS (SELECT 1 FROM business_tasks t WHERE t.issue_id = i.id)
     ORDER BY CASE i.priority WHEN 'critical' THEN 0 WHEN 'high' THEN 1 WHEN 'medium' THEN 2 ELSE 3 END, i.created_at`
  ).all(onlyUngrant ? 1 : 0, companyId);
  const company = db.prepare("SELECT work_categories, service_districts FROM companies WHERE id = ?").get(companyId);
  if (!company) return [];
  return rows.filter((issue) => categoryMatches(company, issue.category) && districtMatches(company, issue.district)).map((issue) => ({ ...issue, images: JSON.parse(issue.images || "[]") }));
}
businessTaskRouter.get("/admin/companies", requireAdmin, (_req, res) => {
  const companies = db.prepare(
    `SELECT id, name, work_categories, service_districts FROM companies
     WHERE verification_status = 'verified' ORDER BY name`
  ).all();
  res.json({ companies: companies.map((company) => ({
    ...company,
    work_categories: JSON.parse(company.work_categories),
    service_districts: JSON.parse(company.service_districts)
  })) });
});
businessTaskRouter.get("/admin/companies/:companyId/issues/candidates", requireAdmin, (req, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const company = db.prepare("SELECT id FROM companies WHERE id = ? AND verification_status = ?").get(companyId, "verified");
  if (!company) return res.status(404).json({ error: "Verified company not found." });
  res.json({ issues: getCompanyIssueCandidates(companyId, true) });
});
businessTaskRouter.get("/admin/companies/:companyId/issues/access", requireAdmin, (req, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const rows = db.prepare(
    `SELECT a.id AS access_id, a.issue_id, a.granted_at, a.revoked_at,
       i.title, i.category, i.status AS issue_status, i.district, i.address,
       t.id AS task_id, t.status AS task_status
     FROM company_issue_access a JOIN issues i ON i.id = a.issue_id
     LEFT JOIN business_tasks t ON t.issue_id = i.id
     WHERE a.company_id = ? AND a.revoked_at IS NULL ORDER BY a.granted_at DESC`
  ).all(companyId);
  res.json({ grants: rows });
});
businessTaskRouter.post("/admin/companies/:companyId/issues/:issueId/access", requireAdmin, (req, res) => {
  const companyId = parseId(req.params.companyId);
  const issueId = parseId(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: "Invalid company or issue ID." });
  const company = db.prepare("SELECT * FROM companies WHERE id = ? AND verification_status = ?").get(companyId, "verified");
  if (!company) return res.status(404).json({ error: "Verified company not found." });
  const issue = db.prepare("SELECT id, category, status, district FROM issues WHERE id = ?").get(issueId);
  if (!issue) return res.status(404).json({ error: "Issue not found." });
  if (issue.status !== "accepted") return res.status(409).json({ error: "Only QalaFix-accepted issues can be assigned to a company." });
  if (db.prepare("SELECT 1 FROM business_tasks WHERE issue_id = ?").get(issueId)) {
    return res.status(409).json({ error: "This issue already has a company work task." });
  }
  if (!categoryMatches(company, issue.category) || !districtMatches(company, issue.district)) {
    return res.status(403).json({ error: "This issue is outside the company\u2019s approved work categories or service districts." });
  }
  const existing = db.prepare("SELECT id, revoked_at FROM company_issue_access WHERE company_id = ? AND issue_id = ?").get(companyId, issueId);
  if (existing && !existing.revoked_at) return res.status(409).json({ error: "Issue is already available to this company." });
  if (existing) {
    db.prepare("UPDATE company_issue_access SET granted_by = ?, granted_at = datetime('now'), revoked_by = NULL, revoked_at = NULL WHERE id = ?").run(req.user.id, existing.id);
  } else {
    db.prepare("INSERT INTO company_issue_access (company_id, issue_id, granted_by) VALUES (?, ?, ?)").run(companyId, issueId, req.user.id);
  }
  res.status(201).json({ ok: true });
});
businessTaskRouter.delete("/admin/companies/:companyId/issues/:issueId/access", requireAdmin, (req, res) => {
  const companyId = parseId(req.params.companyId);
  const issueId = parseId(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: "Invalid company or issue ID." });
  const activeTask = db.prepare(
    `SELECT id FROM business_tasks WHERE company_id = ? AND issue_id = ? AND status != 'completed'`
  ).get(companyId, issueId);
  if (activeTask) return res.status(409).json({ error: "Cannot revoke access while the company has an active task for this issue." });
  const result = db.prepare(
    `UPDATE company_issue_access SET revoked_by = ?, revoked_at = datetime('now')
     WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL`
  ).run(req.user.id, companyId, issueId);
  if (!result.changes) return res.status(404).json({ error: "Active access grant not found." });
  res.json({ ok: true });
});
businessTaskRouter.get("/companies/:companyId/available-issues", requireAuth, (req, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: "Only company owners and managers can assign work." });
  const company = db.prepare("SELECT verification_status FROM companies WHERE id = ?").get(companyId);
  if (company.verification_status !== "verified") return res.status(409).json({ error: "Company must be verified before taking work." });
  const issues = getCompanyIssueCandidates(companyId, false).filter((issue) => {
    return Boolean(db.prepare("SELECT 1 FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL").get(companyId, issue.id));
  });
  res.json({ issues });
});
businessTaskRouter.post("/companies/:companyId/tasks", requireAuth, (req, res) => {
  const companyId = parseId(req.params.companyId);
  const issueId = parseId(String(req.body?.issue_id ?? ""));
  if (!companyId || !issueId) return res.status(400).json({ error: "Invalid company or issue ID." });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: "Only company owners and managers can assign work." });
  const company = db.prepare("SELECT verification_status FROM companies WHERE id = ?").get(companyId);
  if (company.verification_status !== "verified") return res.status(409).json({ error: "Company must be verified before taking work." });
  const access = db.prepare("SELECT id FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL").get(companyId, issueId);
  if (!access) return res.status(403).json({ error: "QalaFix has not granted this company access to the issue." });
  const issue = db.prepare("SELECT id, title, description, category, priority, status FROM issues WHERE id = ?").get(issueId);
  if (!issue) return res.status(404).json({ error: "Issue not found." });
  if (issue.status !== "accepted") return res.status(409).json({ error: "Only accepted city issues can become work tasks." });
  const assignedUserId = req.body?.assigned_user_id ? parseId(String(req.body.assigned_user_id)) : null;
  const teamId = req.body?.team_id ? parseId(String(req.body.team_id)) : null;
  if (Boolean(assignedUserId) === Boolean(teamId)) return res.status(400).json({ error: "Assign the task to exactly one employee or crew." });
  if (assignedUserId) {
    const assignee = membership(companyId, assignedUserId);
    if (!assignee || assignee.role === "owner") return res.status(400).json({ error: "Choose an employee or manager in this company." });
  }
  if (teamId) {
    const crew = db.prepare("SELECT id FROM company_teams WHERE id = ? AND company_id = ?").get(teamId, companyId);
    const crewHasEligibleMember = db.prepare(
      `SELECT 1 FROM company_team_members tm JOIN company_members cm
       ON cm.company_id = tm.company_id AND cm.user_id = tm.user_id
       WHERE tm.company_id = ? AND tm.team_id = ? AND cm.role != 'owner' LIMIT 1`
    ).get(companyId, teamId);
    if (!crew || !crewHasEligibleMember) return res.status(400).json({ error: "Choose a crew with eligible company members." });
  }
  const priority = String(req.body?.priority ?? issue.priority);
  if (!VALID_PRIORITIES.has(priority)) return res.status(400).json({ error: "Invalid task priority." });
  const dueAt = validDueDate(req.body?.due_at);
  if (!dueAt) return res.status(400).json({ error: "Set a valid future deadline." });
  const description = String(req.body?.description ?? issue.description).trim();
  if (description.length < 5 || description.length > 4e3) return res.status(400).json({ error: "Task instructions must be 5\u20134,000 characters." });
  try {
    const create = db.transaction(() => {
      const result = db.prepare(
        `INSERT INTO business_tasks
          (issue_id, company_id, assigned_user_id, team_id, category, description, priority, due_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(issueId, companyId, assignedUserId, teamId, issue.category, description, priority, dueAt, req.user.id);
      const taskId2 = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO business_task_photos (task_id, uploaded_by, phase, image_url, caption)
         SELECT ?, ?, 'before', image_url, 'Photo attached to the original city issue'
         FROM issue_images WHERE issue_id = ?`
      ).run(taskId2, req.user.id, issueId);
      addTaskEvent(taskId2, req.user.id, "assigned", null, "assigned", "", {
        issue_id: issueId,
        company_id: companyId,
        assigned_user_id: assignedUserId,
        team_id: teamId,
        due_at: dueAt,
        priority
      });
      if (assignedUserId) notifyUser(assignedUserId, issueId, `New QalaFix work task #${taskId2}: ${issue.title}`);
      else {
        const teamUsers = db.prepare("SELECT user_id FROM company_team_members WHERE company_id = ? AND team_id = ?").all(companyId, teamId);
        for (const teamUser of teamUsers) notifyUser(teamUser.user_id, issueId, `New QalaFix crew task #${taskId2}: ${issue.title}`);
      }
      return taskId2;
    });
    const taskId = create();
    res.status(201).json({ task: getTask(taskId) });
  } catch (error) {
    if (String(error).includes("business_tasks.issue_id")) return res.status(409).json({ error: "A task already exists for this city issue." });
    console.error("Failed to create business task:", error);
    res.status(400).json({ error: "Could not create task with this assignment." });
  }
});
businessTaskRouter.get("/companies/:companyId/tasks", requireAuth, (req, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: "Only company owners and managers can view the company task board." });
  const status = String(req.query.status ?? "all");
  if (status !== "all" && !VALID_TASK_STATUSES.has(status)) return res.status(400).json({ error: "Invalid task status." });
  const where = status === "all" ? "t.company_id = ?" : "t.company_id = ? AND t.status = ?";
  const rows = db.prepare(taskSummaryQuery(where)).all(...status === "all" ? [companyId] : [companyId, status]);
  res.json({ tasks: rows });
});
businessTaskRouter.get("/tasks/mine", requireAuth, (req, res) => {
  const rows = db.prepare(taskSummaryQuery(
    `EXISTS (SELECT 1 FROM company_members cm WHERE cm.company_id = t.company_id AND cm.user_id = ?)
     AND ((t.assigned_user_id = ?) OR (t.team_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM company_team_members tm WHERE tm.company_id = t.company_id
         AND tm.team_id = t.team_id AND tm.user_id = ?
         AND (t.status = 'assigned' OR t.accepted_by = ?)
     )))`
  )).all(req.user.id, req.user.id, req.user.id, req.user.id);
  res.json({ tasks: rows });
});
businessTaskRouter.get("/admin/tasks", requireAdmin, (req, res) => {
  const status = String(req.query.status ?? "awaiting_review");
  if (!VALID_TASK_STATUSES.has(status)) return res.status(400).json({ error: "Invalid task status." });
  const rows = db.prepare(taskSummaryQuery("t.status = ?")).all(status);
  res.json({ tasks: rows });
});
businessTaskRouter.get("/tasks/:taskId", requireAuth, (req, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: "Invalid task ID." });
  const task = getTask(taskId);
  if (!task) return res.status(404).json({ error: "Task not found." });
  if (!actorCanSeeTask(req, task)) return res.status(404).json({ error: "Task not found." });
  const issueImages = db.prepare(
    `SELECT id, image_url, image_type, created_at FROM issue_images WHERE issue_id = ? ORDER BY created_at`
  ).all(task.issue_id);
  const photos = db.prepare(
    `SELECT p.*, u.name AS uploader_name FROM business_task_photos p
     JOIN users u ON u.id = p.uploaded_by WHERE p.task_id = ? ORDER BY p.created_at`
  ).all(taskId);
  const comments = db.prepare(
    `SELECT c.*, u.name AS author_name, u.role AS author_role FROM business_task_comments c
     JOIN users u ON u.id = c.user_id WHERE c.task_id = ? ORDER BY c.created_at`
  ).all(taskId);
  const history = db.prepare(
    `SELECT e.*, u.name AS actor_name FROM business_task_events e
     LEFT JOIN users u ON u.id = e.actor_user_id WHERE e.task_id = ? ORDER BY e.created_at, e.id`
  ).all(taskId).map((row) => ({ ...row, details: JSON.parse(row.details_json) }));
  res.json({ task, issue_images: issueImages, photos, comments, history });
});
businessTaskRouter.patch("/companies/:companyId/tasks/:taskId/schedule", requireAuth, (req, res) => {
  const companyId = parseId(req.params.companyId);
  const taskId = parseId(req.params.taskId);
  if (!companyId || !taskId) return res.status(400).json({ error: "Invalid company or task ID." });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: "Only owners and managers can change task schedules." });
  const task = getTask(taskId);
  if (!task || task.company_id !== companyId) return res.status(404).json({ error: "Task not found." });
  if (task.status === "completed") return res.status(409).json({ error: "A completed task cannot be rescheduled." });
  const dueAt = validDueDate(req.body?.due_at);
  if (!dueAt) return res.status(400).json({ error: "Set a valid future deadline." });
  const priority = String(req.body?.priority ?? task.priority);
  if (!VALID_PRIORITIES.has(priority)) return res.status(400).json({ error: "Invalid task priority." });
  db.transaction(() => {
    db.prepare("UPDATE business_tasks SET due_at = ?, priority = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?").run(dueAt, priority, taskId, companyId);
    addTaskEvent(taskId, req.user.id, "schedule_changed", task.status, task.status, "", {
      previous_due_at: task.due_at,
      due_at: dueAt,
      previous_priority: task.priority,
      priority
    });
    const recipient = task.accepted_by ?? task.assigned_user_id;
    if (recipient && recipient !== req.user.id) notifyUser(recipient, task.issue_id, `Deadline or priority changed for work task #${taskId}.`);
    if (!recipient && task.team_id) {
      const crewMembers = db.prepare("SELECT user_id FROM company_team_members WHERE company_id = ? AND team_id = ?").all(companyId, task.team_id);
      for (const crewMember of crewMembers) if (crewMember.user_id !== req.user.id) {
        notifyUser(crewMember.user_id, task.issue_id, `Deadline or priority changed for crew task #${taskId}.`);
      }
    }
  })();
  res.json({ task: getTask(taskId) });
});
businessTaskRouter.patch("/companies/:companyId/tasks/:taskId/assignment", requireAuth, (req, res) => {
  const companyId = parseId(req.params.companyId);
  const taskId = parseId(req.params.taskId);
  if (!companyId || !taskId) return res.status(400).json({ error: "Invalid company or task ID." });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: "Only owners and managers can reassign work." });
  const task = getTask(taskId);
  if (!task || task.company_id !== companyId) return res.status(404).json({ error: "Task not found." });
  if (!["assigned", "accepted", "in_progress", "rework"].includes(task.status)) {
    return res.status(409).json({ error: "A task awaiting review or already completed cannot be reassigned." });
  }
  const hasUser = Object.prototype.hasOwnProperty.call(req.body ?? {}, "assigned_user_id");
  const hasTeam = Object.prototype.hasOwnProperty.call(req.body ?? {}, "team_id");
  if (!hasUser && !hasTeam) return res.status(400).json({ error: "Choose an employee or crew." });
  const assignedUserId = hasUser && req.body.assigned_user_id ? parseId(String(req.body.assigned_user_id)) : null;
  const teamId = hasTeam && req.body.team_id ? parseId(String(req.body.team_id)) : null;
  if (Boolean(assignedUserId) === Boolean(teamId)) return res.status(400).json({ error: "Assign the task to exactly one employee or crew." });
  if (assignedUserId) {
    const target = membership(companyId, assignedUserId);
    if (!target || target.role === "owner") return res.status(400).json({ error: "Choose an employee or manager in this company." });
  }
  if (teamId) {
    const hasCrewMember = db.prepare(
      `SELECT 1 FROM company_teams t JOIN company_team_members tm ON tm.team_id = t.id AND tm.company_id = t.company_id
       JOIN company_members cm ON cm.company_id = tm.company_id AND cm.user_id = tm.user_id
       WHERE t.id = ? AND t.company_id = ? AND cm.role != 'owner' LIMIT 1`
    ).get(teamId, companyId);
    if (!hasCrewMember) return res.status(400).json({ error: "Choose a crew with eligible company members." });
  }
  const dueAt = Object.prototype.hasOwnProperty.call(req.body ?? {}, "due_at") ? validDueDate(req.body.due_at) : task.due_at;
  if (!dueAt) return res.status(400).json({ error: "Set a valid future deadline." });
  const priority = String(req.body?.priority ?? task.priority);
  if (!VALID_PRIORITIES.has(priority)) return res.status(400).json({ error: "Invalid task priority." });
  const oldAssignee = task.assigned_user_id;
  const oldTeam = task.team_id;
  const previousStatus = task.status;
  const assign = db.transaction(() => {
    db.prepare(
      `UPDATE business_tasks SET assigned_user_id = ?, team_id = ?, accepted_by = NULL,
       status = 'assigned', due_at = ?, priority = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
    ).run(assignedUserId, teamId, dueAt, priority, taskId, companyId);
    addTaskEvent(taskId, req.user.id, "reassigned", previousStatus, "assigned", "", {
      previous_assigned_user_id: oldAssignee,
      previous_team_id: oldTeam,
      assigned_user_id: assignedUserId,
      team_id: teamId,
      due_at: dueAt,
      priority
    });
    if (assignedUserId) notifyUser(assignedUserId, task.issue_id, `Work task #${taskId} was assigned to you again.`);
    else {
      const recipients = db.prepare("SELECT user_id FROM company_team_members WHERE company_id = ? AND team_id = ?").all(companyId, teamId);
      for (const recipient of recipients) notifyUser(recipient.user_id, task.issue_id, `Work task #${taskId} was assigned to your crew.`);
    }
  });
  assign();
  res.json({ task: getTask(taskId) });
});
businessTaskRouter.post("/tasks/:taskId/accept", requireAuth, (req, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: "Invalid task ID." });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: "Task not found." });
  const member = membership(task.company_id, req.user.id);
  if (!member) return res.status(403).json({ error: "Company membership is required to accept work." });
  if (member.role === "owner") return res.status(403).json({ error: "Only assigned workers can accept a task." });
  if (task.status !== "assigned") return res.status(409).json({ error: "Only newly assigned tasks can be accepted." });
  if (task.assigned_user_id !== req.user.id) {
    const crewMember = task.team_id !== null && db.prepare(
      "SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?"
    ).get(task.company_id, task.team_id, req.user.id);
    if (!crewMember) return res.status(403).json({ error: "This task is not assigned to you or your crew." });
  }
  const accept = db.transaction(() => {
    const changed = db.prepare(
      `UPDATE business_tasks SET status = 'accepted', accepted_by = ?, updated_at = datetime('now')
       WHERE id = ? AND status = 'assigned'`
    ).run(req.user.id, taskId);
    if (changed.changes !== 1) throw new Error("Task was accepted by another employee.");
    addTaskEvent(taskId, req.user.id, "accepted", "assigned", "accepted");
    if (task.created_by !== req.user.id) notifyUser(task.created_by, task.issue_id, `Task #${taskId} was accepted.`);
  });
  try {
    accept();
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not accept task." });
  }
  res.json({ task: getTask(taskId) });
});
businessTaskRouter.post("/tasks/:taskId/start", requireAuth, (req, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: "Invalid task ID." });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: "Task not found." });
  if (task.accepted_by !== req.user.id || !["accepted", "rework"].includes(task.status)) {
    return res.status(403).json({ error: "Only the employee who accepted this task can start or resume it." });
  }
  if (task.issue_status === "resolved" || task.issue_status === "rejected") return res.status(409).json({ error: "The city issue is no longer open for work." });
  const beforePhoto = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'before' LIMIT 1").get(taskId);
  if (!beforePhoto) return res.status(409).json({ error: "The manager must add a before-work photo before work can start." });
  const start = db.transaction(() => {
    const previousStatus = task.status;
    const changed = db.prepare(`UPDATE business_tasks SET status = 'in_progress', updated_at = datetime('now') WHERE id = ? AND status = ? AND accepted_by = ?`).run(taskId, previousStatus, req.user.id);
    if (changed.changes !== 1) throw new Error("Task state changed before work could start.");
    addTaskEvent(taskId, req.user.id, previousStatus === "rework" ? "rework_started" : "started", previousStatus, "in_progress");
    addIssueStatusHistory(task.issue_id, "in_progress", req.user.id, `Business task #${taskId} started.`);
  });
  try {
    start();
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not start task." });
  }
  res.json({ task: getTask(taskId) });
});
businessTaskRouter.post("/tasks/:taskId/submit", requireAuth, (req, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: "Invalid task ID." });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: "Task not found." });
  if (task.accepted_by !== req.user.id || task.status !== "in_progress") {
    return res.status(403).json({ error: "Only the assigned employee can submit work in progress for review." });
  }
  const afterPhoto = db.prepare(
    "SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'after' LIMIT 1"
  ).get(taskId);
  if (!afterPhoto) return res.status(409).json({ error: "Upload at least one completion photo before requesting review." });
  const beforePhoto = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'before' LIMIT 1").get(taskId);
  if (!beforePhoto) return res.status(409).json({ error: "A before-work photo is required before requesting review." });
  const submit = db.transaction(() => {
    const changed = db.prepare(`UPDATE business_tasks SET status = 'awaiting_review', updated_at = datetime('now') WHERE id = ? AND status = 'in_progress' AND accepted_by = ?`).run(taskId, req.user.id);
    if (changed.changes !== 1) throw new Error("Task state changed before it could be submitted.");
    addTaskEvent(taskId, req.user.id, "submitted_for_review", "in_progress", "awaiting_review");
    const managers = db.prepare(
      `SELECT user_id FROM company_members WHERE company_id = ? AND role IN ('owner', 'manager')`
    ).all(task.company_id);
    for (const manager2 of managers) notifyUser(manager2.user_id, task.issue_id, `Task #${taskId} is waiting for review.`);
  });
  try {
    submit();
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not submit task." });
  }
  res.json({ task: getTask(taskId) });
});
businessTaskRouter.post("/tasks/:taskId/review", requireAuth, (req, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: "Invalid task ID." });
  const task = getTask(taskId);
  if (!task) return res.status(404).json({ error: "Task not found." });
  const isAdmin = req.user.role === "admin";
  const member = membership(task.company_id, req.user.id);
  if (!isAdmin && (!member || !canManage(member))) return res.status(403).json({ error: "Only a company owner, manager, or QalaFix administrator can review work." });
  if (task.status !== "awaiting_review") return res.status(409).json({ error: "Only submitted work can be reviewed." });
  const decision = String(req.body?.decision ?? "");
  if (decision !== "completed" && decision !== "rework") return res.status(400).json({ error: "Choose completed or rework." });
  const comment = String(req.body?.comment ?? "").trim();
  if (decision === "rework" && (comment.length < 2 || comment.length > 2e3)) {
    return res.status(400).json({ error: "Explain the changes required (2\u20132,000 characters)." });
  }
  if (decision === "completed") {
    const hasBefore = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'before' LIMIT 1").get(taskId);
    const hasAfter = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'after' LIMIT 1").get(taskId);
    if (!hasBefore || !hasAfter) return res.status(409).json({ error: "Both before- and after-work photos are required to approve this task." });
  }
  if (task.issue_status === "rejected") return res.status(409).json({ error: "The city issue was rejected and cannot be completed as a business task." });
  const review = db.transaction(() => {
    const changed = db.prepare("UPDATE business_tasks SET status = ?, updated_at = datetime('now') WHERE id = ? AND status = 'awaiting_review'").run(decision, taskId);
    if (changed.changes !== 1) throw new Error("Task state changed before review was recorded.");
    if (decision === "completed") addIssueStatusHistory(task.issue_id, "resolved", req.user.id, `Business task #${taskId} was verified and completed.`);
    else addIssueStatusHistory(task.issue_id, "in_progress", req.user.id, `Business task #${taskId} returned for rework: ${comment}`);
    addTaskEvent(taskId, req.user.id, decision === "completed" ? "approved" : "rework_requested", "awaiting_review", decision, comment);
    if (task.accepted_by && task.accepted_by !== req.user.id) {
      notifyUser(task.accepted_by, task.issue_id, decision === "completed" ? `Task #${taskId} was approved.` : `Task #${taskId} was returned for rework: ${comment}`);
    }
  });
  try {
    review();
  } catch (error) {
    return res.status(409).json({ error: error instanceof Error ? error.message : "Could not review task." });
  }
  res.json({ task: getTask(taskId) });
});
businessTaskRouter.post("/tasks/:taskId/comments", requireAuth, (req, res) => {
  const taskId = parseId(req.params.taskId);
  const content = String(req.body?.content ?? "").trim();
  if (!taskId) return res.status(400).json({ error: "Invalid task ID." });
  if (content.length < 2 || content.length > 2e3) return res.status(400).json({ error: "Comment must be 2\u20132,000 characters." });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: "Task not found." });
  const result = db.transaction(() => {
    const inserted = db.prepare("INSERT INTO business_task_comments (task_id, user_id, content) VALUES (?, ?, ?)").run(taskId, req.user.id, content);
    addTaskEvent(taskId, req.user.id, "comment_added", task.status, task.status, content, { comment_id: Number(inserted.lastInsertRowid) });
    return Number(inserted.lastInsertRowid);
  });
  res.status(201).json({ comment_id: result() });
});
function imageExtension(file) {
  const bytes = file.buffer;
  if (file.mimetype === "image/jpeg" && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return ".jpg";
  if (file.mimetype === "image/png" && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return ".png";
  if (file.mimetype === "image/webp" && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP") return ".webp";
  return null;
}
businessTaskRouter.post("/tasks/:taskId/photos/:phase", requireAuth, upload.single("photo"), (req, res) => {
  const taskId = parseId(req.params.taskId);
  const phase = String(req.params.phase);
  if (!taskId) return res.status(400).json({ error: "Invalid task ID." });
  if (phase !== "before" && phase !== "after") return res.status(400).json({ error: "Photo phase must be before or after." });
  if (!req.file) return res.status(400).json({ error: "Choose a photo to upload." });
  const extension = imageExtension(req.file);
  if (!extension) return res.status(400).json({ error: "Upload a valid JPEG, PNG, or WebP image." });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: "Task not found." });
  const member = membership(task.company_id, req.user.id);
  const isAdmin = req.user.role === "admin";
  if (phase === "before") {
    if (!isAdmin && (!member || !canManage(member))) return res.status(403).json({ error: "Only company managers can add before-work photos." });
    if (task.status !== "assigned") return res.status(409).json({ error: "Before-work photos can only be added before work starts." });
  } else if (isAdmin || task.accepted_by !== req.user.id || !["in_progress", "rework"].includes(task.status)) {
    return res.status(403).json({ error: "Only the assigned employee can upload completion photos while working." });
  }
  const photoCount = db.prepare("SELECT COUNT(*) AS count FROM business_task_photos WHERE task_id = ? AND phase = ?").get(taskId, phase);
  if (photoCount.count >= 20) return res.status(409).json({ error: "A task can have up to 20 photos in each phase." });
  const filename = `${crypto3.randomUUID()}${extension}`;
  const targetPath = path2.resolve(uploadsDir, filename);
  if (!targetPath.startsWith(uploadsDir + path2.sep)) return res.status(400).json({ error: "Invalid upload path." });
  fs2.writeFileSync(targetPath, req.file.buffer);
  const imageUrl = `/uploads/${filename}`;
  try {
    const insert = db.transaction(() => {
      const result = db.prepare(
        "INSERT INTO business_task_photos (task_id, uploaded_by, phase, image_url, caption) VALUES (?, ?, ?, ?, ?)"
      ).run(taskId, req.user.id, phase, imageUrl, String(req.body?.caption ?? "").trim().slice(0, 250));
      addTaskEvent(taskId, req.user.id, "photo_added", task.status, task.status, "", { phase, photo_id: Number(result.lastInsertRowid) });
      return Number(result.lastInsertRowid);
    });
    res.status(201).json({ photo_id: insert(), image_url: imageUrl, phase });
  } catch (error) {
    fs2.unlinkSync(targetPath);
    console.error("Failed to save business task photo:", error);
    res.status(500).json({ error: "Could not save task photo." });
  }
});

// server/businessIntelligence.ts
import { Router as Router3 } from "express";
import { GoogleGenAI } from "@google/genai";
var businessIntelligenceRouter = Router3();
var parseId2 = (value) => {
  const id = Number(value);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
};
var parseUtc = (value) => Date.parse(value.includes("T") ? value : value.replace(" ", "T") + "Z");
var distanceKm = (aLat, aLon, bLat, bLon) => {
  const rad = Math.PI / 180;
  const a = Math.sin((bLat - aLat) * rad / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin((bLon - aLon) * rad / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
var active = (work) => work.status !== "completed";
function companyMember(companyId, userId) {
  return db.prepare("SELECT role FROM company_members WHERE company_id = ? AND user_id = ?").get(companyId, userId);
}
function manager(req, res, companyId) {
  const member = companyMember(companyId, req.user.id);
  if (!member) {
    res.status(404).json({ error: "Company not found." });
    return false;
  }
  if (!["owner", "manager"].includes(member.role)) {
    res.status(403).json({ error: "Manager access required." });
    return false;
  }
  return true;
}
function taskRows(companyId) {
  return db.prepare(`SELECT t.id, t.company_id, t.assigned_user_id, t.team_id, t.accepted_by, t.status,
    t.category, t.due_at, t.created_at, i.district, i.latitude, i.longitude,
    (SELECT e.created_at FROM business_task_events e WHERE e.task_id = t.id AND e.event_type = 'approved' ORDER BY e.id DESC LIMIT 1) AS completed_at
    FROM business_tasks t JOIN issues i ON i.id = t.issue_id WHERE t.company_id = ?`).all(companyId);
}
function eligible(company, issue) {
  const categories = JSON.parse(company.work_categories);
  const districts = JSON.parse(company.service_districts);
  const norm = (value) => value.trim().normalize("NFKC").toLocaleLowerCase();
  return categories.includes(issue.category) && districts.some((value) => norm(value) === "*" || norm(value) === norm(issue.district));
}
function issueForRecommendation(issueId) {
  return db.prepare("SELECT id, title, category, district, priority, status, latitude, longitude FROM issues WHERE id = ?").get(issueId);
}
function nearest(issue, work) {
  if (!work.length) return null;
  return Math.min(...work.map((item) => distanceKm(issue.latitude, issue.longitude, item.latitude, item.longitude)));
}
businessIntelligenceRouter.get("/admin/issues/:issueId/company-recommendations", requireAdmin, (req, res) => {
  const issueId = parseId2(req.params.issueId);
  if (!issueId) return res.status(400).json({ error: "Invalid issue ID." });
  const issue = issueForRecommendation(issueId);
  if (!issue) return res.status(404).json({ error: "Issue not found." });
  if (issue.status !== "accepted") return res.status(409).json({ error: "Only accepted issues can be recommended." });
  const existingTask = db.prepare("SELECT 1 FROM business_tasks WHERE issue_id = ?").get(issueId);
  if (existingTask) return res.status(409).json({ error: "Issue already has a task." });
  const companies = db.prepare("SELECT id, name, work_categories, service_districts, verification_status FROM companies WHERE verification_status = 'verified'").all();
  const recommendations = companies.filter((company) => eligible(company, issue)).map((company) => {
    const work = taskRows(company.id).filter(active);
    const nearbyKm = nearest(issue, work);
    const score = Math.max(0, Math.round(100 - Math.min(work.length * (issue.priority === "critical" ? 9 : 6), 42) - (nearbyKm === null ? 0 : Math.min(nearbyKm * 0.8, 18))));
    return { company_id: company.id, company_name: company.name, score, active_tasks: work.length, nearby_km: nearbyKm === null ? null : Number(nearbyKm.toFixed(1)), reasons: [`Matches ${issue.category} specialization and ${issue.district} service area.`, `${work.length} active company task(s).`, nearbyKm === null ? "No active work nearby for distance comparison." : `Nearest active work is ${nearbyKm.toFixed(1)} km away.`, `Issue priority: ${issue.priority}.`] };
  }).sort((a, b) => b.score - a.score || a.company_id - b.company_id);
  res.json({ method: "rule_based", issue_id: issueId, recommendations, approval_required: true });
});
businessIntelligenceRouter.get("/companies/:companyId/issues/:issueId/worker-recommendations", requireAuth, (req, res) => {
  const companyId = parseId2(req.params.companyId), issueId = parseId2(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: "Invalid company or issue ID." });
  if (!manager(req, res, companyId)) return;
  const company = db.prepare("SELECT id, name, work_categories, service_districts, verification_status FROM companies WHERE id = ?").get(companyId);
  const issue = issueForRecommendation(issueId);
  if (!company || company.verification_status !== "verified" || !issue) return res.status(404).json({ error: "Company or issue not found." });
  const access = db.prepare("SELECT 1 FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL").get(companyId, issueId);
  if (!access || issue.status !== "accepted" || !eligible(company, issue) || db.prepare("SELECT 1 FROM business_tasks WHERE issue_id = ?").get(issueId)) {
    return res.status(403).json({ error: "Issue is not available for assignment to this company." });
  }
  const workers = db.prepare("SELECT cm.user_id, u.name FROM company_members cm JOIN users u ON u.id = cm.user_id WHERE cm.company_id = ? AND cm.role IN ('employee', 'manager') ORDER BY u.name").all(companyId);
  const work = taskRows(companyId).filter(active);
  const recommendations = workers.map((worker) => {
    const own = work.filter((task) => task.assigned_user_id === worker.user_id || task.accepted_by === worker.user_id || task.team_id !== null && Boolean(db.prepare("SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?").get(companyId, task.team_id, worker.user_id)));
    const nearbyKm = nearest(issue, own);
    const loadPenalty = Math.min(own.length * (issue.priority === "critical" ? 14 : 10), 56);
    const score = Math.max(0, Math.round(100 - loadPenalty - (nearbyKm === null ? 0 : Math.min(nearbyKm * 1.2, 24))));
    return { user_id: worker.user_id, name: worker.name, score, active_tasks: own.length, nearby_km: nearbyKm === null ? null : Number(nearbyKm.toFixed(1)), availability: "not_recorded", reasons: [`${own.length} active task(s) assigned directly or through a crew.`, nearbyKm === null ? "No active location for distance comparison." : `Nearest active task is ${nearbyKm.toFixed(1)} km away.`, `Priority ${issue.priority} increases workload weight.`, "Worker availability is not recorded."] };
  }).sort((a, b) => b.score - a.score || a.user_id - b.user_id);
  res.json({ method: "rule_based", issue_id: issueId, recommendations, approval_required: true });
});
businessIntelligenceRouter.post("/companies/:companyId/issues/:issueId/worker-recommendations/explain", requireAuth, async (req, res) => {
  const companyId = parseId2(req.params.companyId), issueId = parseId2(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: "Invalid company or issue ID." });
  if (!manager(req, res, companyId)) return;
  const access = db.prepare("SELECT 1 FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL").get(companyId, issueId);
  const issue = issueForRecommendation(issueId);
  if (!access || !issue || issue.status !== "accepted") return res.status(403).json({ error: "Issue is not available." });
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return res.status(503).json({ error: "Gemini is not configured. Rule-based recommendations remain available." });
  const workers = db.prepare("SELECT cm.user_id, u.name FROM company_members cm JOIN users u ON u.id = cm.user_id WHERE cm.company_id = ? AND cm.role IN ('employee', 'manager')").all(companyId);
  const currentWork = taskRows(companyId).filter(active);
  const signals = workers.map((worker) => {
    const own = currentWork.filter((task) => task.assigned_user_id === worker.user_id || task.accepted_by === worker.user_id || task.team_id !== null && Boolean(db.prepare("SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?").get(companyId, task.team_id, worker.user_id)));
    return { name: worker.name, active_tasks: own.length, nearest_active_work_km: nearest(issue, own), availability: "not_recorded" };
  });
  try {
    const ai = new GoogleGenAI({ apiKey: key });
    const response = await ai.models.generateContent({ model: "gemini-4-hydrogen", contents: `Recommend one of these eligible workers and explain in 2 short Russian sentences using only the supplied workload and distance signals. Do not invent availability or qualifications, and do not claim the decision is automatic. Issue: ${JSON.stringify({ category: issue.category, district: issue.district, priority: issue.priority })}. Workers: ${JSON.stringify(signals)}. The manager makes the final decision.` });
    res.json({ explanation: String(response.text || "").slice(0, 1200), source: "gemini", approval_required: true });
  } catch {
    res.status(502).json({ error: "Gemini explanation is temporarily unavailable." });
  }
});
businessIntelligenceRouter.get("/companies/:companyId/analytics", requireAuth, (req, res) => {
  const companyId = parseId2(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: "Invalid company ID." });
  if (!manager(req, res, companyId)) return;
  const company = db.prepare("SELECT id, name, work_categories, service_districts, verification_status FROM companies WHERE id = ?").get(companyId);
  if (!company) return res.status(404).json({ error: "Company not found." });
  const tasks = taskRows(companyId);
  const now = Date.now();
  const completed = tasks.filter((task) => task.status === "completed" && task.completed_at);
  const elapsed = completed.map((task) => (parseUtc(task.completed_at) - parseUtc(task.created_at)) / 36e5).filter((hours) => Number.isFinite(hours) && hours >= 0);
  const overdue = tasks.filter((task) => (task.completed_at ? parseUtc(task.completed_at) : now) > Date.parse(task.due_at));
  const categoryCounts = {}, districtCounts = {}, daily = {}, weekly = {};
  for (const task of tasks) {
    categoryCounts[task.category] = (categoryCounts[task.category] || 0) + 1;
    districtCounts[task.district] = (districtCounts[task.district] || 0) + 1;
  }
  let totalDelayHours = 0, lateCompleted = 0;
  for (const task of completed) {
    const date = new Date(parseUtc(task.completed_at));
    if (Number.isNaN(date.getTime())) continue;
    const day = date.toISOString().slice(0, 10);
    const startOfWeek = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - (date.getUTCDay() + 6) % 7)).toISOString().slice(0, 10);
    daily[day] = (daily[day] || 0) + 1;
    weekly[startOfWeek] = (weekly[startOfWeek] || 0) + 1;
    const delta = (date.getTime() - Date.parse(task.due_at)) / 36e5;
    totalDelayHours += delta;
    if (delta > 0) lateCompleted++;
  }
  const members = db.prepare("SELECT cm.user_id, u.name FROM company_members cm JOIN users u ON u.id=cm.user_id WHERE cm.company_id=? AND cm.role != 'owner' ORDER BY u.name").all(companyId);
  const workload = members.map((member) => ({ ...member, active: tasks.filter((task) => active(task) && (task.assigned_user_id === member.user_id || task.accepted_by === member.user_id || task.team_id !== null && Boolean(db.prepare("SELECT 1 FROM company_team_members WHERE company_id=? AND team_id=? AND user_id=?").get(companyId, task.team_id, member.user_id)))).length, completed: completed.filter((task) => task.assigned_user_id === member.user_id || task.accepted_by === member.user_id).length }));
  const issueRows = db.prepare("SELECT category, district, status FROM issues WHERE status IN ('accepted', 'in_progress')").all();
  const issueConcentration = {};
  for (const issue of issueRows) if (eligible(company, { ...issue, id: 0, title: "", priority: "", latitude: 0, longitude: 0 })) issueConcentration[issue.district] = (issueConcentration[issue.district] || 0) + 1;
  res.json({ total: tasks.length, completed: completed.length, average_completion_hours: elapsed.length ? Number((elapsed.reduce((a, b) => a + b, 0) / elapsed.length).toFixed(1)) : null, overdue_count: overdue.length, overdue_share: tasks.length ? Number((overdue.length / tasks.length).toFixed(3)) : null, category_counts: categoryCounts, district_counts: districtCounts, issue_concentration: issueConcentration, daily_completion: daily, weekly_completion: weekly, workload, planned_vs_actual: { completed_on_time: completed.length - lateCompleted, completed_late: lateCompleted, average_delay_hours: completed.length ? Number((totalDelayHours / completed.length).toFixed(1)) : null } });
});

// server/seed.ts
var PHOTOS = {
  // Roads (7)
  roadPothole: "/src/assets/images/issue_damaged_road_1795336765961.jpg",
  roadTrench: "/src/assets/images/road_sunken_asphalt_patch_1795339392062.jpg",
  roadRut: "/src/assets/images/road_rutting_bus_lane_1795339173955.jpg",
  roadBridge: "/src/assets/images/road_cracked_bridge_joint_1795339390994.jpg",
  roadFlood: "/src/assets/images/road_flooded_puddle_1795339174183.jpg",
  roadSpeedbump: "/src/assets/images/road_speedbump_cracked_1795339174125.jpg",
  roadGravel: "/src/assets/images/road_unpaved_gravel_1795339173870.jpg",
  // Lighting (6)
  lightFlicker: "/src/assets/images/issue_broken_streetlight_1795336765476.jpg",
  lightBoulevard: "/src/assets/images/light_park_lamps_off_1795339173948.jpg",
  lightAlley: "/src/assets/images/light_dark_alley_1795339173080.jpg",
  lightUnderpass: "/src/assets/images/light_underpass_dark_1795339174117.jpg",
  lightLeaning: "/src/assets/images/light_leaning_pole_1795339173230.jpg",
  lightArch: "/src/assets/images/light_dark_courtyard_arch_1795339393992.jpg",
  // Sidewalks (5)
  sidewalkRamp: "/src/assets/images/sidewalk_broken_ramp_1795339194411.jpg",
  sidewalkRoots: "/src/assets/images/sidewalk_tree_roots_1795339363024.jpg",
  sidewalkPavers: "/src/assets/images/issue_damaged_sidewalk_1795336765639.jpg",
  sidewalkTactile: "/src/assets/images/sidewalk_tactile_damaged_1795339364971.jpg",
  sidewalkMud: "/src/assets/images/sidewalk_muddy_path_1795339194793.jpg",
  // Cleanliness (6)
  cleanDumpster: "/src/assets/images/issue_overflowing_trash_1795336764977.jpg",
  cleanDebris: "/src/assets/images/clean_construction_debris_1795339194785.jpg",
  cleanLitter: "/src/assets/images/clean_park_litter_1795339195070.jpg",
  cleanYard: "/src/assets/images/clean_yard_waste_pile_1795339392347.jpg",
  cleanAryk: "/src/assets/images/clean_clogged_aryk_1795339194212.jpg",
  cleanBranches: "/src/assets/images/clean_fallen_branches_1795339362844.jpg",
  // Safety (5)
  safetyBarrier: "/src/assets/images/safety_damaged_barrier_1795339392043.jpg",
  safetySign: "/src/assets/images/safety_broken_sign_1795339363572.jpg",
  safetyManhole: "/src/assets/images/safety_open_manhole_1795339363042.jpg",
  safetyLight: "/src/assets/images/safety_traffic_light_off_1795339363932.jpg",
  safetyHazard: "/src/assets/images/issue_safety_hazard_1795336765997.jpg",
  // Public spaces (3)
  parkPlayground: "/src/assets/images/park_broken_playground_1795339362526.jpg",
  parkBench: "/src/assets/images/issue_park_bench_1795336765527.jpg",
  parkFountain: "/src/assets/images/park_dry_fountain_1795339363759.jpg"
};
var DEMO_ISSUES = [
  // === 1. АЛМАЛИНСКИЙ РАЙОН ===
  {
    title: "\u0413\u043B\u0443\u0431\u043E\u043A\u0430\u044F \u0432\u044B\u0431\u043E\u0438\u043D\u0430 \u043D\u0430 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0435 \u0410\u0431\u0430\u044F",
    description: "\u041D\u0430 \u043A\u0440\u0430\u0439\u043D\u0435\u0439 \u043F\u0440\u0430\u0432\u043E\u0439 \u043F\u043E\u043B\u043E\u0441\u0435 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0430 \u0410\u0431\u0430\u044F \u043E\u0431\u0440\u0430\u0437\u043E\u0432\u0430\u043B\u0430\u0441\u044C \u043A\u0440\u0443\u043F\u043D\u0430\u044F \u0432\u044B\u0431\u043E\u0438\u043D\u0430 \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 \u0434\u0438\u0430\u043C\u0435\u0442\u0440\u043E\u043C \u043E\u043A\u043E\u043B\u043E 1 \u043C\u0435\u0442\u0440\u0430. \u0412 \u0447\u0430\u0441 \u043F\u0438\u043A \u0432\u043E\u0434\u0438\u0442\u0435\u043B\u0438 \u0432\u044B\u043D\u0443\u0436\u0434\u0435\u043D\u044B \u0440\u0435\u0437\u043A\u043E \u043F\u0435\u0440\u0435\u0441\u0442\u0440\u0430\u0438\u0432\u0430\u0442\u044C\u0441\u044F.",
    category: "roads",
    status: "in_progress",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F, 85 (\u0440\u0430\u0439\u043E\u043D \u0443\u043B. \u041C\u0430\u043D\u0430\u0441\u0430)",
    latitude: 43.2401,
    longitude: 76.9068,
    image_url: PHOTOS.roadPothole,
    daysAgo: 6,
    confirmations: 19,
    historySteps: [
      { status: "detected", comment: "\u0414\u0435\u043C\u043E\u043D\u0441\u0442\u0440\u0430\u0446\u0438\u043E\u043D\u043D\u0430\u044F \u0444\u0438\u043A\u0441\u0430\u0446\u0438\u044F \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B \u043D\u0430 \u0443\u0447\u0430\u0441\u0442\u043A\u0435", offsetDays: 6 },
      { status: "under_review", comment: "\u0422\u0435\u0441\u0442\u043E\u0432\u0430\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0433\u0435\u043E\u043F\u043E\u0437\u0438\u0446\u0438\u0438 \u0438 \u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u0438", offsetDays: 5 },
      { status: "accepted", comment: "\u0422\u0435\u0441\u0442\u043E\u0432\u043E\u0435 \u043D\u0430\u0437\u043D\u0430\u0447\u0435\u043D\u0438\u0435 \u0432 \u0434\u043E\u0440\u043E\u0436\u043D\u044B\u0439 \u0443\u0447\u0430\u0441\u0442\u043E\u043A", offsetDays: 3 },
      { status: "in_progress", comment: "\u041F\u043E\u0434\u0433\u043E\u0442\u043E\u0432\u043A\u0430 \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u043E\u0431\u0435\u0442\u043E\u043D\u043D\u043E\u0439 \u0441\u043C\u0435\u0441\u0438 (\u0434\u0435\u043C\u043E-\u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 1 }
    ]
  },
  {
    title: "\u0414\u0435\u0444\u043E\u0440\u043C\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u043E\u0435 \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0435 \u043E\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u0435 \u0443 \u043F\u0435\u0440\u0435\u043A\u0440\u0435\u0441\u0442\u043A\u0430",
    description: "\u041C\u0435\u0442\u0430\u043B\u043B\u0438\u0447\u0435\u0441\u043A\u043E\u0435 \u043E\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u0435 \u043F\u043E\u0433\u043D\u0443\u0442\u043E \u0438 \u043D\u0430\u043A\u043B\u043E\u043D\u0435\u043D\u043E \u043A \u043F\u0440\u043E\u0435\u0437\u0436\u0435\u0439 \u0447\u0430\u0441\u0442\u0438, \u0440\u044F\u0434\u043E\u043C \u043F\u0440\u043E\u0441\u0435\u043B\u0430 \u043B\u0438\u0432\u043D\u0435\u0432\u0430\u044F \u0440\u0435\u0448\u0435\u0442\u043A\u0430.",
    category: "safety",
    status: "detected",
    priority: "critical",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F \u2014 \u0443\u043B. \u0411\u0430\u0439\u0442\u0443\u0440\u0441\u044B\u043D\u043E\u0432\u0430",
    latitude: 43.2403,
    longitude: 76.9278,
    image_url: PHOTOS.safetyBarrier,
    daysAgo: 1,
    confirmations: 16,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u043D\u0430\u0440\u0443\u0436\u0435\u043D\u043E \u043D\u0430 \u043F\u0435\u0440\u0435\u043A\u0440\u0435\u0441\u0442\u043A\u0435 (\u0434\u0435\u043C\u043E-\u0437\u0430\u043F\u0438\u0441\u044C)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u044B\u0435 \u043C\u0443\u0441\u043E\u0440\u043D\u044B\u0435 \u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440\u044B \u0432\u043E \u0434\u0432\u043E\u0440\u0435",
    description: "\u041A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440\u043D\u0430\u044F \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0430 \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u0430, \u043F\u0430\u043A\u0435\u0442\u044B \u0441 \u043E\u0442\u0445\u043E\u0434\u0430\u043C\u0438 \u0441\u043A\u043B\u0430\u0434\u0438\u0440\u0443\u044E\u0442\u0441\u044F \u0432\u043E\u043A\u0440\u0443\u0433 \u0431\u0430\u043A\u043E\u0432 \u0432\u0442\u043E\u0440\u043E\u0439 \u0434\u0435\u043D\u044C.",
    category: "cleanliness",
    status: "resolved",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0422\u043E\u043B\u0435 \u0431\u0438, 142",
    latitude: 43.2528,
    longitude: 76.9154,
    image_url: PHOTOS.cleanDumpster,
    daysAgo: 9,
    confirmations: 8,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0441\u043A\u043E\u043F\u043B\u0435\u043D\u0438\u0435 \u0422\u0411\u041E (\u0434\u0435\u043C\u043E)", offsetDays: 9 },
      { status: "under_review", comment: "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u043E \u043F\u043E \u0444\u043E\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "accepted", comment: "\u0412\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u0432 \u043C\u0430\u0440\u0448\u0440\u0443\u0442 \u0432\u044B\u0432\u043E\u0437\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 7 },
      { status: "in_progress", comment: "\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u0435\u043D \u0441\u043F\u0435\u0446\u0430\u0432\u0442\u043E\u0442\u0440\u0430\u043D\u0441\u043F\u043E\u0440\u0442 (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "resolved", comment: "\u041A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440\u044B \u043E\u0447\u0438\u0449\u0435\u043D\u044B, \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0430 \u0443\u0431\u0440\u0430\u043D\u0430 (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 5 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u044B\u0439 \u0441\u044A\u0435\u0437\u0434 \u0441 \u0442\u0440\u043E\u0442\u0443\u0430\u0440\u0430 \u0443 \u043F\u043E\u043B\u0438\u043A\u043B\u0438\u043D\u0438\u043A\u0438",
    description: "\u0411\u043E\u0440\u0434\u044E\u0440\u043D\u044B\u0439 \u043A\u0430\u043C\u0435\u043D\u044C \u0441\u043C\u0435\u0449\u0435\u043D, \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u043E\u0432\u044B\u0439 \u043F\u0430\u043D\u0434\u0443\u0441 \u0447\u0430\u0441\u0442\u0438\u0447\u043D\u043E \u0440\u0430\u0437\u0440\u0443\u0448\u0435\u043D.",
    category: "sidewalks",
    status: "resolved",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0422\u043E\u043B\u0435 \u0431\u0438, 74",
    latitude: 43.2533,
    longitude: 76.9348,
    image_url: PHOTOS.sidewalkRamp,
    daysAgo: 14,
    confirmations: 21,
    historySteps: [
      { status: "detected", comment: "\u0420\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044F \u0431\u0430\u0440\u044C\u0435\u0440\u0430 \u0434\u043B\u044F \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043E\u0432 (\u0434\u0435\u043C\u043E)", offsetDays: 14 },
      { status: "under_review", comment: "\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442\u043D\u044B\u0439 \u043E\u0441\u043C\u043E\u0442\u0440 (\u0434\u0435\u043C\u043E)", offsetDays: 13 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E \u0432 \u0440\u0430\u0431\u043E\u0442\u0443 (\u0434\u0435\u043C\u043E)", offsetDays: 11 },
      { status: "in_progress", comment: "\u0423\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0430 \u043D\u043E\u0432\u043E\u0433\u043E \u0431\u043E\u0440\u0434\u044E\u0440\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "resolved", comment: "\u041F\u0430\u043D\u0434\u0443\u0441 \u0438 \u043F\u043B\u0438\u0442\u043A\u0430 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u044B (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 6 }
    ]
  },
  {
    title: "\u041C\u0435\u0440\u0446\u0430\u044E\u0449\u0438\u0439 \u0441\u0432\u0435\u0442\u0438\u043B\u044C\u043D\u0438\u043A \u043D\u0430 \u0410\u0440\u0431\u0430\u0442\u0435",
    description: "\u0424\u043E\u043D\u0430\u0440\u043D\u044B\u0439 \u0441\u0442\u043E\u043B\u0431 \u0432\u043E\u0437\u043B\u0435 \u043F\u0435\u0440\u0435\u0441\u0435\u0447\u0435\u043D\u0438\u044F \u0441 \u0443\u043B\u0438\u0446\u0435\u0439 \u041F\u0430\u043D\u0444\u0438\u043B\u043E\u0432\u0430 \u043F\u043E\u0441\u0442\u043E\u044F\u043D\u043D\u043E \u043C\u0438\u0433\u0430\u0435\u0442 \u0438 \u0433\u0430\u0441\u043D\u0435\u0442 \u043D\u043E\u0447\u044C\u044E.",
    category: "lighting",
    status: "resolved",
    priority: "low",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0416\u0438\u0431\u0435\u043A \u0416\u043E\u043B\u044B, 98",
    latitude: 43.2618,
    longitude: 76.9412,
    image_url: PHOTOS.lightFlicker,
    daysAgo: 12,
    confirmations: 7,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u044F\u0432\u043A\u0430 \u043D\u0430 \u0434\u0438\u0430\u0433\u043D\u043E\u0441\u0442\u0438\u043A\u0443 \u0441\u0432\u0435\u0442\u0438\u043B\u044C\u043D\u0438\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 12 },
      { status: "under_review", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E \u043D\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0443 (\u0434\u0435\u043C\u043E)", offsetDays: 11 },
      { status: "accepted", comment: "\u041F\u0435\u0440\u0435\u0434\u0430\u043D\u043E \u0432 \u043E\u0431\u0441\u043B\u0443\u0436\u0438\u0432\u0430\u043D\u0438\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 9 },
      { status: "in_progress", comment: "\u0417\u0430\u043C\u0435\u043D\u0430 \u0431\u043B\u043E\u043A\u0430 \u043F\u0438\u0442\u0430\u043D\u0438\u044F LED (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "resolved", comment: "\u041E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u043E (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 7 }
    ]
  },
  {
    title: "\u0420\u0430\u0437\u0440\u0443\u0448\u0435\u043D\u043D\u044B\u0439 \u0430\u0441\u0444\u0430\u043B\u044C\u0442 \u043D\u0430 \u0432\u0435\u043B\u043E\u0434\u043E\u0440\u043E\u0436\u043A\u0435 \u043F\u043E \u0410\u0431\u0430\u044F",
    description: "\u041A\u043E\u0440\u043D\u0438 \u0434\u0435\u0440\u0435\u0432\u044C\u0435\u0432 \u043F\u0440\u0438\u043F\u043E\u0434\u043D\u044F\u043B\u0438 \u043F\u043E\u043A\u0440\u044B\u0442\u0438\u0435 \u0432\u0435\u043B\u043E\u0434\u043E\u0440\u043E\u0436\u043A\u0438 \u043D\u0430 \u0443\u0447\u0430\u0441\u0442\u043A\u0435 \u043F\u0440\u043E\u0442\u044F\u0436\u0435\u043D\u043D\u043E\u0441\u0442\u044C\u044E 15 \u043C\u0435\u0442\u0440\u043E\u0432.",
    category: "sidewalks",
    status: "in_progress",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F, 52 (\u0443 \u0443\u043B. \u0416\u0435\u043B\u0442\u043E\u043A\u0441\u0430\u043D)",
    latitude: 43.2406,
    longitude: 76.9395,
    image_url: PHOTOS.sidewalkRoots,
    daysAgo: 8,
    confirmations: 15,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0432\u0435\u043B\u043E\u0441\u0438\u043F\u0435\u0434\u0438\u0441\u0442\u0430\u043C\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0443\u0447\u0430\u0441\u0442\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 7 },
      { status: "accepted", comment: "\u0423\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u043E \u0432\u044B\u0440\u0430\u0432\u043D\u0438\u0432\u0430\u043D\u0438\u0435 \u043F\u043E\u043A\u0440\u044B\u0442\u0438\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "in_progress", comment: "\u0414\u0435\u043C\u043E\u043D\u0442\u0430\u0436 \u0434\u0435\u0444\u043E\u0440\u043C\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u043E\u0433\u043E \u0441\u043B\u043E\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u044B\u0439 \u0434\u043E\u0440\u043E\u0436\u043D\u044B\u0439 \u0437\u043D\u0430\u043A \u0443 \u0448\u043A\u043E\u043B\u044B",
    description: "\u0417\u043D\u0430\u043A \xAB\u041F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u044B\u0439 \u043F\u0435\u0440\u0435\u0445\u043E\u0434\xBB \u0440\u0430\u0437\u0432\u0435\u0440\u043D\u0443\u0442 \u043D\u0430 90 \u0433\u0440\u0430\u0434\u0443\u0441\u043E\u0432 \u0438 \u043F\u043B\u043E\u0445\u043E \u0447\u0438\u0442\u0430\u0435\u0442\u0441\u044F \u0441\u043E \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u043F\u043E\u0442\u043E\u043A\u0430 \u043C\u0430\u0448\u0438\u043D.",
    category: "safety",
    status: "accepted",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0422\u043E\u043B\u0435 \u0431\u0438, 189",
    latitude: 43.2519,
    longitude: 76.8988,
    image_url: PHOTOS.safetySign,
    daysAgo: 4,
    confirmations: 18,
    historySteps: [
      { status: "detected", comment: "\u0421\u0438\u0433\u043D\u0430\u043B \u043E \u043D\u0435\u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E\u043C \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "under_review", comment: "\u041E\u0446\u0435\u043D\u043A\u0430 \u043A\u0440\u0438\u0442\u0438\u0447\u043D\u043E\u0441\u0442\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E \u043A \u0432\u044B\u043F\u0440\u0430\u0432\u043B\u0435\u043D\u0438\u044E \u0441\u0442\u043E\u0439\u043A\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u042F\u043C\u0430 \u043D\u0430 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0435 \u0421\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D\u0430 \u0443 \u0443\u043B. \u041C\u0430\u043A\u0430\u0442\u0430\u0435\u0432\u0430",
    description: "\u0413\u043B\u0443\u0431\u043E\u043A\u0430\u044F \u0442\u0440\u0435\u0449\u0438\u043D\u0430 \u0438 \u043F\u0440\u043E\u0432\u0430\u043B \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 \u043D\u0430 \u043F\u0435\u0440\u0435\u043A\u0440\u0435\u0441\u0442\u043A\u0435 \u0432 \u043F\u0440\u0430\u0432\u043E\u043C \u0440\u044F\u0434\u0443.",
    category: "roads",
    status: "under_review",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0421\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D\u0430, 458",
    latitude: 43.2654,
    longitude: 76.9334,
    image_url: PHOTOS.roadTrench,
    daysAgo: 3,
    confirmations: 11,
    historySteps: [
      { status: "detected", comment: "\u0420\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044F \u0434\u0435\u0444\u0435\u043A\u0442\u0430 \u0434\u043E\u0440\u043E\u0433\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0444\u043E\u0442\u043E\u043C\u0430\u0442\u0435\u0440\u0438\u0430\u043B\u043E\u0432 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  // === 2. БОСТАНДЫКСКИЙ РАЙОН ===
  {
    title: "\u041D\u0435 \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u0443\u043B\u0438\u0447\u043D\u043E\u0435 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435 \u0443 \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0433\u043E \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0430",
    description: "\u0422\u0440\u0438 \u043E\u043F\u043E\u0440\u044B \u0443\u043B\u0438\u0447\u043D\u043E\u0433\u043E \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u044F \u0432\u0434\u043E\u043B\u044C \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0439 \u0437\u043E\u043D\u044B \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u044B \u0443\u0436\u0435 \u0447\u0435\u0442\u0432\u0435\u0440\u0442\u044B\u0439 \u0432\u0435\u0447\u0435\u0440 \u043F\u043E\u0434\u0440\u044F\u0434.",
    category: "lighting",
    status: "accepted",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0421\u0430\u0442\u043F\u0430\u0435\u0432\u0430, 30\u0410",
    latitude: 43.2356,
    longitude: 76.9125,
    image_url: PHOTOS.lightBoulevard,
    daysAgo: 4,
    confirmations: 14,
    historySteps: [
      { status: "detected", comment: "\u041F\u0435\u0440\u0432\u0438\u0447\u043D\u0430\u044F \u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E \u043A \u0434\u0438\u0430\u0433\u043D\u043E\u0441\u0442\u0438\u043A\u0435 \u043B\u0438\u043D\u0438\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0422\u0440\u0435\u0449\u0438\u043D\u044B \u0438 \u043F\u0440\u043E\u0441\u0430\u0434\u043A\u0430 \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 \u0432\u043E\u0437\u043B\u0435 \u0410\u0442\u0430\u043A\u0435\u043D\u0442\u0430",
    description: "\u041E\u0431\u0440\u0430\u0437\u043E\u0432\u0430\u043B\u0430\u0441\u044C \u043A\u043E\u043B\u0435\u0439\u043D\u043E\u0441\u0442\u044C \u0438 \u043F\u0440\u043E\u0441\u0435\u0434\u0430\u043D\u0438\u0435 \u043F\u043E\u043A\u0440\u044B\u0442\u0438\u044F \u0432 \u0437\u043E\u043D\u0435 \u0442\u043E\u0440\u043C\u043E\u0436\u0435\u043D\u0438\u044F \u043E\u0431\u0449\u0435\u0441\u0442\u0432\u0435\u043D\u043D\u043E\u0433\u043E \u0442\u0440\u0430\u043D\u0441\u043F\u043E\u0440\u0442\u0430.",
    category: "roads",
    status: "under_review",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0422\u0438\u043C\u0438\u0440\u044F\u0437\u0435\u0432\u0430, 42 (\u0410\u0442\u0430\u043A\u0435\u043D\u0442)",
    latitude: 43.2264,
    longitude: 76.9061,
    image_url: PHOTOS.roadRut,
    daysAgo: 3,
    confirmations: 13,
    historySteps: [
      { status: "detected", comment: "\u041E\u0442\u043C\u0435\u0447\u0435\u043D\u043E \u043D\u0430 \u043A\u0430\u0440\u0442\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041E\u0446\u0435\u043D\u043A\u0430 \u043C\u0430\u0441\u0448\u0442\u0430\u0431\u0430 \u0443\u0447\u0430\u0441\u0442\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u041E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435 \u043D\u0430 \u0430\u043B\u043B\u0435\u0435 \u0432\u0434\u043E\u043B\u044C \u0410\u0431\u0430\u044F",
    description: "\u041D\u0430 \u0443\u0447\u0430\u0441\u0442\u043A\u0435 \u043E\u0442 \u0443\u043B. \u0410\u0443\u044D\u0437\u043E\u0432\u0430 \u0434\u043E \u0443\u043B. \u0413\u0430\u0433\u0430\u0440\u0438\u043D\u0430 \u0432\u0435\u0447\u0435\u0440\u043E\u043C \u043D\u0435 \u0433\u043E\u0440\u0438\u0442 \u0440\u044F\u0434 \u0444\u043E\u043D\u0430\u0440\u0435\u0439 \u043D\u0430 \u0442\u0440\u043E\u0442\u0443\u0430\u0440\u0435.",
    category: "lighting",
    status: "in_progress",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F, 115",
    latitude: 43.2398,
    longitude: 76.8982,
    image_url: PHOTOS.lightAlley,
    daysAgo: 7,
    confirmations: 15,
    historySteps: [
      { status: "detected", comment: "\u0421\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u043E \u043D\u0435\u0438\u0441\u043F\u0440\u0430\u0432\u043D\u043E\u0441\u0442\u0438 \u0444\u043E\u043D\u0430\u0440\u0435\u0439 (\u0434\u0435\u043C\u043E)", offsetDays: 7 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u0435\u043D\u043E \u043D\u0430 \u0434\u0443\u0431\u043B\u0438\u043A\u0430\u0442\u044B (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "accepted", comment: "\u041D\u0430\u0437\u043D\u0430\u0447\u0435\u043D\u0430 \u0431\u0440\u0438\u0433\u0430\u0434\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "in_progress", comment: "\u0417\u0430\u043C\u0435\u043D\u0430 \u043A\u0430\u0431\u0435\u043B\u044C\u043D\u043E\u0433\u043E \u0443\u0447\u0430\u0441\u0442\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u0420\u0430\u0437\u0431\u0438\u0442\u043E\u0435 \u043F\u043E\u043A\u0440\u044B\u0442\u0438\u0435 \u0434\u0435\u0442\u0441\u043A\u043E\u0439 \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0438 \u0432 \u041E\u0440\u0431\u0438\u0442\u0435",
    description: "\u0420\u0435\u0437\u0438\u043D\u043E\u0432\u043E\u0435 \u043F\u043E\u043A\u0440\u044B\u0442\u0438\u0435 \u0432 \u0437\u043E\u043D\u0435 \u043A\u0430\u0447\u0435\u043B\u0435\u0439 \u043E\u0442\u0441\u043B\u043E\u0438\u043B\u043E\u0441\u044C \u0438 \u0437\u0430\u0434\u0438\u0440\u0430\u0435\u0442\u0441\u044F, \u0441\u043E\u0437\u0434\u0430\u0432\u0430\u044F \u0440\u0438\u0441\u043A \u043F\u0430\u0434\u0435\u043D\u0438\u044F \u0434\u0435\u0442\u0435\u0439.",
    category: "public_spaces",
    status: "under_review",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    address: "\u041C\u0438\u043A\u0440\u043E\u0440\u0430\u0439\u043E\u043D \u041E\u0440\u0431\u0438\u0442\u0430-3, 18",
    latitude: 43.2014,
    longitude: 76.8855,
    image_url: PHOTOS.parkPlayground,
    daysAgo: 3,
    confirmations: 12,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u0436\u0438\u0442\u0435\u043B\u0435\u0439 \u0434\u0432\u043E\u0440\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0420\u0430\u0437\u0440\u0443\u0448\u0435\u043D\u0438\u0435 \u0431\u0440\u0443\u0441\u0447\u0430\u0442\u043A\u0438 \u043D\u0430 \u0420\u043E\u0437\u044B\u0431\u0430\u043A\u0438\u0435\u0432\u0430",
    description: "\u0427\u0430\u0441\u0442\u044C \u0431\u0440\u0443\u0441\u0447\u0430\u0442\u043A\u0438 \u043F\u0440\u043E\u0441\u0435\u043B\u0430 \u0438 \u0448\u0430\u0442\u0430\u0435\u0442\u0441\u044F \u043F\u043E\u0441\u043B\u0435 \u043F\u043E\u0434\u043C\u044B\u0432\u0430 \u0432\u043E\u0434\u043E\u0439 \u0443 \u0432\u0445\u043E\u0434\u0430 \u0432 \u0441\u043A\u0432\u0435\u0440.",
    category: "sidewalks",
    status: "accepted",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0420\u043E\u0437\u044B\u0431\u0430\u043A\u0438\u0435\u0432\u0430, 247",
    latitude: 43.2082,
    longitude: 76.8924,
    image_url: PHOTOS.sidewalkPavers,
    daysAgo: 5,
    confirmations: 9,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0436\u0438\u0442\u0435\u043B\u0435\u043C (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "under_review", comment: "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u043E \u043F\u043E \u0444\u043E\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u041F\u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u043E \u0432 \u043E\u0447\u0435\u0440\u0435\u0434\u044C \u0440\u0435\u043C\u043E\u043D\u0442\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0421\u043B\u043E\u043C\u0430\u043D\u043D\u0430\u044F \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0430 \u043D\u0430 \u043D\u0430\u0431\u0435\u0440\u0435\u0436\u043D\u043E\u0439 \u0415\u0441\u0435\u043D\u0442\u0430\u0439",
    description: "\u041D\u0430 \u043D\u0430\u0431\u0435\u0440\u0435\u0436\u043D\u043E\u0439 \u0440\u0435\u043A\u0438 \u0415\u0441\u0435\u043D\u0442\u0430\u0439 \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u0430 \u043C\u0435\u0442\u0430\u043B\u043B\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0443\u0440\u043D\u0430 \u0438 \u0440\u0430\u0441\u0448\u0430\u0442\u0430\u043D\u044B \u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u044F \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0438.",
    category: "public_spaces",
    status: "resolved",
    priority: "low",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    address: "\u041D\u0430\u0431\u0435\u0440\u0435\u0436\u043D\u0430\u044F \u0440. \u0415\u0441\u0435\u043D\u0442\u0430\u0439, \u0443\u043B. \u0421\u0430\u0442\u043F\u0430\u0435\u0432\u0430",
    latitude: 43.2361,
    longitude: 76.9195,
    image_url: PHOTOS.parkBench,
    daysAgo: 15,
    confirmations: 10,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u043D\u0430 \u043F\u0440\u043E\u0433\u0443\u043B\u043E\u0447\u043D\u043E\u0439 \u0437\u043E\u043D\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 15 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 14 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E \u043A \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u044E (\u0434\u0435\u043C\u043E)", offsetDays: 12 },
      { status: "in_progress", comment: "\u0420\u0435\u043C\u043E\u043D\u0442 \u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0439 (\u0434\u0435\u043C\u043E)", offsetDays: 10 },
      { status: "resolved", comment: "\u041C\u0430\u043B\u044B\u0435 \u0444\u043E\u0440\u043C\u044B \u043E\u0442\u0440\u0435\u043C\u043E\u043D\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u044B (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 8 }
    ]
  },
  {
    title: "\u041F\u0440\u043E\u0440\u044B\u0432 \u043F\u043E\u043B\u0438\u0432\u043D\u043E\u0439 \u0442\u0440\u0443\u0431\u044B \u0443 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0430 \u0410\u043B\u044C-\u0424\u0430\u0440\u0430\u0431\u0438",
    description: "\u0420\u0430\u0437\u043C\u044B\u0442\u0430 \u043A\u0440\u043E\u043C\u043A\u0430 \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0433\u043E \u0442\u0440\u043E\u0442\u0443\u0430\u0440\u0430 \u0432\u0434\u043E\u043B\u044C \u0440\u0430\u0437\u0432\u044F\u0437\u043A\u0438 \u0441 \u0443\u043B\u0438\u0446\u0435\u0439 \u041D\u0430\u0432\u043E\u0438.",
    category: "sidewalks",
    status: "detected",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u043B\u044C-\u0424\u0430\u0440\u0430\u0431\u0438 \u2014 \u0443\u043B. \u041D\u0430\u0432\u043E\u0438",
    latitude: 43.2065,
    longitude: 76.8768,
    image_url: PHOTOS.sidewalkMud,
    daysAgo: 2,
    confirmations: 9,
    historySteps: [
      { status: "detected", comment: "\u041D\u043E\u0432\u043E\u0435 \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  // === 3. МЕДЕУСКИЙ РАЙОН ===
  {
    title: "\u0420\u0430\u0437\u0440\u0443\u0448\u0435\u043D\u0438\u0435 \u0442\u0440\u043E\u0442\u0443\u0430\u0440\u043D\u043E\u0439 \u043F\u043B\u0438\u0442\u043A\u0438 \u043D\u0430 \u041D\u0430\u0437\u0430\u0440\u0431\u0430\u0435\u0432\u0430",
    description: "\u041F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u0430\u044F \u0434\u043E\u0440\u043E\u0436\u043A\u0430 \u043F\u0440\u043E\u0441\u0435\u043B\u0430 \u043F\u043E\u0441\u043B\u0435 \u043E\u0441\u0430\u0434\u043A\u043E\u0432, \u043F\u043B\u0438\u0442\u043A\u0430 \u0440\u0430\u0441\u043A\u043E\u043B\u043E\u0442\u0430. \u0417\u0430\u0442\u0440\u0443\u0434\u043D\u0435\u043D \u043F\u0440\u043E\u0445\u043E\u0434 \u0441 \u043A\u043E\u043B\u044F\u0441\u043A\u0430\u043C\u0438.",
    category: "sidewalks",
    status: "under_review",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u041D\u0430\u0437\u0430\u0440\u0431\u0430\u0435\u0432\u0430, 130",
    latitude: 43.2498,
    longitude: 76.9465,
    image_url: PHOTOS.sidewalkTactile,
    daysAgo: 2,
    confirmations: 11,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0436\u0438\u0442\u0435\u043B\u0435\u043C (\u0434\u0435\u043C\u043E-\u0437\u0430\u043F\u0438\u0441\u044C)", offsetDays: 2 },
      { status: "under_review", comment: "\u041D\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0435 \u043C\u043E\u0434\u0435\u0440\u0430\u0442\u043E\u0440\u043E\u043C (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u0421\u043B\u043E\u043C\u0430\u043D\u0430 \u0434\u0435\u0440\u0435\u0432\u044F\u043D\u043D\u0430\u044F \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0430 \u0432 \u0441\u043A\u0432\u0435\u0440\u0435 \u043D\u0430 \u0414\u043E\u0441\u0442\u044B\u043A",
    description: "\u0412 \u0441\u043A\u0432\u0435\u0440\u0435 \u0443 \u0446\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u043E\u0439 \u0430\u043B\u043B\u0435\u0438 \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u044B \u0434\u0435\u0440\u0435\u0432\u044F\u043D\u043D\u044B\u0435 \u0440\u0435\u0439\u043A\u0438 \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0438.",
    category: "public_spaces",
    status: "accepted",
    priority: "low",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0414\u043E\u0441\u0442\u044B\u043A, 91",
    latitude: 43.2419,
    longitude: 76.9562,
    image_url: PHOTOS.parkBench,
    daysAgo: 5,
    confirmations: 6,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u044F\u0432\u043A\u0430 \u0441\u043E\u0437\u0434\u0430\u043D\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0433\u0435\u043E\u0434\u0430\u043D\u043D\u044B\u0445 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u041F\u0435\u0440\u0435\u0434\u0430\u043D\u043E \u0432 \u043F\u043B\u0430\u043D \u0431\u043B\u0430\u0433\u043E\u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u041F\u0440\u043E\u0441\u0435\u0432\u0448\u0430\u044F \u0440\u0435\u0448\u0435\u0442\u043A\u0430 \u043B\u0438\u0432\u043D\u0435\u0432\u043E\u0439 \u043A\u0430\u043D\u0430\u043B\u0438\u0437\u0430\u0446\u0438\u0438",
    description: "\u041C\u0435\u0442\u0430\u043B\u043B\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u0440\u0435\u0448\u0435\u0442\u043A\u0430 \u043B\u0438\u0432\u043D\u0435\u0432\u043E\u0433\u043E \u043F\u0440\u0438\u0435\u043C\u043D\u0438\u043A\u0430 \u043F\u0440\u043E\u0432\u0430\u043B\u0438\u043B\u0430\u0441\u044C \u043D\u0430 8 \u0441\u043C \u043D\u0438\u0436\u0435 \u0443\u0440\u043E\u0432\u043D\u044F \u0434\u043E\u0440\u043E\u0433\u0438.",
    category: "safety",
    status: "in_progress",
    priority: "critical",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u041D\u0430\u0437\u0430\u0440\u0431\u0430\u0435\u0432\u0430, 187",
    latitude: 43.2368,
    longitude: 76.9472,
    image_url: PHOTOS.safetyManhole,
    daysAgo: 4,
    confirmations: 24,
    historySteps: [
      { status: "detected", comment: "\u0410\u0432\u0430\u0440\u0438\u0439\u043D\u044B\u0439 \u0443\u0447\u0430\u0441\u0442\u043E\u043A (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "under_review", comment: "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u043E \u043F\u043E \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442\u0430\u043C (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u0421\u0440\u043E\u0447\u043D\u043E\u0435 \u043E\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u0435 \u0443\u0447\u0430\u0441\u0442\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "in_progress", comment: "\u0423\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u0435 \u0433\u043E\u0440\u043B\u043E\u0432\u0438\u043D\u044B \u043A\u043E\u043B\u043E\u0434\u0446\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041D\u0435\u0438\u0441\u043F\u0440\u0430\u0432\u043D\u044B\u0439 \u043F\u043E\u043B\u0438\u0432 \u0438 \u0441\u0443\u0445\u043E\u0439 \u0444\u043E\u043D\u0442\u0430\u043D \u0432 \u043C\u043A\u0440. \u0421\u0430\u043C\u0430\u043B-2",
    description: "\u0421\u0438\u0441\u0442\u0435\u043C\u0430 \u043A\u0430\u043F\u0435\u043B\u044C\u043D\u043E\u0433\u043E \u043E\u0440\u043E\u0448\u0435\u043D\u0438\u044F \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u0430 \u0432\u0434\u043E\u043B\u044C \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0439 \u0434\u043E\u0440\u043E\u0436\u043A\u0438 \u0438 \u0447\u0430\u0448\u0438 \u0444\u043E\u043D\u0442\u0430\u043D\u0430.",
    category: "public_spaces",
    status: "detected",
    priority: "low",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u0438\u043A\u0440\u043E\u0440\u0430\u0439\u043E\u043D \u0421\u0430\u043C\u0430\u043B-2, 58",
    latitude: 43.2292,
    longitude: 76.9541,
    image_url: PHOTOS.parkFountain,
    daysAgo: 1,
    confirmations: 4,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u043D\u0430 \u043A\u0430\u0440\u0442\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0435 \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 \u0432 \u0440\u0430\u0439\u043E\u043D\u0435 \u0412\u041E\u0410\u0414 \u2014 \u0422\u043E\u043B\u0435 \u0431\u0438",
    description: "\u0412\u044B\u0431\u043E\u0438\u043D\u044B \u043D\u0430 \u0441\u044A\u0435\u0437\u0434\u0435 \u043A \u0440\u0430\u0437\u0432\u044F\u0437\u043A\u0435 \u0412\u043E\u0441\u0442\u043E\u0447\u043D\u043E\u0439 \u043E\u0431\u044A\u0435\u0437\u0434\u043D\u043E\u0439 \u0430\u0432\u0442\u043E\u0434\u043E\u0440\u043E\u0433\u0438.",
    category: "roads",
    status: "accepted",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439",
    address: "\u0412\u041E\u0410\u0414 \u2014 \u0443\u043B. \u0422\u043E\u043B\u0435 \u0431\u0438",
    latitude: 43.2554,
    longitude: 76.9765,
    image_url: PHOTOS.roadBridge,
    daysAgo: 5,
    confirmations: 13,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u044F\u0432\u043A\u0430 \u0432\u043E\u0434\u0438\u0442\u0435\u043B\u0435\u0439 (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u0412\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u0432 \u0440\u0435\u043C\u043E\u043D\u0442\u043D\u044B\u0439 \u043F\u043B\u0430\u043D (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0422\u0435\u043C\u043D\u044B\u0439 \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u044B\u0439 \u043F\u0435\u0440\u0435\u0445\u043E\u0434 \u0432 \u043C\u043A\u0440. \u0414\u0443\u043C\u0430\u043D",
    description: "\u0412\u0435\u0447\u0435\u0440\u043D\u0435\u0435 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435 \u0432\u0434\u043E\u043B\u044C \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0433\u043E \u0442\u043E\u043D\u043D\u0435\u043B\u044F \u0438 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 \u043E\u0442\u043A\u043B\u044E\u0447\u0435\u043D\u043E.",
    category: "lighting",
    status: "under_review",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0414\u0443\u043C\u0430\u043D, \u0443\u043B. \u0425\u0430\u043D-\u0422\u0435\u043D\u0433\u0440\u0438, 12",
    latitude: 43.2588,
    longitude: 76.9964,
    image_url: PHOTOS.lightUnderpass,
    daysAgo: 3,
    confirmations: 8,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u0436\u0438\u0442\u0435\u043B\u0435\u0439 \u043C\u043A\u0440. \u0414\u0443\u043C\u0430\u043D (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0443\u0447\u0430\u0441\u0442\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  // === 4. АУЭЗОВСКИЙ РАЙОН ===
  {
    title: "\u0417\u0430\u0433\u0440\u044F\u0437\u043D\u0435\u043D\u0438\u0435 \u043F\u0440\u0438\u0431\u043E\u0440\u0434\u044E\u0440\u043D\u043E\u0439 \u043F\u043E\u043B\u043E\u0441\u044B \u0432 \u0422\u0430\u0441\u0442\u0430\u043A\u0435",
    description: "\u041E\u0441\u0442\u0430\u0442\u043A\u0438 \u0441\u0442\u0440\u043E\u0438\u0442\u0435\u043B\u044C\u043D\u043E\u0433\u043E \u043C\u0443\u0441\u043E\u0440\u0430 \u0438 \u0433\u0440\u0443\u043D\u0442\u0430 \u0432\u0434\u043E\u043B\u044C \u043F\u0440\u043E\u0435\u0437\u0436\u0435\u0439 \u0447\u0430\u0441\u0442\u0438 \u043F\u0440\u0435\u043F\u044F\u0442\u0441\u0442\u0432\u0443\u044E\u0442 \u0441\u0442\u043E\u043A\u0443 \u0432\u043E\u0434\u044B.",
    category: "cleanliness",
    status: "detected",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F, 155 (\u043C\u043A\u0440. \u0422\u0430\u0441\u0442\u0430\u043A)",
    latitude: 43.2392,
    longitude: 76.8735,
    image_url: PHOTOS.cleanDebris,
    daysAgo: 2,
    confirmations: 5,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u043F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u0435\u043C (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u0430\u044F \u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440\u043D\u0430\u044F \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0430 \u043D\u0430 \u0416\u0430\u043D\u0434\u043E\u0441\u043E\u0432\u0430",
    description: "\u0421\u0435\u0442\u0447\u0430\u0442\u044B\u0439 \u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440 \u0438 \u0443\u0440\u043D\u044B \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u044B, \u043C\u0443\u0441\u043E\u0440 \u0440\u0430\u0437\u043D\u043E\u0441\u0438\u0442 \u0432\u0435\u0442\u0440\u043E\u043C.",
    category: "cleanliness",
    status: "under_review",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0416\u0430\u043D\u0434\u043E\u0441\u043E\u0432\u0430, 58",
    latitude: 43.2221,
    longitude: 76.8835,
    image_url: PHOTOS.cleanLitter,
    daysAgo: 3,
    confirmations: 10,
    historySteps: [
      { status: "detected", comment: "\u041E\u0442\u043C\u0435\u0447\u0435\u043D\u043E \u043D\u0430 \u043A\u0430\u0440\u0442\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0430\u0434\u0440\u0435\u0441\u0430 \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u042F\u043C\u0430 \u043D\u0430 \u043F\u0435\u0440\u0435\u0441\u0435\u0447\u0435\u043D\u0438\u0438 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0430 \u0410\u0431\u0430\u044F \u0438 \u0443\u043B. \u0421\u0430\u0438\u043D\u0430",
    description: "\u0420\u0430\u0437\u0440\u0443\u0448\u0435\u043D\u0438\u0435 \u0432\u0435\u0440\u0445\u043D\u0435\u0433\u043E \u0441\u043B\u043E\u044F \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 \u043D\u0430 \u0441\u044A\u0435\u0437\u0434\u0435 \u0441 \u0440\u0430\u0437\u0432\u044F\u0437\u043A\u0438 \u0432 \u0441\u0442\u043E\u0440\u043E\u043D\u0443 \u043C\u043A\u0440. \u0410\u043A\u0441\u0430\u0439.",
    category: "roads",
    status: "in_progress",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F \u2014 \u0443\u043B. \u0421\u0430\u0438\u043D\u0430",
    latitude: 43.2345,
    longitude: 76.8492,
    image_url: PHOTOS.roadSpeedbump,
    daysAgo: 6,
    confirmations: 22,
    historySteps: [
      { status: "detected", comment: "\u0424\u0438\u043A\u0441\u0430\u0446\u0438\u044F \u043D\u0430 \u0440\u0430\u0437\u0432\u044F\u0437\u043A\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0444\u043E\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E \u043A \u0440\u0435\u043C\u043E\u043D\u0442\u0443 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "in_progress", comment: "\u0412\u044B\u0440\u0435\u0437\u043A\u0430 \u043A\u0430\u0440\u0442\u044B \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041D\u0435 \u0433\u043E\u0440\u044F\u0442 \u0444\u043E\u043D\u0430\u0440\u0438 \u0432 \u043F\u0430\u0440\u043A\u0435 Family",
    description: "\u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u0430\u044F \u0430\u043B\u043B\u0435\u044F \u043F\u0430\u0440\u043A\u0430 \u0441\u043E \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u0443\u043B\u0438\u0446\u044B \u0423\u043B\u0443\u0433\u0431\u0435\u043A\u0430 \u043E\u0441\u0442\u0430\u0435\u0442\u0441\u044F \u0431\u0435\u0437 \u0432\u0435\u0447\u0435\u0440\u043D\u0435\u0433\u043E \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u044F.",
    category: "lighting",
    status: "accepted",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0423\u043B\u0443\u0433\u0431\u0435\u043A\u0430 \u2014 \u043F\u0440. \u0410\u043B\u0442\u044B\u043D\u0441\u0430\u0440\u0438\u043D\u0430 (Family Park)",
    latitude: 43.2286,
    longitude: 76.8612,
    image_url: PHOTOS.lightArch,
    daysAgo: 4,
    confirmations: 14,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043F\u043E\u0441\u0435\u0442\u0438\u0442\u0435\u043B\u0435\u0439 \u043F\u0430\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043B\u0438\u043D\u0438\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "accepted", comment: "\u041D\u0430\u0437\u043D\u0430\u0447\u0435\u043D\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0448\u043A\u0430\u0444\u0430 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u0420\u0430\u0437\u0431\u0438\u0442\u044B\u0439 \u0442\u0440\u043E\u0442\u0443\u0430\u0440 \u0432 \u043C\u043A\u0440. \u041C\u0430\u043C\u044B\u0440-4",
    description: "\u041F\u043B\u0438\u0442\u044B \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0439 \u0434\u043E\u0440\u043E\u0436\u043A\u0438 \u0443 \u0448\u043A\u043E\u043B\u044B \u0441\u043C\u0435\u0441\u0442\u0438\u043B\u0438\u0441\u044C \u0438 \u043E\u0431\u0440\u0430\u0437\u0443\u044E\u0442 \u0441\u0442\u0443\u043F\u0435\u043D\u044C\u043A\u0438.",
    category: "sidewalks",
    status: "detected",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u041C\u0430\u043C\u044B\u0440-4, \u0443\u043B. \u0428\u0430\u043B\u044F\u043F\u0438\u043D\u0430, 28",
    latitude: 43.2189,
    longitude: 76.8358,
    image_url: PHOTOS.sidewalkRoots,
    daysAgo: 2,
    confirmations: 9,
    historySteps: [
      { status: "detected", comment: "\u0420\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044F \u0443\u0447\u0430\u0441\u0442\u043A\u0430 \u0443 \u0448\u043A\u043E\u043B\u044B (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0421\u043B\u043E\u043C\u0430\u043D\u043D\u044B\u0435 \u043B\u0430\u0432\u043E\u0447\u043A\u0438 \u0432 \u043C\u043A\u0440. \u0410\u043A\u0441\u0430\u0439-2",
    description: "\u0412\u043E \u0434\u0432\u043E\u0440\u0435 \u043C\u043D\u043E\u0433\u043E\u043A\u0432\u0430\u0440\u0442\u0438\u0440\u043D\u044B\u0445 \u0434\u043E\u043C\u043E\u0432 \u0441\u043B\u043E\u043C\u0430\u043D\u044B \u043A\u0430\u0447\u0435\u043B\u0438 \u0438 \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043E \u043F\u043E\u043A\u0440\u044B\u0442\u0438\u0435 \u0434\u0435\u0442\u0441\u043A\u043E\u0439 \u0437\u043E\u043D\u044B.",
    category: "public_spaces",
    status: "resolved",
    priority: "low",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0410\u043A\u0441\u0430\u0439-2, \u0434\u043E\u043C 19",
    latitude: 43.2298,
    longitude: 76.8384,
    image_url: PHOTOS.parkPlayground,
    daysAgo: 11,
    confirmations: 7,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u0436\u0438\u0442\u0435\u043B\u0435\u0439 (\u0434\u0435\u043C\u043E)", offsetDays: 11 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 10 },
      { status: "accepted", comment: "\u0412\u0437\u044F\u0442\u043E \u0432 \u0440\u0430\u0431\u043E\u0442\u0443 (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "in_progress", comment: "\u0417\u0430\u043C\u0435\u043D\u0430 \u0431\u0440\u0443\u0441\u043A\u043E\u0432 (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "resolved", comment: "\u041F\u043B\u043E\u0449\u0430\u0434\u043A\u0430 \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u043B\u0435\u043D\u0430 (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 4 }
    ]
  },
  // === 5. ЖЕТЫСУСКИЙ РАЙОН ===
  {
    title: "\u0412\u044B\u0431\u043E\u0438\u043D\u0430 \u043D\u0430 \u0441\u044A\u0435\u0437\u0434\u0435 \u0441 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0430 \u0420\u0430\u0439\u044B\u043C\u0431\u0435\u043A\u0430",
    description: "\u0413\u043B\u0443\u0431\u043E\u043A\u0430\u044F \u044F\u043C\u0430 \u0432 \u0440\u0430\u0439\u043E\u043D\u0435 \u0437\u0430\u0435\u0437\u0434\u0430 \u043D\u0430 \u0431\u043E\u043A\u043E\u0432\u0443\u044E \u043F\u043E\u043B\u043E\u0441\u0443 \u0434\u0432\u0438\u0436\u0435\u043D\u0438\u044F, \u0441\u043A\u0440\u044B\u0432\u0430\u0435\u0442\u0441\u044F \u043F\u043E\u0434 \u043B\u0443\u0436\u0435\u0439.",
    category: "roads",
    status: "detected",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0420\u0430\u0439\u044B\u043C\u0431\u0435\u043A\u0430, 212",
    latitude: 43.2712,
    longitude: 76.9122,
    image_url: PHOTOS.roadFlood,
    daysAgo: 2,
    confirmations: 14,
    historySteps: [
      { status: "detected", comment: "\u041F\u0435\u0440\u0432\u0438\u0447\u043D\u043E\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u044B\u0439 \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u044B\u0439 \u043F\u0435\u0440\u0435\u0445\u043E\u0434 \u043D\u0430 \u0420\u044B\u0441\u043A\u0443\u043B\u043E\u0432\u0430",
    description: "\u041F\u043E\u0433\u043D\u0443\u0442\u043E \u043E\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u0435 \u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E\u0441\u0442\u0438 \u0438 \u0441\u0442\u0435\u0440\u0442\u0430 \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0430 \u043D\u0430 \u043F\u043E\u0434\u0445\u043E\u0434\u0435 \u043A \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0443.",
    category: "safety",
    status: "under_review",
    priority: "critical",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0420\u044B\u0441\u043A\u0443\u043B\u043E\u0432\u0430, 72",
    latitude: 43.2835,
    longitude: 76.9218,
    image_url: PHOTOS.safetyHazard,
    daysAgo: 3,
    confirmations: 17,
    historySteps: [
      { status: "detected", comment: "\u0421\u0438\u0433\u043D\u0430\u043B \u043E \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u0438\u0438 \u043E\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442\u043D\u0430\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0417\u0430\u0441\u043E\u0440\u0435\u043D\u043D\u044B\u0439 \u0430\u0440\u044B\u043A \u0438 \u0441\u043A\u043E\u043F\u043B\u0435\u043D\u0438\u0435 \u043C\u0443\u0441\u043E\u0440\u0430 \u0432 \u0410\u0439\u043D\u0430\u0431\u0443\u043B\u0430\u043A\u0435",
    description: "\u0410\u0440\u044B\u0447\u043D\u044B\u0439 \u043B\u043E\u0442\u043E\u043A \u0437\u0430\u0431\u0438\u0442 \u043F\u043B\u0430\u0441\u0442\u0438\u043A\u043E\u043C \u0438 \u0441\u0443\u0445\u0438\u043C\u0438 \u043B\u0438\u0441\u0442\u044C\u044F\u043C\u0438 \u0432\u043E\u0437\u043B\u0435 \u0436\u0438\u043B\u043E\u0433\u043E \u0434\u043E\u043C\u0430 45.",
    category: "cleanliness",
    status: "in_progress",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0410\u0439\u043D\u0430\u0431\u0443\u043B\u0430\u043A-2, 45",
    latitude: 43.3012,
    longitude: 76.9165,
    image_url: PHOTOS.cleanAryk,
    daysAgo: 5,
    confirmations: 11,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0436\u0438\u0442\u0435\u043B\u044F\u043C\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0444\u043E\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u0412\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u0432 \u0433\u0440\u0430\u0444\u0438\u043A \u043E\u0447\u0438\u0441\u0442\u043A\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 2 },
      { status: "in_progress", comment: "\u041F\u0440\u043E\u0447\u0438\u0441\u0442\u043A\u0430 \u0430\u0440\u044B\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041D\u0430\u043A\u043B\u043E\u043D\u0435\u043D\u043D\u0430\u044F \u043E\u043F\u043E\u0440\u0430 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u044F \u043D\u0430 \u0443\u043B. \u0416\u0430\u043D\u0441\u0443\u0433\u0443\u0440\u043E\u0432\u0430",
    description: "\u041C\u0435\u0442\u0430\u043B\u043B\u0438\u0447\u0435\u0441\u043A\u0430\u044F \u043E\u043F\u043E\u0440\u0430 \u0443\u043B\u0438\u0447\u043D\u043E\u0433\u043E \u0444\u043E\u043D\u0430\u0440\u044F \u043D\u0430\u043A\u043B\u043E\u043D\u0438\u043B\u0430\u0441\u044C \u0443 \u043A\u0440\u043E\u043C\u043A\u0438 \u0442\u0440\u043E\u0442\u0443\u0430\u0440\u0430.",
    category: "lighting",
    status: "accepted",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0416\u0430\u043D\u0441\u0443\u0433\u0443\u0440\u043E\u0432\u0430, 176",
    latitude: 43.2914,
    longitude: 76.9352,
    image_url: PHOTOS.lightLeaning,
    daysAgo: 4,
    confirmations: 12,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u044F\u0432\u043A\u0430 \u043E\u0431 \u0430\u0432\u0430\u0440\u0438\u0439\u043D\u043E\u0439 \u043E\u043F\u043E\u0440\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "accepted", comment: "\u041D\u0430\u043F\u0440\u0430\u0432\u043B\u0435\u043D \u044D\u043B\u0435\u043A\u0442\u0440\u043E\u043C\u043E\u043D\u0442\u0435\u0440 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u0420\u0430\u0437\u0440\u0443\u0448\u0435\u043D\u043D\u044B\u0439 \u0442\u0440\u043E\u0442\u0443\u0430\u0440 \u0443 \u043C\u043A\u0440. \u041A\u0443\u043B\u0430\u0433\u0435\u0440",
    description: "\u041F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u0430\u044F \u0434\u043E\u0440\u043E\u0436\u043A\u0430 \u0432\u0434\u043E\u043B\u044C \u043A\u0430\u043D\u0430\u043B\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u0437\u0430\u043C\u0435\u043D\u044B \u043F\u043B\u0438\u0442 \u0438 \u0431\u043E\u0440\u0434\u044E\u0440\u0430.",
    category: "sidewalks",
    status: "resolved",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u041A\u0443\u043B\u0430\u0433\u0435\u0440, \u0443\u043B. \u0421\u0435\u0440\u0438\u043A\u043E\u0432\u0430, 24",
    latitude: 43.2965,
    longitude: 76.9012,
    image_url: PHOTOS.sidewalkRamp,
    daysAgo: 13,
    confirmations: 9,
    historySteps: [
      { status: "detected", comment: "\u041F\u0435\u0440\u0432\u0438\u0447\u043D\u0430\u044F \u0444\u0438\u043A\u0441\u0430\u0446\u0438\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 13 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 12 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 10 },
      { status: "in_progress", comment: "\u0423\u043A\u043B\u0430\u0434\u043A\u0430 \u043D\u043E\u0432\u043E\u0433\u043E \u043F\u043E\u043A\u0440\u044B\u0442\u0438\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "resolved", comment: "\u0422\u0440\u043E\u0442\u0443\u0430\u0440 \u0432\u044B\u0440\u043E\u0432\u043D\u0435\u043D (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 6 }
    ]
  },
  // === 6. АЛАТАУСКИЙ РАЙОН ===
  {
    title: "\u041F\u0440\u043E\u0441\u0435\u0434\u0430\u043D\u0438\u0435 \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 \u0443 \u043A\u043E\u043C\u043F\u043B\u0435\u043A\u0441\u0430 \u0410\u043B\u043C\u0430\u0442\u044B \u0410\u0440\u0435\u043D\u0430",
    description: "\u041D\u0430 \u043F\u043E\u0434\u044A\u0435\u0437\u0434\u043D\u043E\u0439 \u0434\u043E\u0440\u043E\u0433\u0435 \u0441\u043E \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u0443\u043B. \u041C\u043E\u043C\u044B\u0448\u0443\u043B\u044B \u043E\u0431\u0440\u0430\u0437\u043E\u0432\u0430\u043B\u0430\u0441\u044C \u0433\u043B\u0443\u0431\u043E\u043A\u0430\u044F \u0432\u043E\u043B\u043D\u0430 \u0438 \u0442\u0440\u0435\u0449\u0438\u043D\u044B \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430.",
    category: "roads",
    status: "under_review",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u041D\u0443\u0440\u043A\u0435\u043D\u0442, 7 (\u0410\u043B\u043C\u0430\u0442\u044B \u0410\u0440\u0435\u043D\u0430)",
    latitude: 43.2662,
    longitude: 76.8142,
    image_url: PHOTOS.roadTrench,
    daysAgo: 3,
    confirmations: 18,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0432\u043E\u0437\u043B\u0435 \u0410\u043B\u043C\u0430\u0442\u044B \u0410\u0440\u0435\u043D\u044B (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041E\u0446\u0435\u043D\u043A\u0430 \u0434\u043E\u0440\u043E\u0436\u043D\u043E\u0433\u043E \u043F\u043E\u043B\u043E\u0442\u043D\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435 \u0432\u0434\u043E\u043B\u044C \u0443\u043B. \u041C\u043E\u043C\u044B\u0448\u0443\u043B\u044B (\u0441\u0435\u0432\u0435\u0440)",
    description: "\u0412\u0435\u0447\u0435\u0440\u043E\u043C \u043D\u0435 \u0433\u043E\u0440\u044F\u0442 \u0444\u043E\u043D\u0430\u0440\u0438 \u043D\u0430 \u0443\u0447\u0430\u0441\u0442\u043A\u0435 \u043E\u0442 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0430 \u0420\u044B\u0441\u043A\u0443\u043B\u043E\u0432\u0430 \u0434\u043E \u043C\u043A\u0440. \u0421\u0430\u044F\u043B\u044B.",
    category: "lighting",
    status: "detected",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u041C\u043E\u043C\u044B\u0448\u0443\u043B\u044B, \u043C\u043A\u0440. \u0421\u0430\u044F\u043B\u044B",
    latitude: 43.2748,
    longitude: 76.8295,
    image_url: PHOTOS.lightBoulevard,
    daysAgo: 2,
    confirmations: 15,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u0436\u0438\u0442\u0435\u043B\u0435\u0439 \u043C\u043A\u0440. \u0421\u0430\u044F\u043B\u044B (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0420\u0430\u0437\u0431\u0438\u0442\u044B\u0439 \u0442\u0440\u043E\u0442\u0443\u0430\u0440 \u0432 \u043C\u043A\u0440. \u0410\u043A\u0431\u0443\u043B\u0430\u043A",
    description: "\u041F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u044B\u0439 \u0443\u0447\u0430\u0441\u0442\u043E\u043A \u0432\u043E\u0437\u043B\u0435 \u043F\u043E\u043B\u0438\u043A\u043B\u0438\u043D\u0438\u043A\u0438 \u0440\u0430\u0437\u043C\u044B\u0442 \u043F\u043E\u0441\u043B\u0435 \u0434\u043E\u0436\u0434\u0435\u0439, \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0443\u0435\u0442 \u0431\u043E\u0440\u0434\u044E\u0440.",
    category: "sidewalks",
    status: "accepted",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0410\u043A\u0431\u0443\u043B\u0430\u043A, \u0443\u043B. \u0428\u0443\u043B\u0430\u043D\u043E\u0432\u0430, 14",
    latitude: 43.2598,
    longitude: 76.8421,
    image_url: PHOTOS.sidewalkMud,
    daysAgo: 5,
    confirmations: 11,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0436\u0438\u0442\u0435\u043B\u0435\u043C (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u0412\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u0432 \u043F\u043B\u0430\u043D \u0440\u0435\u043C\u043E\u043D\u0442\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0421\u043A\u043E\u043F\u043B\u0435\u043D\u0438\u0435 \u0431\u044B\u0442\u043E\u0432\u044B\u0445 \u043E\u0442\u0445\u043E\u0434\u043E\u0432 \u0432 \u043C\u043A\u0440. \u0428\u0430\u043D\u044B\u0440\u0430\u043A-2",
    description: "\u041F\u0430\u043A\u0435\u0442\u044B \u0438 \u0434\u0435\u0440\u0435\u0432\u044F\u043D\u043D\u044B\u0435 \u044F\u0449\u0438\u043A\u0438 \u0441\u043A\u043B\u0430\u0434\u0438\u0440\u0443\u044E\u0442\u0441\u044F \u0432\u043E\u0437\u043B\u0435 \u0434\u0432\u043E\u0440\u043E\u0432\u043E\u0439 \u0441\u0442\u0435\u043D\u044B \u043D\u0430 \u043A\u0440\u0430\u044E \u0443\u043B\u0438\u0446\u044B.",
    category: "cleanliness",
    status: "in_progress",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0428\u0430\u043D\u044B\u0440\u0430\u043A-2, \u0443\u043B. \u0416\u0430\u043D\u043A\u043E\u0436\u0430 \u0431\u0430\u0442\u044B\u0440\u0430",
    latitude: 43.2962,
    longitude: 76.8485,
    image_url: PHOTOS.cleanYard,
    daysAgo: 4,
    confirmations: 9,
    historySteps: [
      { status: "detected", comment: "\u0421\u0438\u0433\u043D\u0430\u043B \u043E \u0441\u043A\u043E\u043F\u043B\u0435\u043D\u0438\u0438 \u0422\u0411\u041E (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "accepted", comment: "\u041F\u0435\u0440\u0435\u0434\u0430\u043D\u043E \u043D\u0430 \u0432\u044B\u0432\u043E\u0437 (\u0434\u0435\u043C\u043E)", offsetDays: 2 },
      { status: "in_progress", comment: "\u0412\u044B\u0432\u043E\u0437 \u0441\u043F\u0435\u0446\u0442\u0435\u0445\u043D\u0438\u043A\u043E\u0439 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u043E\u0435 \u043E\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u0435 \u0443 \u0448\u043A\u043E\u043B\u044B \u0432 \u043C\u043A\u0440. \u0414\u0430\u0440\u0445\u0430\u043D",
    description: "\u0421\u0435\u043A\u0446\u0438\u044F \u043C\u0435\u0442\u0430\u043B\u043B\u0438\u0447\u0435\u0441\u043A\u043E\u0433\u043E \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0433\u043E \u0431\u0430\u0440\u044C\u0435\u0440\u0430 \u043F\u043E\u0433\u043D\u0443\u0442\u0430 \u0443 \u043D\u0435\u0440\u0435\u0433\u0443\u043B\u0438\u0440\u0443\u0435\u043C\u043E\u0433\u043E \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0430.",
    category: "safety",
    status: "detected",
    priority: "critical",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0414\u0430\u0440\u0445\u0430\u043D, \u0443\u043B. \u0421\u0430\u0431\u0434\u0435\u043D\u043E\u0432\u0430, 22",
    latitude: 43.2856,
    longitude: 76.8194,
    image_url: PHOTOS.safetyBarrier,
    daysAgo: 1,
    confirmations: 13,
    historySteps: [
      { status: "detected", comment: "\u0421\u0440\u043E\u0447\u043D\u043E\u0435 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u0443 \u0448\u043A\u043E\u043B\u044B (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u044B\u0435 \u044D\u043B\u0435\u043C\u0435\u043D\u0442\u044B \u0441\u043A\u0432\u0435\u0440\u0430 \u0432 \u043C\u043A\u0440. \u0417\u0435\u0440\u0434\u0435\u043B\u0438",
    description: "\u0422\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u0438\u0435 \u0444\u043E\u043D\u0442\u0430\u043D\u0430 \u0438 \u043F\u043E\u043A\u0440\u0430\u0441\u043A\u0430 \u043C\u0430\u043B\u044B\u0445 \u0430\u0440\u0445\u0438\u0442\u0435\u043A\u0442\u0443\u0440\u043D\u044B\u0445 \u0444\u043E\u0440\u043C.",
    category: "public_spaces",
    status: "resolved",
    priority: "low",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0417\u0435\u0440\u0434\u0435\u043B\u0438, 1/12",
    latitude: 43.2812,
    longitude: 76.8375,
    image_url: PHOTOS.parkFountain,
    daysAgo: 10,
    confirmations: 6,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u044F\u0432\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 10 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 9 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "in_progress", comment: "\u0420\u0435\u043C\u043E\u043D\u0442 (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "resolved", comment: "\u0421\u043A\u0432\u0435\u0440 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 4 }
    ]
  },
  // === 7. НАУРЫЗБАЙСКИЙ РАЙОН ===
  {
    title: "\u0420\u0430\u0437\u043C\u044B\u0442\u0430\u044F \u0433\u0440\u0443\u043D\u0442\u043E\u0432\u0430\u044F \u0434\u043E\u0440\u043E\u0433\u0430 \u0432 \u043C\u043A\u0440. \u0428\u0443\u0433\u044B\u043B\u0430",
    description: "\u041D\u0430 \u043F\u043E\u0434\u044A\u0435\u0437\u0434\u0435 \u043A \u0447\u0430\u0441\u0442\u043D\u043E\u043C\u0443 \u0441\u0435\u043A\u0442\u043E\u0440\u0443 \u043E\u0431\u0440\u0430\u0437\u043E\u0432\u0430\u043B\u0438\u0441\u044C \u0433\u043B\u0443\u0431\u043E\u043A\u0438\u0435 \u043A\u043E\u043B\u0435\u0438 \u0438 \u043B\u0443\u0436\u0438 \u043F\u043E\u0441\u043B\u0435 \u0434\u043E\u0436\u0434\u044F.",
    category: "roads",
    status: "in_progress",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0428\u0443\u0433\u044B\u043B\u0430, \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u043B\u0430\u0442\u0430\u0443, 15",
    latitude: 43.2042,
    longitude: 76.8095,
    image_url: PHOTOS.roadGravel,
    daysAgo: 5,
    confirmations: 16,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0436\u0438\u0442\u0435\u043B\u044F\u043C\u0438 \u0428\u0443\u0433\u044B\u043B\u044B (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u0412\u043A\u043B\u044E\u0447\u0435\u043D\u043E \u0432 \u0440\u0435\u043C\u043E\u043D\u0442 (\u0434\u0435\u043C\u043E)", offsetDays: 2 },
      { status: "in_progress", comment: "\u041F\u043E\u0434\u0441\u044B\u043F\u043A\u0430 \u0438 \u0433\u0440\u0435\u0439\u0434\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041D\u0435\u0442 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u044F \u043D\u0430 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0435 \u043C\u043A\u0440. \u041A\u0430\u043B\u043A\u0430\u043C\u0430\u043D-2",
    description: "\u0423\u043B\u0438\u0447\u043D\u044B\u0439 \u0444\u043E\u043D\u0430\u0440\u044C \u0432\u043E \u0434\u0432\u043E\u0440\u0435 \u0438 \u043D\u0430 \u043F\u043E\u0434\u0445\u043E\u0434\u0435 \u043A \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0435 \u043D\u0435 \u0432\u043A\u043B\u044E\u0447\u0430\u0435\u0442\u0441\u044F \u0431\u043E\u043B\u0435\u0435 \u043D\u0435\u0434\u0435\u043B\u0438.",
    category: "lighting",
    status: "under_review",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u041A\u0430\u043B\u043A\u0430\u043C\u0430\u043D-2, \u0443\u043B. \u0410\u0448\u0438\u043C\u043E\u0432\u0430, 82",
    latitude: 43.2175,
    longitude: 76.8178,
    image_url: PHOTOS.lightAlley,
    daysAgo: 3,
    confirmations: 11,
    historySteps: [
      { status: "detected", comment: "\u0420\u0435\u0433\u0438\u0441\u0442\u0440\u0430\u0446\u0438\u044F \u0442\u0435\u043C\u043D\u043E\u0439 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0437\u0430\u044F\u0432\u043A\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0420\u0430\u0437\u0440\u0443\u0448\u0435\u043D\u0438\u0435 \u0442\u0430\u043A\u0442\u0438\u043B\u044C\u043D\u043E\u0439 \u043F\u043B\u0438\u0442\u043A\u0438 \u0443 \u0431\u043E\u043B\u044C\u043D\u0438\u0446\u044B \u21161 \u0432 \u041A\u0430\u043B\u043A\u0430\u043C\u0430\u043D\u0435",
    description: "\u0416\u0435\u043B\u0442\u0430\u044F \u0442\u0430\u043A\u0442\u0438\u043B\u044C\u043D\u0430\u044F \u043F\u043B\u0438\u0442\u043A\u0430 \u0438 \u0431\u043E\u0440\u0434\u044E\u0440\u044B \u0440\u0430\u0441\u043A\u0440\u043E\u0448\u0438\u043B\u0438\u0441\u044C \u0432\u0434\u043E\u043B\u044C \u043F\u043E\u0434\u0445\u043E\u0434\u0430 \u043A \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0443.",
    category: "sidewalks",
    status: "accepted",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u041A\u0430\u043B\u043A\u0430\u043C\u0430\u043D, \u0443\u043B. \u0410\u0448\u0438\u043C\u043E\u0432\u0430, 2",
    latitude: 43.2248,
    longitude: 76.8142,
    image_url: PHOTOS.sidewalkTactile,
    daysAgo: 6,
    confirmations: 14,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043F\u0430\u0446\u0438\u0435\u043D\u0442\u043E\u0432 \u0438 \u0436\u0438\u0442\u0435\u043B\u0435\u0439 (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0444\u043E\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E \u043A \u0440\u0435\u043C\u043E\u043D\u0442\u0443 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u0423\u043F\u0430\u0432\u0448\u0438\u0435 \u0432\u0435\u0442\u043A\u0438 \u043F\u043E\u0441\u043B\u0435 \u0432\u0435\u0442\u0440\u0430 \u0432 \u043C\u043A\u0440. \u0422\u0430\u0443\u0441\u0430\u043C\u0430\u043B\u044B",
    description: "\u041E\u0431\u043B\u043E\u043C\u0430\u043D\u043D\u044B\u0435 \u0432\u0435\u0442\u0432\u0438 \u043F\u0435\u0440\u0435\u043A\u0440\u044B\u0432\u0430\u044E\u0442 \u0447\u0430\u0441\u0442\u044C \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0445\u043E\u0434\u0430 \u0438 \u043F\u0430\u0440\u043A\u043E\u0432\u043E\u0447\u043D\u043E\u0433\u043E \u043A\u0430\u0440\u043C\u0430\u043D\u0430.",
    category: "cleanliness",
    status: "detected",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0422\u0430\u0443\u0441\u0430\u043C\u0430\u043B\u044B, \u0443\u043B. \u041A\u0443\u043D\u0430\u0435\u0432\u0430, 44",
    latitude: 43.1868,
    longitude: 76.8124,
    image_url: PHOTOS.cleanBranches,
    daysAgo: 1,
    confirmations: 6,
    historySteps: [
      { status: "detected", comment: "\u041D\u043E\u0432\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041E\u0442\u043A\u0440\u044B\u0442\u044B\u0439 \u043A\u043E\u043B\u043E\u0434\u0435\u0446 \u0432 \u043C\u043A\u0440. \u0410\u043A\u0436\u0430\u0440",
    description: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u0430 \u0431\u0435\u0442\u043E\u043D\u043D\u0430\u044F \u043A\u0440\u044B\u0448\u043A\u0430 \u0441\u043C\u043E\u0442\u0440\u043E\u0432\u043E\u0433\u043E \u043A\u043E\u043B\u043E\u0434\u0446\u0430 \u0432\u043E\u0437\u043B\u0435 \u043F\u0440\u043E\u0435\u0437\u0436\u0435\u0439 \u0447\u0430\u0441\u0442\u0438.",
    category: "safety",
    status: "under_review",
    priority: "critical",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0410\u043A\u0436\u0430\u0440, \u0443\u043B. \u0414\u0430\u0443\u043B\u0435\u0442\u043A\u0435\u0440\u0435\u044F, 18",
    latitude: 43.1945,
    longitude: 76.8265,
    image_url: PHOTOS.safetyManhole,
    daysAgo: 2,
    confirmations: 15,
    historySteps: [
      { status: "detected", comment: "\u0421\u0438\u0433\u043D\u0430\u043B \u043E\u0431 \u043E\u043F\u0430\u0441\u043D\u043E\u043C \u0443\u0447\u0430\u0441\u0442\u043A\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 2 },
      { status: "under_review", comment: "\u041D\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  // === 8. ТУРКСИБСКИЙ РАЙОН ===
  {
    title: "\u041A\u043E\u043B\u0435\u0439\u043D\u043E\u0441\u0442\u044C \u0438 \u044F\u043C\u044B \u043D\u0430 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0435 \u0421\u0443\u044E\u043D\u0431\u0430\u044F \u0432 \u0440\u0430\u0439\u043E\u043D\u0435 \u0412\u0410\u0417\u0430",
    description: "\u0420\u0430\u0437\u0440\u0443\u0448\u0435\u043D\u0438\u0435 \u043F\u0440\u0430\u0432\u043E\u0439 \u0430\u0432\u0442\u043E\u0431\u0443\u0441\u043D\u043E\u0439 \u043F\u043E\u043B\u043E\u0441\u044B \u0437\u0430\u0442\u0440\u0443\u0434\u043D\u044F\u0435\u0442 \u0434\u0432\u0438\u0436\u0435\u043D\u0438\u0435 \u043F\u0430\u0441\u0441\u0430\u0436\u0438\u0440\u0441\u043A\u043E\u0433\u043E \u0442\u0440\u0430\u043D\u0441\u043F\u043E\u0440\u0442\u0430.",
    category: "roads",
    status: "accepted",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439",
    address: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0421\u0443\u044E\u043D\u0431\u0430\u044F, 265",
    latitude: 43.3145,
    longitude: 76.9612,
    image_url: PHOTOS.roadRut,
    daysAgo: 5,
    confirmations: 17,
    historySteps: [
      { status: "detected", comment: "\u0424\u0438\u043A\u0441\u0430\u0446\u0438\u044F \u043D\u0430 \u043C\u0430\u0433\u0438\u0441\u0442\u0440\u0430\u043B\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "accepted", comment: "\u041F\u0435\u0440\u0435\u0434\u0430\u043D\u043E \u0434\u043E\u0440\u043E\u0436\u043D\u043E\u0439 \u0441\u043B\u0443\u0436\u0431\u0435 (\u0434\u0435\u043C\u043E)", offsetDays: 2 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u0430 \u043E\u043F\u043E\u0440\u0430 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u044F \u043F\u043E \u0443\u043B. \u041C\u0430\u0439\u043B\u0438\u043D\u0430 \u043A \u0430\u044D\u0440\u043E\u043F\u043E\u0440\u0442\u0443",
    description: "\u0421\u0442\u043E\u0439\u043A\u0430 \u0443\u043B\u0438\u0447\u043D\u043E\u0433\u043E \u0444\u043E\u043D\u0430\u0440\u044F \u043D\u0430\u043A\u043B\u043E\u043D\u0438\u043B\u0430\u0441\u044C \u0438 \u0442\u0440\u0435\u0431\u0443\u0435\u0442 \u0441\u0440\u043E\u0447\u043D\u043E\u0433\u043E \u0443\u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u044F \u043E\u0441\u043D\u043E\u0432\u0430\u043D\u0438\u044F.",
    category: "lighting",
    status: "in_progress",
    priority: "high",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u041C\u0430\u0439\u043B\u0438\u043D\u0430, 79",
    latitude: 43.3368,
    longitude: 76.9942,
    image_url: PHOTOS.lightLeaning,
    daysAgo: 6,
    confirmations: 14,
    historySteps: [
      { status: "detected", comment: "\u0421\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u043E\u0431 \u043E\u043F\u043E\u0440\u0435 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u044F (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 5 },
      { status: "accepted", comment: "\u041F\u0440\u0438\u043D\u044F\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "in_progress", comment: "\u041C\u043E\u043D\u0442\u0430\u0436\u043D\u044B\u0435 \u0440\u0430\u0431\u043E\u0442\u044B (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u044B\u0439 \u0442\u0440\u043E\u0442\u0443\u0430\u0440 \u0443 \u0432\u043E\u043A\u0437\u0430\u043B\u0430 \u0410\u043B\u043C\u0430\u0442\u044B-1",
    description: "\u041F\u043E\u0442\u0440\u0435\u0441\u043A\u0430\u0432\u0448\u0430\u044F\u0441\u044F \u043F\u043B\u0438\u0442\u043A\u0430 \u0438 \u043F\u0440\u043E\u0441\u0435\u0432\u0448\u0438\u0435 \u0431\u043E\u0440\u0434\u044E\u0440\u044B \u043D\u0430 \u043F\u043E\u0434\u0445\u043E\u0434\u0435 \u043A \u043F\u0440\u0438\u0432\u043E\u043A\u0437\u0430\u043B\u044C\u043D\u043E\u0439 \u043F\u043B\u043E\u0449\u0430\u0434\u0438.",
    category: "sidewalks",
    status: "under_review",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0421\u0442\u0430\u043D\u043A\u0435\u0432\u0438\u0447\u0430, 2 (\u0410\u043B\u043C\u0430\u0442\u044B-1)",
    latitude: 43.3412,
    longitude: 76.9498,
    image_url: PHOTOS.sidewalkPavers,
    daysAgo: 3,
    confirmations: 12,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u043F\u0430\u0441\u0441\u0430\u0436\u0438\u0440\u0430\u043C\u0438 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0444\u043E\u0442\u043E (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u0421\u0442\u0438\u0445\u0438\u0439\u043D\u044B\u0439 \u043C\u0443\u0441\u043E\u0440 \u0432 \u043C\u043A\u0440. \u0416\u0443\u043B\u0434\u044B\u0437-1",
    description: "\u041A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440\u044B \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u044B, \u0440\u044F\u0434\u043E\u043C \u0441\u043A\u043E\u043F\u0438\u043B\u0441\u044F \u043A\u0440\u0443\u043F\u043D\u043E\u0433\u0430\u0431\u0430\u0440\u0438\u0442\u043D\u044B\u0439 \u0431\u044B\u0442\u043E\u0432\u043E\u0439 \u043C\u0443\u0441\u043E\u0440.",
    category: "cleanliness",
    status: "resolved",
    priority: "medium",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439",
    address: "\u041C\u043A\u0440. \u0416\u0443\u043B\u0434\u044B\u0437-1, 14",
    latitude: 43.3292,
    longitude: 76.9825,
    image_url: PHOTOS.cleanDumpster,
    daysAgo: 9,
    confirmations: 8,
    historySteps: [
      { status: "detected", comment: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u0436\u0438\u0442\u0435\u043B\u0435\u0439 (\u0434\u0435\u043C\u043E)", offsetDays: 9 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 8 },
      { status: "accepted", comment: "\u041F\u043E\u0441\u0442\u0430\u0432\u043B\u0435\u043D\u043E \u0432 \u043C\u0430\u0440\u0448\u0440\u0443\u0442 (\u0434\u0435\u043C\u043E)", offsetDays: 7 },
      { status: "in_progress", comment: "\u0423\u0431\u043E\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 6 },
      { status: "resolved", comment: "\u041F\u043B\u043E\u0449\u0430\u0434\u043A\u0430 \u043E\u0447\u0438\u0449\u0435\u043D\u0430 (\u0442\u0435\u0441\u0442\u043E\u0432\u044B\u0439 \u0441\u0442\u0430\u0442\u0443\u0441)", offsetDays: 5 }
    ]
  },
  {
    title: "\u041D\u0435 \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u0441\u0432\u0435\u0442\u043E\u0444\u043E\u0440 \u043D\u0430 \u0443\u043B. \u0428\u043E\u043B\u043E\u0445\u043E\u0432\u0430 \u2014 \u0421\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D\u0430",
    description: "\u0421\u0435\u043A\u0446\u0438\u044F \u0441\u0432\u0435\u0442\u043E\u0444\u043E\u0440\u0430 \u043E\u0431\u0435\u0441\u0442\u043E\u0447\u0435\u043D\u0430 \u0438 \u043F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u0430 \u043F\u0440\u043E\u0432\u043E\u0434\u043A\u0430 \u043D\u0430 \u043F\u0435\u0440\u0435\u043A\u0440\u0435\u0441\u0442\u043A\u0435.",
    category: "safety",
    status: "detected",
    priority: "critical",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439",
    address: "\u0423\u043B\u0438\u0446\u0430 \u0428\u043E\u043B\u043E\u0445\u043E\u0432\u0430 \u2014 \u0443\u043B. \u0421\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D\u0430",
    latitude: 43.3254,
    longitude: 76.9482,
    image_url: PHOTOS.safetyLight,
    daysAgo: 1,
    confirmations: 15,
    historySteps: [
      { status: "detected", comment: "\u0421\u0440\u043E\u0447\u043D\u044B\u0439 \u0441\u0438\u0433\u043D\u0430\u043B (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  },
  {
    title: "\u041F\u043E\u0432\u0440\u0435\u0436\u0434\u0435\u043D\u043D\u0430\u044F \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0430 \u0432 \u0440\u043E\u0449\u0435 \u0411\u0430\u0443\u043C\u0430",
    description: "\u041D\u0430 \u0432\u0445\u043E\u0434\u043D\u043E\u0439 \u0430\u043B\u043B\u0435\u0435 \u0441\u043E \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u0443\u043B. \u0421\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D\u0430 \u0441\u043B\u043E\u043C\u0430\u043D\u0430 \u0434\u0435\u0440\u0435\u0432\u044F\u043D\u043D\u0430\u044F \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0430.",
    category: "public_spaces",
    status: "accepted",
    priority: "low",
    city: "\u0410\u043B\u043C\u0430\u0442\u044B",
    district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439",
    address: "\u0420\u043E\u0449\u0430 \u0411\u0430\u0443\u043C\u0430, \u0432\u0445\u043E\u0434 \u0441\u043E \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u043F\u0440. \u0421\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D\u0430",
    latitude: 43.3088,
    longitude: 76.9458,
    image_url: PHOTOS.parkBench,
    daysAgo: 4,
    confirmations: 7,
    historySteps: [
      { status: "detected", comment: "\u0417\u0430\u043F\u0438\u0441\u044C \u043E\u0442 \u043F\u043E\u0441\u0435\u0442\u0438\u0442\u0435\u043B\u0435\u0439 \u043F\u0430\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 4 },
      { status: "under_review", comment: "\u041F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 3 },
      { status: "accepted", comment: "\u0412\u0437\u044F\u0442\u043E \u0432 \u043F\u043B\u0430\u043D \u0440\u0435\u043C\u043E\u043D\u0442\u0430 (\u0434\u0435\u043C\u043E)", offsetDays: 1 }
    ]
  }
];
function formatSqliteDateOffset(daysAgo) {
  const date = new Date(Date.now() - daysAgo * 86400 * 1e3);
  return date.toISOString().slice(0, 19).replace("T", " ");
}
function seedDemoDataIfEmpty() {
  const demoCountRow = db.prepare("SELECT COUNT(*) as cnt FROM issues WHERE demo_flag = 1").get();
  const distinctImagesRow = db.prepare(
    `SELECT COUNT(DISTINCT ii.image_url) as cnt
       FROM issue_images ii
       JOIN issues i ON i.id = ii.issue_id
       WHERE i.demo_flag = 1`
  ).get();
  if (demoCountRow.cnt >= DEMO_ISSUES.length && distinctImagesRow.cnt >= 25) return;
  const insertDemoAuthor = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, 'citizen', datetime('now', '-30 days'))
  `);
  insertDemoAuthor.run("\u0410\u0439\u0433\u0435\u0440\u0438\u043C (\u0414\u0435\u043C\u043E-\u0436\u0438\u0442\u0435\u043B\u044C)", "demo-author@qalafix.local", "DISABLED_DEMO_ACCOUNT");
  const demoUser = db.prepare("SELECT id FROM users WHERE email = ?").get("demo-author@qalafix.local");
  const insertSecondDemoAuthor = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, 'citizen', datetime('now', '-25 days'))
  `);
  insertSecondDemoAuthor.run("\u0414\u0430\u043D\u0438\u044F\u0440 \u041A. (\u0414\u0435\u043C\u043E)", "daniyar-demo@qalafix.local", "DISABLED_DEMO_ACCOUNT");
  const secondDemoUser = db.prepare("SELECT id FROM users WHERE email = ?").get("daniyar-demo@qalafix.local");
  const insertIssue = db.prepare(`
    INSERT INTO issues (
      title, description, category, status, priority, city, district, address,
      latitude, longitude, user_id, source_type, demo_flag, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'demo', 1, ?, ?)
  `);
  const insertImage = db.prepare(`
    INSERT INTO issue_images (issue_id, image_url, image_type, created_at)
    VALUES (?, ?, 'initial', ?)
  `);
  const insertHistory = db.prepare(`
    INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);
  const insertConfirmation = db.prepare(`
    INSERT OR IGNORE INTO issue_confirmations (issue_id, user_id, created_at)
    VALUES (?, ?, ?)
  `);
  const insertComment = db.prepare(`
    INSERT INTO comments (issue_id, user_id, text, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const seedTx = db.transaction(() => {
    if (demoCountRow.cnt > 0) {
      db.prepare("DELETE FROM issues WHERE demo_flag = 1").run();
    }
    DEMO_ISSUES.forEach((item, index) => {
      const createdAt = formatSqliteDateOffset(item.daysAgo);
      const lastStep = item.historySteps[item.historySteps.length - 1];
      const updatedAt = formatSqliteDateOffset(lastStep ? lastStep.offsetDays : item.daysAgo);
      const authorId = index % 2 === 0 ? demoUser.id : secondDemoUser.id;
      const res = insertIssue.run(
        item.title,
        item.description,
        item.category,
        item.status,
        item.priority,
        item.city,
        item.district,
        item.address,
        item.latitude,
        item.longitude,
        authorId,
        createdAt,
        updatedAt
      );
      const issueId = Number(res.lastInsertRowid);
      insertImage.run(issueId, item.image_url, createdAt);
      let prevStatus = null;
      for (const step of item.historySteps) {
        insertHistory.run(
          issueId,
          prevStatus,
          step.status,
          step.comment,
          authorId,
          formatSqliteDateOffset(step.offsetDays)
        );
        prevStatus = step.status;
      }
      if (item.confirmations > 0) {
        insertConfirmation.run(issueId, demoUser.id, createdAt);
        if (item.confirmations > 5) {
          insertConfirmation.run(issueId, secondDemoUser.id, createdAt);
        }
      }
      if (index < 8) {
        insertComment.run(
          issueId,
          secondDemoUser.id,
          "\u041F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0430\u044E \u0430\u043A\u0442\u0443\u0430\u043B\u044C\u043D\u043E\u0441\u0442\u044C \u0443\u0447\u0430\u0441\u0442\u043A\u0430 \u2014 \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u0430 \u0437\u0430\u043C\u0435\u0442\u043D\u0430 \u043D\u0430 \u043C\u0435\u0441\u0442\u0435.",
          updatedAt
        );
      }
    });
  });
  seedTx();
}
var DEMO_FORUM_POSTS = [
  {
    title: "\u041F\u043E\u0441\u0442\u043E\u044F\u043D\u043D\u044B\u0435 \u043F\u0440\u043E\u0432\u0430\u043B\u044B \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0430 \u043F\u043E\u0441\u043B\u0435 \u0440\u0435\u043C\u043E\u043D\u0442\u0430 \u0442\u0435\u043F\u043B\u043E\u0441\u0435\u0442\u0435\u0439 \u043D\u0430 \u0410\u0431\u0430\u044F \u0438 \u0421\u0430\u0442\u043F\u0430\u0435\u0432\u0430",
    content: "\u041A\u0430\u0436\u0434\u044B\u0439 \u0433\u043E\u0434 \u043E\u0434\u043D\u043E \u0438 \u0442\u043E \u0436\u0435: \u043E\u0441\u0435\u043D\u044C\u044E \u0432\u0441\u043A\u0440\u044B\u0432\u0430\u044E\u0442 \u0443\u0447\u0430\u0441\u0442\u043E\u043A \u0434\u043E\u0440\u043E\u0433\u0438, \u0437\u0430\u0441\u044B\u043F\u0430\u044E\u0442 \u0449\u0435\u0431\u043D\u0435\u043C, \u0430 \u043A \u0432\u0435\u0441\u043D\u0435 \u0437\u0430\u043F\u043B\u0430\u0442\u043A\u0430 \u043F\u0440\u043E\u0441\u0435\u0434\u0430\u0435\u0442 \u043D\u0430 10\u201315 \u0441\u0430\u043D\u0442\u0438\u043C\u0435\u0442\u0440\u043E\u0432. \u041C\u0430\u0448\u0438\u043D\u044B \u043E\u0431\u044A\u0435\u0437\u0436\u0430\u044E\u0442 \u044F\u043C\u044B, \u0441\u043E\u0437\u0434\u0430\u044E\u0442\u0441\u044F \u0430\u0432\u0430\u0440\u0438\u0439\u043D\u044B\u0435 \u0441\u0438\u0442\u0443\u0430\u0446\u0438\u0438 \u0438 \u043F\u0440\u043E\u0431\u043A\u0438. \u041A\u0442\u043E-\u043D\u0438\u0431\u0443\u0434\u044C \u0437\u043D\u0430\u0435\u0442, \u043C\u043E\u0436\u043D\u043E \u043B\u0438 \u0442\u0440\u0435\u0431\u043E\u0432\u0430\u0442\u044C \u0433\u0430\u0440\u0430\u043D\u0442\u0438\u0439\u043D\u044B\u0439 \u0440\u0435\u043C\u043E\u043D\u0442 \u043E\u0442 \u043F\u043E\u0434\u0440\u044F\u0434\u0447\u0438\u043A\u043E\u0432, \u0430 \u043D\u0435 \u043F\u0440\u043E\u0441\u0442\u043E \u0436\u0434\u0430\u0442\u044C \u043D\u043E\u0432\u043E\u0433\u043E \u0442\u0435\u043D\u0434\u0435\u0440\u0430?",
    topic_type: "complaint",
    district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439",
    authorIndex: 0,
    daysAgo: 1,
    pinned: true,
    matchIssueKeyword: "\u0410\u0431\u0430\u044F",
    likesCount: 4,
    replies: [
      {
        authorIndex: 1,
        content: "\u041F\u043E\u043B\u043D\u043E\u0441\u0442\u044C\u044E \u043F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u044E! \u041D\u0430 \u043F\u0435\u0440\u0435\u0441\u0435\u0447\u0435\u043D\u0438\u0438 \u0410\u0431\u0430\u044F \u0438 \u041C\u0430\u043D\u0430\u0441\u0430 \u043F\u0440\u0430\u0432\u044B\u0439 \u0440\u044F\u0434 \u0443\u0436\u0435 \u043C\u0435\u0441\u044F\u0446 \u043E\u0431\u044A\u0435\u0437\u0436\u0430\u044E\u0442 \u0432\u0441\u0435 \u0430\u0432\u0442\u043E\u0431\u0443\u0441\u044B. \u0415\u0441\u043B\u0438 \u043F\u0440\u0438\u043B\u043E\u0436\u0438\u0442\u044C \u0444\u043E\u0442\u043E \u0441 \u0444\u0438\u043A\u0441\u0430\u0446\u0438\u0435\u0439 \u043F\u0440\u043E\u0441\u0435\u0434\u0430\u043D\u0438\u044F \u0438 \u0434\u0430\u0442\u043E\u0439, \u0441\u0442\u0430\u0442\u0443\u0441 \u0431\u044B\u0441\u0442\u0440\u0435\u0435 \u043F\u0435\u0440\u0435\u0432\u043E\u0434\u044F\u0442 \u0432 \u0440\u0430\u0431\u043E\u0442\u0443.",
        hoursAfterPost: 3
      },
      {
        authorIndex: 2,
        content: "\u041F\u043E \u043F\u0440\u0430\u0432\u0438\u043B\u0430\u043C \u0431\u043B\u0430\u0433\u043E\u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u0430 \u0443 \u043F\u043E\u0434\u0440\u044F\u0434\u0447\u0438\u043A\u0430 \u043F\u043E\u0441\u043B\u0435 \u0437\u0435\u043C\u043B\u044F\u043D\u044B\u0445 \u0440\u0430\u0431\u043E\u0442 \u0434\u043E\u043B\u0436\u043D\u0430 \u0431\u044B\u0442\u044C \u0433\u0430\u0440\u0430\u043D\u0442\u0438\u044F \u043C\u0438\u043D\u0438\u043C\u0443\u043C 2 \u0433\u043E\u0434\u0430. \u0413\u043B\u0430\u0432\u043D\u043E\u0435 \u2014 \u043F\u0440\u0438\u0432\u044F\u0437\u044B\u0432\u0430\u0442\u044C \u0436\u0430\u043B\u043E\u0431\u0443 \u043F\u0440\u044F\u043C\u043E \u043A \u043A\u0430\u0440\u0442\u043E\u0447\u043A\u0435 \u043D\u0430 \u043A\u0430\u0440\u0442\u0435, \u0447\u0442\u043E\u0431\u044B \u0431\u044B\u043B\u0438 \u043C\u0430\u0441\u0441\u043E\u0432\u044B\u0435 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0436\u0434\u0435\u043D\u0438\u044F.",
        hoursAfterPost: 7
      },
      {
        authorIndex: 3,
        content: "\u0412\u0447\u0435\u0440\u0430 \u0442\u043E\u0436\u0435 \u0442\u0430\u043C \u043F\u0440\u043E\u0435\u0437\u0436\u0430\u043B \u2014 \u043A\u043E\u043B\u0435\u0441\u043E \u0447\u0443\u0442\u044C \u043D\u0435 \u043E\u0441\u0442\u0430\u0432\u0438\u043B \u0432 \u043B\u044E\u043A\u0435, \u043A\u043E\u0442\u043E\u0440\u044B\u0439 \u0442\u0435\u043F\u0435\u0440\u044C \u0442\u043E\u0440\u0447\u0438\u0442 \u043D\u0430\u0434 \u043F\u0440\u043E\u0441\u0435\u0432\u0448\u0438\u043C \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u043E\u043C. \u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0430\u043B \u0442\u0435\u043C\u0443.",
        hoursAfterPost: 11
      }
    ]
  },
  {
    title: "\u0412\u0435\u0447\u0435\u0440\u043E\u043C \u0432\u043E \u0434\u0432\u043E\u0440\u0430\u0445 \u041E\u0440\u0431\u0438\u0442\u044B-3 \u0438 \u0432\u0434\u043E\u043B\u044C \u041C\u0443\u0441\u0442\u0430\u0444\u0438\u043D\u0430 \u0441\u043E\u0432\u0441\u0435\u043C \u043D\u0435 \u0433\u043E\u0440\u044F\u0442 \u0444\u043E\u043D\u0430\u0440\u0438",
    content: "\u0423\u0436\u0435 \u0432\u0442\u043E\u0440\u0443\u044E \u043D\u0435\u0434\u0435\u043B\u044E \u0432\u043E\u0437\u0432\u0440\u0430\u0449\u0430\u044E\u0441\u044C \u0441 \u0440\u0430\u0431\u043E\u0442\u044B \u043F\u043E\u0441\u043B\u0435 19:00, \u0438 \u0432\u0435\u0441\u044C \u043F\u0440\u043E\u0445\u043E\u0434 \u043E\u0442 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 \u0434\u043E \u0434\u0432\u043E\u0440\u043E\u0432 \u0432 \u043F\u043E\u043B\u043D\u043E\u0439 \u0442\u0435\u043C\u043D\u043E\u0442\u0435. \u0414\u0435\u0442\u0438 \u0438\u0434\u0443\u0442 \u0441\u043E \u0432\u0442\u043E\u0440\u043E\u0439 \u0441\u043C\u0435\u043D\u044B \u0438\u0437 \u0448\u043A\u043E\u043B\u044B \u0441 \u0444\u043E\u043D\u0430\u0440\u0438\u043A\u0430\u043C\u0438 \u043D\u0430 \u0442\u0435\u043B\u0435\u0444\u043E\u043D\u0430\u0445. \u041A\u0443\u0434\u0430 \u043B\u0443\u0447\u0448\u0435 \u043F\u0438\u0441\u0430\u0442\u044C \u043A\u0440\u043E\u043C\u0435 109, \u0447\u0442\u043E\u0431\u044B \u0431\u044B\u0441\u0442\u0440\u0435\u0435 \u0437\u0430\u043C\u0435\u043D\u0438\u043B\u0438 \u0441\u0432\u0435\u0442\u0438\u043B\u044C\u043D\u0438\u043A\u0438?",
    topic_type: "complaint",
    district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439",
    authorIndex: 2,
    daysAgo: 2,
    matchIssueKeyword: "\u041E\u0440\u0431\u0438\u0442",
    likesCount: 4,
    replies: [
      {
        authorIndex: 4,
        content: "\u0412 \u041E\u0440\u0431\u0438\u0442\u0435-2 \u0431\u044B\u043B\u0430 \u0442\u0430 \u0436\u0435 \u0438\u0441\u0442\u043E\u0440\u0438\u044F \u0432 \u043F\u0440\u043E\u0448\u043B\u043E\u043C \u043C\u0435\u0441\u044F\u0446\u0435. \u041C\u044B \u0441 \u0441\u043E\u0441\u0435\u0434\u044F\u043C\u0438 \u043E\u0442\u043C\u0435\u0442\u0438\u043B\u0438 3 \u0442\u043E\u0447\u043A\u0438 \u043D\u0430 \u043A\u0430\u0440\u0442\u0435 \u0438 \u043F\u043E\u0434\u0430\u043B\u0438 \u043A\u043E\u043B\u043B\u0435\u043A\u0442\u0438\u0432\u043D\u043E\u0435 \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u0432 \u0430\u043A\u0438\u043C\u0430\u0442 \u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u043E\u0433\u043E \u0440\u0430\u0439\u043E\u043D\u0430 \u2014 \u0437\u0430 5 \u0434\u043D\u0435\u0439 \u0437\u0430\u043C\u0435\u043D\u0438\u043B\u0438 \u043A\u0430\u0431\u0435\u043B\u044C.",
        hoursAfterPost: 4
      },
      {
        authorIndex: 0,
        content: "\u041E\u0431\u044F\u0437\u0430\u0442\u0435\u043B\u044C\u043D\u043E \u0441\u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u0440\u0443\u0439\u0442\u0435 \u043E\u043F\u043E\u0440\u0443 \u043F\u0440\u0438 \u0434\u043D\u0435\u0432\u043D\u043E\u043C \u0441\u0432\u0435\u0442\u0435 \u0438\u043B\u0438 \u0432\u0435\u0447\u0435\u0440\u043E\u043C, \u0435\u0441\u043B\u0438 \u043D\u0430 \u0441\u0442\u043E\u043B\u0431\u0435 \u0435\u0441\u0442\u044C \u0438\u043D\u0432\u0435\u043D\u0442\u0430\u0440\u043D\u044B\u0439 \u043D\u043E\u043C\u0435\u0440 \u2014 \u044D\u043B\u0435\u043A\u0442\u0440\u0438\u043A\u0430\u043C \u043D\u0430\u043C\u043D\u043E\u0433\u043E \u043F\u0440\u043E\u0449\u0435 \u043D\u0430\u0439\u0442\u0438 \u043D\u0443\u0436\u043D\u0443\u044E \u043B\u0438\u043D\u0438\u044E.",
        hoursAfterPost: 9
      }
    ]
  },
  {
    title: "\u041F\u0440\u0435\u0434\u043B\u0430\u0433\u0430\u044E \u0441\u0434\u0435\u043B\u0430\u0442\u044C \u0435\u0434\u0438\u043D\u0443\u044E \u043A\u0430\u0440\u0442\u0443 \u043E\u043F\u0430\u0441\u043D\u044B\u0445 \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u043E\u0432 \u0432\u043E\u0437\u043B\u0435 \u0448\u043A\u043E\u043B \u043F\u0435\u0440\u0435\u0434 \u0437\u0438\u043C\u043E\u0439",
    content: "\u0421\u043A\u043E\u0440\u043E \u0433\u043E\u043B\u043E\u043B\u0435\u0434, \u0430 \u0443 \u043C\u043D\u043E\u0433\u0438\u0445 \u0448\u043A\u043E\u043B \u0441\u0442\u0435\u0440\u0442\u0430 \u0440\u0430\u0437\u043C\u0435\u0442\u043A\u0430, \u043D\u0435\u0442 \u043D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u044B\u0445 \u043B\u0435\u0436\u0430\u0447\u0438\u0445 \u043F\u043E\u043B\u0438\u0446\u0435\u0439\u0441\u043A\u0438\u0445 \u0438 \u043D\u0435 \u0440\u0430\u0431\u043E\u0442\u0430\u044E\u0442 \u0444\u043E\u043D\u0430\u0440\u0438 \u043F\u0440\u044F\u043C\u043E \u043D\u0430\u0434 \u0437\u0435\u0431\u0440\u043E\u0439. \u0414\u0430\u0432\u0430\u0439\u0442\u0435 \u0441\u043E\u0431\u0435\u0440\u0435\u043C \u0432 \u044D\u0442\u043E\u0439 \u0442\u0435\u043C\u0435 \u043A\u043E\u043D\u043A\u0440\u0435\u0442\u043D\u044B\u0435 \u0430\u0434\u0440\u0435\u0441\u0430 \u043F\u043E \u0432\u0441\u0435\u043C 8 \u0440\u0430\u0439\u043E\u043D\u0430\u043C \u0410\u043B\u043C\u0430\u0442\u044B, \u0433\u0434\u0435 \u0434\u0435\u0442\u044F\u043C \u0440\u0435\u0430\u043B\u044C\u043D\u043E \u0441\u0442\u0440\u0430\u0448\u043D\u043E \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0438\u0442\u044C \u0434\u043E\u0440\u043E\u0433\u0443.",
    topic_type: "proposal",
    district: "\u0412\u0435\u0441\u044C \u0410\u043B\u043C\u0430\u0442\u044B",
    authorIndex: 3,
    daysAgo: 3,
    pinned: true,
    likesCount: 5,
    replies: [
      {
        authorIndex: 1,
        content: "\u041E\u0442\u043B\u0438\u0447\u043D\u0430\u044F \u0438\u0434\u0435\u044F! \u0414\u043E\u0431\u0430\u0432\u043B\u044F\u044E \u0432 \u0441\u043F\u0438\u0441\u043E\u043A: \u043F\u0435\u0440\u0435\u0445\u043E\u0434 \u0432\u043E\u0437\u043B\u0435 \u0448\u043A\u043E\u043B\u044B \u043D\u0430 \u0443\u043B. \u0428\u0430\u043B\u044F\u043F\u0438\u043D\u0430 (\u041C\u0430\u043C\u044B\u0440-4) \u2014 \u0442\u0430\u043C \u043C\u0430\u0448\u0438\u043D\u044B \u043B\u0435\u0442\u044F\u0442 \u0441 \u0421\u0430\u0438\u043D\u0430, \u0430 \u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435 \u043D\u0430\u0434 \u0437\u0435\u0431\u0440\u043E\u0439 \u0442\u0443\u0441\u043A\u043B\u043E\u0435.",
        hoursAfterPost: 5
      },
      {
        authorIndex: 4,
        content: "\u041F\u043E \u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u043E\u043C\u0443 \u0440\u0430\u0439\u043E\u043D\u0443: \u0443\u043B. \u0421\u0435\u0440\u0438\u043A\u043E\u0432\u0430 \u0432 \u041A\u0443\u043B\u0430\u0433\u0435\u0440\u0435 \u0438 \u0432\u044B\u0435\u0437\u0434 \u0441 \u0410\u0439\u043D\u0430\u0431\u0443\u043B\u0430\u043A\u0430-2. \u0422\u0430\u043C \u0435\u0449\u0435 \u0438 \u0430\u0440\u044B\u043A \u043F\u0435\u0440\u0435\u043B\u0438\u0432\u0430\u0435\u0442\u0441\u044F \u043D\u0430 \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u0443\u044E \u0434\u043E\u0440\u043E\u0436\u043A\u0443 \u0432 \u0434\u043E\u0436\u0434\u044C.",
        hoursAfterPost: 12
      },
      {
        authorIndex: 2,
        content: "\u0412 \u041C\u0435\u0434\u0435\u0443\u0441\u043A\u043E\u043C \u0440\u0430\u0439\u043E\u043D\u0435 \u043D\u0430 \u043F\u0435\u0440\u0435\u0441\u0435\u0447\u0435\u043D\u0438\u0438 \u041A\u0430\u0437\u044B\u0431\u0435\u043A \u0431\u0438 \u0438 \u0417\u0435\u043D\u043A\u043E\u0432\u0430 \u0442\u043E\u0436\u0435 \u043D\u0443\u0436\u043D\u0430 \u044F\u0440\u043A\u0430\u044F \u043F\u043E\u0434\u0441\u0432\u0435\u0442\u043A\u0430 \u0437\u043D\u0430\u043A\u0430 \u043F\u0435\u0440\u0435\u0445\u043E\u0434\u0430, \u0432\u0435\u0442\u043A\u0438 \u0434\u0435\u0440\u0435\u0432\u044C\u0435\u0432 \u0437\u0430\u043A\u0440\u044B\u0432\u0430\u044E\u0442 \u043E\u0431\u0437\u043E\u0440 \u0432\u043E\u0434\u0438\u0442\u0435\u043B\u044F\u043C.",
        hoursAfterPost: 18
      }
    ]
  },
  {
    title: "\u0427\u0442\u043E \u043F\u0440\u043E\u0438\u0441\u0445\u043E\u0434\u0438\u0442 \u0441 \u0432\u044B\u0432\u043E\u0437\u043E\u043C \u043C\u0443\u0441\u043E\u0440\u0430 \u0438 \u0430\u0440\u044B\u043A\u0430\u043C\u0438 \u0432 \u0447\u0430\u0441\u0442\u043D\u043E\u043C \u0441\u0435\u043A\u0442\u043E\u0440\u0435 \u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u043E\u0433\u043E \u0440\u0430\u0439\u043E\u043D\u0430?",
    content: "\u0412 \u043C\u043A\u0440. \u0428\u0430\u043D\u044B\u0440\u0430\u043A \u0438 \u0421\u0430\u044F\u043B\u044B \u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440\u044B \u0432\u044B\u0432\u043E\u0437\u044F\u0442 \u0441 \u043F\u0435\u0440\u0435\u0431\u043E\u044F\u043C\u0438, \u0430 \u043F\u043E\u0441\u043B\u0435 \u0441\u0438\u043B\u044C\u043D\u043E\u0433\u043E \u0434\u043E\u0436\u0434\u044F \u0432\u0435\u0441\u044C \u043F\u043B\u0430\u0441\u0442\u0438\u043A \u0441\u043C\u044B\u0432\u0430\u0435\u0442 \u043F\u0440\u044F\u043C\u043E \u0432 \u0430\u0440\u044B\u043A\u0438. \u041A\u0442\u043E \u0441\u0442\u0430\u043B\u043A\u0438\u0432\u0430\u043B\u0441\u044F \u0432 \u043F\u043E\u0441\u043B\u0435\u0434\u043D\u0438\u0435 \u0434\u043D\u0438 \u2014 \u0443 \u0432\u0430\u0441 \u0443\u0436\u0435 \u043D\u0430\u043B\u0430\u0434\u0438\u043B\u0438 \u0433\u0440\u0430\u0444\u0438\u043A \u0438\u043B\u0438 \u0442\u043E\u0436\u0435 \u0437\u0430\u0434\u0435\u0440\u0436\u043A\u0430 \u043D\u0430 2\u20133 \u0434\u043D\u044F?",
    topic_type: "question",
    district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439",
    authorIndex: 4,
    daysAgo: 4,
    likesCount: 3,
    replies: [
      {
        authorIndex: 1,
        content: "\u0423 \u043D\u0430\u0441 \u043D\u0430 \u0443\u043B\u0438\u0446\u0435 \u041C\u043E\u043C\u044B\u0448\u0443\u043B\u044B \u0432\u044B\u0432\u0435\u0437\u043B\u0438 \u0432\u0447\u0435\u0440\u0430 \u0443\u0442\u0440\u043E\u043C, \u043D\u043E \u0431\u0430\u043A\u043E\u0432 \u044F\u0432\u043D\u043E \u043D\u0435 \u0445\u0432\u0430\u0442\u0430\u0435\u0442 \u043D\u0430 \u043A\u043E\u043B\u0438\u0447\u0435\u0441\u0442\u0432\u043E \u0434\u043E\u043C\u043E\u0432. \u041D\u0443\u0436\u043D\u0430 \u0435\u0449\u0435 \u043E\u0434\u043D\u0430 \u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440\u043D\u0430\u044F \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0430.",
        hoursAfterPost: 6
      },
      {
        authorIndex: 3,
        content: "\u0417\u0430\u043C\u0435\u0442\u0438\u043B, \u0447\u0442\u043E \u043A\u043E\u0433\u0434\u0430 \u0436\u0438\u0442\u0435\u043B\u0438 \u043F\u0440\u0438\u043A\u043B\u0430\u0434\u044B\u0432\u0430\u044E\u0442 \u0444\u043E\u0442\u043E \u043F\u0435\u0440\u0435\u043F\u043E\u043B\u043D\u0435\u043D\u043D\u043E\u0433\u043E \u0431\u0430\u043A\u0430 \u0441 \u0442\u043E\u0447\u043D\u044B\u043C \u0432\u0440\u0435\u043C\u0435\u043D\u0435\u043C, \u043F\u043E\u0434\u0440\u044F\u0434\u0447\u0438\u043A \u043F\u0440\u0438\u0435\u0437\u0436\u0430\u0435\u0442 \u0432 \u0442\u043E\u0442 \u0436\u0435 \u0432\u0435\u0447\u0435\u0440.",
        hoursAfterPost: 14
      }
    ]
  },
  {
    title: "\u041E\u0431\u0441\u0443\u0434\u0438\u043C \u043A\u0430\u0447\u0435\u0441\u0442\u0432\u043E \u043D\u043E\u0432\u044B\u0445 \u043F\u0430\u043D\u0434\u0443\u0441\u043E\u0432 \u0438 \u0442\u0430\u043A\u0442\u0438\u043B\u044C\u043D\u043E\u0439 \u043F\u043B\u0438\u0442\u043A\u0438 \u043D\u0430 \u0414\u043E\u0441\u0442\u044B\u043A \u0438 \u041D\u0430\u0437\u0430\u0440\u0431\u0430\u0435\u0432\u0430",
    content: "\u0417\u0430\u043C\u0435\u0442\u0438\u043B, \u0447\u0442\u043E \u043D\u0430 \u043C\u043D\u043E\u0433\u0438\u0445 \u043E\u0431\u043D\u043E\u0432\u043B\u0435\u043D\u043D\u044B\u0445 \u043F\u0435\u0440\u0435\u043A\u0440\u0435\u0441\u0442\u043A\u0430\u0445 \u0432 \u0446\u0435\u043D\u0442\u0440\u0435 \u0442\u0430\u043A\u0442\u0438\u043B\u044C\u043D\u0443\u044E \u043F\u043B\u0438\u0442\u043A\u0443 \u0443\u043B\u043E\u0436\u0438\u043B\u0438 \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043B\u0438\u0437\u043A\u043E \u043A \u0431\u043E\u0440\u0434\u044E\u0440\u0443 \u0438\u043B\u0438 \u043E\u043D\u0430 \u043E\u0442\u043A\u043E\u043B\u043E\u043B\u0430\u0441\u044C \u0437\u0430 \u043E\u0434\u0438\u043D \u0441\u0435\u0437\u043E\u043D. \u0421 \u0434\u0435\u0442\u0441\u043A\u043E\u0439 \u043A\u043E\u043B\u044F\u0441\u043A\u043E\u0439 \u0442\u043E\u0436\u0435 \u043F\u0440\u043E\u0435\u0445\u0430\u0442\u044C \u0441\u0442\u0430\u043B\u043E \u0441\u043B\u043E\u0436\u043D\u0435\u0435 \u0438\u0437-\u0437\u0430 \u0432\u044B\u0441\u043E\u043A\u043E\u0433\u043E \u043F\u0435\u0440\u0435\u043F\u0430\u0434\u0430. \u041A\u0430\u043A \u0432\u044B \u043E\u0446\u0435\u043D\u0438\u0432\u0430\u0435\u0442\u0435 \u0443\u0434\u043E\u0431\u0441\u0442\u0432\u043E \u0442\u0440\u043E\u0442\u0443\u0430\u0440\u043E\u0432 \u0432 \u0432\u0430\u0448\u0435\u043C \u0440\u0430\u0439\u043E\u043D\u0435?",
    topic_type: "discussion",
    district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439",
    authorIndex: 1,
    daysAgo: 5,
    matchIssueKeyword: "\u041D\u0430\u0437\u0430\u0440\u0431\u0430\u0435\u0432\u0430",
    likesCount: 4,
    replies: [
      {
        authorIndex: 0,
        content: "\u041D\u0430 \u0422\u043E\u043B\u0435 \u0431\u0438 \u0438 \u041F\u0430\u043D\u0444\u0438\u043B\u043E\u0432\u0430 \u0441\u0434\u0435\u043B\u0430\u043B\u0438 \u0445\u043E\u0440\u043E\u0448\u043E \u2014 \u043F\u043B\u0430\u0432\u043D\u044B\u0439 \u0441\u043F\u0443\u0441\u043A \u0432 \u043D\u043E\u043B\u044C \u0441 \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u043E\u043C. \u0410 \u0432\u043E\u0442 \u0447\u0443\u0442\u044C \u0432\u044B\u0448\u0435, \u0431\u043B\u0438\u0436\u0435 \u043A \u0422\u0438\u043C\u0438\u0440\u044F\u0437\u0435\u0432\u0430, \u0431\u043E\u0440\u0434\u044E\u0440 \u043E\u0441\u0442\u0430\u0432\u0438\u043B\u0438 6\u20137 \u0441\u043C, \u043A\u043E\u043B\u044F\u0441\u043A\u0430 \u0443\u043F\u0438\u0440\u0430\u0435\u0442\u0441\u044F.",
        hoursAfterPost: 8
      },
      {
        authorIndex: 2,
        content: "\u0421\u043E\u0433\u043B\u0430\u0441\u043D\u0430! \u0425\u043E\u0440\u043E\u0448\u043E \u0431\u044B \u043F\u0440\u0438\u043D\u0438\u043C\u0430\u0442\u044C \u0440\u0430\u0431\u043E\u0442\u044B \u0441 \u0443\u0447\u0430\u0441\u0442\u0438\u0435\u043C \u043C\u0430\u043C \u0441 \u043A\u043E\u043B\u044F\u0441\u043A\u0430\u043C\u0438 \u0438 \u043B\u044E\u0434\u0435\u0439 \u0441 \u043E\u0433\u0440\u0430\u043D\u0438\u0447\u0435\u043D\u043D\u043E\u0439 \u043C\u043E\u0431\u0438\u043B\u044C\u043D\u043E\u0441\u0442\u044C\u044E \u0434\u043E \u043F\u043E\u0434\u043F\u0438\u0441\u0430\u043D\u0438\u044F \u0430\u043A\u0442\u0430.",
        hoursAfterPost: 15
      }
    ]
  },
  {
    title: "\u0413\u0440\u044F\u0437\u044C \u0438 \u043E\u0442\u0441\u0443\u0442\u0441\u0442\u0432\u0438\u0435 \u0442\u0440\u043E\u0442\u0443\u0430\u0440\u0430 \u0432\u0434\u043E\u043B\u044C \u043D\u043E\u0432\u044B\u0445 \u0416\u041A \u0432 \u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u043E\u043C \u0440\u0430\u0439\u043E\u043D\u0435",
    content: "\u0414\u043E\u043C\u0430 \u0432 \u043C\u043A\u0440. \u0428\u0443\u0433\u044B\u043B\u0430 \u0438 \u0432\u0434\u043E\u043B\u044C \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0430 \u0410\u043B\u0430\u0442\u0430\u0443 \u0437\u0430\u0441\u0435\u043B\u0438\u043B\u0438, \u0430 \u043D\u043E\u0440\u043C\u0430\u043B\u044C\u043D\u044B\u0445 \u043F\u0435\u0448\u0435\u0445\u043E\u0434\u043D\u044B\u0445 \u0434\u043E\u0440\u043E\u0436\u0435\u043A \u0434\u043E \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0438 \u0434\u043E \u0441\u0438\u0445 \u043F\u043E\u0440 \u043D\u0435\u0442. \u041B\u044E\u0434\u0438 \u0438\u0434\u0443\u0442 \u043F\u043E \u043E\u0431\u043E\u0447\u0438\u043D\u0435 \u043F\u0440\u043E\u0435\u0437\u0436\u0435\u0439 \u0447\u0430\u0441\u0442\u0438 \u0438\u043B\u0438 \u043F\u043E \u0440\u0430\u0441\u043A\u0438\u0441\u0448\u0435\u0439 \u0433\u043B\u0438\u043D\u0435. \u041D\u0430\u043A\u0438\u043F\u0435\u043B\u043E \u2014 \u0441\u043A\u043E\u043B\u044C\u043A\u043E \u043C\u043E\u0436\u043D\u043E \u043E\u0431\u0435\u0449\u0430\u0442\u044C \u0431\u043B\u0430\u0433\u043E\u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u043D\u0430 \u0440\u0435\u043D\u0434\u0435\u0440\u0430\u0445?",
    topic_type: "complaint",
    district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439",
    authorIndex: 4,
    daysAgo: 2,
    matchIssueKeyword: "\u0428\u0443\u0433\u044B\u043B\u0430",
    likesCount: 5,
    replies: [
      {
        authorIndex: 2,
        content: "\u0412 \u041A\u0430\u043B\u043A\u0430\u043C\u0430\u043D\u0435 \u0430\u043D\u0430\u043B\u043E\u0433\u0438\u0447\u043D\u0430\u044F \u0441\u0438\u0442\u0443\u0430\u0446\u0438\u044F \u2014 \u043A \u043F\u043E\u043B\u0438\u043A\u043B\u0438\u043D\u0438\u043A\u0435 \u0438 \u043E\u0441\u0442\u0430\u043D\u043E\u0432\u043A\u0435 \u043D\u0435 \u043F\u0440\u043E\u0439\u0442\u0438 \u0432 \u0447\u0438\u0441\u0442\u043E\u0439 \u043E\u0431\u0443\u0432\u0438 \u043F\u043E\u0441\u043B\u0435 \u0434\u043E\u0436\u0434\u044F. \u041E\u0447\u0435\u043D\u044C \u043D\u0443\u0436\u0435\u043D \u0445\u043E\u0442\u044F \u0431\u044B \u0432\u0440\u0435\u043C\u0435\u043D\u043D\u044B\u0439 \u0430\u0441\u0444\u0430\u043B\u044C\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u043D\u044B\u0439 \u0442\u0440\u043E\u0442\u0443\u0430\u0440.",
        hoursAfterPost: 4
      }
    ]
  },
  {
    title: "\u041F\u043E\u043B\u043E\u0436\u0438\u0442\u0435\u043B\u044C\u043D\u044B\u0439 \u043F\u0440\u0438\u043C\u0435\u0440: \u0437\u0430 4 \u0434\u043D\u044F \u0432\u043E\u0441\u0441\u0442\u0430\u043D\u043E\u0432\u0438\u043B\u0438 \u0434\u0435\u0442\u0441\u043A\u0443\u044E \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0443 \u0438 \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0438 \u0432 \u0410\u043A\u0441\u0430\u0435",
    content: "\u0425\u043E\u0447\u0435\u0442\u0441\u044F \u043F\u043E\u0434\u0435\u043B\u0438\u0442\u044C\u0441\u044F \u043D\u0435 \u0442\u043E\u043B\u044C\u043A\u043E \u0436\u0430\u043B\u043E\u0431\u043E\u0439, \u043D\u043E \u0438 \u0445\u043E\u0440\u043E\u0448\u0438\u043C \u0440\u0435\u0437\u0443\u043B\u044C\u0442\u0430\u0442\u043E\u043C. \u041D\u0430 \u043F\u0440\u043E\u0448\u043B\u043E\u0439 \u043D\u0435\u0434\u0435\u043B\u0435 \u043E\u0442\u043C\u0435\u0442\u0438\u043B\u0438 \u0441\u043B\u043E\u043C\u0430\u043D\u043D\u044B\u0435 \u043A\u0430\u0447\u0435\u043B\u0438 \u0438 \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0438 \u0432\u043E \u0434\u0432\u043E\u0440\u0435 \u0410\u043A\u0441\u0430\u0439-2 \u2014 \u0441\u043E\u0441\u0435\u0434\u0438 \u043F\u043E\u0434\u0442\u0432\u0435\u0440\u0434\u0438\u043B\u0438 \u0437\u0430\u044F\u0432\u043A\u0443, \u0441\u0442\u0430\u0442\u0443\u0441 \u0431\u044B\u0441\u0442\u0440\u043E \u043F\u0435\u0440\u0435\u0448\u0435\u043B \u0432 \u0440\u0430\u0431\u043E\u0442\u0443, \u0438 \u0431\u0440\u0438\u0433\u0430\u0434\u0430 \u0437\u0430\u043C\u0435\u043D\u0438\u043B\u0430 \u043A\u0440\u0435\u043F\u043B\u0435\u043D\u0438\u044F \u0438 \u0434\u043E\u0441\u043A\u0438. \u0417\u043D\u0430\u0447\u0438\u0442, \u043A\u043E\u0433\u0434\u0430 \u0436\u0438\u0442\u0435\u043B\u0438 \u0430\u043A\u0442\u0438\u0432\u043D\u044B, \u0432\u0441\u0435 \u0440\u0435\u0430\u043B\u044C\u043D\u043E \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442!",
    topic_type: "discussion",
    district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439",
    authorIndex: 3,
    daysAgo: 6,
    matchIssueKeyword: "\u0410\u043A\u0441\u0430\u0439",
    likesCount: 5,
    replies: [
      {
        authorIndex: 0,
        content: "\u041A\u0440\u0443\u0442\u043E \u0432\u0438\u0434\u0435\u0442\u044C \u0440\u0435\u0430\u043B\u044C\u043D\u044B\u0435 \u0440\u0435\u0448\u0435\u043D\u043D\u044B\u0435 \u043A\u0435\u0439\u0441\u044B! \u042D\u0442\u043E \u043C\u043E\u0442\u0438\u0432\u0438\u0440\u0443\u0435\u0442 \u043D\u0435 \u043F\u0440\u043E\u0445\u043E\u0434\u0438\u0442\u044C \u043C\u0438\u043C\u043E, \u0430 \u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B \u0432\u043E \u0434\u0432\u043E\u0440\u0435.",
        hoursAfterPost: 5
      }
    ]
  },
  {
    title: "\u0421\u0438\u043B\u044C\u043D\u044B\u0439 \u0448\u0443\u043C \u0438 \u043F\u044B\u043B\u044C \u043E\u0442 \u043D\u043E\u0447\u043D\u044B\u0445 \u0434\u043E\u0440\u043E\u0436\u043D\u044B\u0445 \u0440\u0430\u0431\u043E\u0442 \u043D\u0430 \u043F\u0440\u043E\u0441\u043F\u0435\u043A\u0442\u0435 \u0421\u0443\u044E\u043D\u0431\u0430\u044F",
    content: "\u0421 \u043E\u0434\u043D\u043E\u0439 \u0441\u0442\u043E\u0440\u043E\u043D\u044B \u0445\u043E\u0440\u043E\u0448\u043E, \u0447\u0442\u043E \u0434\u043E\u0440\u043E\u0433\u0443 \u043D\u0430\u043A\u043E\u043D\u0435\u0446 \u0447\u0438\u043D\u044F\u0442, \u043D\u043E \u0444\u0440\u0435\u0437\u0430 \u0440\u0430\u0431\u043E\u0442\u0430\u0435\u0442 \u0432 2 \u0447\u0430\u0441\u0430 \u043D\u043E\u0447\u0438 \u043F\u0440\u044F\u043C\u043E \u043F\u043E\u0434 \u043E\u043A\u043D\u0430\u043C\u0438 \u0436\u0438\u043B\u044B\u0445 \u0434\u043E\u043C\u043E\u0432. \u041C\u043E\u0436\u0435\u0442 \u043A\u0442\u043E \u043F\u043E\u0434\u0441\u043A\u0430\u0436\u0435\u0442, \u0432 \u043A\u0430\u043A\u043E\u0435 \u0432\u0440\u0435\u043C\u044F \u043F\u043E \u043D\u043E\u0440\u043C\u0430\u0442\u0438\u0432\u0430\u043C \u0440\u0430\u0437\u0440\u0435\u0448\u0435\u043D\u044B \u0442\u0430\u043A\u0438\u0435 \u0440\u0430\u0431\u043E\u0442\u044B \u0432 \u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u043E\u043C \u0440\u0430\u0439\u043E\u043D\u0435?",
    topic_type: "question",
    district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439",
    authorIndex: 1,
    daysAgo: 3,
    likesCount: 3,
    replies: [
      {
        authorIndex: 4,
        content: "\u041F\u043E \u0437\u0430\u043A\u043E\u043D\u0443 \u043E \u0442\u0438\u0448\u0438\u043D\u0435 \u0448\u0443\u043C\u043D\u044B\u0435 \u0440\u0430\u0431\u043E\u0442\u044B \u0432 \u0436\u0438\u043B\u043E\u0439 \u0437\u043E\u043D\u0435 \u0437\u0430\u043F\u0440\u0435\u0449\u0435\u043D\u044B \u0441 22:00 \u0434\u043E 09:00, \u043A\u0440\u043E\u043C\u0435 \u0430\u0432\u0430\u0440\u0438\u0439\u043D\u044B\u0445 \u0441\u0438\u0442\u0443\u0430\u0446\u0438\u0439 (\u043F\u0440\u043E\u0440\u044B\u0432 \u0442\u0440\u0443\u0431 \u0438 \u0442.\u043F.). \u041F\u0440\u0438 \u043F\u043B\u0430\u043D\u043E\u0432\u043E\u043C \u0440\u0435\u043C\u043E\u043D\u0442\u0435 \u043C\u043E\u0436\u043D\u043E \u0444\u0438\u043A\u0441\u0438\u0440\u043E\u0432\u0430\u0442\u044C \u0432\u0438\u0434\u0435\u043E \u0438 \u043E\u0442\u043F\u0440\u0430\u0432\u043B\u044F\u0442\u044C \u0436\u0430\u043B\u043E\u0431\u0443.",
        hoursAfterPost: 3
      }
    ]
  }
];
function seedForumIfEmpty() {
  const existingCount = db.prepare("SELECT COUNT(*) as cnt FROM forum_posts").get();
  if (existingCount.cnt > 0) return;
  const insertAuthor = db.prepare(`
    INSERT OR IGNORE INTO users (name, email, password_hash, role, created_at)
    VALUES (?, ?, ?, 'citizen', datetime('now', '-20 days'))
  `);
  const demoResidents = [
    { name: "\u0410\u0439\u0433\u0435\u0440\u0438\u043C (\u0410\u043B\u043C\u0430\u043B\u044B)", email: "demo-author@qalafix.local" },
    { name: "\u0414\u0430\u043D\u0438\u044F\u0440 \u041A. (\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A)", email: "daniyar-demo@qalafix.local" },
    { name: "\u041C\u0430\u0434\u0438\u043D\u0430 \u0421. (\u041E\u0440\u0431\u0438\u0442\u0430)", email: "madina-demo@qalafix.local" },
    { name: "\u0422\u0438\u043C\u0443\u0440 \u0411. (\u041C\u0435\u0434\u0435\u0443)", email: "timur-demo@qalafix.local" },
    { name: "\u0415\u0440\u043B\u0430\u043D \u0410. (\u0410\u043A\u0441\u0430\u0439)", email: "erlan-demo@qalafix.local" }
  ];
  const userIds = [];
  for (const res of demoResidents) {
    insertAuthor.run(res.name, res.email, "DISABLED_DEMO_ACCOUNT");
    const row = db.prepare("SELECT id FROM users WHERE email = ?").get(res.email);
    userIds.push(row.id);
  }
  const findIssueStmt = db.prepare(
    "SELECT id FROM issues WHERE address LIKE ? OR title LIKE ? LIMIT 1"
  );
  const insertPost = db.prepare(`
    INSERT INTO forum_posts (
      title, content, topic_type, district, related_issue_id,
      user_id, demo_flag, pinned, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
  `);
  const insertReply = db.prepare(`
    INSERT INTO forum_replies (post_id, user_id, content, created_at)
    VALUES (?, ?, ?, ?)
  `);
  const insertLike = db.prepare(`
    INSERT OR IGNORE INTO forum_likes (post_id, user_id, created_at)
    VALUES (?, ?, ?)
  `);
  const forumTx = db.transaction(() => {
    for (const post of DEMO_FORUM_POSTS) {
      let relatedIssueId = null;
      if (post.matchIssueKeyword) {
        const found = findIssueStmt.get(
          `%${post.matchIssueKeyword}%`,
          `%${post.matchIssueKeyword}%`
        );
        if (found) relatedIssueId = found.id;
      }
      const createdAt = formatSqliteDateOffset(post.daysAgo);
      const lastReplyHours = post.replies.length > 0 ? post.replies[post.replies.length - 1].hoursAfterPost : 0;
      const updatedDate = new Date(
        Date.now() - post.daysAgo * 86400 * 1e3 + lastReplyHours * 3600 * 1e3
      );
      const updatedAt = updatedDate.toISOString().slice(0, 19).replace("T", " ");
      const authorId = userIds[post.authorIndex % userIds.length];
      const res = insertPost.run(
        post.title,
        post.content,
        post.topic_type,
        post.district,
        relatedIssueId,
        authorId,
        post.pinned ? 1 : 0,
        createdAt,
        updatedAt
      );
      const postId = Number(res.lastInsertRowid);
      for (const reply of post.replies) {
        const replyDate = new Date(
          Date.now() - post.daysAgo * 86400 * 1e3 + reply.hoursAfterPost * 3600 * 1e3
        );
        const replyAt = replyDate.toISOString().slice(0, 19).replace("T", " ");
        const replyUserId = userIds[reply.authorIndex % userIds.length];
        insertReply.run(postId, replyUserId, reply.content, replyAt);
      }
      const maxLikes = Math.min(post.likesCount, userIds.length);
      for (let i = 0; i < maxLikes; i++) {
        insertLike.run(postId, userIds[i], createdAt);
      }
    }
  });
  forumTx();
}

// server/queries.ts
var ALLOWED_CATEGORIES = [
  "roads",
  "lighting",
  "sidewalks",
  "cleanliness",
  "safety",
  "public_spaces",
  "other"
];
var ALLOWED_STATUSES = [
  "detected",
  "under_review",
  "accepted",
  "in_progress",
  "resolved",
  "rejected"
];
var ALLOWED_PRIORITIES = [
  "low",
  "medium",
  "high",
  "critical"
];
function haversineMeters(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const toRad = (deg) => deg * Math.PI / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}
function normalizeSearchText(str) {
  return str.toLowerCase().replace(/ё/g, "\u0435").trim();
}
var CATEGORY_SEARCH_ALIASES = {
  roads: "\u0434\u043E\u0440\u043E\u0433\u0438 \u0430\u0441\u0444\u0430\u043B\u044C\u0442 \u044F\u043C\u0430 \u0432\u044B\u0431\u043E\u0438\u043D\u0430 \u043F\u0440\u043E\u0435\u0437\u0436\u0430\u044F \u0447\u0430\u0441\u0442\u044C \u0442\u0440\u0430\u0441\u0441\u0430 \u043F\u0435\u0440\u0435\u043A\u0440\u0435\u0441\u0442\u043E\u043A",
  lighting: "\u043E\u0441\u0432\u0435\u0449\u0435\u043D\u0438\u0435 \u0444\u043E\u043D\u0430\u0440\u044C \u0441\u0432\u0435\u0442 \u0442\u0435\u043C\u043D\u043E\u0442\u0430 \u0441\u0442\u043E\u043B\u0431 \u0441\u0432\u0435\u0442\u0438\u043B\u044C\u043D\u0438\u043A \u043F\u0435\u0440\u0435\u0445\u043E\u0434",
  sidewalks: "\u0442\u0440\u043E\u0442\u0443\u0430\u0440 \u043F\u043B\u0438\u0442\u043A\u0430 \u0431\u043E\u0440\u0434\u044E\u0440 \u043F\u0435\u0448\u0435\u0445\u043E\u0434 \u043F\u0430\u043D\u0434\u0443\u0441 \u043A\u043E\u043B\u044F\u0441\u043A\u0430 \u0434\u043E\u0440\u043E\u0436\u043A\u0430",
  cleanliness: "\u0447\u0438\u0441\u0442\u043E\u0442\u0430 \u043C\u0443\u0441\u043E\u0440 \u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440 \u0441\u0432\u0430\u043B\u043A\u0430 \u0443\u0440\u043D\u0430 \u0430\u0440\u044B\u043A \u0432\u0435\u0442\u043A\u0438 \u0433\u0440\u044F\u0437\u044C",
  safety: "\u0431\u0435\u0437\u043E\u043F\u0430\u0441\u043D\u043E\u0441\u0442\u044C \u043B\u044E\u043A \u0437\u043D\u0430\u043A \u0441\u0432\u0435\u0442\u043E\u0444\u043E\u0440 \u043E\u0433\u0440\u0430\u0436\u0434\u0435\u043D\u0438\u0435 \u043F\u0435\u0440\u0435\u0445\u043E\u0434 \u043F\u0435\u0440\u0435\u043A\u0440\u0435\u0441\u0442\u043E\u043A",
  public_spaces: "\u043F\u0430\u0440\u043A \u0441\u043A\u0432\u0435\u0440 \u0441\u043A\u0430\u043C\u0435\u0439\u043A\u0430 \u043F\u043B\u043E\u0449\u0430\u0434\u043A\u0430 \u0444\u043E\u043D\u0442\u0430\u043D \u0434\u0432\u043E\u0440 \u0431\u043B\u0430\u0433\u043E\u0443\u0441\u0442\u0440\u043E\u0439\u0441\u0442\u0432\u043E",
  other: "\u0434\u0440\u0443\u0433\u043E\u0435 \u0438\u043D\u0444\u0440\u0430\u0441\u0442\u0440\u0443\u043A\u0442\u0443\u0440\u0430 \u0433\u043E\u0440\u043E\u0434"
};
function queryIssues(filters = {}) {
  const conditions = [];
  const params = [];
  if (filters.category && filters.category !== "all") {
    conditions.push("i.category = ?");
    params.push(filters.category);
  }
  if (filters.status && filters.status !== "all") {
    conditions.push("i.status = ?");
    params.push(filters.status);
  }
  if (filters.city && filters.city !== "all") {
    conditions.push("i.city = ?");
    params.push(filters.city);
  }
  if (filters.district && filters.district !== "all") {
    conditions.push("i.district = ?");
    params.push(filters.district);
  }
  if (typeof filters.userId === "number") {
    conditions.push("i.user_id = ?");
    params.push(filters.userId);
  }
  if (filters.dateFrom) {
    conditions.push("date(i.created_at) >= date(?)");
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    conditions.push("date(i.created_at) <= date(?)");
    params.push(filters.dateTo);
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db.prepare(
    `SELECT
        i.*,
        u.name as author_name,
        (SELECT COUNT(*) FROM issue_confirmations c WHERE c.issue_id = i.id) as confirmations_count
      FROM issues i
      LEFT JOIN users u ON u.id = i.user_id
      ${whereClause}
      ORDER BY i.created_at DESC, i.id DESC`
  ).all(...params);
  const allImages = db.prepare("SELECT * FROM issue_images ORDER BY id ASC").all();
  const imagesByIssue = /* @__PURE__ */ new Map();
  for (const img of allImages) {
    const list = imagesByIssue.get(img.issue_id) || [];
    list.push(img);
    imagesByIssue.set(img.issue_id, list);
  }
  const confirmedSet = /* @__PURE__ */ new Set();
  const subscribedSet = /* @__PURE__ */ new Set();
  if (typeof filters.viewerUserId === "number") {
    const confRows = db.prepare("SELECT issue_id FROM issue_confirmations WHERE user_id = ?").all(filters.viewerUserId);
    confRows.forEach((r) => confirmedSet.add(r.issue_id));
    const subRows = db.prepare("SELECT issue_id FROM issue_subscriptions WHERE user_id = ?").all(filters.viewerUserId);
    subRows.forEach((r) => subscribedSet.add(r.issue_id));
  }
  let mapped = rows.map((row) => ({
    ...row,
    demo_flag: Boolean(row.demo_flag),
    confirmations_count: Number(row.confirmations_count || 0),
    user_confirmed: confirmedSet.has(row.id),
    user_subscribed: subscribedSet.has(row.id),
    images: imagesByIssue.get(row.id) || []
  }));
  if (filters.search && filters.search.trim()) {
    const tokens = normalizeSearchText(filters.search).split(/[\s,]+/).filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      mapped = mapped.filter((item) => {
        const hay = normalizeSearchText(
          `${item.title} ${item.description} ${item.address} ${item.district} ${item.city} ${CATEGORY_SEARCH_ALIASES[item.category] || ""}`
        );
        return tokens.every((tok) => hay.includes(tok));
      });
    }
  }
  if (typeof filters.lat === "number" && typeof filters.lng === "number" && typeof filters.radiusMeters === "number" && filters.radiusMeters > 0) {
    mapped = mapped.filter(
      (item) => haversineMeters(
        filters.lat,
        filters.lng,
        item.latitude,
        item.longitude
      ) <= filters.radiusMeters
    );
  }
  return mapped;
}
function getIssueById(issueId, viewerUserId) {
  const row = db.prepare(
    `SELECT
        i.*,
        u.name as author_name,
        (SELECT COUNT(*) FROM issue_confirmations c WHERE c.issue_id = i.id) as confirmations_count
      FROM issues i
      LEFT JOIN users u ON u.id = i.user_id
      WHERE i.id = ?`
  ).get(issueId);
  if (!row) return null;
  const images = db.prepare("SELECT * FROM issue_images WHERE issue_id = ? ORDER BY id ASC").all(issueId);
  const history = db.prepare(
    `SELECT h.*, u.name as changed_by_name
       FROM issue_status_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.issue_id = ?
       ORDER BY h.created_at ASC, h.id ASC`
  ).all(issueId);
  const comments = db.prepare(
    `SELECT c.*, u.name as author_name, u.role as author_role
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.issue_id = ?
       ORDER BY c.created_at ASC, c.id ASC`
  ).all(issueId);
  let userConfirmed = false;
  let userSubscribed = false;
  if (typeof viewerUserId === "number") {
    userConfirmed = Boolean(
      db.prepare(
        "SELECT 1 FROM issue_confirmations WHERE issue_id = ? AND user_id = ?"
      ).get(issueId, viewerUserId)
    );
    userSubscribed = Boolean(
      db.prepare(
        "SELECT 1 FROM issue_subscriptions WHERE issue_id = ? AND user_id = ?"
      ).get(issueId, viewerUserId)
    );
  }
  return {
    ...row,
    demo_flag: Boolean(row.demo_flag),
    confirmations_count: Number(row.confirmations_count || 0),
    user_confirmed: userConfirmed,
    user_subscribed: userSubscribed,
    images,
    history,
    comments
  };
}
function tokenize(text) {
  return new Set(
    text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter((w) => w.length >= 3)
  );
}
function findDuplicateCandidates(params) {
  const all = queryIssues();
  const queryTokens = tokenize(`${params.title || ""} ${params.description || ""}`);
  const candidates = [];
  for (const item of all) {
    if (params.excludeId && item.id === params.excludeId) continue;
    if (item.status === "rejected") continue;
    const distance = Math.round(
      haversineMeters(
        params.latitude,
        params.longitude,
        item.latitude,
        item.longitude
      )
    );
    if (distance > 850) continue;
    let score = 0;
    if (distance <= 120) score += 0.55;
    else if (distance <= 350) score += 0.35;
    else score += 0.15;
    if (params.category && item.category === params.category) {
      score += 0.3;
    }
    const itemTokens = tokenize(`${item.title} ${item.description} ${item.address}`);
    if (queryTokens.size > 0 && itemTokens.size > 0) {
      let overlap = 0;
      for (const token of queryTokens) {
        if (itemTokens.has(token)) overlap++;
      }
      const ratio = overlap / Math.max(2, Math.min(queryTokens.size, 6));
      score += Math.min(0.25, ratio * 0.25);
    }
    if (score >= 0.4) {
      candidates.push({
        id: item.id,
        title: item.title,
        category: item.category,
        status: item.status,
        address: item.address,
        distance_meters: distance,
        similarity_score: Math.min(0.99, Number(score.toFixed(2))),
        demo_flag: item.demo_flag,
        image_url: item.images[0]?.image_url
      });
    }
  }
  return candidates.sort((a, b) => b.similarity_score - a.similarity_score || a.distance_meters - b.distance_meters).slice(0, 5);
}
function computeAnalytics(filters = {}) {
  const items = queryIssues(filters);
  const catMap = /* @__PURE__ */ new Map();
  ALLOWED_CATEGORIES.forEach((c) => catMap.set(c, 0));
  const districtMap = /* @__PURE__ */ new Map();
  const cityMap = /* @__PURE__ */ new Map();
  const dateMap = /* @__PURE__ */ new Map();
  const patternMap = /* @__PURE__ */ new Map();
  const hotspotMap = /* @__PURE__ */ new Map();
  let resolved = 0;
  let underReview = 0;
  let inProgress = 0;
  let detected = 0;
  let accepted = 0;
  let rejected = 0;
  let demoCount = 0;
  let realCount = 0;
  for (const item of items) {
    if (item.demo_flag) demoCount++;
    else realCount++;
    if (item.status === "resolved") resolved++;
    else if (item.status === "under_review") underReview++;
    else if (item.status === "in_progress") inProgress++;
    else if (item.status === "detected") detected++;
    else if (item.status === "accepted") accepted++;
    else if (item.status === "rejected") rejected++;
    catMap.set(item.category, (catMap.get(item.category) || 0) + 1);
    const dEntry = districtMap.get(item.district) || { count: 0, resolved: 0 };
    dEntry.count++;
    if (item.status === "resolved") dEntry.resolved++;
    districtMap.set(item.district, dEntry);
    cityMap.set(item.city, (cityMap.get(item.city) || 0) + 1);
    const day = item.created_at.slice(0, 10);
    const dateEntry = dateMap.get(day) || { count: 0, resolved: 0 };
    dateEntry.count++;
    if (item.status === "resolved") dateEntry.resolved++;
    dateMap.set(day, dateEntry);
    const pKey = `${item.category}::${item.district}`;
    const pEntry = patternMap.get(pKey) || {
      category: item.category,
      district: item.district,
      count: 0
    };
    pEntry.count++;
    patternMap.set(pKey, pEntry);
    const streetName = item.address.split(",")[0].trim() || item.district;
    const hKey = `${item.district}::${streetName}`;
    const hEntry = hotspotMap.get(hKey) || {
      district: item.district,
      street: streetName,
      count: 0,
      latSum: 0,
      lngSum: 0
    };
    hEntry.count++;
    hEntry.latSum += item.latitude;
    hEntry.lngSum += item.longitude;
    hotspotMap.set(hKey, hEntry);
  }
  return {
    total: items.length,
    resolved,
    underReview,
    inProgress: inProgress + accepted,
    detected,
    accepted,
    rejected,
    demoCount,
    realCount,
    citiesCount: cityMap.size,
    byCategory: Array.from(catMap.entries()).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count),
    byDistrict: Array.from(districtMap.entries()).map(([district, val]) => ({ district, ...val })).sort((a, b) => b.count - a.count),
    byCity: Array.from(cityMap.entries()).map(([city, count]) => ({ city, count })).sort((a, b) => b.count - a.count),
    byDate: Array.from(dateMap.entries()).map(([date, val]) => ({ date, ...val })).sort((a, b) => a.date.localeCompare(b.date)),
    hotspots: Array.from(hotspotMap.values()).map((h) => ({
      district: h.district,
      street: h.street,
      count: h.count,
      latitude: Number((h.latSum / h.count).toFixed(5)),
      longitude: Number((h.lngSum / h.count).toFixed(5))
    })).sort((a, b) => b.count - a.count).slice(0, 6),
    recurringPatterns: Array.from(patternMap.values()).filter((p) => p.count >= 2).sort((a, b) => b.count - a.count).slice(0, 6)
  };
}
function matchIssuesForAssistant(question) {
  const q = normalizeSearchText(question);
  const all = queryIssues();
  const streetKeywords = [
    "\u0430\u0431\u0430\u044F",
    "abay",
    "\u0441\u0430\u0442\u043F\u0430\u0435\u0432",
    "satpayev",
    "\u0442\u043E\u043B\u0435 \u0431\u0438",
    "tole bi",
    "\u043D\u0430\u0437\u0430\u0440\u0431\u0430\u0435\u0432",
    "nazarbayev",
    "\u0434\u043E\u0441\u0442\u044B\u043A",
    "dostyk",
    "\u0430\u043B\u044C-\u0444\u0430\u0440\u0430\u0431\u0438",
    "al-farabi",
    "\u0442\u0438\u043C\u0438\u0440\u044F\u0437\u0435\u0432",
    "\u0440\u043E\u0437\u044B\u0431\u0430\u043A\u0438\u0435\u0432",
    "\u0436\u0430\u043D\u0434\u043E\u0441\u043E\u0432",
    "\u0440\u0430\u0439\u044B\u043C\u0431\u0435\u043A",
    "\u0433\u043E\u0433\u043E\u043B",
    "\u0436\u0438\u0431\u0435\u043A \u0436\u043E\u043B\u044B",
    "\u0430\u0440\u0431\u0430\u0442",
    "\u0441\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D",
    "\u043C\u043E\u043C\u044B\u0448\u0443\u043B\u044B",
    "\u0441\u0443\u044E\u043D\u0431\u0430",
    "\u043C\u0430\u0439\u043B\u0438\u043D",
    "\u0440\u044B\u0441\u043A\u0443\u043B\u043E\u0432",
    "\u0441\u0430\u0438\u043D",
    "\u043E\u0440\u0431\u0438\u0442",
    "\u0441\u0430\u043C\u0430\u043B",
    "\u0430\u0439\u043D\u0430\u0431\u0443\u043B\u0430\u043A",
    "\u043A\u0430\u043B\u043A\u0430\u043C\u0430\u043D",
    "\u0448\u0443\u0433\u044B\u043B\u0430",
    "\u0448\u0430\u043B\u044F\u043F\u0438\u043D",
    "\u043C\u0430\u043A\u0430\u0442\u0430\u0435\u0432",
    "\u043F\u0430\u043D\u0444\u0438\u043B\u043E\u0432",
    "\u0430\u0431\u044B\u043B\u0430\u0439",
    "\u0431\u0435\u043A\u043C\u0430\u0445\u0430\u043D\u043E\u0432",
    "\u0431\u043E\u0433\u0435\u043D\u0431\u0430\u0439",
    "\u043A\u0430\u0431\u0430\u043D\u0431\u0430\u0439",
    "\u043A\u0443\u0440\u043C\u0430\u043D\u0433\u0430\u0437\u044B",
    "\u0436\u0430\u0440\u043E\u043A\u043E\u0432",
    "\u0430\u0442\u0430\u043A\u0435\u043D\u0442",
    "\u0432\u043E\u043A\u0437\u0430\u043B",
    "\u0430\u044D\u0440\u043E\u043F\u043E\u0440\u0442",
    "\u0430\u043B\u043C\u0430\u0442\u044B \u0430\u0440\u0435\u043D\u0430",
    "\u0442\u0430\u0441\u0442\u0430\u043A",
    "\u043C\u0430\u043C\u044B\u0440",
    "\u0448\u0430\u043D\u044B\u0440\u0430\u043A"
  ];
  const districtKeywords = [
    "\u0430\u043B\u043C\u0430\u043B\u0438\u043D",
    "\u0431\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A",
    "\u043C\u0435\u0434\u0435\u0443",
    "\u0430\u0443\u044D\u0437\u043E\u0432",
    "\u0436\u0435\u0442\u044B\u0441\u0443",
    "\u0430\u043B\u0430\u0442\u0430\u0443",
    "\u043D\u0430\u0443\u0440\u044B\u0437\u0431\u0430",
    "\u0442\u0443\u0440\u043A\u0441\u0438\u0431"
  ];
  const cityKeywords = [
    { key: "\u0430\u043B\u043C\u0430\u0442\u044B", value: "\u0410\u043B\u043C\u0430\u0442\u044B" },
    { key: "almaty", value: "\u0410\u043B\u043C\u0430\u0442\u044B" }
  ];
  const categoryKeywords = [
    { keys: ["\u0434\u043E\u0440\u043E\u0433", "\u044F\u043C\u0430", "\u0432\u044B\u0431\u043E\u0438\u043D", "\u0430\u0441\u0444\u0430\u043B\u044C\u0442", "road", "\u0436\u043E\u043B"], cat: "roads" },
    { keys: ["\u043E\u0441\u0432\u0435\u0449", "\u0444\u043E\u043D\u0430\u0440", "\u0441\u0432\u0435\u0442", "\u0442\u0435\u043C\u043D", "light", "\u0436\u0430\u0440\u044B\u049B"], cat: "lighting" },
    { keys: ["\u0442\u0440\u043E\u0442\u0443\u0430\u0440", "\u043F\u043B\u0438\u0442\u043A", "\u043F\u0435\u0448\u0435\u0445\u043E\u0434", "\u0431\u043E\u0440\u0434\u044E\u0440", "sidewalk", "\u0436\u0430\u044F\u0443"], cat: "sidewalks" },
    { keys: ["\u043C\u0443\u0441\u043E\u0440", "\u0447\u0438\u0441\u0442\u043E\u0442", "\u043A\u043E\u043D\u0442\u0435\u0439\u043D\u0435\u0440", "\u0433\u0440\u044F\u0437", "\u0430\u0440\u044B\u043A", "trash", "clean", "\u049B\u043E\u049B\u044B\u0441"], cat: "cleanliness" },
    { keys: ["\u0431\u0435\u0437\u043E\u043F\u0430\u0441", "\u0437\u043D\u0430\u043A", "\u043B\u044E\u043A", "\u043E\u0433\u0440\u0430\u0436\u0434", "\u043B\u0438\u0432\u043D\u0435\u0432", "safety", "\u049B\u0430\u0443\u0456\u043F"], cat: "safety" },
    { keys: ["\u043F\u0430\u0440\u043A", "\u0441\u043A\u0432\u0435\u0440", "\u0441\u043A\u0430\u043C\u0435\u0439\u043A", "\u043F\u043B\u043E\u0449\u0430\u0434", "park", "\u0441\u0430\u044F\u0431\u0430\u049B"], cat: "public_spaces" }
  ];
  const statusKeywords = [
    { keys: ["\u0440\u0435\u0448\u0435\u043D", "\u0438\u0441\u043F\u0440\u0430\u0432\u043B", "\u0432\u044B\u043F\u043E\u043B\u043D", "resolved", "\u0448\u0435\u0448\u0456\u043B"], status: "resolved" },
    { keys: ["\u043F\u0440\u043E\u0432\u0435\u0440\u043A", "review", "\u0442\u0435\u043A\u0441\u0435\u0440"], status: "under_review" },
    { keys: ["\u0440\u0430\u0431\u043E\u0442", "\u0443\u0441\u0442\u0440\u0430\u043D\u0435\u043D", "progress", "\u0436\u04B1\u043C\u044B\u0441"], status: "in_progress" },
    { keys: ["\u043F\u0440\u0438\u043D\u044F\u0442", "accepted", "\u049B\u0430\u0431\u044B\u043B"], status: "accepted" },
    { keys: ["\u043E\u0431\u043D\u0430\u0440\u0443\u0436", "\u043D\u043E\u0432", "detected", "\u0430\u043D\u044B\u049B\u0442\u0430\u043B"], status: "detected" }
  ];
  let filtered = all;
  const matchedCity = cityKeywords.find((c) => q.includes(c.key));
  if (matchedCity) {
    filtered = filtered.filter((i) => i.city === matchedCity.value);
  }
  const matchedStreet = streetKeywords.find((s) => q.includes(s));
  if (matchedStreet) {
    filtered = filtered.filter(
      (i) => i.address.toLowerCase().includes(matchedStreet) || i.title.toLowerCase().includes(matchedStreet)
    );
  }
  const matchedDistrict = districtKeywords.find((d) => q.includes(d));
  if (matchedDistrict) {
    filtered = filtered.filter(
      (i) => i.district.toLowerCase().includes(matchedDistrict)
    );
  }
  const matchedCat = categoryKeywords.find(
    (c) => c.keys.some((k) => q.includes(k))
  );
  if (matchedCat) {
    filtered = filtered.filter((i) => i.category === matchedCat.cat);
  }
  const matchedStatus = statusKeywords.find(
    (s) => s.keys.some((k) => q.includes(k))
  );
  if (matchedStatus) {
    filtered = filtered.filter((i) => i.status === matchedStatus.status);
  }
  if (q.includes("\u043D\u0435 \u0440\u0435\u0448\u0435\u043D") || q.includes("\u043D\u0435\u0440\u0435\u0448\u0435\u043D") || q.includes("unresolved") || q.includes("\u0430\u043A\u0442\u0438\u0432\u043D")) {
    filtered = filtered.filter((i) => i.status !== "resolved" && i.status !== "rejected");
  }
  return filtered;
}
function getUserNotifications(userId) {
  return db.prepare(
    `SELECT n.*, i.title as issue_title
       FROM notifications n
       LEFT JOIN issues i ON i.id = n.issue_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 50`
  ).all(userId).map((r) => ({
    ...r,
    read_status: Boolean(r.read_status)
  }));
}
var ALLOWED_FORUM_TOPICS = [
  "complaint",
  "discussion",
  "proposal",
  "question"
];
function queryForumPosts(filters = {}) {
  const conditions = [];
  const params = [];
  if (filters.topic_type && filters.topic_type !== "all" && ALLOWED_FORUM_TOPICS.includes(filters.topic_type)) {
    conditions.push("fp.topic_type = ?");
    params.push(filters.topic_type);
  }
  if (filters.district && filters.district !== "all") {
    conditions.push("fp.district = ?");
    params.push(filters.district);
  }
  if (filters.related_issue_id && Number.isInteger(filters.related_issue_id)) {
    conditions.push("fp.related_issue_id = ?");
    params.push(filters.related_issue_id);
  }
  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
  const rows = db.prepare(
    `SELECT
        fp.*,
        u.name as author_name,
        u.role as author_role,
        i.title as related_issue_title,
        i.category as related_issue_category,
        i.status as related_issue_status,
        i.address as related_issue_address,
        i.district as related_issue_district,
        (SELECT COUNT(*) FROM forum_likes fl WHERE fl.post_id = fp.id) as likes_count,
        (SELECT COUNT(*) FROM forum_replies fr WHERE fr.post_id = fp.id) as replies_count
      FROM forum_posts fp
      JOIN users u ON u.id = fp.user_id
      LEFT JOIN issues i ON i.id = fp.related_issue_id
      ${whereClause}
      ORDER BY fp.pinned DESC, fp.updated_at DESC, fp.id DESC`
  ).all(...params);
  const likedSet = /* @__PURE__ */ new Set();
  if (typeof filters.viewerUserId === "number") {
    const likedRows = db.prepare("SELECT post_id FROM forum_likes WHERE user_id = ?").all(filters.viewerUserId);
    likedRows.forEach((r) => likedSet.add(r.post_id));
  }
  let mapped = rows.map((row) => ({
    id: row.id,
    title: row.title,
    content: row.content,
    topic_type: row.topic_type,
    district: row.district,
    related_issue_id: row.related_issue_id ?? null,
    related_issue_title: row.related_issue_title ?? null,
    related_issue_category: row.related_issue_category ?? null,
    related_issue_status: row.related_issue_status ?? null,
    related_issue_address: row.related_issue_address ?? null,
    related_issue_district: row.related_issue_district ?? null,
    user_id: row.user_id,
    author_name: row.author_name,
    author_role: row.author_role,
    demo_flag: Boolean(row.demo_flag),
    pinned: Boolean(row.pinned),
    likes_count: Number(row.likes_count || 0),
    replies_count: Number(row.replies_count || 0),
    user_liked: likedSet.has(row.id),
    created_at: row.created_at,
    updated_at: row.updated_at
  }));
  if (filters.search && filters.search.trim()) {
    const tokens = normalizeSearchText(filters.search).split(/[\s,]+/).filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      mapped = mapped.filter((post) => {
        const hay = normalizeSearchText(
          `${post.title} ${post.content} ${post.district} ${post.author_name} ${post.related_issue_title || ""}`
        );
        return tokens.every((tok) => hay.includes(tok));
      });
    }
  }
  if (filters.sort === "popular") {
    mapped.sort((a, b) => b.likes_count - a.likes_count || b.id - a.id);
  } else if (filters.sort === "discussed") {
    mapped.sort((a, b) => b.replies_count - a.replies_count || b.id - a.id);
  }
  return mapped;
}
function getForumPostById(postId, viewerUserId) {
  const row = db.prepare(
    `SELECT
        fp.*,
        u.name as author_name,
        u.role as author_role,
        i.title as related_issue_title,
        i.category as related_issue_category,
        i.status as related_issue_status,
        i.address as related_issue_address,
        i.district as related_issue_district,
        (SELECT COUNT(*) FROM forum_likes fl WHERE fl.post_id = fp.id) as likes_count,
        (SELECT COUNT(*) FROM forum_replies fr WHERE fr.post_id = fp.id) as replies_count
      FROM forum_posts fp
      JOIN users u ON u.id = fp.user_id
      LEFT JOIN issues i ON i.id = fp.related_issue_id
      WHERE fp.id = ?`
  ).get(postId);
  if (!row) return null;
  const replies = db.prepare(
    `SELECT fr.*, u.name as author_name, u.role as author_role
       FROM forum_replies fr
       JOIN users u ON u.id = fr.user_id
       WHERE fr.post_id = ?
       ORDER BY fr.created_at ASC, fr.id ASC`
  ).all(postId);
  let userLiked = false;
  if (typeof viewerUserId === "number") {
    userLiked = Boolean(
      db.prepare("SELECT 1 FROM forum_likes WHERE post_id = ? AND user_id = ?").get(postId, viewerUserId)
    );
  }
  return {
    id: row.id,
    title: row.title,
    content: row.content,
    topic_type: row.topic_type,
    district: row.district,
    related_issue_id: row.related_issue_id ?? null,
    related_issue_title: row.related_issue_title ?? null,
    related_issue_category: row.related_issue_category ?? null,
    related_issue_status: row.related_issue_status ?? null,
    related_issue_address: row.related_issue_address ?? null,
    related_issue_district: row.related_issue_district ?? null,
    user_id: row.user_id,
    author_name: row.author_name,
    author_role: row.author_role,
    demo_flag: Boolean(row.demo_flag),
    pinned: Boolean(row.pinned),
    likes_count: Number(row.likes_count || 0),
    replies_count: Number(row.replies_count || 0),
    user_liked: userLiked,
    created_at: row.created_at,
    updated_at: row.updated_at,
    replies
  };
}
function getForumPostByIssueId(issueId, viewerUserId) {
  const row = db.prepare(
    "SELECT id FROM forum_posts WHERE related_issue_id = ? ORDER BY pinned DESC, updated_at DESC LIMIT 1"
  ).get(issueId);
  if (!row) return null;
  return getForumPostById(row.id, viewerUserId);
}

// server/ai.ts
import { GoogleGenAI as GoogleGenAI2, Type } from "@google/genai";
var AiNotConfiguredError = class extends Error {
  constructor() {
    super("GEMINI_API_KEY is not configured on the server.");
    this.name = "AiNotConfiguredError";
  }
};
function getClient() {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiNotConfiguredError();
  }
  return new GoogleGenAI2({
    apiKey,
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build"
      }
    }
  });
}
function languageName(lang) {
  if (lang === "kz") return "Kazakh (\u049A\u0430\u0437\u0430\u049B\u0448\u0430)";
  if (lang === "en") return "English";
  return "Russian (\u0420\u0443\u0441\u0441\u043A\u0438\u0439)";
}
async function analyzeIssuePhoto(base64Data, mimeType, lang = "ru") {
  const ai = getClient();
  const targetLang = languageName(lang);
  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: {
      parts: [
        {
          inlineData: {
            mimeType,
            data: base64Data
          }
        },
        {
          text: `Analyze this urban infrastructure photograph for a civic issue reporting platform in Kazakhstan (QalaFix KZ).
Respond strictly in ${targetLang}.
Return structured JSON describing:
- issueType: concise classification of what is visible
- category: strictly one of ['roads', 'lighting', 'sidewalks', 'cleanliness', 'safety', 'public_spaces', 'other']
- title: concise clear title (max 80 chars)
- description: factual, neutral, verifiable 2-3 sentence description of what is visible and why inspection may be needed. NEVER state that the issue is officially confirmed or verified by authorities. Use careful phrasing like "\u043D\u0430 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u0438 \u0437\u0430\u043C\u0435\u0442\u043D\u043E..." / "\u0440\u0435\u043A\u043E\u043C\u0435\u043D\u0434\u0443\u0435\u0442\u0441\u044F \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0430 \u0441\u043E\u0441\u0442\u043E\u044F\u043D\u0438\u044F \u0443\u0447\u0430\u0441\u0442\u043A\u0430".
- preliminarySeverity: short label in ${targetLang} (e.g. "\u0421\u0440\u0435\u0434\u043D\u044F\u044F \u043F\u0440\u0435\u0434\u0432\u0430\u0440\u0438\u0442\u0435\u043B\u044C\u043D\u0430\u044F \u0441\u0435\u0440\u044C\u0451\u0437\u043D\u043E\u0441\u0442\u044C")
- preliminaryPriority: strictly one of ['low', 'medium', 'high', 'critical'] as a preliminary estimate
- duplicateHints: 2-3 short search keywords in ${targetLang} useful for checking similar nearby issues
- disclaimer: a 1-sentence note in ${targetLang} stating this is an automated preliminary AI assessment requiring human/admin verification.`
        }
      ]
    },
    config: {
      systemInstruction: "You are an urban infrastructure computer-vision assistant for QalaFix KZ. Provide factual, verifiable preliminary observations only. Never claim official confirmation.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          issueType: { type: Type.STRING },
          category: { type: Type.STRING },
          title: { type: Type.STRING },
          description: { type: Type.STRING },
          preliminarySeverity: { type: Type.STRING },
          preliminaryPriority: { type: Type.STRING },
          duplicateHints: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          },
          disclaimer: { type: Type.STRING }
        },
        required: [
          "issueType",
          "category",
          "title",
          "description",
          "preliminarySeverity",
          "preliminaryPriority",
          "duplicateHints",
          "disclaimer"
        ]
      }
    }
  });
  const raw = (response.text ?? "{}").trim();
  const parsed = JSON.parse(raw);
  const allowedCategories = /* @__PURE__ */ new Set([
    "roads",
    "lighting",
    "sidewalks",
    "cleanliness",
    "safety",
    "public_spaces",
    "other"
  ]);
  const allowedPriorities = /* @__PURE__ */ new Set(["low", "medium", "high", "critical"]);
  return {
    issueType: parsed.issueType || "",
    category: allowedCategories.has(parsed.category) ? parsed.category : "other",
    title: parsed.title || "",
    description: parsed.description || "",
    preliminarySeverity: parsed.preliminarySeverity || "",
    preliminaryPriority: allowedPriorities.has(parsed.preliminaryPriority) ? parsed.preliminaryPriority : "medium",
    duplicateHints: Array.isArray(parsed.duplicateHints) ? parsed.duplicateHints.slice(0, 4) : [],
    disclaimer: parsed.disclaimer || ""
  };
}
async function generateAnalyticsInsights(overview, lang = "ru") {
  const ai = getClient();
  const targetLang = languageName(lang);
  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: `You are analyzing urban issue database metrics from QalaFix KZ.
Respond in ${targetLang}.
STRICT RULE: Only cite numbers, categories, districts, cities, and patterns that explicitly exist in the JSON data below. Never invent any statistics or external numbers. Explicitly note when demo records are included (${overview.demoCount} demo vs ${overview.realCount} citizen records).

Database Metrics JSON:
${JSON.stringify(overview)}`,
    config: {
      systemInstruction: "Provide concise, factual analytical takeaways strictly grounded in the provided JSON database metrics.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: { type: Type.STRING },
          insights: {
            type: Type.ARRAY,
            items: { type: Type.STRING }
          }
        },
        required: ["summary", "insights"]
      }
    }
  });
  const raw = (response.text ?? "{}").trim();
  const parsed = JSON.parse(raw);
  return {
    summary: parsed.summary || "",
    insights: Array.isArray(parsed.insights) ? parsed.insights : []
  };
}
async function askCityAssistant(question, matchedIssues, overview, lang = "ru") {
  const ai = getClient();
  const targetLang = languageName(lang);
  const compactIssues = matchedIssues.slice(0, 25).map((issue) => ({
    id: issue.id,
    title: issue.title,
    category: issue.category,
    status: issue.status,
    priority: issue.priority,
    city: issue.city,
    district: issue.district,
    address: issue.address,
    created_at: issue.created_at,
    demo_flag: issue.demo_flag,
    confirmations_count: issue.confirmations_count
  }));
  const response = await ai.models.generateContent({
    model: "gemini-4-hydrogen",
    contents: `User question: "${question}"
Respond strictly in ${targetLang}.
STRICT GROUNDING RULES:
1. Answer ONLY using the matched issues and aggregate database stats below.
2. NEVER invent addresses, counts, issues, or official confirmations that are not present in the JSON below.
3. If an issue has demo_flag=true, clearly mention that it is a demonstration record (\u0442\u0435\u0441\u0442\u043E\u0432\u0430\u044F/\u0434\u0435\u043C\u043E\u043D\u0441\u0442\u0440\u0430\u0446\u0438\u043E\u043D\u043D\u0430\u044F \u0437\u0430\u043F\u0438\u0441\u044C), not an official municipal status.
4. If no matching records are found for the user's filter, clearly state that there are 0 matching records in the database.
5. In referencedIssueIds, list only IDs from the matched issues array that you directly cite.

Aggregate Stats:
${JSON.stringify({
      total: overview.total,
      resolved: overview.resolved,
      underReview: overview.underReview,
      inProgress: overview.inProgress,
      detected: overview.detected,
      accepted: overview.accepted,
      demoCount: overview.demoCount,
      realCount: overview.realCount,
      byCategory: overview.byCategory,
      byDistrict: overview.byDistrict
    })}

Matched Issues from Database:
${JSON.stringify(compactIssues)}`,
    config: {
      systemInstruction: "You are the QalaFix KZ AI City Assistant. You answer residents and analysts strictly based on retrieved database records without hallucinating any data.",
      responseMimeType: "application/json",
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          answer: { type: Type.STRING },
          referencedIssueIds: {
            type: Type.ARRAY,
            items: { type: Type.INTEGER }
          }
        },
        required: ["answer", "referencedIssueIds"]
      }
    }
  });
  const raw = (response.text ?? "{}").trim();
  const parsed = JSON.parse(raw);
  const validIds = new Set(compactIssues.map((i) => i.id));
  return {
    answer: parsed.answer || "",
    referencedIssueIds: Array.isArray(parsed.referencedIssueIds) ? parsed.referencedIssueIds.filter((id) => validIds.has(id)) : []
  };
}

// server.ts
initDatabase();
seedDemoDataIfEmpty();
seedForumIfEmpty();
var uploadsDir2 = process.env.QALAFIX_UPLOADS_PATH ? path3.resolve(process.env.QALAFIX_UPLOADS_PATH) : path3.resolve(process.cwd(), "uploads");
if (!fs3.existsSync(uploadsDir2)) {
  fs3.mkdirSync(uploadsDir2, { recursive: true });
}
var upload2 = multer2({
  storage: multer2.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 }
});
var ALLOWED_IMAGE_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp"
};
function validImageBytes(file) {
  const bytes = file.buffer;
  if (file.mimetype === "image/jpeg") return bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (file.mimetype === "image/png") return bytes.length > 8 && bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  if (file.mimetype === "image/webp") return bytes.length > 12 && bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP";
  return false;
}
function saveUploadedImage(file) {
  const ext = ALLOWED_IMAGE_MIME[file.mimetype];
  if (!ext || !validImageBytes(file)) {
    throw new Error("\u041F\u043E\u0434\u0434\u0435\u0440\u0436\u0438\u0432\u0430\u044E\u0442\u0441\u044F \u0442\u043E\u043B\u044C\u043A\u043E \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F JPEG, PNG \u0438\u043B\u0438 WebP.");
  }
  const filename = `${crypto4.randomUUID()}${ext}`;
  const targetPath = path3.resolve(uploadsDir2, filename);
  if (!targetPath.startsWith(uploadsDir2 + path3.sep)) {
    throw new Error("\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B\u0439 \u043F\u0443\u0442\u044C \u0441\u043E\u0445\u0440\u0430\u043D\u0435\u043D\u0438\u044F \u0444\u0430\u0439\u043B\u0430.");
  }
  fs3.writeFileSync(targetPath, file.buffer);
  return `/uploads/${filename}`;
}
var LOCAL_KAZAKHSTAN_STREETS = [
  // 8 районов Алматы
  { name: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2538, lng: 76.9255, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2185, lng: 76.9125, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2395, lng: 76.9715, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2305, lng: 76.8465, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2835, lng: 76.9125, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2845, lng: 76.8245, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2045, lng: 76.8145, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439" },
  { name: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439 \u0440\u0430\u0439\u043E\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3145, lng: 76.9565, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439" },
  // Ключевые проспекты, улицы, трассы и ориентиры Алматы
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2401, lng: 76.9125, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u0430\u044F \u2014 \u0443\u043B. \u0411\u0430\u0439\u0442\u0443\u0440\u0441\u044B\u043D\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2403, lng: 76.9278, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0421\u0430\u0442\u043F\u0430\u0435\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2356, lng: 76.9125, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0422\u043E\u043B\u0435 \u0431\u0438, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2528, lng: 76.9154, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u041D\u0430\u0437\u0430\u0440\u0431\u0430\u0435\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2498, lng: 76.9465, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0414\u043E\u0441\u0442\u044B\u043A, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2448, lng: 76.9562, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u043B\u044C-\u0424\u0430\u0440\u0430\u0431\u0438, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2238, lng: 76.9421, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0412\u041E\u0410\u0414 (\u0412\u043E\u0441\u0442\u043E\u0447\u043D\u0430\u044F \u043E\u0431\u044A\u0435\u0437\u0434\u043D\u0430\u044F \u0430\u0432\u0442\u043E\u0434\u043E\u0440\u043E\u0433\u0430), \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2465, lng: 76.9825, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0422\u0438\u043C\u0438\u0440\u044F\u0437\u0435\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2264, lng: 76.9182, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0420\u043E\u0437\u044B\u0431\u0430\u043A\u0438\u0435\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2082, lng: 76.8924, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0416\u0430\u043D\u0434\u043E\u0441\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2221, lng: 76.8835, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0420\u0430\u0439\u044B\u043C\u0431\u0435\u043A\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2712, lng: 76.9122, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0421\u0435\u0439\u0444\u0443\u043B\u043B\u0438\u043D\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2654, lng: 76.9334, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u0431\u044B\u043B\u0430\u0439 \u0445\u0430\u043D\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2582, lng: 76.9408, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0416\u0438\u0431\u0435\u043A \u0416\u043E\u043B\u044B (\u0410\u0440\u0431\u0430\u0442), \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2618, lng: 76.9412, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u041F\u0430\u043D\u0444\u0438\u043B\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2554, lng: 76.9438, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0413\u043E\u0433\u043E\u043B\u044F, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2586, lng: 76.9385, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u041C\u0430\u043A\u0430\u0442\u0430\u0435\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2648, lng: 76.9462, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u041A\u0430\u0431\u0430\u043D\u0431\u0430\u0439 \u0431\u0430\u0442\u044B\u0440\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2492, lng: 76.9355, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0411\u043E\u0433\u0435\u043D\u0431\u0430\u0439 \u0431\u0430\u0442\u044B\u0440\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2518, lng: 76.9312, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u041A\u0443\u0440\u043C\u0430\u043D\u0433\u0430\u0437\u044B, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2452, lng: 76.9295, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0416\u0430\u0440\u043E\u043A\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2295, lng: 76.9012, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0410\u0443\u044D\u0437\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2375, lng: 76.9045, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0413\u0430\u0433\u0430\u0440\u0438\u043D\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2242, lng: 76.8975, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0428\u0430\u043B\u044F\u043F\u0438\u043D\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2192, lng: 76.8542, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0421\u0430\u0438\u043D\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2345, lng: 76.8492, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u041C\u043E\u043C\u044B\u0448\u0443\u043B\u044B, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2748, lng: 76.8295, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0420\u044B\u0441\u043A\u0443\u043B\u0431\u0435\u043A\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2085, lng: 76.8765, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0420\u044B\u0441\u043A\u0443\u043B\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2835, lng: 76.9218, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0421\u0443\u044E\u043D\u0431\u0430\u044F, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3145, lng: 76.9612, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0411\u0435\u043A\u043C\u0430\u0445\u0430\u043D\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3328, lng: 76.9682, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u041C\u0430\u0439\u043B\u0438\u043D\u0430 / \u0410\u044D\u0440\u043E\u043F\u043E\u0440\u0442, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3368, lng: 76.9942, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0421\u0435\u0432\u0435\u0440\u043D\u043E\u0435 \u041A\u043E\u043B\u044C\u0446\u043E, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3095, lng: 76.9062, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0423\u043B\u0438\u0446\u0430 \u0410\u0448\u0438\u043C\u043E\u0432\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2175, lng: 76.8178, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0440\u043E\u0441\u043F\u0435\u043A\u0442 \u0410\u043B\u0430\u0442\u0430\u0443, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2042, lng: 76.8095, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u041E\u0440\u0431\u0438\u0442\u0430 1-4, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2014, lng: 76.8855, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0421\u0430\u043C\u0430\u043B 1-3, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2292, lng: 76.9541, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u041C\u0430\u043C\u044B\u0440, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2182, lng: 76.8425, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0422\u0430\u0443\u0433\u0443\u043B\u044C, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2135, lng: 76.8685, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0410\u043A\u0441\u0430\u0439, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2342, lng: 76.8345, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0416\u0435\u0442\u044B\u0441\u0443, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2248, lng: 76.8412, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0422\u0430\u0441\u0442\u0430\u043A, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2562, lng: 76.8842, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0410\u0439\u043D\u0430\u0431\u0443\u043B\u0430\u043A, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3012, lng: 76.9165, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0428\u0430\u043D\u044B\u0440\u0430\u043A, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3065, lng: 76.8485, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u041D\u0443\u0440\u043A\u0435\u043D\u0442 / \u0410\u043B\u043C\u0430\u0442\u044B \u0410\u0440\u0435\u043D\u0430", lat: 43.2662, lng: 76.8142, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0421\u0430\u044F\u043B\u044B / \u0410\u043A\u0431\u0443\u043B\u0430\u043A, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2815, lng: 76.8365, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u0428\u0443\u0433\u044B\u043B\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2042, lng: 76.8095, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u043A\u0440. \u041A\u0430\u043B\u043A\u0430\u043C\u0430\u043D, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2215, lng: 76.8195, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439" },
  { name: "\u041F\u0430\u0440\u043A \u041F\u0435\u0440\u0432\u043E\u0433\u043E \u041F\u0440\u0435\u0437\u0438\u0434\u0435\u043D\u0442\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.1942, lng: 76.8892, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0426\u0435\u043D\u0442\u0440\u0430\u043B\u044C\u043D\u044B\u0439 \u043F\u0430\u0440\u043A \u043A\u0443\u043B\u044C\u0442\u0443\u0440\u044B \u0438 \u043E\u0442\u0434\u044B\u0445\u0430, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2624, lng: 76.9688, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u0411\u043E\u0442\u0430\u043D\u0438\u0447\u0435\u0441\u043A\u0438\u0439 \u0441\u0430\u0434, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2225, lng: 76.9158, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0410\u0442\u0430\u043A\u0435\u043D\u0442 / \u0412\u0414\u041D\u0425, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2268, lng: 76.9052, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0417\u0435\u043B\u0451\u043D\u044B\u0439 \u0431\u0430\u0437\u0430\u0440, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2634, lng: 76.9532, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439" },
  { name: "\u041C\u0435\u0433\u0430 \u0410\u043B\u043C\u0430-\u0410\u0442\u0430 (\u0420\u043E\u0437\u044B\u0431\u0430\u043A\u0438\u0435\u0432\u0430), \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2018, lng: 76.8925, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439" },
  { name: "\u0412\u043E\u043A\u0437\u0430\u043B \u0410\u043B\u043C\u0430\u0442\u044B-1, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.3412, lng: 76.9498, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439" },
  { name: "\u0412\u043E\u043A\u0437\u0430\u043B \u0410\u043B\u043C\u0430\u0442\u044B-2, \u0410\u043B\u043C\u0430\u0442\u044B", lat: 43.2741, lng: 76.9395, city: "\u0410\u043B\u043C\u0430\u0442\u044B", district: "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439" }
];
function normalizeGeoStr(str) {
  return str.toLowerCase().replace(/ё/g, "\u0435").trim();
}
function inferAlmatyDistrict(lat, lng, displayName) {
  const lower = normalizeGeoStr(displayName);
  const explicit = [
    ["\u0430\u043B\u043C\u0430\u043B\u0438\u043D", "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439"],
    ["\u0431\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A", "\u0411\u043E\u0441\u0442\u0430\u043D\u0434\u044B\u043A\u0441\u043A\u0438\u0439"],
    ["\u043C\u0435\u0434\u0435\u0443", "\u041C\u0435\u0434\u0435\u0443\u0441\u043A\u0438\u0439"],
    ["\u0430\u0443\u044D\u0437\u043E\u0432", "\u0410\u0443\u044D\u0437\u043E\u0432\u0441\u043A\u0438\u0439"],
    ["\u0436\u0435\u0442\u044B\u0441\u0443", "\u0416\u0435\u0442\u044B\u0441\u0443\u0441\u043A\u0438\u0439"],
    ["\u0430\u043B\u0430\u0442\u0430\u0443", "\u0410\u043B\u0430\u0442\u0430\u0443\u0441\u043A\u0438\u0439"],
    ["\u043D\u0430\u0443\u0440\u044B\u0437\u0431\u0430", "\u041D\u0430\u0443\u0440\u044B\u0437\u0431\u0430\u0439\u0441\u043A\u0438\u0439"],
    ["\u0442\u0443\u0440\u043A\u0441\u0438\u0431", "\u0422\u0443\u0440\u043A\u0441\u0438\u0431\u0441\u043A\u0438\u0439"]
  ];
  for (const [key, name] of explicit) {
    if (lower.includes(key)) return name;
  }
  const centers = LOCAL_KAZAKHSTAN_STREETS.slice(0, 8);
  let best = "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439";
  let bestDist = Infinity;
  for (const c of centers) {
    const d = Math.hypot(c.lat - lat, c.lng - lng);
    if (d < bestDist) {
      bestDist = d;
      best = c.district;
    }
  }
  return best;
}
async function startServer() {
  const app = express();
  app.use(express.json({ limit: "4mb" }));
  const limitRequests = (max, windowMs) => {
    const buckets = /* @__PURE__ */ new Map();
    return (req, res, next) => {
      const now = Date.now();
      const key = req.socket.remoteAddress || "unknown";
      let bucket = buckets.get(key);
      if (!bucket || bucket.expires <= now) bucket = { count: 0, expires: now + windowMs };
      if (bucket.count >= max) {
        res.status(429).json({ error: "\u0421\u043B\u0438\u0448\u043A\u043E\u043C \u043C\u043D\u043E\u0433\u043E \u0437\u0430\u043F\u0440\u043E\u0441\u043E\u0432. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u043F\u043E\u0437\u0436\u0435." });
        return;
      }
      bucket.count++;
      buckets.set(key, bucket);
      if (buckets.size > 5e3) {
        for (const [address, value] of buckets) if (value.expires <= now) buckets.delete(address);
      }
      next();
    };
  };
  app.use("/api/auth/login", limitRequests(50, 5 * 6e4));
  app.use("/api/auth/admin-login", limitRequests(15, 5 * 6e4));
  app.use("/api/ai", limitRequests(30, 6e4));
  app.use("/api/business", businessRouter);
  app.use("/api/business", businessTaskRouter);
  app.use("/api/business", businessIntelligenceRouter);
  app.use(
    "/uploads",
    express.static(uploadsDir2, {
      setHeaders: (res) => {
        res.setHeader("X-Content-Type-Options", "nosniff");
      }
    })
  );
  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      mapProviders: {
        osm: true,
        dgisConfigured: Boolean(process.env.DGIS_API_KEY?.trim()),
        googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim())
      }
    });
  });
  app.post("/api/auth/register", (req, res) => {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (name.length < 2 || !email.includes("@") || password.length < 6) {
      res.status(400).json({
        error: "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u0438\u043C\u044F (\u043E\u0442 2 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432), \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 email \u0438 \u043F\u0430\u0440\u043E\u043B\u044C (\u043E\u0442 6 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432)."
      });
      return;
    }
    const existing = db.prepare("SELECT id FROM users WHERE email = ?").get(email);
    if (existing) {
      res.status(409).json({ error: "\u041F\u043E\u043B\u044C\u0437\u043E\u0432\u0430\u0442\u0435\u043B\u044C \u0441 \u0442\u0430\u043A\u0438\u043C email \u0443\u0436\u0435 \u0441\u0443\u0449\u0435\u0441\u0442\u0432\u0443\u0435\u0442." });
      return;
    }
    const hash = hashPassword(password);
    const result = db.prepare(
      "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)"
    ).run(name, email, hash, "citizen");
    const user = getUserById(Number(result.lastInsertRowid));
    const token = signSessionToken(user);
    res.status(201).json({ user, token });
  });
  app.post("/api/auth/login", (req, res) => {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      res.status(400).json({ error: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 email \u0438 \u043F\u0430\u0440\u043E\u043B\u044C." });
      return;
    }
    const row = db.prepare("SELECT * FROM users WHERE email = ?").get(email);
    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 email \u0438\u043B\u0438 \u043F\u0430\u0440\u043E\u043B\u044C." });
      return;
    }
    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      created_at: row.created_at
    };
    const token = signSessionToken(user);
    res.json({ user, token });
  });
  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
  });
  app.get("/api/auth/admin-status", (_req, res) => {
    res.json(getAdminSetupState());
  });
  app.post("/api/auth/admin-claim", (req, res) => {
    if (process.env.NODE_ENV === "production") {
      res.status(403).json({ error: "Initial admin claim is disabled in production. Configure ADMIN_PASSCODE on the server." });
      return;
    }
    if (!["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress || "")) {
      res.status(403).json({ error: "Initial admin claim is available only from localhost." });
      return;
    }
    const passcode = String(req.body?.passcode || "");
    const name = String(req.body?.name || "\u0410\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440 QalaFix").trim();
    const email = String(req.body?.email || "admin@qalafix.kz").trim().toLowerCase();
    if (passcode.length < 6 || !email.includes("@")) {
      res.status(400).json({
        error: "\u0417\u0430\u0434\u0430\u0439\u0442\u0435 \u043F\u0430\u0440\u043E\u043B\u044C \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430 \u0434\u043B\u0438\u043D\u043E\u0439 \u043D\u0435 \u043C\u0435\u043D\u0435\u0435 6 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432 \u0438 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 email."
      });
      return;
    }
    try {
      const user = claimInitialAdminPasscode(passcode, name, email);
      const token = signSessionToken(user);
      res.status(201).json({ user, token });
    } catch (err) {
      res.status(409).json({ error: err.message || "\u0410\u0434\u043C\u0438\u043D-\u0434\u043E\u0441\u0442\u0443\u043F \u0443\u0436\u0435 \u0430\u043A\u0442\u0438\u0432\u0438\u0440\u043E\u0432\u0430\u043D." });
    }
  });
  app.post("/api/auth/admin-login", (req, res) => {
    const passcode = String(req.body?.passcode || "");
    const email = String(req.body?.email || "admin@qalafix.kz").trim().toLowerCase();
    if (!passcode) {
      res.status(400).json({ error: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u043F\u0430\u0440\u043E\u043B\u044C \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430." });
      return;
    }
    if (!verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: "\u041D\u0435\u0432\u0435\u0440\u043D\u044B\u0439 \u043F\u0430\u0440\u043E\u043B\u044C \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430." });
      return;
    }
    let adminRow = db.prepare("SELECT id FROM users WHERE role = ? ORDER BY id ASC LIMIT 1").get("admin");
    if (!adminRow) {
      const result = db.prepare(
        "INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)"
      ).run("\u0410\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440 QalaFix", email, hashPassword(passcode), "admin");
      adminRow = { id: Number(result.lastInsertRowid) };
    }
    const user = getUserById(adminRow.id);
    const token = signSessionToken(user);
    res.json({ user, token });
  });
  app.get("/api/geocode", async (req, res) => {
    const q = String(req.query.q || "").trim();
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }
    const normalized = normalizeGeoStr(q);
    const tokens = normalized.split(/[\s,.-]+/).filter((t) => t.length >= 2 && t !== "\u0443\u043B" && t !== "\u043F\u0440" && t !== "\u0430\u043B\u043C\u0430\u0442\u044B");
    const searchTokens = tokens.length > 0 ? tokens : [normalized];
    const localMatches = LOCAL_KAZAKHSTAN_STREETS.map((s) => {
      const target = normalizeGeoStr(s.name);
      const exactFull = target.includes(normalized) ? 3 : 0;
      const matchedCount = searchTokens.filter((t) => target.includes(t)).length;
      return { item: s, score: exactFull + matchedCount };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 6).map(({ item: s }) => ({
      displayName: s.name,
      latitude: s.lat,
      longitude: s.lng,
      city: s.city,
      district: s.district,
      source: "local_kz"
    }));
    if (localMatches.length >= 4) {
      res.json({ results: localMatches });
      return;
    }
    try {
      const url = new URL("https://nominatim.openstreetmap.org/search");
      url.searchParams.set("q", normalized.includes("\u0430\u043B\u043C\u0430\u0442\u044B") ? q : `${q}, \u0410\u043B\u043C\u0430\u0442\u044B`);
      url.searchParams.set("format", "jsonv2");
      url.searchParams.set("countrycodes", "kz");
      url.searchParams.set("viewbox", "76.70,43.42,77.15,43.13");
      url.searchParams.set("bounded", "1");
      url.searchParams.set("limit", "5");
      url.searchParams.set("accept-language", "ru");
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3e3);
      const nomRes = await fetch(url.toString(), {
        headers: { "User-Agent": "QalaFixKZ-Platform/1.0" },
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (nomRes.ok) {
        const data = await nomRes.json();
        const remote = data.map((d) => {
          const lat = Number(d.lat);
          const lng = Number(d.lon);
          return {
            displayName: d.display_name,
            latitude: lat,
            longitude: lng,
            city: "\u0410\u043B\u043C\u0430\u0442\u044B",
            district: inferAlmatyDistrict(lat, lng, d.display_name),
            source: "nominatim"
          };
        });
        const merged = [...localMatches];
        for (const r of remote) {
          if (!merged.some((m) => normalizeGeoStr(m.displayName) === normalizeGeoStr(r.displayName))) {
            merged.push(r);
          }
        }
        res.json({ results: merged.slice(0, 6) });
        return;
      }
    } catch {
    }
    res.json({ results: localMatches });
  });
  app.get("/api/issues", attachOptionalAuth, (req, res) => {
    const lat = req.query.lat ? Number(req.query.lat) : void 0;
    const lng = req.query.lng ? Number(req.query.lng) : void 0;
    const radiusMeters = req.query.radiusMeters ? Number(req.query.radiusMeters) : void 0;
    const issues = queryIssues({
      category: req.query.category ? String(req.query.category) : void 0,
      status: req.query.status ? String(req.query.status) : void 0,
      city: req.query.city ? String(req.query.city) : void 0,
      district: req.query.district ? String(req.query.district) : void 0,
      search: req.query.search ? String(req.query.search) : void 0,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : void 0,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : void 0,
      lat: Number.isFinite(lat) ? lat : void 0,
      lng: Number.isFinite(lng) ? lng : void 0,
      radiusMeters: Number.isFinite(radiusMeters) ? radiusMeters : void 0,
      viewerUserId: req.user?.id
    });
    res.json({ issues });
  });
  app.get("/api/issues/:id", attachOptionalAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 ID \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u044F." });
      return;
    }
    const issue = getIssueById(id, req.user?.id);
    if (!issue) {
      res.status(404).json({ error: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    res.json({ issue });
  });
  app.post("/api/issues/check-duplicates", (req, res) => {
    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0435 \u043A\u043E\u043E\u0440\u0434\u0438\u043D\u0430\u0442\u044B." });
      return;
    }
    const candidates = findDuplicateCandidates({
      category: req.body?.category ? String(req.body.category) : void 0,
      title: req.body?.title ? String(req.body.title) : void 0,
      description: req.body?.description ? String(req.body.description) : void 0,
      latitude,
      longitude
    });
    res.json({ candidates });
  });
  app.post(
    "/api/issues",
    requireAuth,
    upload2.single("photo"),
    (req, res) => {
      const title = String(req.body?.title || "").trim();
      const description = String(req.body?.description || "").trim();
      const category = String(req.body?.category || "");
      const priority = String(req.body?.priority || "medium") || "medium";
      const city = String(req.body?.city || "\u0410\u043B\u043C\u0430\u0442\u044B").trim();
      const district = String(req.body?.district || "\u0410\u043B\u043C\u0430\u043B\u0438\u043D\u0441\u043A\u0438\u0439").trim();
      const address = String(req.body?.address || "").trim();
      const latitude = Number(req.body?.latitude);
      const longitude = Number(req.body?.longitude);
      const sourceType = req.body?.source_type === "citizen_photo" ? "citizen_photo" : "citizen_map";
      if (title.length < 4 || description.length < 10 || address.length < 3) {
        res.status(400).json({
          error: "\u0417\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u0435 \u043D\u0430\u0437\u0432\u0430\u043D\u0438\u0435 (\u043E\u0442 4 \u0441\u0438\u043C\u0432.), \u043E\u043F\u0438\u0441\u0430\u043D\u0438\u0435 (\u043E\u0442 10 \u0441\u0438\u043C\u0432.) \u0438 \u0430\u0434\u0440\u0435\u0441."
        });
        return;
      }
      if (!ALLOWED_CATEGORIES.includes(category)) {
        res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u044F \u043F\u0440\u043E\u0431\u043B\u0435\u043C\u044B." });
        return;
      }
      if (!ALLOWED_PRIORITIES.includes(priority)) {
        res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u043F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442." });
        return;
      }
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        res.status(400).json({ error: "\u0423\u043A\u0430\u0436\u0438\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0443\u044E \u0442\u043E\u0447\u043A\u0443 \u043D\u0430 \u043A\u0430\u0440\u0442\u0435." });
        return;
      }
      let imageUrl = null;
      if (req.file) {
        try {
          imageUrl = saveUploadedImage(req.file);
        } catch (err) {
          res.status(400).json({ error: err.message });
          return;
        }
      }
      const createTx = db.transaction(() => {
        const resInsert = db.prepare(
          `INSERT INTO issues (
              title, description, category, status, priority, city, district, address,
              latitude, longitude, user_id, source_type, demo_flag
            ) VALUES (?, ?, ?, 'detected', ?, ?, ?, ?, ?, ?, ?, ?, 0)`
        ).run(
          title,
          description,
          category,
          priority,
          city,
          district,
          address,
          latitude,
          longitude,
          req.user.id,
          sourceType
        );
        const issueId2 = Number(resInsert.lastInsertRowid);
        if (imageUrl) {
          db.prepare(
            "INSERT INTO issue_images (issue_id, image_url, image_type) VALUES (?, ?, ?)"
          ).run(issueId2, imageUrl, "initial");
        }
        db.prepare(
          `INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by)
           VALUES (?, NULL, 'detected', ?, ?)`
        ).run(issueId2, "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u0437\u0430\u0440\u0435\u0433\u0438\u0441\u0442\u0440\u0438\u0440\u043E\u0432\u0430\u043D\u043E \u0436\u0438\u0442\u0435\u043B\u0435\u043C.", req.user.id);
        db.prepare(
          "INSERT OR IGNORE INTO issue_subscriptions (issue_id, user_id) VALUES (?, ?)"
        ).run(issueId2, req.user.id);
        return issueId2;
      });
      const issueId = createTx();
      const created = getIssueById(issueId, req.user.id);
      res.status(201).json({ issue: created });
    }
  );
  app.patch("/api/issues/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    if (existing.user_id !== req.user.id && req.user.role !== "admin") {
      res.status(403).json({ error: "\u041D\u0435\u0442 \u043F\u0440\u0430\u0432 \u043D\u0430 \u0440\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 \u044D\u0442\u043E\u0433\u043E \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u044F." });
      return;
    }
    if (existing.status !== "detected" && req.user.role !== "admin") {
      res.status(403).json({
        error: "\u0420\u0435\u0434\u0430\u043A\u0442\u0438\u0440\u043E\u0432\u0430\u043D\u0438\u0435 \u0434\u043E\u0441\u0442\u0443\u043F\u043D\u043E \u0442\u043E\u043B\u044C\u043A\u043E \u0434\u043E \u043D\u0430\u0447\u0430\u043B\u0430 \u043F\u0440\u043E\u0432\u0435\u0440\u043A\u0438 (\u0441\u0442\u0430\u0442\u0443\u0441 \xAB\u041E\u0431\u043D\u0430\u0440\u0443\u0436\u0435\u043D\u043E\xBB)."
      });
      return;
    }
    const title = String(req.body?.title ?? existing.title).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const category = String(req.body?.category ?? existing.category);
    const address = String(req.body?.address ?? existing.address).trim();
    if (title.length < 4 || description.length < 10 || !ALLOWED_CATEGORIES.includes(category)) {
      res.status(400).json({ error: "\u041F\u0440\u043E\u0432\u0435\u0440\u044C\u0442\u0435 \u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u043E\u0441\u0442\u044C \u043F\u043E\u043B\u0435\u0439." });
      return;
    }
    db.prepare(
      `UPDATE issues
       SET title = ?, description = ?, category = ?, address = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(title, description, category, address, id);
    res.json({ issue: getIssueById(id, req.user.id) });
  });
  app.post("/api/issues/:id/confirm", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    const already = db.prepare("SELECT id FROM issue_confirmations WHERE issue_id = ? AND user_id = ?").get(id, req.user.id);
    if (already) {
      db.prepare("DELETE FROM issue_confirmations WHERE issue_id = ? AND user_id = ?").run(
        id,
        req.user.id
      );
    } else {
      db.prepare(
        "INSERT INTO issue_confirmations (issue_id, user_id) VALUES (?, ?)"
      ).run(id, req.user.id);
    }
    res.json({ issue: getIssueById(id, req.user.id) });
  });
  app.post("/api/issues/:id/subscribe", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    const already = db.prepare("SELECT id FROM issue_subscriptions WHERE issue_id = ? AND user_id = ?").get(id, req.user.id);
    if (already) {
      db.prepare("DELETE FROM issue_subscriptions WHERE issue_id = ? AND user_id = ?").run(
        id,
        req.user.id
      );
    } else {
      db.prepare(
        "INSERT INTO issue_subscriptions (issue_id, user_id) VALUES (?, ?)"
      ).run(id, req.user.id);
    }
    res.json({ issue: getIssueById(id, req.user.id) });
  });
  app.post("/api/issues/:id/comments", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const text = String(req.body?.text || "").trim();
    if (text.length < 2 || text.length > 1e3) {
      res.status(400).json({ error: "\u041A\u043E\u043C\u043C\u0435\u043D\u0442\u0430\u0440\u0438\u0439 \u0434\u043E\u043B\u0436\u0435\u043D \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 2 \u0434\u043E 1000 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432." });
      return;
    }
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    db.prepare("INSERT INTO comments (issue_id, user_id, text) VALUES (?, ?, ?)").run(
      id,
      req.user.id,
      text
    );
    res.status(201).json({ issue: getIssueById(id, req.user.id) });
  });
  app.post(
    "/api/issues/:id/info",
    requireAuth,
    upload2.single("photo"),
    (req, res) => {
      const id = Number(req.params.id);
      const note = String(req.body?.note || "").trim();
      const existing = getIssueById(id);
      if (!existing) {
        res.status(404).json({ error: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
        return;
      }
      if (note.length < 4 && !req.file) {
        res.status(400).json({ error: "\u0414\u043E\u0431\u0430\u0432\u044C\u0442\u0435 \u0443\u0442\u043E\u0447\u043D\u0435\u043D\u0438\u0435 \u0438\u043B\u0438 \u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u044E." });
        return;
      }
      let imageUrl = null;
      if (req.file) {
        try {
          imageUrl = saveUploadedImage(req.file);
        } catch (err) {
          res.status(400).json({ error: err.message });
          return;
        }
      }
      db.transaction(() => {
        if (imageUrl) {
          db.prepare(
            "INSERT INTO issue_images (issue_id, image_url, image_type) VALUES (?, ?, ?)"
          ).run(id, imageUrl, "update");
        }
        if (note) {
          db.prepare("INSERT INTO comments (issue_id, user_id, text) VALUES (?, ?, ?)").run(
            id,
            req.user.id,
            `\u0414\u043E\u043F\u043E\u043B\u043D\u0438\u0442\u0435\u043B\u044C\u043D\u0430\u044F \u0438\u043D\u0444\u043E\u0440\u043C\u0430\u0446\u0438\u044F: ${note}`
          );
        }
      })();
      res.json({ issue: getIssueById(id, req.user.id) });
    }
  );
  app.get("/api/my/issues", requireAuth, (req, res) => {
    const status = req.query.status ? String(req.query.status) : void 0;
    const issues = queryIssues({
      userId: req.user.id,
      status,
      viewerUserId: req.user.id
    });
    res.json({ issues });
  });
  app.get("/api/my/subscriptions", requireAuth, (req, res) => {
    const all = queryIssues({ viewerUserId: req.user.id });
    const subscribed = all.filter((i) => i.user_subscribed);
    res.json({ issues: subscribed });
  });
  app.get("/api/my/notifications", requireAuth, (req, res) => {
    const notifications = getUserNotifications(req.user.id);
    res.json({ notifications });
  });
  app.post("/api/my/notifications/read", requireAuth, (req, res) => {
    const id = req.body?.id ? Number(req.body.id) : null;
    if (id) {
      db.prepare("UPDATE notifications SET read_status = 1 WHERE id = ? AND user_id = ?").run(
        id,
        req.user.id
      );
    } else {
      db.prepare("UPDATE notifications SET read_status = 1 WHERE user_id = ?").run(
        req.user.id
      );
    }
    res.json({ notifications: getUserNotifications(req.user.id) });
  });
  app.patch(
    "/api/admin/issues/:id",
    requireAdmin,
    upload2.single("photo"),
    (req, res) => {
      const id = Number(req.params.id);
      const existing = getIssueById(id);
      if (!existing) {
        res.status(404).json({ error: "\u041E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
        return;
      }
      const title = String(req.body?.title ?? existing.title).trim();
      const description = String(req.body?.description ?? existing.description).trim();
      const category = String(req.body?.category ?? existing.category);
      const priority = String(req.body?.priority ?? existing.priority);
      const newStatus = String(req.body?.status ?? existing.status);
      const comment = String(req.body?.comment || "").trim();
      const duplicateOfId = req.body?.duplicate_of_id !== void 0 && req.body?.duplicate_of_id !== "" ? Number(req.body.duplicate_of_id) : existing.duplicate_of_id ?? null;
      if (!ALLOWED_CATEGORIES.includes(category) || !ALLOWED_PRIORITIES.includes(priority) || !ALLOWED_STATUSES.includes(newStatus)) {
        res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0435 \u0437\u043D\u0430\u0447\u0435\u043D\u0438\u044F \u0441\u0442\u0430\u0442\u0443\u0441\u0430, \u043A\u0430\u0442\u0435\u0433\u043E\u0440\u0438\u0438 \u0438\u043B\u0438 \u043F\u0440\u0438\u043E\u0440\u0438\u0442\u0435\u0442\u0430." });
        return;
      }
      let updateImageUrl = null;
      if (req.file) {
        try {
          updateImageUrl = saveUploadedImage(req.file);
        } catch (err) {
          res.status(400).json({ error: err.message });
          return;
        }
      }
      db.transaction(() => {
        db.prepare(
          `UPDATE issues
           SET title = ?, description = ?, category = ?, priority = ?, status = ?, duplicate_of_id = ?, updated_at = datetime('now')
           WHERE id = ?`
        ).run(title, description, category, priority, newStatus, duplicateOfId, id);
        if (updateImageUrl) {
          db.prepare(
            "INSERT INTO issue_images (issue_id, image_url, image_type) VALUES (?, ?, ?)"
          ).run(id, updateImageUrl, "update");
        }
        if (newStatus !== existing.status || comment) {
          db.prepare(
            `INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by)
             VALUES (?, ?, ?, ?, ?)`
          ).run(
            id,
            existing.status,
            newStatus,
            comment || `\u0421\u0442\u0430\u0442\u0443\u0441 \u043E\u0431\u043D\u043E\u0432\u043B\u0451\u043D \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u043E\u043C: ${newStatus}`,
            req.user.id
          );
          const subscriberIds = db.prepare("SELECT user_id FROM issue_subscriptions WHERE issue_id = ?").all(id);
          const notifyUsers = /* @__PURE__ */ new Set([existing.user_id]);
          subscriberIds.forEach((s) => notifyUsers.add(s.user_id));
          const notifText = `\u0421\u0442\u0430\u0442\u0443\u0441 \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u044F \xAB${title}\xBB \u0438\u0437\u043C\u0435\u043D\u0451\u043D \u043D\u0430 \xAB${newStatus}\xBB${comment ? `: ${comment}` : "."}`;
          const insertNotif = db.prepare(
            "INSERT INTO notifications (user_id, issue_id, text) VALUES (?, ?, ?)"
          );
          for (const uid of notifyUsers) {
            insertNotif.run(uid, id, notifText);
          }
        }
      })();
      res.json({ issue: getIssueById(id, req.user.id) });
    }
  );
  app.get("/api/admin/users", requireAdmin, (_req, res) => {
    const users = db.prepare(
      `SELECT u.id, u.name, u.email, u.role, u.created_at,
          (SELECT COUNT(*) FROM issues i WHERE i.user_id = u.id) as issues_count
         FROM users u
         ORDER BY u.id ASC`
    ).all();
    res.json({ users });
  });
  app.patch("/api/admin/users/:id/role", requireAdmin, (req, res) => {
    const targetId = Number(req.params.id);
    const role = String(req.body?.role || "");
    if (role !== "citizen" && role !== "admin") {
      res.status(400).json({ error: "\u041D\u0435\u0434\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u0430\u044F \u0440\u043E\u043B\u044C." });
      return;
    }
    if (targetId === req.user.id && role !== "admin") {
      res.status(400).json({ error: "\u041D\u0435\u043B\u044C\u0437\u044F \u0441\u043D\u044F\u0442\u044C \u043F\u0440\u0430\u0432\u0430 \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440\u0430 \u0441 \u0441\u0430\u043C\u043E\u0433\u043E \u0441\u0435\u0431\u044F." });
      return;
    }
    db.prepare("UPDATE users SET role = ? WHERE id = ?").run(role, targetId);
    res.json({ user: getUserById(targetId) });
  });
  app.get("/api/analytics", (req, res) => {
    const overview = computeAnalytics({
      city: req.query.city ? String(req.query.city) : void 0,
      district: req.query.district ? String(req.query.district) : void 0,
      category: req.query.category ? String(req.query.category) : void 0,
      status: req.query.status ? String(req.query.status) : void 0,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : void 0,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : void 0
    });
    res.json({ overview });
  });
  app.post(
    "/api/ai/analyze-photo",
    upload2.single("photo"),
    async (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: "\u0417\u0430\u0433\u0440\u0443\u0437\u0438\u0442\u0435 \u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u044E \u0434\u043B\u044F AI-\u0430\u043D\u0430\u043B\u0438\u0437\u0430." });
        return;
      }
      if (!validImageBytes(req.file)) {
        res.status(400).json({ error: "\u0414\u043E\u043F\u0443\u0441\u0442\u0438\u043C\u044B \u0444\u043E\u0440\u043C\u0430\u0442\u044B JPEG, PNG \u0438\u043B\u0438 WebP." });
        return;
      }
      const lang = String(req.body?.lang || "ru") || "ru";
      try {
        const base64 = req.file.buffer.toString("base64");
        const analysis = await analyzeIssuePhoto(base64, req.file.mimetype, lang);
        res.json({ analysis });
      } catch (err) {
        if (err instanceof AiNotConfiguredError) {
          res.status(503).json({
            error: "GEMINI_API_KEY_MISSING",
            message: "\u0414\u043B\u044F \u0440\u0430\u0431\u043E\u0442\u044B AI-\u0430\u043D\u0430\u043B\u0438\u0437\u0430 \u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u0439 \u043D\u0435\u043E\u0431\u0445\u043E\u0434\u0438\u043C\u043E \u0434\u043E\u0431\u0430\u0432\u0438\u0442\u044C GEMINI_API_KEY \u0432 \u043D\u0430\u0441\u0442\u0440\u043E\u0439\u043A\u0438 \u0441\u0435\u043A\u0440\u0435\u0442\u043E\u0432 \u0441\u0435\u0440\u0432\u0435\u0440\u0430 (Settings > Secrets)."
          });
          return;
        }
        console.error("Gemini Vision error:", err);
        res.status(500).json({
          error: "AI_ERROR",
          message: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u0432\u044B\u043F\u043E\u043B\u043D\u0438\u0442\u044C AI-\u0430\u043D\u0430\u043B\u0438\u0437 \u0444\u043E\u0442\u043E\u0433\u0440\u0430\u0444\u0438\u0438. \u041F\u043E\u043F\u0440\u043E\u0431\u0443\u0439\u0442\u0435 \u0437\u0430\u043F\u043E\u043B\u043D\u0438\u0442\u044C \u043F\u043E\u043B\u044F \u0432\u0440\u0443\u0447\u043D\u0443\u044E."
        });
      }
    }
  );
  app.post("/api/ai/analytics-summary", async (req, res) => {
    const lang = String(req.body?.lang || "ru") || "ru";
    const filters = req.body?.filters || {};
    const overview = computeAnalytics({
      city: filters.city,
      district: filters.district,
      category: filters.category,
      status: filters.status,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo
    });
    try {
      const result = await generateAnalyticsInsights(overview, lang);
      res.json({ ...result, overview });
    } catch (err) {
      if (err instanceof AiNotConfiguredError) {
        res.status(503).json({
          error: "GEMINI_API_KEY_MISSING",
          message: "\u0414\u043B\u044F \u0433\u0435\u043D\u0435\u0440\u0430\u0446\u0438\u0438 AI-\u0430\u043D\u0430\u043B\u0438\u0442\u0438\u043A\u0438 \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C GEMINI_API_KEY \u043D\u0430 \u0441\u0435\u0440\u0432\u0435\u0440\u0435."
        });
        return;
      }
      console.error("Gemini Analytics error:", err);
      res.status(500).json({
        error: "AI_ERROR",
        message: "\u041E\u0448\u0438\u0431\u043A\u0430 \u043F\u0440\u0438 \u0433\u0435\u043D\u0435\u0440\u0430\u0446\u0438\u0438 AI-\u0430\u043D\u0430\u043B\u0438\u0442\u0438\u043A\u0438."
      });
    }
  });
  app.post("/api/ai/assistant", async (req, res) => {
    const question = String(req.body?.question || "").trim();
    const lang = String(req.body?.lang || "ru") || "ru";
    if (question.length < 2) {
      res.status(400).json({ error: "\u0412\u0432\u0435\u0434\u0438\u0442\u0435 \u0432\u043E\u043F\u0440\u043E\u0441." });
      return;
    }
    const matchedIssues = matchIssuesForAssistant(question);
    const overview = computeAnalytics();
    try {
      const response = await askCityAssistant(
        question,
        matchedIssues,
        overview,
        lang
      );
      const referencedIssues = response.referencedIssueIds.map((id) => matchedIssues.find((i) => i.id === id)).filter(Boolean);
      res.json({
        answer: response.answer,
        referencedIssues,
        matchedCount: matchedIssues.length
      });
    } catch (err) {
      if (err instanceof AiNotConfiguredError) {
        res.status(503).json({
          error: "GEMINI_API_KEY_MISSING",
          message: "\u0414\u043B\u044F \u0440\u0430\u0431\u043E\u0442\u044B AI-\u043F\u043E\u043C\u043E\u0449\u043D\u0438\u043A\u0430 \u0442\u0440\u0435\u0431\u0443\u0435\u0442\u0441\u044F \u043D\u0430\u0441\u0442\u0440\u043E\u0438\u0442\u044C GEMINI_API_KEY \u0432 Settings > Secrets."
        });
        return;
      }
      console.error("Gemini Assistant error:", err);
      res.status(500).json({
        error: "AI_ERROR",
        message: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043F\u043E\u043B\u0443\u0447\u0438\u0442\u044C \u043E\u0442\u0432\u0435\u0442 \u043E\u0442 AI-\u043F\u043E\u043C\u043E\u0449\u043D\u0438\u043A\u0430."
      });
    }
  });
  app.get("/api/forum", attachOptionalAuth, (req, res) => {
    const sortParam = String(req.query.sort || "latest");
    const sort = sortParam === "popular" || sortParam === "discussed" ? sortParam : "latest";
    const relatedIssueId = req.query.related_issue_id ? Number(req.query.related_issue_id) : void 0;
    const posts = queryForumPosts({
      topic_type: req.query.topic_type ? String(req.query.topic_type) : void 0,
      district: req.query.district ? String(req.query.district) : void 0,
      related_issue_id: Number.isInteger(relatedIssueId) ? relatedIssueId : void 0,
      search: req.query.search ? String(req.query.search) : void 0,
      sort,
      viewerUserId: req.user?.id
    });
    res.json({ posts });
  });
  app.get("/api/forum/:id", attachOptionalAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 ID \u043E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u044F." });
      return;
    }
    const post = getForumPostById(id, req.user?.id);
    if (!post) {
      res.status(404).json({ error: "\u041E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    res.json({ post });
  });
  app.get("/api/issues/:id/forum", attachOptionalAuth, (req, res) => {
    const issueId = Number(req.params.id);
    if (!Number.isInteger(issueId) || issueId <= 0) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 ID \u043E\u0431\u0440\u0430\u0449\u0435\u043D\u0438\u044F." });
      return;
    }
    const post = getForumPostByIssueId(issueId, req.user?.id);
    res.json({ post: post || null });
  });
  app.post("/api/forum", requireAuth, (req, res) => {
    const title = String(req.body?.title || "").trim();
    const content = String(req.body?.content || "").trim();
    const topicType = String(req.body?.topic_type || "discussion");
    const district = String(req.body?.district || "\u0412\u0435\u0441\u044C \u0410\u043B\u043C\u0430\u0442\u044B").trim() || "\u0412\u0435\u0441\u044C \u0410\u043B\u043C\u0430\u0442\u044B";
    const rawRelatedId = req.body?.related_issue_id;
    if (title.length < 4 || title.length > 160) {
      res.status(400).json({ error: "\u0417\u0430\u0433\u043E\u043B\u043E\u0432\u043E\u043A \u0442\u0435\u043C\u044B \u0434\u043E\u043B\u0436\u0435\u043D \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 4 \u0434\u043E 160 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432." });
      return;
    }
    if (content.length < 10 || content.length > 4e3) {
      res.status(400).json({ error: "\u0422\u0435\u043A\u0441\u0442 \u0441\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u044F \u0434\u043E\u043B\u0436\u0435\u043D \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 10 \u0434\u043E 4000 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432." });
      return;
    }
    if (!ALLOWED_FORUM_TOPICS.includes(topicType)) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0442\u0438\u043F \u0442\u0435\u043C\u044B." });
      return;
    }
    let relatedIssueId = null;
    if (rawRelatedId !== void 0 && rawRelatedId !== null && rawRelatedId !== "") {
      const num = Number(rawRelatedId);
      if (Number.isInteger(num) && num > 0) {
        const issueExists = db.prepare("SELECT id FROM issues WHERE id = ?").get(num);
        if (issueExists) {
          relatedIssueId = num;
        }
      }
    }
    const result = db.prepare(
      `INSERT INTO forum_posts (
          title, content, topic_type, district, related_issue_id, user_id, demo_flag, pinned
        ) VALUES (?, ?, ?, ?, ?, ?, 0, 0)`
    ).run(title, content, topicType, district, relatedIssueId, req.user.id);
    const postId = Number(result.lastInsertRowid);
    const post = getForumPostById(postId, req.user.id);
    res.status(201).json({ post });
  });
  app.post("/api/forum/:id/replies", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    const content = String(req.body?.content || "").trim();
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 ID \u043E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u044F." });
      return;
    }
    if (content.length < 2 || content.length > 2e3) {
      res.status(400).json({ error: "\u0421\u043E\u043E\u0431\u0449\u0435\u043D\u0438\u0435 \u0434\u043E\u043B\u0436\u043D\u043E \u0441\u043E\u0434\u0435\u0440\u0436\u0430\u0442\u044C \u043E\u0442 2 \u0434\u043E 2000 \u0441\u0438\u043C\u0432\u043E\u043B\u043E\u0432." });
      return;
    }
    const existing = getForumPostById(id);
    if (!existing) {
      res.status(404).json({ error: "\u041E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    db.transaction(() => {
      db.prepare("INSERT INTO forum_replies (post_id, user_id, content) VALUES (?, ?, ?)").run(
        id,
        req.user.id,
        content
      );
      db.prepare("UPDATE forum_posts SET updated_at = datetime('now') WHERE id = ?").run(id);
      if (existing.user_id !== req.user.id && existing.related_issue_id) {
        db.prepare(
          "INSERT INTO notifications (user_id, issue_id, text) VALUES (?, ?, ?)"
        ).run(
          existing.user_id,
          existing.related_issue_id,
          `\u041D\u043E\u0432\u044B\u0439 \u043E\u0442\u0432\u0435\u0442 \u0432 \u0442\u0435\u043C\u0435 \xAB${existing.title}\xBB \u043E\u0442 ${req.user.name}`
        );
      }
    })();
    const updated = getForumPostById(id, req.user.id);
    res.status(201).json({ post: updated });
  });
  app.post("/api/forum/:id/like", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 ID \u043E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u044F." });
      return;
    }
    const existing = getForumPostById(id);
    if (!existing) {
      res.status(404).json({ error: "\u041E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    const already = db.prepare("SELECT id FROM forum_likes WHERE post_id = ? AND user_id = ?").get(id, req.user.id);
    if (already) {
      db.prepare("DELETE FROM forum_likes WHERE post_id = ? AND user_id = ?").run(
        id,
        req.user.id
      );
    } else {
      db.prepare("INSERT INTO forum_likes (post_id, user_id) VALUES (?, ?)").run(
        id,
        req.user.id
      );
    }
    const updated = getForumPostById(id, req.user.id);
    res.json({ post: updated });
  });
  app.delete("/api/forum/:id", requireAuth, (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 ID \u043E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u044F." });
      return;
    }
    const existing = getForumPostById(id);
    if (!existing) {
      res.status(404).json({ error: "\u041E\u0431\u0441\u0443\u0436\u0434\u0435\u043D\u0438\u0435 \u043D\u0435 \u043D\u0430\u0439\u0434\u0435\u043D\u043E." });
      return;
    }
    if (existing.user_id !== req.user.id && req.user.role !== "admin") {
      res.status(403).json({ error: "\u0423\u0434\u0430\u043B\u0438\u0442\u044C \u0442\u0435\u043C\u0443 \u043C\u043E\u0436\u0435\u0442 \u0442\u043E\u043B\u044C\u043A\u043E \u0430\u0432\u0442\u043E\u0440 \u0438\u043B\u0438 \u0430\u0434\u043C\u0438\u043D\u0438\u0441\u0442\u0440\u0430\u0442\u043E\u0440." });
      return;
    }
    db.prepare("DELETE FROM forum_posts WHERE id = ?").run(id);
    res.json({ ok: true });
  });
  app.use((error, _req, res, _next) => {
    if (error instanceof multer2.MulterError) {
      res.status(error.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: error.code === "LIMIT_FILE_SIZE" ? "\u041C\u0430\u043A\u0441\u0438\u043C\u0430\u043B\u044C\u043D\u044B\u0439 \u0440\u0430\u0437\u043C\u0435\u0440 \u0438\u0437\u043E\u0431\u0440\u0430\u0436\u0435\u043D\u0438\u044F \u2014 8 \u041C\u0411." : "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u0430\u044F \u0437\u0430\u0433\u0440\u0443\u0437\u043A\u0430 \u0444\u0430\u0439\u043B\u0430." });
      return;
    }
    const requestError = error;
    if (requestError?.status === 400 || requestError?.status === 413) {
      res.status(requestError.status).json({ error: requestError.status === 413 ? "\u0417\u0430\u043F\u0440\u043E\u0441 \u0441\u043B\u0438\u0448\u043A\u043E\u043C \u0431\u043E\u043B\u044C\u0448\u043E\u0439." : "\u041D\u0435\u043A\u043E\u0440\u0440\u0435\u043A\u0442\u043D\u044B\u0439 \u0444\u043E\u0440\u043C\u0430\u0442 \u0437\u0430\u043F\u0440\u043E\u0441\u0430." });
      return;
    }
    console.error("Request error:", error instanceof Error ? error.message : "Unknown error");
    res.status(500).json({ error: "\u041D\u0435 \u0443\u0434\u0430\u043B\u043E\u0441\u044C \u043E\u0431\u0440\u0430\u0431\u043E\u0442\u0430\u0442\u044C \u0437\u0430\u043F\u0440\u043E\u0441." });
  });
  if (process.env.NODE_ENV === "production") {
    const distPath = path3.resolve(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (_req, res) => {
      res.sendFile(path3.join(distPath, "index.html"));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  }
  const port = Number(process.env.PORT || 3e3);
  app.listen(port, "0.0.0.0", () => {
    console.log(`QalaFix KZ server running on http://0.0.0.0:${port}`);
  });
}
startServer();
