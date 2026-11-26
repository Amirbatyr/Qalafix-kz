import { db } from './db.ts';
import type {
  AnalyticsOverview,
  DuplicateCandidate,
  ForumPost,
  ForumReply,
  ForumTopicType,
  IssueCategory,
  IssueComment,
  IssueImage,
  IssuePriority,
  IssueRecord,
  IssueStatus,
  IssueStatusHistoryItem,
  NotificationItem,
} from '../src/types/qalafix.ts';

export const ALLOWED_CATEGORIES: IssueCategory[] = [
  'roads',
  'lighting',
  'sidewalks',
  'cleanliness',
  'safety',
  'public_spaces',
  'other',
];

export const ALLOWED_STATUSES: IssueStatus[] = [
  'detected',
  'under_review',
  'accepted',
  'in_progress',
  'resolved',
  'rejected',
];

export const ALLOWED_PRIORITIES: IssuePriority[] = [
  'low',
  'medium',
  'high',
  'critical',
];

export interface IssueFilters {
  category?: string;
  status?: string;
  city?: string;
  district?: string;
  search?: string;
  dateFrom?: string;
  dateTo?: string;
  userId?: number;
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  viewerUserId?: number;
}

export function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeSearchText(str: string): string {
  return str.toLowerCase().replace(/ё/g, 'е').trim();
}

const CATEGORY_SEARCH_ALIASES: Record<IssueCategory, string> = {
  roads: 'дороги асфальт яма выбоина проезжая часть трасса перекресток',
  lighting: 'освещение фонарь свет темнота столб светильник переход',
  sidewalks: 'тротуар плитка бордюр пешеход пандус коляска дорожка',
  cleanliness: 'чистота мусор контейнер свалка урна арык ветки грязь',
  safety: 'безопасность люк знак светофор ограждение переход перекресток',
  public_spaces: 'парк сквер скамейка площадка фонтан двор благоустройство',
  other: 'другое инфраструктура город',
};

export function queryIssues(filters: IssueFilters = {}): IssueRecord[] {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (filters.category && filters.category !== 'all') {
    conditions.push('i.category = ?');
    params.push(filters.category);
  }
  if (filters.status && filters.status !== 'all') {
    conditions.push('i.status = ?');
    params.push(filters.status);
  }
  if (filters.city && filters.city !== 'all') {
    conditions.push('i.city = ?');
    params.push(filters.city);
  }
  if (filters.district && filters.district !== 'all') {
    conditions.push('i.district = ?');
    params.push(filters.district);
  }
  if (typeof filters.userId === 'number') {
    conditions.push('i.user_id = ?');
    params.push(filters.userId);
  }
  if (filters.dateFrom) {
    conditions.push('date(i.created_at) >= date(?)');
    params.push(filters.dateFrom);
  }
  if (filters.dateTo) {
    conditions.push('date(i.created_at) <= date(?)');
    params.push(filters.dateTo);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
      `SELECT
        i.*,
        u.name as author_name,
        (SELECT COUNT(*) FROM issue_confirmations c WHERE c.issue_id = i.id) as confirmations_count
      FROM issues i
      LEFT JOIN users u ON u.id = i.user_id
      ${whereClause}
      ORDER BY i.created_at DESC, i.id DESC`
    )
    .all(...params) as Array<
    Omit<IssueRecord, 'demo_flag' | 'images'> & { demo_flag: number }
  >;

  const allImages = db
    .prepare('SELECT * FROM issue_images ORDER BY id ASC')
    .all() as IssueImage[];

  const imagesByIssue = new Map<number, IssueImage[]>();
  for (const img of allImages) {
    const list = imagesByIssue.get(img.issue_id) || [];
    list.push(img);
    imagesByIssue.set(img.issue_id, list);
  }

  const confirmedSet = new Set<number>();
  const subscribedSet = new Set<number>();
  if (typeof filters.viewerUserId === 'number') {
    const confRows = db
      .prepare('SELECT issue_id FROM issue_confirmations WHERE user_id = ?')
      .all(filters.viewerUserId) as { issue_id: number }[];
    confRows.forEach((r) => confirmedSet.add(r.issue_id));

    const subRows = db
      .prepare('SELECT issue_id FROM issue_subscriptions WHERE user_id = ?')
      .all(filters.viewerUserId) as { issue_id: number }[];
    subRows.forEach((r) => subscribedSet.add(r.issue_id));
  }

  let mapped: IssueRecord[] = rows.map((row) => ({
    ...row,
    demo_flag: Boolean(row.demo_flag),
    confirmations_count: Number(row.confirmations_count || 0),
    user_confirmed: confirmedSet.has(row.id),
    user_subscribed: subscribedSet.has(row.id),
    images: imagesByIssue.get(row.id) || [],
  }));

  if (filters.search && filters.search.trim()) {
    const tokens = normalizeSearchText(filters.search)
      .split(/[\s,]+/)
      .filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      mapped = mapped.filter((item) => {
        const hay = normalizeSearchText(
          `${item.title} ${item.description} ${item.address} ${item.district} ${item.city} ${CATEGORY_SEARCH_ALIASES[item.category] || ''}`
        );
        return tokens.every((tok) => hay.includes(tok));
      });
    }
  }

  if (
    typeof filters.lat === 'number' &&
    typeof filters.lng === 'number' &&
    typeof filters.radiusMeters === 'number' &&
    filters.radiusMeters > 0
  ) {
    mapped = mapped.filter(
      (item) =>
        haversineMeters(
          filters.lat!,
          filters.lng!,
          item.latitude,
          item.longitude
        ) <= filters.radiusMeters!
    );
  }

  return mapped;
}

export function getIssueById(
  issueId: number,
  viewerUserId?: number
): IssueRecord | null {
  const row = db
    .prepare(
      `SELECT
        i.*,
        u.name as author_name,
        (SELECT COUNT(*) FROM issue_confirmations c WHERE c.issue_id = i.id) as confirmations_count
      FROM issues i
      LEFT JOIN users u ON u.id = i.user_id
      WHERE i.id = ?`
    )
    .get(issueId) as
    | (Omit<IssueRecord, 'demo_flag' | 'images'> & { demo_flag: number })
    | undefined;

  if (!row) return null;

  const images = db
    .prepare('SELECT * FROM issue_images WHERE issue_id = ? ORDER BY id ASC')
    .all(issueId) as IssueImage[];

  const history = db
    .prepare(
      `SELECT h.*, u.name as changed_by_name
       FROM issue_status_history h
       LEFT JOIN users u ON u.id = h.changed_by
       WHERE h.issue_id = ?
       ORDER BY h.created_at ASC, h.id ASC`
    )
    .all(issueId) as IssueStatusHistoryItem[];

  const comments = db
    .prepare(
      `SELECT c.*, u.name as author_name, u.role as author_role
       FROM comments c
       JOIN users u ON u.id = c.user_id
       WHERE c.issue_id = ?
       ORDER BY c.created_at ASC, c.id ASC`
    )
    .all(issueId) as IssueComment[];

  let userConfirmed = false;
  let userSubscribed = false;
  if (typeof viewerUserId === 'number') {
    userConfirmed = Boolean(
      db
        .prepare(
          'SELECT 1 FROM issue_confirmations WHERE issue_id = ? AND user_id = ?'
        )
        .get(issueId, viewerUserId)
    );
    userSubscribed = Boolean(
      db
        .prepare(
          'SELECT 1 FROM issue_subscriptions WHERE issue_id = ? AND user_id = ?'
        )
        .get(issueId, viewerUserId)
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
    comments,
  };
}

function tokenize(text: string): Set<string> {
  return new Set(
    text
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .filter((w) => w.length >= 3)
  );
}

export function findDuplicateCandidates(params: {
  category?: string;
  title?: string;
  description?: string;
  latitude: number;
  longitude: number;
  excludeId?: number;
}): DuplicateCandidate[] {
  const all = queryIssues();
  const queryTokens = tokenize(`${params.title || ''} ${params.description || ''}`);

  const candidates: DuplicateCandidate[] = [];

  for (const item of all) {
    if (params.excludeId && item.id === params.excludeId) continue;
    if (item.status === 'rejected') continue;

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
        image_url: item.images[0]?.image_url,
      });
    }
  }

  return candidates
    .sort((a, b) => b.similarity_score - a.similarity_score || a.distance_meters - b.distance_meters)
    .slice(0, 5);
}

export function computeAnalytics(filters: IssueFilters = {}): AnalyticsOverview {
  const items = queryIssues(filters);

  const catMap = new Map<IssueCategory, number>();
  ALLOWED_CATEGORIES.forEach((c) => catMap.set(c, 0));

  const districtMap = new Map<string, { count: number; resolved: number }>();
  const cityMap = new Map<string, number>();
  const dateMap = new Map<string, { count: number; resolved: number }>();
  const patternMap = new Map<
    string,
    { category: IssueCategory; district: string; count: number }
  >();
  const hotspotMap = new Map<
    string,
    { district: string; street: string; count: number; latSum: number; lngSum: number }
  >();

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

    if (item.status === 'resolved') resolved++;
    else if (item.status === 'under_review') underReview++;
    else if (item.status === 'in_progress') inProgress++;
    else if (item.status === 'detected') detected++;
    else if (item.status === 'accepted') accepted++;
    else if (item.status === 'rejected') rejected++;

    catMap.set(item.category, (catMap.get(item.category) || 0) + 1);

    const dEntry = districtMap.get(item.district) || { count: 0, resolved: 0 };
    dEntry.count++;
    if (item.status === 'resolved') dEntry.resolved++;
    districtMap.set(item.district, dEntry);

    cityMap.set(item.city, (cityMap.get(item.city) || 0) + 1);

    const day = item.created_at.slice(0, 10);
    const dateEntry = dateMap.get(day) || { count: 0, resolved: 0 };
    dateEntry.count++;
    if (item.status === 'resolved') dateEntry.resolved++;
    dateMap.set(day, dateEntry);

    const pKey = `${item.category}::${item.district}`;
    const pEntry = patternMap.get(pKey) || {
      category: item.category,
      district: item.district,
      count: 0,
    };
    pEntry.count++;
    patternMap.set(pKey, pEntry);

    const streetName = item.address.split(',')[0].trim() || item.district;
    const hKey = `${item.district}::${streetName}`;
    const hEntry = hotspotMap.get(hKey) || {
      district: item.district,
      street: streetName,
      count: 0,
      latSum: 0,
      lngSum: 0,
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
    byCategory: Array.from(catMap.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count),
    byDistrict: Array.from(districtMap.entries())
      .map(([district, val]) => ({ district, ...val }))
      .sort((a, b) => b.count - a.count),
    byCity: Array.from(cityMap.entries())
      .map(([city, count]) => ({ city, count }))
      .sort((a, b) => b.count - a.count),
    byDate: Array.from(dateMap.entries())
      .map(([date, val]) => ({ date, ...val }))
      .sort((a, b) => a.date.localeCompare(b.date)),
    hotspots: Array.from(hotspotMap.values())
      .map((h) => ({
        district: h.district,
        street: h.street,
        count: h.count,
        latitude: Number((h.latSum / h.count).toFixed(5)),
        longitude: Number((h.lngSum / h.count).toFixed(5)),
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
    recurringPatterns: Array.from(patternMap.values())
      .filter((p) => p.count >= 2)
      .sort((a, b) => b.count - a.count)
      .slice(0, 6),
  };
}

export function matchIssuesForAssistant(question: string): IssueRecord[] {
  const q = normalizeSearchText(question);
  const all = queryIssues();

  const streetKeywords = [
    'абая',
    'abay',
    'сатпаев',
    'satpayev',
    'толе би',
    'tole bi',
    'назарбаев',
    'nazarbayev',
    'достык',
    'dostyk',
    'аль-фараби',
    'al-farabi',
    'тимирязев',
    'розыбакиев',
    'жандосов',
    'райымбек',
    'гогол',
    'жибек жолы',
    'арбат',
    'сейфуллин',
    'момышулы',
    'суюнба',
    'майлин',
    'рыскулов',
    'саин',
    'орбит',
    'самал',
    'айнабулак',
    'калкаман',
    'шугыла',
    'шаляпин',
    'макатаев',
    'панфилов',
    'абылай',
    'бекмаханов',
    'богенбай',
    'кабанбай',
    'курмангазы',
    'жароков',
    'атакент',
    'вокзал',
    'аэропорт',
    'алматы арена',
    'тастак',
    'мамыр',
    'шанырак',
  ];

  const districtKeywords = [
    'алмалин',
    'бостандык',
    'медеу',
    'ауэзов',
    'жетысу',
    'алатау',
    'наурызба',
    'турксиб',
  ];

  const cityKeywords = [
    { key: 'алматы', value: 'Алматы' },
    { key: 'almaty', value: 'Алматы' },
  ];

  const categoryKeywords: { keys: string[]; cat: IssueCategory }[] = [
    { keys: ['дорог', 'яма', 'выбоин', 'асфальт', 'road', 'жол'], cat: 'roads' },
    { keys: ['освещ', 'фонар', 'свет', 'темн', 'light', 'жарық'], cat: 'lighting' },
    { keys: ['тротуар', 'плитк', 'пешеход', 'бордюр', 'sidewalk', 'жаяу'], cat: 'sidewalks' },
    { keys: ['мусор', 'чистот', 'контейнер', 'гряз', 'арык', 'trash', 'clean', 'қоқыс'], cat: 'cleanliness' },
    { keys: ['безопас', 'знак', 'люк', 'огражд', 'ливнев', 'safety', 'қауіп'], cat: 'safety' },
    { keys: ['парк', 'сквер', 'скамейк', 'площад', 'park', 'саябақ'], cat: 'public_spaces' },
  ];

  const statusKeywords: { keys: string[]; status: IssueStatus }[] = [
    { keys: ['решен', 'исправл', 'выполн', 'resolved', 'шешіл'], status: 'resolved' },
    { keys: ['проверк', 'review', 'тексер'], status: 'under_review' },
    { keys: ['работ', 'устранен', 'progress', 'жұмыс'], status: 'in_progress' },
    { keys: ['принят', 'accepted', 'қабыл'], status: 'accepted' },
    { keys: ['обнаруж', 'нов', 'detected', 'анықтал'], status: 'detected' },
  ];

  let filtered = all;

  const matchedCity = cityKeywords.find((c) => q.includes(c.key));
  if (matchedCity) {
    filtered = filtered.filter((i) => i.city === matchedCity.value);
  }

  const matchedStreet = streetKeywords.find((s) => q.includes(s));
  if (matchedStreet) {
    filtered = filtered.filter(
      (i) =>
        i.address.toLowerCase().includes(matchedStreet) ||
        i.title.toLowerCase().includes(matchedStreet)
    );
  }

  const matchedDistrict = districtKeywords.find((d) => q.includes(d));
  if (matchedDistrict) {
    filtered = filtered.filter((i) =>
      i.district.toLowerCase().includes(matchedDistrict)
    );
  }

  const matchedCat = categoryKeywords.find((c) =>
    c.keys.some((k) => q.includes(k))
  );
  if (matchedCat) {
    filtered = filtered.filter((i) => i.category === matchedCat.cat);
  }

  const matchedStatus = statusKeywords.find((s) =>
    s.keys.some((k) => q.includes(k))
  );
  if (matchedStatus) {
    filtered = filtered.filter((i) => i.status === matchedStatus.status);
  }

  if (q.includes('не решен') || q.includes('нерешен') || q.includes('unresolved') || q.includes('активн')) {
    filtered = filtered.filter((i) => i.status !== 'resolved' && i.status !== 'rejected');
  }

  return filtered;
}

export function getUserNotifications(userId: number): NotificationItem[] {
  return db
    .prepare(
      `SELECT n.*, i.title as issue_title
       FROM notifications n
       LEFT JOIN issues i ON i.id = n.issue_id
       WHERE n.user_id = ?
       ORDER BY n.created_at DESC, n.id DESC
       LIMIT 50`
    )
    .all(userId)
    .map((r: any) => ({
      ...r,
      read_status: Boolean(r.read_status),
    }));
}

export const ALLOWED_FORUM_TOPICS: ForumTopicType[] = [
  'complaint',
  'discussion',
  'proposal',
  'question',
];

export interface ForumFilters {
  topic_type?: string;
  district?: string;
  related_issue_id?: number;
  search?: string;
  sort?: 'latest' | 'popular' | 'discussed';
  viewerUserId?: number;
}

export function queryForumPosts(filters: ForumFilters = {}): ForumPost[] {
  const conditions: string[] = [];
  const params: unknown[] = [];

  if (
    filters.topic_type &&
    filters.topic_type !== 'all' &&
    ALLOWED_FORUM_TOPICS.includes(filters.topic_type as ForumTopicType)
  ) {
    conditions.push('fp.topic_type = ?');
    params.push(filters.topic_type);
  }
  if (filters.district && filters.district !== 'all') {
    conditions.push('fp.district = ?');
    params.push(filters.district);
  }
  if (filters.related_issue_id && Number.isInteger(filters.related_issue_id)) {
    conditions.push('fp.related_issue_id = ?');
    params.push(filters.related_issue_id);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const rows = db
    .prepare(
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
    )
    .all(...params) as Array<any>;

  const likedSet = new Set<number>();
  if (typeof filters.viewerUserId === 'number') {
    const likedRows = db
      .prepare('SELECT post_id FROM forum_likes WHERE user_id = ?')
      .all(filters.viewerUserId) as { post_id: number }[];
    likedRows.forEach((r) => likedSet.add(r.post_id));
  }

  let mapped: ForumPost[] = rows.map((row) => ({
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
    updated_at: row.updated_at,
  }));

  if (filters.search && filters.search.trim()) {
    const tokens = normalizeSearchText(filters.search)
      .split(/[\s,]+/)
      .filter((t) => t.length >= 2);
    if (tokens.length > 0) {
      mapped = mapped.filter((post) => {
        const hay = normalizeSearchText(
          `${post.title} ${post.content} ${post.district} ${post.author_name} ${post.related_issue_title || ''}`
        );
        return tokens.every((tok) => hay.includes(tok));
      });
    }
  }

  if (filters.sort === 'popular') {
    mapped.sort((a, b) => b.likes_count - a.likes_count || b.id - a.id);
  } else if (filters.sort === 'discussed') {
    mapped.sort((a, b) => b.replies_count - a.replies_count || b.id - a.id);
  }

  return mapped;
}

export function getForumPostById(
  postId: number,
  viewerUserId?: number
): ForumPost | null {
  const row = db
    .prepare(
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
    )
    .get(postId) as any;

  if (!row) return null;

  const replies = db
    .prepare(
      `SELECT fr.*, u.name as author_name, u.role as author_role
       FROM forum_replies fr
       JOIN users u ON u.id = fr.user_id
       WHERE fr.post_id = ?
       ORDER BY fr.created_at ASC, fr.id ASC`
    )
    .all(postId) as ForumReply[];

  let userLiked = false;
  if (typeof viewerUserId === 'number') {
    userLiked = Boolean(
      db
        .prepare('SELECT 1 FROM forum_likes WHERE post_id = ? AND user_id = ?')
        .get(postId, viewerUserId)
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
    replies,
  };
}

export function getForumPostByIssueId(
  issueId: number,
  viewerUserId?: number
): ForumPost | null {
  const row = db
    .prepare(
      'SELECT id FROM forum_posts WHERE related_issue_id = ? ORDER BY pinned DESC, updated_at DESC LIMIT 1'
    )
    .get(issueId) as { id: number } | undefined;

  if (!row) return null;
  return getForumPostById(row.id, viewerUserId);
}
