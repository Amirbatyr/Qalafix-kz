import crypto from 'node:crypto';
import { Router } from 'express';
import { db } from './db.ts';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from './auth.ts';
import type { CompanyMemberRole } from '../src/types/qalafix.ts';

export const businessRouter = Router();

const VALID_CATEGORIES = new Set([
  'roads',
  'lighting',
  'sidewalks',
  'cleanliness',
  'safety',
  'public_spaces',
  'other',
]);
const VALID_MEMBER_ROLES = new Set<CompanyMemberRole>(['owner', 'manager', 'employee']);
const VALID_INVITE_ROLES = new Set<CompanyMemberRole>(['manager', 'employee']);

interface CompanyRow {
  id: number;
  name: string;
  description: string;
  logo_url: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  website: string | null;
  work_categories: string;
  service_districts: string;
  verification_status: 'pending' | 'verified' | 'rejected';
  created_by: number;
  created_at: string;
  updated_at: string;
  member_role?: CompanyMemberRole;
  member_count?: number;
}

function companyResponse(row: CompanyRow) {
  return {
    ...row,
    work_categories: JSON.parse(row.work_categories) as string[],
    service_districts: JSON.parse(row.service_districts) as string[],
  };
}

function parseCompanyId(raw: string): number | null {
  const id = Number(raw);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

function invitationTokenHash(raw: string): string | null {
  if (raw.length !== 43 || !/^[A-Za-z0-9_-]{43}$/.test(raw)) return null;
  return crypto.createHash('sha256').update(raw).digest('hex');
}

function getMembership(companyId: number, userId: number) {
  return db
    .prepare(
      `SELECT cm.id, cm.company_id, cm.user_id, cm.role, cm.joined_at
       FROM company_members cm WHERE cm.company_id = ? AND cm.user_id = ?`
    )
    .get(companyId, userId) as
    | { id: number; company_id: number; user_id: number; role: CompanyMemberRole; joined_at: string }
    | undefined;
}

function requireMember(req: AuthenticatedRequest, res: Parameters<typeof requireAuth>[1], companyId: number) {
  const membership = req.user ? getMembership(companyId, req.user.id) : undefined;
  if (!membership) {
    res.status(404).json({ error: 'Company not found.' });
    return null;
  }
  return membership;
}

function requireCompanyRole(
  membership: { role: CompanyMemberRole },
  allowed: CompanyMemberRole[],
  res: Parameters<typeof requireAuth>[1]
): boolean {
  if (!allowed.includes(membership.role)) {
    res.status(403).json({ error: 'You do not have permission for this company action.' });
    return false;
  }
  return true;
}

function normalizeCompanyInput(body: Record<string, unknown>) {
  const name = String(body.name ?? '').trim();
  const description = String(body.description ?? '').trim();
  const contactEmail = String(body.contact_email ?? '').trim().toLowerCase();
  const contactPhone = String(body.contact_phone ?? '').trim();
  const website = String(body.website ?? '').trim();
  const logoUrl = String(body.logo_url ?? '').trim();

  if (name.length < 2 || name.length > 120) throw new Error('Company name must be 2–120 characters.');
  if (description.length > 2000) throw new Error('Description must be 2,000 characters or fewer.');
  if (contactEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contactEmail)) {
    throw new Error('Enter a valid contact email.');
  }
  if (contactPhone.length > 50) throw new Error('Contact phone is too long.');
  if (website && (!/^https:\/\//i.test(website) || website.length > 300)) {
    throw new Error('Website must be an HTTPS URL.');
  }
  if (logoUrl && (!/^https:\/\//i.test(logoUrl) || logoUrl.length > 500)) {
    throw new Error('Logo must be an HTTPS URL.');
  }

  const categories = body.work_categories;
  if (!Array.isArray(categories) || categories.length < 1 || categories.length > VALID_CATEGORIES.size ||
      categories.some((category) => typeof category !== 'string' || !VALID_CATEGORIES.has(category))) {
    throw new Error('Choose one or more valid work categories.');
  }
  const districts = body.service_districts;
  if (!Array.isArray(districts) || districts.length < 1 || districts.length > 30 || districts.some(
    (district) => typeof district !== 'string' || district.trim().length < 2 || district.trim().length > 100
  )) {
    throw new Error('Choose one or more service districts.');
  }

  return {
    name,
    description,
    contactEmail: contactEmail || null,
    contactPhone: contactPhone || null,
    website: website || null,
    logoUrl: logoUrl || null,
    categories: [...new Set(categories as string[])],
    districts: [...new Set((districts as string[]).map((district) => district.trim()))],
  };
}

businessRouter.get('/companies/mine', requireAuth, (req: AuthenticatedRequest, res) => {
  const rows = db.prepare(
    `SELECT c.*, cm.role AS member_role,
      (SELECT COUNT(*) FROM company_members all_members WHERE all_members.company_id = c.id) AS member_count
     FROM companies c JOIN company_members cm ON cm.company_id = c.id
     WHERE cm.user_id = ? ORDER BY c.created_at DESC`
  ).all(req.user!.id) as CompanyRow[];
  res.json({ companies: rows.map(companyResponse) });
});

businessRouter.post('/companies', requireAuth, (req: AuthenticatedRequest, res) => {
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
        req.user!.id
      );
      const companyId = Number(result.lastInsertRowid);
      db.prepare('INSERT INTO company_members (company_id, user_id, role) VALUES (?, ?, ?)')
        .run(companyId, req.user!.id, 'owner');
      return companyId;
    });
    const companyId = createCompany();
    const company = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId) as CompanyRow;
    res.status(201).json({ company: companyResponse({ ...company, member_role: 'owner', member_count: 1 }) });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not create company.' });
  }
});

businessRouter.get('/companies/:companyId', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const membership = requireMember(req, res, companyId);
  if (!membership) return;
  const row = db.prepare(
    `SELECT c.*, cm.role AS member_role,
      (SELECT COUNT(*) FROM company_members all_members WHERE all_members.company_id = c.id) AS member_count
     FROM companies c JOIN company_members cm ON cm.company_id = c.id
     WHERE c.id = ? AND cm.user_id = ?`
  ).get(companyId, req.user!.id) as CompanyRow;
  res.json({ company: companyResponse(row), member_role: membership.role });
});

businessRouter.patch('/companies/:companyId', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const membership = requireMember(req, res, companyId);
  if (!membership || !requireCompanyRole(membership, ['owner'], res)) return;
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
      input.name, input.description, input.logoUrl, input.contactEmail, input.contactPhone,
      input.website, JSON.stringify(input.categories), JSON.stringify(input.districts), companyId
    );
    const row = db.prepare('SELECT * FROM companies WHERE id = ?').get(companyId) as CompanyRow;
    res.json({ company: companyResponse({ ...row, member_role: 'owner' }) });
  } catch (error) {
    res.status(400).json({ error: error instanceof Error ? error.message : 'Could not update company.' });
  }
});

businessRouter.get('/companies/:companyId/members', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  if (!requireMember(req, res, companyId)) return;
  const members = db.prepare(
    `SELECT cm.id, cm.company_id, cm.user_id, cm.role, cm.joined_at, u.name, u.email
     FROM company_members cm JOIN users u ON u.id = cm.user_id
     WHERE cm.company_id = ? ORDER BY CASE cm.role WHEN 'owner' THEN 0 WHEN 'manager' THEN 1 ELSE 2 END, u.name`
  ).all(companyId);
  res.json({ members });
});

businessRouter.patch('/companies/:companyId/members/:memberId/role', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const memberId = parseCompanyId(req.params.memberId);
  if (!companyId || !memberId) return res.status(400).json({ error: 'Invalid company or member ID.' });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ['owner'], res)) return;
  const role = String(req.body?.role ?? '') as CompanyMemberRole;
  if (!VALID_MEMBER_ROLES.has(role) || role === 'owner') {
    return res.status(400).json({ error: 'Company roles may only be manager or employee.' });
  }
  const target = db.prepare('SELECT id, role FROM company_members WHERE company_id = ? AND id = ?')
    .get(companyId, memberId) as { id: number; role: CompanyMemberRole } | undefined;
  if (!target) return res.status(404).json({ error: 'Company member not found.' });
  if (target.role === 'owner') return res.status(403).json({ error: 'The company owner role cannot be changed here.' });
  db.prepare('UPDATE company_members SET role = ? WHERE company_id = ? AND id = ?').run(role, companyId, memberId);
  res.json({ ok: true });
});

businessRouter.delete('/companies/:companyId/members/:memberId', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const memberId = parseCompanyId(req.params.memberId);
  if (!companyId || !memberId) return res.status(400).json({ error: 'Invalid company or member ID.' });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ['owner'], res)) return;
  const target = db.prepare('SELECT role, user_id FROM company_members WHERE company_id = ? AND id = ?')
    .get(companyId, memberId) as { role: CompanyMemberRole; user_id: number } | undefined;
  if (!target) return res.status(404).json({ error: 'Company member not found.' });
  if (target.role === 'owner') return res.status(403).json({ error: 'The company owner cannot be removed.' });
  const activeWork = db.prepare(`SELECT 1 FROM business_tasks t WHERE t.company_id = ? AND t.status != 'completed'
    AND (t.assigned_user_id = ? OR t.accepted_by = ? OR EXISTS (
      SELECT 1 FROM company_team_members tm WHERE tm.company_id = t.company_id AND tm.team_id = t.team_id AND tm.user_id = ?
    )) LIMIT 1`).get(companyId, target.user_id, target.user_id, target.user_id);
  if (activeWork) return res.status(409).json({ error: 'Reassign active tasks before removing this employee.' });
  db.prepare('DELETE FROM company_members WHERE company_id = ? AND id = ?').run(companyId, memberId);
  res.json({ ok: true });
});

businessRouter.post('/companies/:companyId/invitations', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ['owner'], res)) return;
  const company = db.prepare('SELECT verification_status FROM companies WHERE id = ?').get(companyId) as
    { verification_status: string } | undefined;
  if (company?.verification_status !== 'verified') {
    return res.status(409).json({ error: 'Invitations are available after QalaFix verifies the company.' });
  }

  const rawEmail = String(req.body?.email ?? '').trim().toLowerCase();
  const email = rawEmail || null;
  const role = String(req.body?.role ?? 'employee') as CompanyMemberRole;
  if (!VALID_INVITE_ROLES.has(role)) return res.status(400).json({ error: 'Invite role must be manager or employee.' });
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: 'Enter a valid email address.' });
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
    if (existingMember) return res.status(409).json({ error: 'This user is already a company member.' });
    const existingInvite = db.prepare(
      `SELECT 1 FROM company_invitations WHERE company_id = ? AND lower(email) = ?
       AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')`
    ).get(companyId, email);
    if (existingInvite) return res.status(409).json({ error: 'An active invitation already exists for this email.' });
  }

  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const result = db.prepare(
    `INSERT INTO company_invitations (company_id, email, role, token_hash, invited_by, expires_at)
     VALUES (?, ?, ?, ?, ?, datetime('now', '+7 days'))`
  ).run(companyId, email, role, tokenHash, req.user!.id);
  const invitation = db.prepare('SELECT expires_at FROM company_invitations WHERE id = ?')
    .get(Number(result.lastInsertRowid)) as { expires_at: string };
  res.status(201).json({
    invitation: { token, email, role, expires_at: invitation.expires_at },
  });
});

businessRouter.get('/companies/:companyId/invitations', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const membership = requireMember(req, res, companyId);
  if (!membership || !requireCompanyRole(membership, ['owner'], res)) return;
  const invitations = db.prepare(
    `SELECT id, company_id, email, role, expires_at, created_at FROM company_invitations
     WHERE company_id = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')
     ORDER BY created_at DESC`
  ).all(companyId);
  res.json({ invitations });
});

businessRouter.delete('/companies/:companyId/invitations/:invitationId', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const invitationId = parseCompanyId(req.params.invitationId);
  if (!companyId || !invitationId) return res.status(400).json({ error: 'Invalid company or invitation ID.' });
  const membership = requireMember(req, res, companyId);
  if (!membership || !requireCompanyRole(membership, ['owner'], res)) return;
  const result = db.prepare(
    `UPDATE company_invitations SET revoked_at = datetime('now')
     WHERE id = ? AND company_id = ? AND accepted_at IS NULL AND revoked_at IS NULL`
  ).run(invitationId, companyId);
  if (!result.changes) return res.status(404).json({ error: 'Invitation not found.' });
  res.json({ ok: true });
});

businessRouter.get('/invitations/:token', (req, res) => {
  const tokenHash = invitationTokenHash(String(req.params.token));
  if (!tokenHash) return res.status(404).json({ error: 'Invitation not found.' });
  const invite = db.prepare(
    `SELECT ci.role, ci.email, ci.expires_at, ci.accepted_at, ci.revoked_at,
       c.id AS company_id, c.name AS company_name, c.verification_status
     FROM company_invitations ci JOIN companies c ON c.id = ci.company_id WHERE ci.token_hash = ?`
  ).get(tokenHash) as {
    role: CompanyMemberRole; email: string | null; expires_at: string; accepted_at: string | null;
    revoked_at: string | null; company_id: number; company_name: string; verification_status: string;
  } | undefined;
  if (!invite) return res.status(404).json({ error: 'Invitation not found.' });
  const expired = Date.parse(`${invite.expires_at.replace(' ', 'T')}Z`) <= Date.now();
  res.json({ invitation: {
    company_id: invite.company_id,
    company_name: invite.company_name,
    role: invite.role,
    email: invite.email,
    expires_at: invite.expires_at,
    expired,
    accepted: Boolean(invite.accepted_at),
    revoked: Boolean(invite.revoked_at),
    company_verified: invite.verification_status === 'verified',
  } });
});

businessRouter.post('/invitations/:token/accept', requireAuth, (req: AuthenticatedRequest, res) => {
  const tokenHash = invitationTokenHash(String(req.params.token));
  if (!tokenHash) return res.status(404).json({ error: 'Invitation not found.' });
  const accept = db.transaction(() => {
    const invite = db.prepare(
      `SELECT ci.*, c.verification_status FROM company_invitations ci
       JOIN companies c ON c.id = ci.company_id WHERE ci.token_hash = ?`
    ).get(tokenHash) as {
      id: number; company_id: number; email: string | null; role: CompanyMemberRole;
      expires_at: string; accepted_at: string | null; revoked_at: string | null; verification_status: string;
    } | undefined;
    if (!invite || invite.accepted_at || invite.revoked_at || Date.parse(`${invite.expires_at.replace(' ', 'T')}Z`) <= Date.now()) {
      return { error: 'This invitation is invalid, expired, or already used.' };
    }
    if (invite.verification_status !== 'verified') return { error: 'The company has not been verified yet.' };
    if (invite.email && invite.email.toLowerCase() !== req.user!.email.toLowerCase()) {
      return { error: 'Sign in with the email address this invitation was sent to.' };
    }
    if (getMembership(invite.company_id, req.user!.id)) return { error: 'You are already a company member.' };
    const claimed = db.prepare(
      `UPDATE company_invitations SET accepted_at = datetime('now')
       WHERE id = ? AND accepted_at IS NULL AND revoked_at IS NULL AND expires_at > datetime('now')`
    ).run(invite.id);
    if (claimed.changes !== 1) return { error: 'This invitation has already been used.' };
    db.prepare('INSERT INTO company_members (company_id, user_id, role) VALUES (?, ?, ?)')
      .run(invite.company_id, req.user!.id, invite.role);
    return { company_id: invite.company_id, role: invite.role };
  });
  try {
    const result = accept();
    if ('error' in result) return res.status(409).json({ error: result.error });
    res.json({ ok: true, ...result });
  } catch {
    res.status(409).json({ error: 'Could not accept this invitation.' });
  }
});

businessRouter.get('/companies/:companyId/teams', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  if (!requireMember(req, res, companyId)) return;
  const teams = db.prepare(
    `SELECT t.* FROM company_teams t WHERE t.company_id = ? ORDER BY t.name`
  ).all(companyId) as Array<Record<string, unknown> & { id: number }>;
  const getMembers = db.prepare(
    `SELECT u.id AS user_id, u.name, u.email, cm.role
     FROM company_team_members tm JOIN company_members cm
       ON cm.company_id = tm.company_id AND cm.user_id = tm.user_id
     JOIN users u ON u.id = tm.user_id WHERE tm.team_id = ? AND tm.company_id = ? ORDER BY u.name`
  );
  res.json({ teams: teams.map((team) => ({ ...team, members: getMembers.all(team.id, companyId) })) });
});

businessRouter.post('/companies/:companyId/teams', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  const membership = requireMember(req, res, companyId);
  if (!membership || !requireCompanyRole(membership, ['owner', 'manager'], res)) return;
  const name = String(req.body?.name ?? '').trim();
  const description = String(req.body?.description ?? '').trim();
  if (name.length < 2 || name.length > 100 || description.length > 500) {
    return res.status(400).json({ error: 'Team name must be 2–100 characters and description at most 500.' });
  }
  const result = db.prepare(
    'INSERT INTO company_teams (company_id, name, description, created_by) VALUES (?, ?, ?, ?)'
  ).run(companyId, name, description, req.user!.id);
  res.status(201).json({ team: db.prepare('SELECT * FROM company_teams WHERE id = ?').get(Number(result.lastInsertRowid)) });
});

businessRouter.delete('/companies/:companyId/teams/:teamId', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const teamId = parseCompanyId(req.params.teamId);
  if (!companyId || !teamId) return res.status(400).json({ error: 'Invalid company or team ID.' });
  const membership = requireMember(req, res, companyId);
  if (!membership || !requireCompanyRole(membership, ['owner', 'manager'], res)) return;
  const team = db.prepare('SELECT name FROM company_teams WHERE id = ? AND company_id = ?').get(teamId, companyId) as { name: string } | undefined;
  if (!team) return res.status(404).json({ error: 'Team not found.' });
  const activeTasks = db.prepare("SELECT id FROM business_tasks WHERE company_id = ? AND team_id = ? AND status != 'completed' LIMIT 1")
    .get(companyId, teamId);
  if (activeTasks) return res.status(409).json({ error: 'Reassign active crew tasks before deleting this crew.' });
  db.transaction(() => {
    const completedTasks = db.prepare("SELECT id FROM business_tasks WHERE company_id = ? AND team_id = ? AND status = 'completed'")
      .all(companyId, teamId) as Array<{ id: number }>;
    for (const task of completedTasks) {
      db.prepare('UPDATE business_tasks SET team_id = NULL WHERE id = ?').run(task.id);
      db.prepare(
        `INSERT INTO business_task_events (task_id, actor_user_id, event_type, from_status, to_status, comment, details_json)
         VALUES (?, ?, 'crew_archived', 'completed', 'completed', '', ?)`
      ).run(task.id, req.user!.id, JSON.stringify({ previous_team_id: teamId, previous_team_name: team.name }));
    }
    db.prepare('DELETE FROM company_teams WHERE id = ? AND company_id = ?').run(teamId, companyId);
  })();
  res.json({ ok: true });
});

businessRouter.post('/companies/:companyId/teams/:teamId/members', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const teamId = parseCompanyId(req.params.teamId);
  const userId = parseCompanyId(String(req.body?.user_id ?? ''));
  if (!companyId || !teamId || !userId) return res.status(400).json({ error: 'Invalid company, team, or member ID.' });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ['owner', 'manager'], res)) return;
  const target = getMembership(companyId, userId);
  if (!target || target.role === 'owner') return res.status(404).json({ error: 'Eligible company employee not found.' });
  try {
    db.prepare(
      `INSERT INTO company_team_members (company_id, team_id, user_id, added_by)
       VALUES (?, ?, ?, ?)`
    ).run(companyId, teamId, userId, req.user!.id);
  } catch {
    return res.status(404).json({ error: 'Team not found or employee is already on the team.' });
  }
  res.status(201).json({ ok: true });
});

businessRouter.delete('/companies/:companyId/teams/:teamId/members/:userId', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const teamId = parseCompanyId(req.params.teamId);
  const userId = parseCompanyId(req.params.userId);
  if (!companyId || !teamId || !userId) return res.status(400).json({ error: 'Invalid company, team, or member ID.' });
  const actor = requireMember(req, res, companyId);
  if (!actor || !requireCompanyRole(actor, ['owner', 'manager'], res)) return;
  const activeCrewWork = db.prepare("SELECT 1 FROM business_tasks WHERE company_id = ? AND team_id = ? AND status != 'completed' LIMIT 1")
    .get(companyId, teamId);
  if (activeCrewWork) return res.status(409).json({ error: 'Reassign active crew tasks before changing this crew.' });
  const result = db.prepare(
    'DELETE FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?'
  ).run(companyId, teamId, userId);
  if (!result.changes) return res.status(404).json({ error: 'Team member not found.' });
  res.json({ ok: true });
});

businessRouter.get('/admin/companies/pending', requireAdmin, (_req, res) => {
  const rows = db.prepare(
    `SELECT c.*, u.name AS applicant_name, u.email AS applicant_email
     FROM companies c JOIN users u ON u.id = c.created_by
     WHERE c.verification_status = 'pending' ORDER BY c.created_at`
  ).all() as Array<CompanyRow & { applicant_name: string; applicant_email: string }>;
  res.json({ companies: rows.map((row) => ({ ...companyResponse(row), applicant_name: row.applicant_name, applicant_email: row.applicant_email })) });
});

businessRouter.patch('/admin/companies/:companyId/review', requireAdmin, (req: AuthenticatedRequest, res) => {
  const companyId = parseCompanyId(req.params.companyId);
  const status = String(req.body?.status ?? '');
  if (!companyId || !['verified', 'rejected'].includes(status)) {
    return res.status(400).json({ error: 'Provide a valid company ID and review status.' });
  }
  const result = db.prepare(
    `UPDATE companies SET verification_status = ?, reviewed_by = ?, reviewed_at = datetime('now'),
      updated_at = datetime('now') WHERE id = ?`
  ).run(status, req.user!.id, companyId);
  if (!result.changes) return res.status(404).json({ error: 'Company not found.' });
  res.json({ ok: true, verification_status: status });
});

