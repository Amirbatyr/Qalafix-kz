import Database from 'better-sqlite3';
import fs from 'fs';
import path from 'path';

const dataDir = path.resolve(process.cwd(), 'data');
const dbPath = process.env.QALAFIX_DATABASE_PATH
  ? path.resolve(process.env.QALAFIX_DATABASE_PATH)
  : path.join(dataDir, 'qalafix.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });
export const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function initDatabase(): void {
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
      city TEXT NOT NULL DEFAULT 'Алматы',
      district TEXT NOT NULL DEFAULT 'Алмалинский',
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
      district TEXT NOT NULL DEFAULT 'Весь Алматы',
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
