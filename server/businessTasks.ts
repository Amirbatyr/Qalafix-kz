import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { db } from './db.ts';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from './auth.ts';
import type { CompanyMemberRole } from '../src/types/qalafix.ts';

export const businessTaskRouter = Router();

const uploadsDir = process.env.QALAFIX_UPLOADS_PATH
  ? path.resolve(process.env.QALAFIX_UPLOADS_PATH)
  : path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsDir, { recursive: true });
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 8 * 1024 * 1024 } });
const VALID_PRIORITIES = new Set(['low', 'medium', 'high', 'critical']);
const VALID_TASK_STATUSES = new Set(['assigned', 'accepted', 'in_progress', 'awaiting_review', 'rework', 'completed']);
const DISPLAY_ISSUE_STATUSES = new Set(['accepted', 'in_progress']);

interface Membership {
  company_id: number;
  user_id: number;
  role: CompanyMemberRole;
}

interface TaskRow {
  id: number;
  issue_id: number;
  company_id: number;
  assigned_user_id: number | null;
  team_id: number | null;
  accepted_by: number | null;
  category: string;
  description: string;
  priority: string;
  due_at: string;
  status: 'assigned' | 'accepted' | 'in_progress' | 'awaiting_review' | 'rework' | 'completed';
  created_by: number;
  created_at: string;
  updated_at: string;
  issue_status: string;
  issue_title: string;
  issue_description: string;
  issue_address: string;
  issue_latitude: number;
  issue_longitude: number;
  issue_district: string;
  issue_city: string;
  issue_priority: string;
  company_name: string;
  assignee_name?: string | null;
  assignee_email?: string | null;
  team_name?: string | null;
}

function parseId(raw: string): number | null {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function membership(companyId: number, userId: number): Membership | undefined {
  return db.prepare('SELECT company_id, user_id, role FROM company_members WHERE company_id = ? AND user_id = ?')
    .get(companyId, userId) as Membership | undefined;
}

function requireCompanyMember(req: AuthenticatedRequest, res: Parameters<typeof requireAuth>[1], companyId: number) {
  const member = req.user ? membership(companyId, req.user.id) : undefined;
  if (!member) {
    res.status(404).json({ error: 'Company not found.' });
    return null;
  }
  return member;
}

function canManage(member: Membership): boolean {
  return member.role === 'owner' || member.role === 'manager';
}

function actorCanSeeTask(req: AuthenticatedRequest, task: TaskRow): boolean {
  if (!req.user) return false;
  if (req.user.role === 'admin') return true;
  const member = membership(task.company_id, req.user.id);
  if (!member) return false;
  if (member.role === 'owner' || member.role === 'manager') return true;
  if (task.assigned_user_id === req.user.id) return true;
  if (task.team_id === null) return false;
  const isOnTeam = db.prepare(
    'SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?'
  ).get(task.company_id, task.team_id, req.user.id);
  return Boolean(isOnTeam && (task.status === 'assigned' || task.accepted_by === req.user.id));
}

function getTask(taskId: number): TaskRow | undefined {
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
  ).get(taskId) as TaskRow | undefined;
}

function taskSummaryQuery(where: string): string {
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

function validDueDate(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 50) return null;
  const date = new Date(raw);
  if (!Number.isFinite(date.getTime()) || date.getTime() <= Date.now()) return null;
  return date.toISOString();
}

function categoryMatches(company: { work_categories: string }, issueCategory: string): boolean {
  try { return (JSON.parse(company.work_categories) as string[]).includes(issueCategory); }
  catch { return false; }
}

function districtMatches(company: { service_districts: string }, issueDistrict: string): boolean {
  try {
    const areas = JSON.parse(company.service_districts) as string[];
    const normalize = (value: string) => value.trim().normalize('NFKC').toLocaleLowerCase();
    return areas.some((area) => normalize(area) === '*' || normalize(area) === normalize(issueDistrict));
  } catch { return false; }
}

function notifyUser(userId: number, issueId: number, text: string): void {
  db.prepare('INSERT INTO notifications (user_id, issue_id, text) VALUES (?, ?, ?)')
    .run(userId, issueId, text.slice(0, 500));
}

function addTaskEvent(
  taskId: number,
  actorUserId: number | null,
  eventType: string,
  fromStatus: string | null,
  toStatus: string | null,
  comment = '',
  details: Record<string, unknown> = {}
): void {
  db.prepare(
    `INSERT INTO business_task_events (task_id, actor_user_id, event_type, from_status, to_status, comment, details_json)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(taskId, actorUserId, eventType, fromStatus, toStatus, comment.slice(0, 2000), JSON.stringify(details));
}

function addIssueStatusHistory(issueId: number, nextStatus: 'in_progress' | 'resolved', actorId: number, comment: string): void {
  const issue = db.prepare('SELECT status, user_id, title FROM issues WHERE id = ?').get(issueId) as { status: string; user_id: number; title: string } | undefined;
  if (!issue || issue.status === nextStatus) return;
  db.prepare('UPDATE issues SET status = ?, updated_at = datetime(\'now\') WHERE id = ?').run(nextStatus, issueId);
  db.prepare(
    `INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by)
     VALUES (?, ?, ?, ?, ?)`
  ).run(issueId, issue.status, nextStatus, comment, actorId);
  const followers = db.prepare('SELECT user_id FROM issue_subscriptions WHERE issue_id = ?').all(issueId) as Array<{ user_id: number }>;
  for (const userId of new Set([issue.user_id, ...followers.map((follower) => follower.user_id)])) {
    notifyUser(userId, issueId, `Status of city issue "${issue.title}" changed to ${nextStatus}.`);
  }
}

function getCompanyIssueCandidates(companyId: number, onlyUngrant: boolean): any[] {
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
  ).all(onlyUngrant ? 1 : 0, companyId) as any[];
  const company = db.prepare('SELECT work_categories, service_districts FROM companies WHERE id = ?')
    .get(companyId) as { work_categories: string; service_districts: string } | undefined;
  if (!company) return [];
  return rows.filter((issue) => categoryMatches(company, issue.category) && districtMatches(company, issue.district))
    .map((issue) => ({ ...issue, images: JSON.parse(issue.images || '[]') }));
}

businessTaskRouter.get('/admin/companies', requireAdmin, (_req, res) => {
  const companies = db.prepare(
    `SELECT id, name, work_categories, service_districts FROM companies
     WHERE verification_status = 'verified' ORDER BY name`
  ).all() as Array<{ id: number; name: string; work_categories: string; service_districts: string }>;
  res.json({ companies: companies.map((company) => ({
    ...company,
    work_categories: JSON.parse(company.work_categories),
    service_districts: JSON.parse(company.service_districts),
  })) });
});

businessTaskRouter.get('/admin/companies/:companyId/issues/candidates', requireAdmin, (req, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const company = db.prepare('SELECT id FROM companies WHERE id = ? AND verification_status = ?').get(companyId, 'verified');
  if (!company) return res.status(404).json({ error: 'Verified company not found.' });
  res.json({ issues: getCompanyIssueCandidates(companyId, true) });
});

businessTaskRouter.get('/admin/companies/:companyId/issues/access', requireAdmin, (req, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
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

businessTaskRouter.post('/admin/companies/:companyId/issues/:issueId/access', requireAdmin, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  const issueId = parseId(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: 'Invalid company or issue ID.' });
  const company = db.prepare('SELECT * FROM companies WHERE id = ? AND verification_status = ?')
    .get(companyId, 'verified') as { id: number; work_categories: string; service_districts: string } | undefined;
  if (!company) return res.status(404).json({ error: 'Verified company not found.' });
  const issue = db.prepare('SELECT id, category, status, district FROM issues WHERE id = ?').get(issueId) as
    { id: number; category: string; status: string; district: string } | undefined;
  if (!issue) return res.status(404).json({ error: 'Issue not found.' });
  if (issue.status !== 'accepted') return res.status(409).json({ error: 'Only QalaFix-accepted issues can be assigned to a company.' });
  if (db.prepare('SELECT 1 FROM business_tasks WHERE issue_id = ?').get(issueId)) {
    return res.status(409).json({ error: 'This issue already has a company work task.' });
  }
  if (!categoryMatches(company, issue.category) || !districtMatches(company, issue.district)) {
    return res.status(403).json({ error: 'This issue is outside the company’s approved work categories or service districts.' });
  }
  const existing = db.prepare('SELECT id, revoked_at FROM company_issue_access WHERE company_id = ? AND issue_id = ?')
    .get(companyId, issueId) as { id: number; revoked_at: string | null } | undefined;
  if (existing && !existing.revoked_at) return res.status(409).json({ error: 'Issue is already available to this company.' });
  if (existing) {
    db.prepare('UPDATE company_issue_access SET granted_by = ?, granted_at = datetime(\'now\'), revoked_by = NULL, revoked_at = NULL WHERE id = ?')
      .run(req.user!.id, existing.id);
  } else {
    db.prepare('INSERT INTO company_issue_access (company_id, issue_id, granted_by) VALUES (?, ?, ?)')
      .run(companyId, issueId, req.user!.id);
  }
  res.status(201).json({ ok: true });
});

businessTaskRouter.delete('/admin/companies/:companyId/issues/:issueId/access', requireAdmin, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  const issueId = parseId(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: 'Invalid company or issue ID.' });
  const activeTask = db.prepare(
    `SELECT id FROM business_tasks WHERE company_id = ? AND issue_id = ? AND status != 'completed'`
  ).get(companyId, issueId);
  if (activeTask) return res.status(409).json({ error: 'Cannot revoke access while the company has an active task for this issue.' });
  const result = db.prepare(
    `UPDATE company_issue_access SET revoked_by = ?, revoked_at = datetime('now')
     WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL`
  ).run(req.user!.id, companyId, issueId);
  if (!result.changes) return res.status(404).json({ error: 'Active access grant not found.' });
  res.json({ ok: true });
});

businessTaskRouter.get('/companies/:companyId/available-issues', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: 'Only company owners and managers can assign work.' });
  const company = db.prepare('SELECT verification_status FROM companies WHERE id = ?').get(companyId) as { verification_status: string };
  if (company.verification_status !== 'verified') return res.status(409).json({ error: 'Company must be verified before taking work.' });
  const issues = getCompanyIssueCandidates(companyId, false).filter((issue) => {
    return Boolean(db.prepare('SELECT 1 FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL')
      .get(companyId, issue.id));
  });
  res.json({ issues });
});

businessTaskRouter.post('/companies/:companyId/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  const issueId = parseId(String(req.body?.issue_id ?? ''));
  if (!companyId || !issueId) return res.status(400).json({ error: 'Invalid company or issue ID.' });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: 'Only company owners and managers can assign work.' });
  const company = db.prepare('SELECT verification_status FROM companies WHERE id = ?').get(companyId) as { verification_status: string };
  if (company.verification_status !== 'verified') return res.status(409).json({ error: 'Company must be verified before taking work.' });
  const access = db.prepare('SELECT id FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL')
    .get(companyId, issueId);
  if (!access) return res.status(403).json({ error: 'QalaFix has not granted this company access to the issue.' });
  const issue = db.prepare('SELECT id, title, description, category, priority, status FROM issues WHERE id = ?')
    .get(issueId) as { id: number; title: string; description: string; category: string; priority: string; status: string } | undefined;
  if (!issue) return res.status(404).json({ error: 'Issue not found.' });
  if (issue.status !== 'accepted') return res.status(409).json({ error: 'Only accepted city issues can become work tasks.' });
  const assignedUserId = req.body?.assigned_user_id ? parseId(String(req.body.assigned_user_id)) : null;
  const teamId = req.body?.team_id ? parseId(String(req.body.team_id)) : null;
  if (Boolean(assignedUserId) === Boolean(teamId)) return res.status(400).json({ error: 'Assign the task to exactly one employee or crew.' });
  if (assignedUserId) {
    const assignee = membership(companyId, assignedUserId);
    if (!assignee || assignee.role === 'owner') return res.status(400).json({ error: 'Choose an employee or manager in this company.' });
  }
  if (teamId) {
    const crew = db.prepare('SELECT id FROM company_teams WHERE id = ? AND company_id = ?').get(teamId, companyId);
    const crewHasEligibleMember = db.prepare(
      `SELECT 1 FROM company_team_members tm JOIN company_members cm
       ON cm.company_id = tm.company_id AND cm.user_id = tm.user_id
       WHERE tm.company_id = ? AND tm.team_id = ? AND cm.role != 'owner' LIMIT 1`
    ).get(companyId, teamId);
    if (!crew || !crewHasEligibleMember) return res.status(400).json({ error: 'Choose a crew with eligible company members.' });
  }
  const priority = String(req.body?.priority ?? issue.priority);
  if (!VALID_PRIORITIES.has(priority)) return res.status(400).json({ error: 'Invalid task priority.' });
  const dueAt = validDueDate(req.body?.due_at);
  if (!dueAt) return res.status(400).json({ error: 'Set a valid future deadline.' });
  const description = String(req.body?.description ?? issue.description).trim();
  if (description.length < 5 || description.length > 4000) return res.status(400).json({ error: 'Task instructions must be 5–4,000 characters.' });

  try {
    const create = db.transaction(() => {
      const result = db.prepare(
        `INSERT INTO business_tasks
          (issue_id, company_id, assigned_user_id, team_id, category, description, priority, due_at, created_by)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      ).run(issueId, companyId, assignedUserId, teamId, issue.category, description, priority, dueAt, req.user!.id);
      const taskId = Number(result.lastInsertRowid);
      db.prepare(
        `INSERT INTO business_task_photos (task_id, uploaded_by, phase, image_url, caption)
         SELECT ?, ?, 'before', image_url, 'Photo attached to the original city issue'
         FROM issue_images WHERE issue_id = ?`
      ).run(taskId, req.user!.id, issueId);
      addTaskEvent(taskId, req.user!.id, 'assigned', null, 'assigned', '', {
        issue_id: issueId, company_id: companyId, assigned_user_id: assignedUserId,
        team_id: teamId, due_at: dueAt, priority,
      });
      if (assignedUserId) notifyUser(assignedUserId, issueId, `New QalaFix work task #${taskId}: ${issue.title}`);
      else {
        const teamUsers = db.prepare('SELECT user_id FROM company_team_members WHERE company_id = ? AND team_id = ?')
          .all(companyId, teamId) as Array<{ user_id: number }>;
        for (const teamUser of teamUsers) notifyUser(teamUser.user_id, issueId, `New QalaFix crew task #${taskId}: ${issue.title}`);
      }
      return taskId;
    });
    const taskId = create();
    res.status(201).json({ task: getTask(taskId) });
  } catch (error) {
    if (String(error).includes('business_tasks.issue_id')) return res.status(409).json({ error: 'A task already exists for this city issue.' });
    console.error('Failed to create business task:', error);
    res.status(400).json({ error: 'Could not create task with this assignment.' });
  }
});

businessTaskRouter.get('/companies/:companyId/tasks', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: 'Only company owners and managers can view the company task board.' });
  const status = String(req.query.status ?? 'all');
  if (status !== 'all' && !VALID_TASK_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid task status.' });
  const where = status === 'all' ? 't.company_id = ?' : 't.company_id = ? AND t.status = ?';
  const rows = db.prepare(taskSummaryQuery(where)).all(...(status === 'all' ? [companyId] : [companyId, status]));
  res.json({ tasks: rows });
});

businessTaskRouter.get('/tasks/mine', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db.prepare(taskSummaryQuery(
    `EXISTS (SELECT 1 FROM company_members cm WHERE cm.company_id = t.company_id AND cm.user_id = ?)
     AND ((t.assigned_user_id = ?) OR (t.team_id IS NOT NULL AND EXISTS (
       SELECT 1 FROM company_team_members tm WHERE tm.company_id = t.company_id
         AND tm.team_id = t.team_id AND tm.user_id = ?
         AND (t.status = 'assigned' OR t.accepted_by = ?)
     )))`
  )).all(req.user!.id, req.user!.id, req.user!.id, req.user!.id);
  res.json({ tasks: rows });
});

businessTaskRouter.get('/admin/tasks', requireAdmin, (req, res) => {
  const status = String(req.query.status ?? 'awaiting_review');
  if (!VALID_TASK_STATUSES.has(status)) return res.status(400).json({ error: 'Invalid task status.' });
  const rows = db.prepare(taskSummaryQuery('t.status = ?')).all(status);
  res.json({ tasks: rows });
});

businessTaskRouter.get('/tasks/:taskId', requireAuth, (req: AuthenticatedRequest, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: 'Invalid task ID.' });
  const task = getTask(taskId);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  if (!actorCanSeeTask(req, task)) return res.status(404).json({ error: 'Task not found.' });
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
  ).all(taskId).map((row: any) => ({ ...row, details: JSON.parse(row.details_json) }));
  res.json({ task, issue_images: issueImages, photos, comments, history });
});

businessTaskRouter.patch('/companies/:companyId/tasks/:taskId/schedule', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  const taskId = parseId(req.params.taskId);
  if (!companyId || !taskId) return res.status(400).json({ error: 'Invalid company or task ID.' });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: 'Only owners and managers can change task schedules.' });
  const task = getTask(taskId);
  if (!task || task.company_id !== companyId) return res.status(404).json({ error: 'Task not found.' });
  if (task.status === 'completed') return res.status(409).json({ error: 'A completed task cannot be rescheduled.' });
  const dueAt = validDueDate(req.body?.due_at);
  if (!dueAt) return res.status(400).json({ error: 'Set a valid future deadline.' });
  const priority = String(req.body?.priority ?? task.priority);
  if (!VALID_PRIORITIES.has(priority)) return res.status(400).json({ error: 'Invalid task priority.' });
  db.transaction(() => {
    db.prepare("UPDATE business_tasks SET due_at = ?, priority = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?")
      .run(dueAt, priority, taskId, companyId);
    addTaskEvent(taskId, req.user!.id, 'schedule_changed', task.status, task.status, '', {
      previous_due_at: task.due_at, due_at: dueAt, previous_priority: task.priority, priority,
    });
    const recipient = task.accepted_by ?? task.assigned_user_id;
    if (recipient && recipient !== req.user!.id) notifyUser(recipient, task.issue_id, `Deadline or priority changed for work task #${taskId}.`);
    if (!recipient && task.team_id) {
      const crewMembers = db.prepare('SELECT user_id FROM company_team_members WHERE company_id = ? AND team_id = ?')
        .all(companyId, task.team_id) as Array<{ user_id: number }>;
      for (const crewMember of crewMembers) if (crewMember.user_id !== req.user!.id) {
        notifyUser(crewMember.user_id, task.issue_id, `Deadline or priority changed for crew task #${taskId}.`);
      }
    }
  })();
  res.json({ task: getTask(taskId) });
});

businessTaskRouter.patch('/companies/:companyId/tasks/:taskId/assignment', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  const taskId = parseId(req.params.taskId);
  if (!companyId || !taskId) return res.status(400).json({ error: 'Invalid company or task ID.' });
  const member = requireCompanyMember(req, res, companyId);
  if (!member) return;
  if (!canManage(member)) return res.status(403).json({ error: 'Only owners and managers can reassign work.' });
  const task = getTask(taskId);
  if (!task || task.company_id !== companyId) return res.status(404).json({ error: 'Task not found.' });
  if (!['assigned', 'accepted', 'in_progress', 'rework'].includes(task.status)) {
    return res.status(409).json({ error: 'A task awaiting review or already completed cannot be reassigned.' });
  }
  const hasUser = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'assigned_user_id');
  const hasTeam = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'team_id');
  if (!hasUser && !hasTeam) return res.status(400).json({ error: 'Choose an employee or crew.' });
  const assignedUserId = hasUser && req.body.assigned_user_id ? parseId(String(req.body.assigned_user_id)) : null;
  const teamId = hasTeam && req.body.team_id ? parseId(String(req.body.team_id)) : null;
  if (Boolean(assignedUserId) === Boolean(teamId)) return res.status(400).json({ error: 'Assign the task to exactly one employee or crew.' });
  if (assignedUserId) {
    const target = membership(companyId, assignedUserId);
    if (!target || target.role === 'owner') return res.status(400).json({ error: 'Choose an employee or manager in this company.' });
  }
  if (teamId) {
    const hasCrewMember = db.prepare(
      `SELECT 1 FROM company_teams t JOIN company_team_members tm ON tm.team_id = t.id AND tm.company_id = t.company_id
       JOIN company_members cm ON cm.company_id = tm.company_id AND cm.user_id = tm.user_id
       WHERE t.id = ? AND t.company_id = ? AND cm.role != 'owner' LIMIT 1`
    ).get(teamId, companyId);
    if (!hasCrewMember) return res.status(400).json({ error: 'Choose a crew with eligible company members.' });
  }
  const dueAt = Object.prototype.hasOwnProperty.call(req.body ?? {}, 'due_at') ? validDueDate(req.body.due_at) : task.due_at;
  if (!dueAt) return res.status(400).json({ error: 'Set a valid future deadline.' });
  const priority = String(req.body?.priority ?? task.priority);
  if (!VALID_PRIORITIES.has(priority)) return res.status(400).json({ error: 'Invalid task priority.' });
  const oldAssignee = task.assigned_user_id;
  const oldTeam = task.team_id;
  const previousStatus = task.status;
  const assign = db.transaction(() => {
    db.prepare(
      `UPDATE business_tasks SET assigned_user_id = ?, team_id = ?, accepted_by = NULL,
       status = 'assigned', due_at = ?, priority = ?, updated_at = datetime('now') WHERE id = ? AND company_id = ?`
    ).run(assignedUserId, teamId, dueAt, priority, taskId, companyId);
    addTaskEvent(taskId, req.user!.id, 'reassigned', previousStatus, 'assigned', '', {
      previous_assigned_user_id: oldAssignee, previous_team_id: oldTeam,
      assigned_user_id: assignedUserId, team_id: teamId, due_at: dueAt, priority,
    });
    if (assignedUserId) notifyUser(assignedUserId, task.issue_id, `Work task #${taskId} was assigned to you again.`);
    else {
      const recipients = db.prepare('SELECT user_id FROM company_team_members WHERE company_id = ? AND team_id = ?')
        .all(companyId, teamId) as Array<{ user_id: number }>;
      for (const recipient of recipients) notifyUser(recipient.user_id, task.issue_id, `Work task #${taskId} was assigned to your crew.`);
    }
  });
  assign();
  res.json({ task: getTask(taskId) });
});

businessTaskRouter.post('/tasks/:taskId/accept', requireAuth, (req: AuthenticatedRequest, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: 'Invalid task ID.' });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: 'Task not found.' });
  const member = membership(task.company_id, req.user!.id);
  if (!member) return res.status(403).json({ error: 'Company membership is required to accept work.' });
  if (member.role === 'owner') return res.status(403).json({ error: 'Only assigned workers can accept a task.' });
  if (task.status !== 'assigned') return res.status(409).json({ error: 'Only newly assigned tasks can be accepted.' });
  if (task.assigned_user_id !== req.user!.id) {
    const crewMember = task.team_id !== null && db.prepare(
      'SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?'
    ).get(task.company_id, task.team_id, req.user!.id);
    if (!crewMember) return res.status(403).json({ error: 'This task is not assigned to you or your crew.' });
  }
  const accept = db.transaction(() => {
    const changed = db.prepare(
      `UPDATE business_tasks SET status = 'accepted', accepted_by = ?, updated_at = datetime('now')
       WHERE id = ? AND status = 'assigned'`
    ).run(req.user!.id, taskId);
    if (changed.changes !== 1) throw new Error('Task was accepted by another employee.');
    addTaskEvent(taskId, req.user!.id, 'accepted', 'assigned', 'accepted');
    if (task.created_by !== req.user!.id) notifyUser(task.created_by, task.issue_id, `Task #${taskId} was accepted.`);
  });
  try { accept(); } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Could not accept task.' }); }
  res.json({ task: getTask(taskId) });
});

businessTaskRouter.post('/tasks/:taskId/start', requireAuth, (req: AuthenticatedRequest, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: 'Invalid task ID.' });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: 'Task not found.' });
  if (task.accepted_by !== req.user!.id || !['accepted', 'rework'].includes(task.status)) {
    return res.status(403).json({ error: 'Only the employee who accepted this task can start or resume it.' });
  }
  if (task.issue_status === 'resolved' || task.issue_status === 'rejected') return res.status(409).json({ error: 'The city issue is no longer open for work.' });
  const beforePhoto = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'before' LIMIT 1").get(taskId);
  if (!beforePhoto) return res.status(409).json({ error: 'The manager must add a before-work photo before work can start.' });
  const start = db.transaction(() => {
    const previousStatus = task.status;
    const changed = db.prepare(`UPDATE business_tasks SET status = 'in_progress', updated_at = datetime('now') WHERE id = ? AND status = ? AND accepted_by = ?`)
      .run(taskId, previousStatus, req.user!.id);
    if (changed.changes !== 1) throw new Error('Task state changed before work could start.');
    addTaskEvent(taskId, req.user!.id, previousStatus === 'rework' ? 'rework_started' : 'started', previousStatus, 'in_progress');
    addIssueStatusHistory(task.issue_id, 'in_progress', req.user!.id, `Business task #${taskId} started.`);
  });
  try { start(); } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Could not start task.' }); }
  res.json({ task: getTask(taskId) });
});

businessTaskRouter.post('/tasks/:taskId/submit', requireAuth, (req: AuthenticatedRequest, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: 'Invalid task ID.' });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: 'Task not found.' });
  if (task.accepted_by !== req.user!.id || task.status !== 'in_progress') {
    return res.status(403).json({ error: 'Only the assigned employee can submit work in progress for review.' });
  }
  const afterPhoto = db.prepare(
    "SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'after' LIMIT 1"
  ).get(taskId);
  if (!afterPhoto) return res.status(409).json({ error: 'Upload at least one completion photo before requesting review.' });
  const beforePhoto = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'before' LIMIT 1").get(taskId);
  if (!beforePhoto) return res.status(409).json({ error: 'A before-work photo is required before requesting review.' });
  const submit = db.transaction(() => {
    const changed = db.prepare(`UPDATE business_tasks SET status = 'awaiting_review', updated_at = datetime('now') WHERE id = ? AND status = 'in_progress' AND accepted_by = ?`)
      .run(taskId, req.user!.id);
    if (changed.changes !== 1) throw new Error('Task state changed before it could be submitted.');
    addTaskEvent(taskId, req.user!.id, 'submitted_for_review', 'in_progress', 'awaiting_review');
    const managers = db.prepare(
      `SELECT user_id FROM company_members WHERE company_id = ? AND role IN ('owner', 'manager')`
    ).all(task.company_id) as Array<{ user_id: number }>;
    for (const manager of managers) notifyUser(manager.user_id, task.issue_id, `Task #${taskId} is waiting for review.`);
  });
  try { submit(); } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Could not submit task.' }); }
  res.json({ task: getTask(taskId) });
});

businessTaskRouter.post('/tasks/:taskId/review', requireAuth, (req: AuthenticatedRequest, res) => {
  const taskId = parseId(req.params.taskId);
  if (!taskId) return res.status(400).json({ error: 'Invalid task ID.' });
  const task = getTask(taskId);
  if (!task) return res.status(404).json({ error: 'Task not found.' });
  const isAdmin = req.user!.role === 'admin';
  const member = membership(task.company_id, req.user!.id);
  if (!isAdmin && (!member || !canManage(member))) return res.status(403).json({ error: 'Only a company owner, manager, or QalaFix administrator can review work.' });
  if (task.status !== 'awaiting_review') return res.status(409).json({ error: 'Only submitted work can be reviewed.' });
  const decision = String(req.body?.decision ?? '');
  if (decision !== 'completed' && decision !== 'rework') return res.status(400).json({ error: 'Choose completed or rework.' });
  const comment = String(req.body?.comment ?? '').trim();
  if (decision === 'rework' && (comment.length < 2 || comment.length > 2000)) {
    return res.status(400).json({ error: 'Explain the changes required (2–2,000 characters).' });
  }
  if (decision === 'completed') {
    const hasBefore = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'before' LIMIT 1").get(taskId);
    const hasAfter = db.prepare("SELECT 1 FROM business_task_photos WHERE task_id = ? AND phase = 'after' LIMIT 1").get(taskId);
    if (!hasBefore || !hasAfter) return res.status(409).json({ error: 'Both before- and after-work photos are required to approve this task.' });
  }
  if (task.issue_status === 'rejected') return res.status(409).json({ error: 'The city issue was rejected and cannot be completed as a business task.' });
  const review = db.transaction(() => {
    const changed = db.prepare('UPDATE business_tasks SET status = ?, updated_at = datetime(\'now\') WHERE id = ? AND status = \'awaiting_review\'')
      .run(decision, taskId);
    if (changed.changes !== 1) throw new Error('Task state changed before review was recorded.');
    if (decision === 'completed') addIssueStatusHistory(task.issue_id, 'resolved', req.user!.id, `Business task #${taskId} was verified and completed.`);
    else addIssueStatusHistory(task.issue_id, 'in_progress', req.user!.id, `Business task #${taskId} returned for rework: ${comment}`);
    addTaskEvent(taskId, req.user!.id, decision === 'completed' ? 'approved' : 'rework_requested', 'awaiting_review', decision, comment);
    if (task.accepted_by && task.accepted_by !== req.user!.id) {
      notifyUser(task.accepted_by, task.issue_id, decision === 'completed'
        ? `Task #${taskId} was approved.`
        : `Task #${taskId} was returned for rework: ${comment}`);
    }
  });
  try { review(); } catch (error) { return res.status(409).json({ error: error instanceof Error ? error.message : 'Could not review task.' }); }
  res.json({ task: getTask(taskId) });
});

businessTaskRouter.post('/tasks/:taskId/comments', requireAuth, (req: AuthenticatedRequest, res) => {
  const taskId = parseId(req.params.taskId);
  const content = String(req.body?.content ?? '').trim();
  if (!taskId) return res.status(400).json({ error: 'Invalid task ID.' });
  if (content.length < 2 || content.length > 2000) return res.status(400).json({ error: 'Comment must be 2–2,000 characters.' });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: 'Task not found.' });
  const result = db.transaction(() => {
    const inserted = db.prepare('INSERT INTO business_task_comments (task_id, user_id, content) VALUES (?, ?, ?)')
      .run(taskId, req.user!.id, content);
    addTaskEvent(taskId, req.user!.id, 'comment_added', task.status, task.status, content, { comment_id: Number(inserted.lastInsertRowid) });
    return Number(inserted.lastInsertRowid);
  });
  res.status(201).json({ comment_id: result() });
});

function imageExtension(file: Express.Multer.File): string | null {
  const bytes = file.buffer;
  if (file.mimetype === 'image/jpeg' && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return '.jpg';
  if (file.mimetype === 'image/png' && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return '.png';
  if (file.mimetype === 'image/webp' && bytes.toString('ascii', 0, 4) === 'RIFF' && bytes.toString('ascii', 8, 12) === 'WEBP') return '.webp';
  return null;
}

businessTaskRouter.post('/tasks/:taskId/photos/:phase', requireAuth, upload.single('photo'), (req: AuthenticatedRequest, res) => {
  const taskId = parseId(req.params.taskId);
  const phase = String(req.params.phase);
  if (!taskId) return res.status(400).json({ error: 'Invalid task ID.' });
  if (phase !== 'before' && phase !== 'after') return res.status(400).json({ error: 'Photo phase must be before or after.' });
  if (!req.file) return res.status(400).json({ error: 'Choose a photo to upload.' });
  const extension = imageExtension(req.file);
  if (!extension) return res.status(400).json({ error: 'Upload a valid JPEG, PNG, or WebP image.' });
  const task = getTask(taskId);
  if (!task || !actorCanSeeTask(req, task)) return res.status(404).json({ error: 'Task not found.' });
  const member = membership(task.company_id, req.user!.id);
  const isAdmin = req.user!.role === 'admin';
  if (phase === 'before') {
    if (!isAdmin && (!member || !canManage(member))) return res.status(403).json({ error: 'Only company managers can add before-work photos.' });
    if (task.status !== 'assigned') return res.status(409).json({ error: 'Before-work photos can only be added before work starts.' });
  } else if (isAdmin || task.accepted_by !== req.user!.id || !['in_progress', 'rework'].includes(task.status)) {
    return res.status(403).json({ error: 'Only the assigned employee can upload completion photos while working.' });
  }
  const photoCount = db.prepare('SELECT COUNT(*) AS count FROM business_task_photos WHERE task_id = ? AND phase = ?')
    .get(taskId, phase) as { count: number };
  if (photoCount.count >= 20) return res.status(409).json({ error: 'A task can have up to 20 photos in each phase.' });
  const filename = `${crypto.randomUUID()}${extension}`;
  const targetPath = path.resolve(uploadsDir, filename);
  if (!targetPath.startsWith(uploadsDir + path.sep)) return res.status(400).json({ error: 'Invalid upload path.' });
  fs.writeFileSync(targetPath, req.file.buffer);
  const imageUrl = `/uploads/${filename}`;
  try {
    const insert = db.transaction(() => {
      const result = db.prepare(
        'INSERT INTO business_task_photos (task_id, uploaded_by, phase, image_url, caption) VALUES (?, ?, ?, ?, ?)'
      ).run(taskId, req.user!.id, phase, imageUrl, String(req.body?.caption ?? '').trim().slice(0, 250));
      addTaskEvent(taskId, req.user!.id, 'photo_added', task.status, task.status, '', { phase, photo_id: Number(result.lastInsertRowid) });
      return Number(result.lastInsertRowid);
    });
    res.status(201).json({ photo_id: insert(), image_url: imageUrl, phase });
  } catch (error) {
    fs.unlinkSync(targetPath);
    console.error('Failed to save business task photo:', error);
    res.status(500).json({ error: 'Could not save task photo.' });
  }
});

