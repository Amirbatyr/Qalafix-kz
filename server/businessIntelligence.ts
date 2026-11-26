import { Router } from 'express';
import { GoogleGenAI } from '@google/genai';
import { db } from './db.ts';
import { requireAdmin, requireAuth, type AuthenticatedRequest } from './auth.ts';

export const businessIntelligenceRouter = Router();
const parseId = (value: string) => { const id = Number(value); return Number.isSafeInteger(id) && id > 0 ? id : null; };
const parseUtc = (value: string) => Date.parse(value.includes('T') ? value : value.replace(' ', 'T') + 'Z');
const distanceKm = (aLat: number, aLon: number, bLat: number, bLon: number) => {
  const rad = Math.PI / 180;
  const a = Math.sin((bLat - aLat) * rad / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin((bLon - aLon) * rad / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
};
type Company = { id: number; name: string; work_categories: string; service_districts: string; verification_status: string };
type Issue = { id: number; title: string; category: string; district: string; priority: string; status: string; latitude: number; longitude: number };
type Work = { id: number; company_id: number; assigned_user_id: number | null; team_id: number | null; status: string; category: string; district: string; latitude: number; longitude: number; due_at: string; created_at: string; completed_at: string | null; accepted_by: number | null };
const active = (work: Work) => work.status !== 'completed';
function companyMember(companyId: number, userId: number) {
  return db.prepare('SELECT role FROM company_members WHERE company_id = ? AND user_id = ?').get(companyId, userId) as { role: string } | undefined;
}
function manager(req: AuthenticatedRequest, res: any, companyId: number) {
  const member = companyMember(companyId, req.user!.id);
  if (!member) { res.status(404).json({ error: 'Company not found.' }); return false; }
  if (!['owner', 'manager'].includes(member.role)) { res.status(403).json({ error: 'Manager access required.' }); return false; }
  return true;
}
function taskRows(companyId: number): Work[] {
  return db.prepare(`SELECT t.id, t.company_id, t.assigned_user_id, t.team_id, t.accepted_by, t.status,
    t.category, t.due_at, t.created_at, i.district, i.latitude, i.longitude,
    (SELECT e.created_at FROM business_task_events e WHERE e.task_id = t.id AND e.event_type = 'approved' ORDER BY e.id DESC LIMIT 1) AS completed_at
    FROM business_tasks t JOIN issues i ON i.id = t.issue_id WHERE t.company_id = ?`).all(companyId) as Work[];
}
function eligible(company: Company, issue: Issue) {
  const categories = JSON.parse(company.work_categories) as string[];
  const districts = JSON.parse(company.service_districts) as string[];
  const norm = (value: string) => value.trim().normalize('NFKC').toLocaleLowerCase();
  return categories.includes(issue.category) && districts.some((value) => norm(value) === '*' || norm(value) === norm(issue.district));
}
function issueForRecommendation(issueId: number): Issue | undefined {
  return db.prepare('SELECT id, title, category, district, priority, status, latitude, longitude FROM issues WHERE id = ?').get(issueId) as Issue | undefined;
}
function nearest(issue: Issue, work: Work[]): number | null {
  if (!work.length) return null;
  return Math.min(...work.map((item) => distanceKm(issue.latitude, issue.longitude, item.latitude, item.longitude)));
}

businessIntelligenceRouter.get('/admin/issues/:issueId/company-recommendations', requireAdmin, (req, res) => {
  const issueId = parseId(req.params.issueId);
  if (!issueId) return res.status(400).json({ error: 'Invalid issue ID.' });
  const issue = issueForRecommendation(issueId);
  if (!issue) return res.status(404).json({ error: 'Issue not found.' });
  if (issue.status !== 'accepted') return res.status(409).json({ error: 'Only accepted issues can be recommended.' });
  const existingTask = db.prepare('SELECT 1 FROM business_tasks WHERE issue_id = ?').get(issueId);
  if (existingTask) return res.status(409).json({ error: 'Issue already has a task.' });
  const companies = db.prepare("SELECT id, name, work_categories, service_districts, verification_status FROM companies WHERE verification_status = 'verified'").all() as Company[];
  const recommendations = companies.filter((company) => eligible(company, issue)).map((company) => {
    const work = taskRows(company.id).filter(active);
    const nearbyKm = nearest(issue, work);
    const score = Math.max(0, Math.round(100 - Math.min(work.length * (issue.priority === 'critical' ? 9 : 6), 42) - (nearbyKm === null ? 0 : Math.min(nearbyKm * 0.8, 18))));
    return { company_id: company.id, company_name: company.name, score, active_tasks: work.length, nearby_km: nearbyKm === null ? null : Number(nearbyKm.toFixed(1)), reasons: [`Matches ${issue.category} specialization and ${issue.district} service area.`, `${work.length} active company task(s).`, nearbyKm === null ? 'No active work nearby for distance comparison.' : `Nearest active work is ${nearbyKm.toFixed(1)} km away.`, `Issue priority: ${issue.priority}.`] };
  }).sort((a, b) => b.score - a.score || a.company_id - b.company_id);
  res.json({ method: 'rule_based', issue_id: issueId, recommendations, approval_required: true });
});

businessIntelligenceRouter.get('/companies/:companyId/issues/:issueId/worker-recommendations', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId), issueId = parseId(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: 'Invalid company or issue ID.' });
  if (!manager(req, res, companyId)) return;
  const company = db.prepare('SELECT id, name, work_categories, service_districts, verification_status FROM companies WHERE id = ?').get(companyId) as Company | undefined;
  const issue = issueForRecommendation(issueId);
  if (!company || company.verification_status !== 'verified' || !issue) return res.status(404).json({ error: 'Company or issue not found.' });
  const access = db.prepare('SELECT 1 FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL').get(companyId, issueId);
  if (!access || issue.status !== 'accepted' || !eligible(company, issue) || db.prepare('SELECT 1 FROM business_tasks WHERE issue_id = ?').get(issueId)) {
    return res.status(403).json({ error: 'Issue is not available for assignment to this company.' });
  }
  const workers = db.prepare("SELECT cm.user_id, u.name FROM company_members cm JOIN users u ON u.id = cm.user_id WHERE cm.company_id = ? AND cm.role IN ('employee', 'manager') ORDER BY u.name").all(companyId) as Array<{ user_id: number; name: string }>;
  const work = taskRows(companyId).filter(active);
  const recommendations = workers.map((worker) => {
    const own = work.filter((task) => task.assigned_user_id === worker.user_id || task.accepted_by === worker.user_id || (task.team_id !== null && Boolean(db.prepare('SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?').get(companyId, task.team_id, worker.user_id))));
    const nearbyKm = nearest(issue, own);
    const loadPenalty = Math.min(own.length * (issue.priority === 'critical' ? 14 : 10), 56);
    const score = Math.max(0, Math.round(100 - loadPenalty - (nearbyKm === null ? 0 : Math.min(nearbyKm * 1.2, 24))));
    return { user_id: worker.user_id, name: worker.name, score, active_tasks: own.length, nearby_km: nearbyKm === null ? null : Number(nearbyKm.toFixed(1)), availability: 'not_recorded', reasons: [`${own.length} active task(s) assigned directly or through a crew.`, nearbyKm === null ? 'No active location for distance comparison.' : `Nearest active task is ${nearbyKm.toFixed(1)} km away.`, `Priority ${issue.priority} increases workload weight.`, 'Worker availability is not recorded.'] };
  }).sort((a, b) => b.score - a.score || a.user_id - b.user_id);
  res.json({ method: 'rule_based', issue_id: issueId, recommendations, approval_required: true });
});

businessIntelligenceRouter.post('/companies/:companyId/issues/:issueId/worker-recommendations/explain', requireAuth, async (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId), issueId = parseId(req.params.issueId);
  if (!companyId || !issueId) return res.status(400).json({ error: 'Invalid company or issue ID.' });
  if (!manager(req, res, companyId)) return;
  const access = db.prepare('SELECT 1 FROM company_issue_access WHERE company_id = ? AND issue_id = ? AND revoked_at IS NULL').get(companyId, issueId);
  const issue = issueForRecommendation(issueId);
  if (!access || !issue || issue.status !== 'accepted') return res.status(403).json({ error: 'Issue is not available.' });
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return res.status(503).json({ error: 'Gemini is not configured. Rule-based recommendations remain available.' });
  const workers = db.prepare("SELECT cm.user_id, u.name FROM company_members cm JOIN users u ON u.id = cm.user_id WHERE cm.company_id = ? AND cm.role IN ('employee', 'manager')").all(companyId) as Array<{ user_id: number; name: string }>;
  const currentWork = taskRows(companyId).filter(active);
  const signals = workers.map((worker) => {
    const own = currentWork.filter((task) => task.assigned_user_id === worker.user_id || task.accepted_by === worker.user_id || (task.team_id !== null && Boolean(db.prepare('SELECT 1 FROM company_team_members WHERE company_id = ? AND team_id = ? AND user_id = ?').get(companyId, task.team_id, worker.user_id))));
    return { name: worker.name, active_tasks: own.length, nearest_active_work_km: nearest(issue, own), availability: 'not_recorded' };
  });
  try {
    const ai = new GoogleGenAI({ apiKey: key });
    const response = await ai.models.generateContent({ model: 'gemini-4-hydrogen', contents: `Recommend one of these eligible workers and explain in 2 short Russian sentences using only the supplied workload and distance signals. Do not invent availability or qualifications, and do not claim the decision is automatic. Issue: ${JSON.stringify({ category: issue.category, district: issue.district, priority: issue.priority })}. Workers: ${JSON.stringify(signals)}. The manager makes the final decision.` });
    res.json({ explanation: String(response.text || '').slice(0, 1200), source: 'gemini', approval_required: true });
  } catch { res.status(502).json({ error: 'Gemini explanation is temporarily unavailable.' }); }
});

businessIntelligenceRouter.get('/companies/:companyId/analytics', requireAuth, (req: AuthenticatedRequest, res) => {
  const companyId = parseId(req.params.companyId);
  if (!companyId) return res.status(400).json({ error: 'Invalid company ID.' });
  if (!manager(req, res, companyId)) return;
  const company = db.prepare('SELECT id, name, work_categories, service_districts, verification_status FROM companies WHERE id = ?').get(companyId) as Company | undefined;
  if (!company) return res.status(404).json({ error: 'Company not found.' });
  const tasks = taskRows(companyId);
  const now = Date.now();
  const completed = tasks.filter((task) => task.status === 'completed' && task.completed_at);
  const elapsed = completed.map((task) => (parseUtc(task.completed_at!) - parseUtc(task.created_at)) / 3600000).filter((hours) => Number.isFinite(hours) && hours >= 0);
  const overdue = tasks.filter((task) => (task.completed_at ? parseUtc(task.completed_at) : now) > Date.parse(task.due_at));
  const categoryCounts: Record<string, number> = {}, districtCounts: Record<string, number> = {}, daily: Record<string, number> = {}, weekly: Record<string, number> = {};
  for (const task of tasks) { categoryCounts[task.category] = (categoryCounts[task.category] || 0) + 1; districtCounts[task.district] = (districtCounts[task.district] || 0) + 1; }
  let totalDelayHours = 0, lateCompleted = 0;
  for (const task of completed) {
    const date = new Date(parseUtc(task.completed_at!));
    if (Number.isNaN(date.getTime())) continue;
    const day = date.toISOString().slice(0, 10);
    const startOfWeek = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - ((date.getUTCDay() + 6) % 7))).toISOString().slice(0, 10);
    daily[day] = (daily[day] || 0) + 1; weekly[startOfWeek] = (weekly[startOfWeek] || 0) + 1;
    const delta = (date.getTime() - Date.parse(task.due_at)) / 3600000;
    totalDelayHours += delta;
    if (delta > 0) lateCompleted++;
  }
  const members = db.prepare("SELECT cm.user_id, u.name FROM company_members cm JOIN users u ON u.id=cm.user_id WHERE cm.company_id=? AND cm.role != 'owner' ORDER BY u.name").all(companyId) as Array<{ user_id: number; name: string }>;
  const workload = members.map((member) => ({ ...member, active: tasks.filter((task) => active(task) && (task.assigned_user_id === member.user_id || task.accepted_by === member.user_id || (task.team_id !== null && Boolean(db.prepare('SELECT 1 FROM company_team_members WHERE company_id=? AND team_id=? AND user_id=?').get(companyId, task.team_id, member.user_id))))).length, completed: completed.filter((task) => task.assigned_user_id === member.user_id || task.accepted_by === member.user_id).length }));
  const issueRows = db.prepare("SELECT category, district, status FROM issues WHERE status IN ('accepted', 'in_progress')").all() as Array<{ category: string; district: string; status: string }>;
  const issueConcentration: Record<string, number> = {};
  for (const issue of issueRows) if (eligible(company, { ...issue, id: 0, title: '', priority: '', latitude: 0, longitude: 0 })) issueConcentration[issue.district] = (issueConcentration[issue.district] || 0) + 1;
  res.json({ total: tasks.length, completed: completed.length, average_completion_hours: elapsed.length ? Number((elapsed.reduce((a, b) => a + b, 0) / elapsed.length).toFixed(1)) : null, overdue_count: overdue.length, overdue_share: tasks.length ? Number((overdue.length / tasks.length).toFixed(3)) : null, category_counts: categoryCounts, district_counts: districtCounts, issue_concentration: issueConcentration, daily_completion: daily, weekly_completion: weekly, workload, planned_vs_actual: { completed_on_time: completed.length - lateCompleted, completed_late: lateCompleted, average_delay_hours: completed.length ? Number((totalDelayHours / completed.length).toFixed(1)) : null } });
});
