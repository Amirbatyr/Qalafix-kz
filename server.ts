import express from 'express';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import multer from 'multer';
import { createServer as createViteServer } from 'vite';
import 'dotenv/config';

import { db, initDatabase } from './server/db.ts';
import { seedDemoDataIfEmpty, seedForumIfEmpty } from './server/seed.ts';
import {
  attachOptionalAuth,
  claimInitialAdminPasscode,
  getAdminSetupState,
  getUserById,
  hashPassword,
  requireAdmin,
  requireAuth,
  signSessionToken,
  verifyAdminPasscode,
  verifyPassword,
  type AuthenticatedRequest,
} from './server/auth.ts';
import {
  ALLOWED_CATEGORIES,
  ALLOWED_FORUM_TOPICS,
  ALLOWED_PRIORITIES,
  ALLOWED_STATUSES,
  computeAnalytics,
  findDuplicateCandidates,
  getForumPostById,
  getIssueById,
  getUserNotifications,
  matchIssuesForAssistant,
  queryForumPosts,
  queryIssues,
} from './server/queries.ts';
import {
  AiGeneratedPhotoError,
  AiNotConfiguredError,
  AiUpstreamError,
  analyzeIssuePhoto,
  askCityAssistant,
  generateAnalyticsInsights,
  verifyPhotoAuthenticity,
} from './server/ai.ts';
import type {
  ForumTopicType,
  IssueCategory,
  IssuePriority,
  IssueStatus,
  Language,
} from './src/types/qalafix.ts';

initDatabase();
seedDemoDataIfEmpty();
seedForumIfEmpty();

const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 8 * 1024 * 1024 },
});

const ALLOWED_IMAGE_MIME: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

function saveUploadedImage(file: Express.Multer.File): string {
  const ext = ALLOWED_IMAGE_MIME[file.mimetype];
  if (!ext) {
    throw new Error('Поддерживаются только изображения JPEG, PNG или WebP.');
  }
  const filename = `${crypto.randomUUID()}${ext}`;
  const targetPath = path.resolve(uploadsDir, filename);
  if (!targetPath.startsWith(uploadsDir + path.sep)) {
    throw new Error('Недопустимый путь сохранения файла.');
  }
  fs.writeFileSync(targetPath, file.buffer);
  return `/uploads/${filename}`;
}

async function assertAuthenticPhoto(
  file: Express.Multer.File,
  lang: Language = 'ru'
) {
  if (!ALLOWED_IMAGE_MIME[file.mimetype]) {
    throw new Error('Поддерживаются только изображения JPEG, PNG или WebP.');
  }
  const base64 = file.buffer.toString('base64');
  const authenticity = await verifyPhotoAuthenticity(
    base64,
    file.mimetype,
    lang,
    file.buffer
  );
  if (
    !authenticity.isRealPhoto ||
    authenticity.isAiGenerated ||
    authenticity.authenticityVerdict !== 'authentic'
  ) {
    throw new AiGeneratedPhotoError(authenticity);
  }
  return authenticity;
}

const LOCAL_KAZAKHSTAN_STREETS = [
  // 8 районов Алматы
  { name: 'Алмалинский район, Алматы', lat: 43.2538, lng: 76.9255, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Бостандыкский район, Алматы', lat: 43.2185, lng: 76.9125, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Медеуский район, Алматы', lat: 43.2395, lng: 76.9715, city: 'Алматы', district: 'Медеуский' },
  { name: 'Ауэзовский район, Алматы', lat: 43.2305, lng: 76.8465, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Жетысуский район, Алматы', lat: 43.2835, lng: 76.9125, city: 'Алматы', district: 'Жетысуский' },
  { name: 'Алатауский район, Алматы', lat: 43.2845, lng: 76.8245, city: 'Алматы', district: 'Алатауский' },
  { name: 'Наурызбайский район, Алматы', lat: 43.2045, lng: 76.8145, city: 'Алматы', district: 'Наурызбайский' },
  { name: 'Турксибский район, Алматы', lat: 43.3145, lng: 76.9565, city: 'Алматы', district: 'Турксибский' },

  // Ключевые проспекты, улицы, трассы и ориентиры Алматы
  { name: 'Проспект Абая, Алматы', lat: 43.2401, lng: 76.9125, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Проспект Абая — ул. Байтурсынова, Алматы', lat: 43.2403, lng: 76.9278, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Сатпаева, Алматы', lat: 43.2356, lng: 76.9125, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Улица Толе би, Алматы', lat: 43.2528, lng: 76.9154, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Проспект Назарбаева, Алматы', lat: 43.2498, lng: 76.9465, city: 'Алматы', district: 'Медеуский' },
  { name: 'Проспект Достык, Алматы', lat: 43.2448, lng: 76.9562, city: 'Алматы', district: 'Медеуский' },
  { name: 'Проспект Аль-Фараби, Алматы', lat: 43.2238, lng: 76.9421, city: 'Алматы', district: 'Медеуский' },
  { name: 'ВОАД (Восточная объездная автодорога), Алматы', lat: 43.2465, lng: 76.9825, city: 'Алматы', district: 'Медеуский' },
  { name: 'Улица Тимирязева, Алматы', lat: 43.2264, lng: 76.9182, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Улица Розыбакиева, Алматы', lat: 43.2082, lng: 76.8924, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Улица Жандосова, Алматы', lat: 43.2221, lng: 76.8835, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Проспект Райымбека, Алматы', lat: 43.2712, lng: 76.9122, city: 'Алматы', district: 'Жетысуский' },
  { name: 'Проспект Сейфуллина, Алматы', lat: 43.2654, lng: 76.9334, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Проспект Абылай хана, Алматы', lat: 43.2582, lng: 76.9408, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Жибек Жолы (Арбат), Алматы', lat: 43.2618, lng: 76.9412, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Панфилова, Алматы', lat: 43.2554, lng: 76.9438, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Гоголя, Алматы', lat: 43.2586, lng: 76.9385, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Макатаева, Алматы', lat: 43.2648, lng: 76.9462, city: 'Алматы', district: 'Медеуский' },
  { name: 'Улица Кабанбай батыра, Алматы', lat: 43.2492, lng: 76.9355, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Богенбай батыра, Алматы', lat: 43.2518, lng: 76.9312, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Курмангазы, Алматы', lat: 43.2452, lng: 76.9295, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Жарокова, Алматы', lat: 43.2295, lng: 76.9012, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Улица Ауэзова, Алматы', lat: 43.2375, lng: 76.9045, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Улица Гагарина, Алматы', lat: 43.2242, lng: 76.8975, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Улица Шаляпина, Алматы', lat: 43.2192, lng: 76.8542, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Улица Саина, Алматы', lat: 43.2345, lng: 76.8492, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Улица Момышулы, Алматы', lat: 43.2748, lng: 76.8295, city: 'Алматы', district: 'Алатауский' },
  { name: 'Улица Рыскулбекова, Алматы', lat: 43.2085, lng: 76.8765, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Проспект Рыскулова, Алматы', lat: 43.2835, lng: 76.9218, city: 'Алматы', district: 'Жетысуский' },
  { name: 'Проспект Суюнбая, Алматы', lat: 43.3145, lng: 76.9612, city: 'Алматы', district: 'Турксибский' },
  { name: 'Улица Бекмаханова, Алматы', lat: 43.3328, lng: 76.9682, city: 'Алматы', district: 'Турксибский' },
  { name: 'Улица Майлина / Аэропорт, Алматы', lat: 43.3368, lng: 76.9942, city: 'Алматы', district: 'Турксибский' },
  { name: 'Улица Северное Кольцо, Алматы', lat: 43.3095, lng: 76.9062, city: 'Алматы', district: 'Жетысуский' },
  { name: 'Улица Ашимова, Алматы', lat: 43.2175, lng: 76.8178, city: 'Алматы', district: 'Наурызбайский' },
  { name: 'Проспект Алатау, Алматы', lat: 43.2042, lng: 76.8095, city: 'Алматы', district: 'Наурызбайский' },
  { name: 'Мкр. Орбита 1-4, Алматы', lat: 43.2014, lng: 76.8855, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Мкр. Самал 1-3, Алматы', lat: 43.2292, lng: 76.9541, city: 'Алматы', district: 'Медеуский' },
  { name: 'Мкр. Мамыр, Алматы', lat: 43.2182, lng: 76.8425, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Мкр. Таугуль, Алматы', lat: 43.2135, lng: 76.8685, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Мкр. Аксай, Алматы', lat: 43.2342, lng: 76.8345, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Мкр. Жетысу, Алматы', lat: 43.2248, lng: 76.8412, city: 'Алматы', district: 'Ауэзовский' },
  { name: 'Мкр. Тастак, Алматы', lat: 43.2562, lng: 76.8842, city: 'Алматы', district: 'Алмалинский' },
  { name: 'Мкр. Айнабулак, Алматы', lat: 43.3012, lng: 76.9165, city: 'Алматы', district: 'Жетысуский' },
  { name: 'Мкр. Шанырак, Алматы', lat: 43.3065, lng: 76.8485, city: 'Алматы', district: 'Алатауский' },
  { name: 'Мкр. Нуркент / Алматы Арена', lat: 43.2662, lng: 76.8142, city: 'Алматы', district: 'Алатауский' },
  { name: 'Мкр. Саялы / Акбулак, Алматы', lat: 43.2815, lng: 76.8365, city: 'Алматы', district: 'Алатауский' },
  { name: 'Мкр. Шугыла, Алматы', lat: 43.2042, lng: 76.8095, city: 'Алматы', district: 'Наурызбайский' },
  { name: 'Мкр. Калкаман, Алматы', lat: 43.2215, lng: 76.8195, city: 'Алматы', district: 'Наурызбайский' },
  { name: 'Парк Первого Президента, Алматы', lat: 43.1942, lng: 76.8892, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Центральный парк культуры и отдыха, Алматы', lat: 43.2624, lng: 76.9688, city: 'Алматы', district: 'Медеуский' },
  { name: 'Ботанический сад, Алматы', lat: 43.2225, lng: 76.9158, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Атакент / ВДНХ, Алматы', lat: 43.2268, lng: 76.9052, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Зелёный базар, Алматы', lat: 43.2634, lng: 76.9532, city: 'Алматы', district: 'Медеуский' },
  { name: 'Мега Алма-Ата (Розыбакиева), Алматы', lat: 43.2018, lng: 76.8925, city: 'Алматы', district: 'Бостандыкский' },
  { name: 'Вокзал Алматы-1, Алматы', lat: 43.3412, lng: 76.9498, city: 'Алматы', district: 'Турксибский' },
  { name: 'Вокзал Алматы-2, Алматы', lat: 43.2741, lng: 76.9395, city: 'Алматы', district: 'Жетысуский' },
];

function normalizeGeoStr(str: string): string {
  return str.toLowerCase().replace(/ё/g, 'е').trim();
}

function inferAlmatyDistrict(lat: number, lng: number, displayName: string): string {
  const lower = normalizeGeoStr(displayName);
  const explicit: [string, string][] = [
    ['алмалин', 'Алмалинский'],
    ['бостандык', 'Бостандыкский'],
    ['медеу', 'Медеуский'],
    ['ауэзов', 'Ауэзовский'],
    ['жетысу', 'Жетысуский'],
    ['алатау', 'Алатауский'],
    ['наурызба', 'Наурызбайский'],
    ['турксиб', 'Турксибский'],
  ];
  for (const [key, name] of explicit) {
    if (lower.includes(key)) return name;
  }
  const centers = LOCAL_KAZAKHSTAN_STREETS.slice(0, 8);
  let best = 'Алмалинский';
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
  app.use(express.json({ limit: '4mb' }));

  app.use(
    '/uploads',
    express.static(uploadsDir, {
      setHeaders: (res) => {
        res.setHeader('X-Content-Type-Options', 'nosniff');
      },
    })
  );

  // Health & public config (exposes only boolean capability flags, never keys)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
      mapProviders: {
        osm: true,
        dgisConfigured: Boolean(process.env.DGIS_API_KEY?.trim()),
        googleMapsConfigured: Boolean(process.env.GOOGLE_MAPS_API_KEY?.trim()),
      },
    });
  });

  // --- AUTH ROUTES ---
  app.post('/api/auth/register', (req, res) => {
    const name = String(req.body?.name || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (name.length < 2 || !email.includes('@') || password.length < 6) {
      res.status(400).json({
        error: 'Укажите имя (от 2 символов), корректный email и пароль (от 6 символов).',
      });
      return;
    }

    const existing = db
      .prepare('SELECT id FROM users WHERE email = ?')
      .get(email);
    if (existing) {
      res.status(409).json({ error: 'Пользователь с таким email уже существует.' });
      return;
    }

    const hash = hashPassword(password);
    const result = db
      .prepare(
        'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
      )
      .run(name, email, hash, 'citizen');

    const user = getUserById(Number(result.lastInsertRowid))!;
    const token = signSessionToken(user);
    res.status(201).json({ user, token });
  });

  app.post('/api/auth/login', (req, res) => {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      res.status(400).json({ error: 'Введите email и пароль.' });
      return;
    }

    const row = db
      .prepare('SELECT * FROM users WHERE email = ?')
      .get(email) as
      | {
          id: number;
          name: string;
          email: string;
          password_hash: string;
          role: 'citizen' | 'admin';
          created_at: string;
        }
      | undefined;

    if (!row || !verifyPassword(password, row.password_hash)) {
      res.status(401).json({ error: 'Неверный email или пароль.' });
      return;
    }

    const user = {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      created_at: row.created_at,
    };
    const token = signSessionToken(user);
    res.json({ user, token });
  });

  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.user });
  });

  app.get('/api/auth/admin-status', (_req, res) => {
    res.json(getAdminSetupState());
  });

  app.post('/api/auth/admin-claim', (req, res) => {
    const passcode = String(req.body?.passcode || '');
    const name = String(req.body?.name || 'Администратор QalaFix').trim();
    const email = String(req.body?.email || 'admin@qalafix.kz').trim().toLowerCase();

    if (passcode.length < 6 || !email.includes('@')) {
      res.status(400).json({
        error: 'Задайте пароль администратора длиной не менее 6 символов и корректный email.',
      });
      return;
    }

    try {
      const user = claimInitialAdminPasscode(passcode, name, email);
      const token = signSessionToken(user);
      res.status(201).json({ user, token });
    } catch (err: any) {
      res.status(409).json({ error: err.message || 'Админ-доступ уже активирован.' });
    }
  });

  app.post('/api/auth/admin-login', (req, res) => {
    const passcode = String(req.body?.passcode || '');
    const email = String(req.body?.email || 'admin@qalafix.kz').trim().toLowerCase();

    if (!passcode) {
      res.status(400).json({ error: 'Введите пароль администратора.' });
      return;
    }

    if (!verifyAdminPasscode(passcode)) {
      res.status(401).json({ error: 'Неверный пароль администратора.' });
      return;
    }

    let adminRow = db
      .prepare('SELECT id FROM users WHERE role = ? ORDER BY id ASC LIMIT 1')
      .get('admin') as { id: number } | undefined;

    if (!adminRow) {
      const result = db
        .prepare(
          'INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
        )
        .run('Администратор QalaFix', email, hashPassword(passcode), 'admin');
      adminRow = { id: Number(result.lastInsertRowid) };
    }

    const user = getUserById(adminRow.id)!;
    const token = signSessionToken(user);
    res.json({ user, token });
  });

  // --- GEOCODING (Almaty 8 Districts + 55+ Streets + Issues + Almaty-bounded OSM Nominatim) ---
  app.get('/api/geocode', async (req, res) => {
    const q = String(req.query.q || '').trim();
    if (q.length < 2) {
      res.json({ results: [] });
      return;
    }

    const normalized = normalizeGeoStr(q);
    const tokens = normalized
      .split(/[\s,.-]+/)
      .filter((t) => t.length >= 2 && t !== 'ул' && t !== 'пр' && t !== 'алматы');
    const searchTokens = tokens.length > 0 ? tokens : [normalized];

    const localMatches = LOCAL_KAZAKHSTAN_STREETS.map((s) => {
      const target = normalizeGeoStr(s.name);
      const exactFull = target.includes(normalized) ? 3 : 0;
      const matchedCount = searchTokens.filter((t) => target.includes(t)).length;
      return { item: s, score: exactFull + matchedCount };
    })
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map(({ item: s }) => ({
        displayName: s.name,
        latitude: s.lat,
        longitude: s.lng,
        city: s.city,
        district: s.district,
        source: 'local_kz',
      }));

    if (localMatches.length >= 4) {
      res.json({ results: localMatches });
      return;
    }

    try {
      const url = new URL('https://nominatim.openstreetmap.org/search');
      url.searchParams.set('q', normalized.includes('алматы') ? q : `${q}, Алматы`);
      url.searchParams.set('format', 'jsonv2');
      url.searchParams.set('countrycodes', 'kz');
      url.searchParams.set('viewbox', '76.70,43.42,77.15,43.13');
      url.searchParams.set('bounded', '1');
      url.searchParams.set('limit', '5');
      url.searchParams.set('accept-language', 'ru');

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3000);
      const nomRes = await fetch(url.toString(), {
        headers: { 'User-Agent': 'QalaFixKZ-Platform/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (nomRes.ok) {
        const data = (await nomRes.json()) as Array<{
          display_name: string;
          lat: string;
          lon: string;
        }>;
        const remote = data.map((d) => {
          const lat = Number(d.lat);
          const lng = Number(d.lon);
          return {
            displayName: d.display_name,
            latitude: lat,
            longitude: lng,
            city: 'Алматы',
            district: inferAlmatyDistrict(lat, lng, d.display_name),
            source: 'nominatim',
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
      // Fallback cleanly to localMatches
    }

    res.json({ results: localMatches });
  });

  // --- ISSUES ROUTES ---
  app.get('/api/issues', attachOptionalAuth, (req: AuthenticatedRequest, res) => {
    const lat = req.query.lat ? Number(req.query.lat) : undefined;
    const lng = req.query.lng ? Number(req.query.lng) : undefined;
    const radiusMeters = req.query.radiusMeters
      ? Number(req.query.radiusMeters)
      : undefined;

    const issues = queryIssues({
      category: req.query.category ? String(req.query.category) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      city: req.query.city ? String(req.query.city) : undefined,
      district: req.query.district ? String(req.query.district) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
      lat: Number.isFinite(lat) ? lat : undefined,
      lng: Number.isFinite(lng) ? lng : undefined,
      radiusMeters: Number.isFinite(radiusMeters) ? radiusMeters : undefined,
      viewerUserId: req.user?.id,
    });

    res.json({ issues });
  });

  app.get('/api/issues/:id', attachOptionalAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Некорректный ID обращения.' });
      return;
    }
    const issue = getIssueById(id, req.user?.id);
    if (!issue) {
      res.status(404).json({ error: 'Обращение не найдено.' });
      return;
    }
    res.json({ issue });
  });

  app.post('/api/issues/check-duplicates', (req, res) => {
    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
      res.status(400).json({ error: 'Некорректные координаты.' });
      return;
    }
    const candidates = findDuplicateCandidates({
      category: req.body?.category ? String(req.body.category) : undefined,
      title: req.body?.title ? String(req.body.title) : undefined,
      description: req.body?.description ? String(req.body.description) : undefined,
      latitude,
      longitude,
    });
    res.json({ candidates });
  });

  app.post(
    '/api/issues',
    requireAuth,
    upload.single('photo'),
    async (req: AuthenticatedRequest, res) => {
      const title = String(req.body?.title || '').trim();
      const description = String(req.body?.description || '').trim();
      const category = String(req.body?.category || '') as IssueCategory;
      const priority = (String(req.body?.priority || 'medium') || 'medium') as IssuePriority;
      const city = String(req.body?.city || 'Алматы').trim();
      const district = String(req.body?.district || 'Алмалинский').trim();
      const address = String(req.body?.address || '').trim();
      const latitude = Number(req.body?.latitude);
      const longitude = Number(req.body?.longitude);
      const lang = (String(req.body?.lang || 'ru') as Language) || 'ru';
      const sourceType =
        req.body?.source_type === 'citizen_photo' ? 'citizen_photo' : 'citizen_map';

      if (title.length < 4 || description.length < 10 || address.length < 3) {
        res.status(400).json({
          error: 'Заполните название (от 4 симв.), описание (от 10 симв.) и адрес.',
        });
        return;
      }
      if (!ALLOWED_CATEGORIES.includes(category)) {
        res.status(400).json({ error: 'Некорректная категория проблемы.' });
        return;
      }
      if (!ALLOWED_PRIORITIES.includes(priority)) {
        res.status(400).json({ error: 'Некорректный приоритет.' });
        return;
      }
      if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
        res.status(400).json({ error: 'Укажите корректную точку на карте.' });
        return;
      }

      let imageUrl: string | null = null;
      if (req.file) {
        try {
          await assertAuthenticPhoto(req.file, lang);
          imageUrl = saveUploadedImage(req.file);
        } catch (err: any) {
          if (err instanceof AiGeneratedPhotoError) {
            res.status(422).json({
              error: `AI-проверка отклонила фото: ${err.message}`,
              code: 'AI_GENERATED_PHOTO_REJECTED',
              authenticity: err.authenticity,
            });
            return;
          }
          if (err instanceof AiNotConfiguredError) {
            res.status(503).json({
              error: 'Для проверки подлинности фотографий требуется настроить GEMINI_API_KEY на сервере.',
              code: 'GEMINI_API_KEY_MISSING',
            });
            return;
          }
          if (err instanceof AiUpstreamError) {
            console.error('Gemini upstream error on /api/issues:', err.code, err.message);
            res.status(err.statusCode).json({
              error: err.message,
              code: err.code,
            });
            return;
          }
          console.error('Photo verification error on /api/issues:', err);
          res.status(502).json({
            error: err?.message || 'Не удалось выполнить AI-проверку подлинности фото.',
          });
          return;
        }
      }

      const createTx = db.transaction(() => {
        const resInsert = db
          .prepare(
            `INSERT INTO issues (
              title, description, category, status, priority, city, district, address,
              latitude, longitude, user_id, source_type, demo_flag
            ) VALUES (?, ?, ?, 'detected', ?, ?, ?, ?, ?, ?, ?, ?, 0)`
          )
          .run(
            title,
            description,
            category,
            priority,
            city,
            district,
            address,
            latitude,
            longitude,
            req.user!.id,
            sourceType
          );

        const issueId = Number(resInsert.lastInsertRowid);

        if (imageUrl) {
          db.prepare(
            'INSERT INTO issue_images (issue_id, image_url, image_type) VALUES (?, ?, ?)'
          ).run(issueId, imageUrl, 'initial');
        }

        db.prepare(
          `INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by)
           VALUES (?, NULL, 'detected', ?, ?)`
        ).run(issueId, 'Обращение зарегистрировано жителем.', req.user!.id);

        db.prepare(
          'INSERT OR IGNORE INTO issue_subscriptions (issue_id, user_id) VALUES (?, ?)'
        ).run(issueId, req.user!.id);

        return issueId;
      });

      const issueId = createTx();
      const created = getIssueById(issueId, req.user!.id);
      res.status(201).json({ issue: created });
    }
  );

  // User edits own issue ONLY while status is still 'detected'
  app.patch('/api/issues/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: 'Обращение не найдено.' });
      return;
    }
    if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Нет прав на редактирование этого обращения.' });
      return;
    }
    if (existing.status !== 'detected' && req.user!.role !== 'admin') {
      res.status(403).json({
        error: 'Редактирование доступно только до начала проверки (статус «Обнаружено»).',
      });
      return;
    }

    const title = String(req.body?.title ?? existing.title).trim();
    const description = String(req.body?.description ?? existing.description).trim();
    const category = String(req.body?.category ?? existing.category) as IssueCategory;
    const address = String(req.body?.address ?? existing.address).trim();

    if (title.length < 4 || description.length < 10 || !ALLOWED_CATEGORIES.includes(category)) {
      res.status(400).json({ error: 'Проверьте корректность полей.' });
      return;
    }

    db.prepare(
      `UPDATE issues
       SET title = ?, description = ?, category = ?, address = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(title, description, category, address, id);

    res.json({ issue: getIssueById(id, req.user!.id) });
  });

  app.post('/api/issues/:id/confirm', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: 'Обращение не найдено.' });
      return;
    }

    const already = db
      .prepare('SELECT id FROM issue_confirmations WHERE issue_id = ? AND user_id = ?')
      .get(id, req.user!.id);

    if (already) {
      db.prepare('DELETE FROM issue_confirmations WHERE issue_id = ? AND user_id = ?').run(
        id,
        req.user!.id
      );
    } else {
      db.prepare(
        'INSERT INTO issue_confirmations (issue_id, user_id) VALUES (?, ?)'
      ).run(id, req.user!.id);
    }

    res.json({ issue: getIssueById(id, req.user!.id) });
  });

  app.post('/api/issues/:id/subscribe', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: 'Обращение не найдено.' });
      return;
    }

    const already = db
      .prepare('SELECT id FROM issue_subscriptions WHERE issue_id = ? AND user_id = ?')
      .get(id, req.user!.id);

    if (already) {
      db.prepare('DELETE FROM issue_subscriptions WHERE issue_id = ? AND user_id = ?').run(
        id,
        req.user!.id
      );
    } else {
      db.prepare(
        'INSERT INTO issue_subscriptions (issue_id, user_id) VALUES (?, ?)'
      ).run(id, req.user!.id);
    }

    res.json({ issue: getIssueById(id, req.user!.id) });
  });

  app.post('/api/issues/:id/comments', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const text = String(req.body?.text || '').trim();
    if (text.length < 2 || text.length > 1000) {
      res.status(400).json({ error: 'Комментарий должен содержать от 2 до 1000 символов.' });
      return;
    }
    const existing = getIssueById(id);
    if (!existing) {
      res.status(404).json({ error: 'Обращение не найдено.' });
      return;
    }

    db.prepare('INSERT INTO comments (issue_id, user_id, text) VALUES (?, ?, ?)').run(
      id,
      req.user!.id,
      text
    );

    res.status(201).json({ issue: getIssueById(id, req.user!.id) });
  });

  app.post(
    '/api/issues/:id/info',
    requireAuth,
    upload.single('photo'),
    async (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const note = String(req.body?.note || '').trim();
      const lang = (String(req.body?.lang || 'ru') as Language) || 'ru';
      const existing = getIssueById(id);
      if (!existing) {
        res.status(404).json({ error: 'Обращение не найдено.' });
        return;
      }
      if (note.length < 4 && !req.file) {
        res.status(400).json({ error: 'Добавьте уточнение или фотографию.' });
        return;
      }

      let imageUrl: string | null = null;
      if (req.file) {
        try {
          await assertAuthenticPhoto(req.file, lang);
          imageUrl = saveUploadedImage(req.file);
        } catch (err: any) {
          if (err instanceof AiGeneratedPhotoError) {
            res.status(422).json({
              error: `AI-проверка отклонила фото: ${err.message}`,
              code: 'AI_GENERATED_PHOTO_REJECTED',
              authenticity: err.authenticity,
            });
            return;
          }
          if (err instanceof AiNotConfiguredError) {
            res.status(503).json({
              error: 'Для проверки подлинности фотографий требуется настроить GEMINI_API_KEY на сервере.',
              code: 'GEMINI_API_KEY_MISSING',
            });
            return;
          }
          if (err instanceof AiUpstreamError) {
            console.error('Gemini upstream error on /api/issues/:id/info:', err.code, err.message);
            res.status(err.statusCode).json({
              error: err.message,
              code: err.code,
            });
            return;
          }
          console.error('Photo verification error on /api/issues/:id/info:', err);
          res.status(502).json({
            error: err?.message || 'Не удалось выполнить AI-проверку подлинности фото.',
          });
          return;
        }
      }

      db.transaction(() => {
        if (imageUrl) {
          db.prepare(
            'INSERT INTO issue_images (issue_id, image_url, image_type) VALUES (?, ?, ?)'
          ).run(id, imageUrl, 'update');
        }
        if (note) {
          db.prepare('INSERT INTO comments (issue_id, user_id, text) VALUES (?, ?, ?)').run(
            id,
            req.user!.id,
            `Дополнительная информация: ${note}`
          );
        }
      })();

      res.json({ issue: getIssueById(id, req.user!.id) });
    }
  );

  // --- USER CABINET ---
  app.get('/api/my/issues', requireAuth, (req: AuthenticatedRequest, res) => {
    const status = req.query.status ? String(req.query.status) : undefined;
    const issues = queryIssues({
      userId: req.user!.id,
      status,
      viewerUserId: req.user!.id,
    });
    res.json({ issues });
  });

  app.get('/api/my/subscriptions', requireAuth, (req: AuthenticatedRequest, res) => {
    const all = queryIssues({ viewerUserId: req.user!.id });
    const subscribed = all.filter((i) => i.user_subscribed);
    res.json({ issues: subscribed });
  });

  app.get('/api/my/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
    const notifications = getUserNotifications(req.user!.id);
    res.json({ notifications });
  });

  app.post('/api/my/notifications/read', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = req.body?.id ? Number(req.body.id) : null;
    if (id) {
      db.prepare('UPDATE notifications SET read_status = 1 WHERE id = ? AND user_id = ?').run(
        id,
        req.user!.id
      );
    } else {
      db.prepare('UPDATE notifications SET read_status = 1 WHERE user_id = ?').run(
        req.user!.id
      );
    }
    res.json({ notifications: getUserNotifications(req.user!.id) });
  });

  // --- ADMIN ROUTES (RBAC protected) ---
  app.patch(
    '/api/admin/issues/:id',
    requireAdmin,
    upload.single('photo'),
    (req: AuthenticatedRequest, res) => {
      const id = Number(req.params.id);
      const existing = getIssueById(id);
      if (!existing) {
        res.status(404).json({ error: 'Обращение не найдено.' });
        return;
      }

      const title = String(req.body?.title ?? existing.title).trim();
      const description = String(req.body?.description ?? existing.description).trim();
      const category = String(req.body?.category ?? existing.category) as IssueCategory;
      const priority = String(req.body?.priority ?? existing.priority) as IssuePriority;
      const newStatus = String(req.body?.status ?? existing.status) as IssueStatus;
      const comment = String(req.body?.comment || '').trim();
      const duplicateOfId =
        req.body?.duplicate_of_id !== undefined && req.body?.duplicate_of_id !== ''
          ? Number(req.body.duplicate_of_id)
          : existing.duplicate_of_id ?? null;

      if (
        !ALLOWED_CATEGORIES.includes(category) ||
        !ALLOWED_PRIORITIES.includes(priority) ||
        !ALLOWED_STATUSES.includes(newStatus)
      ) {
        res.status(400).json({ error: 'Некорректные значения статуса, категории или приоритета.' });
        return;
      }

      let updateImageUrl: string | null = null;
      if (req.file) {
        try {
          updateImageUrl = saveUploadedImage(req.file);
        } catch (err: any) {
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
            'INSERT INTO issue_images (issue_id, image_url, image_type) VALUES (?, ?, ?)'
          ).run(id, updateImageUrl, 'update');
        }

        if (newStatus !== existing.status || comment) {
          db.prepare(
            `INSERT INTO issue_status_history (issue_id, previous_status, new_status, comment, changed_by)
             VALUES (?, ?, ?, ?, ?)`
          ).run(
            id,
            existing.status,
            newStatus,
            comment || `Статус обновлён администратором: ${newStatus}`,
            req.user!.id
          );

          // Notify author + all subscribers
          const subscriberIds = db
            .prepare('SELECT user_id FROM issue_subscriptions WHERE issue_id = ?')
            .all(id) as { user_id: number }[];

          const notifyUsers = new Set<number>([existing.user_id]);
          subscriberIds.forEach((s) => notifyUsers.add(s.user_id));

          const notifText = `Статус обращения «${title}» изменён на «${newStatus}»${comment ? `: ${comment}` : '.'}`;
          const insertNotif = db.prepare(
            'INSERT INTO notifications (user_id, issue_id, text) VALUES (?, ?, ?)'
          );
          for (const uid of notifyUsers) {
            insertNotif.run(uid, id, notifText);
          }
        }
      })();

      res.json({ issue: getIssueById(id, req.user!.id) });
    }
  );

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const users = db
      .prepare(
        `SELECT u.id, u.name, u.email, u.role, u.created_at,
          (SELECT COUNT(*) FROM issues i WHERE i.user_id = u.id) as issues_count
         FROM users u
         ORDER BY u.id ASC`
      )
      .all();
    res.json({ users });
  });

  app.patch('/api/admin/users/:id/role', requireAdmin, (req: AuthenticatedRequest, res) => {
    const targetId = Number(req.params.id);
    const role = String(req.body?.role || '');
    if (role !== 'citizen' && role !== 'admin') {
      res.status(400).json({ error: 'Недопустимая роль.' });
      return;
    }
    if (targetId === req.user!.id && role !== 'admin') {
      res.status(400).json({ error: 'Нельзя снять права администратора с самого себя.' });
      return;
    }
    db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, targetId);
    res.json({ user: getUserById(targetId) });
  });

  // --- COMMUNITY FORUM ROUTES ---
  app.get('/api/forum', attachOptionalAuth, (req: AuthenticatedRequest, res) => {
    const sortParam = String(req.query.sort || 'latest');
    const sort =
      sortParam === 'popular' || sortParam === 'discussed' ? sortParam : 'latest';

    const posts = queryForumPosts({
      topic_type: req.query.topic_type ? String(req.query.topic_type) : undefined,
      district: req.query.district ? String(req.query.district) : undefined,
      search: req.query.search ? String(req.query.search) : undefined,
      sort,
      viewerUserId: req.user?.id,
    });

    res.json({ posts });
  });

  app.get('/api/forum/:id', attachOptionalAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Некорректный ID обсуждения.' });
      return;
    }
    const post = getForumPostById(id, req.user?.id);
    if (!post) {
      res.status(404).json({ error: 'Обсуждение не найдено.' });
      return;
    }
    res.json({ post });
  });

  app.post('/api/forum', requireAuth, (req: AuthenticatedRequest, res) => {
    const title = String(req.body?.title || '').trim();
    const content = String(req.body?.content || '').trim();
    const topicType = String(req.body?.topic_type || 'discussion') as ForumTopicType;
    const district = String(req.body?.district || 'Весь Алматы').trim() || 'Весь Алматы';
    const rawRelatedId = req.body?.related_issue_id;

    if (title.length < 4 || title.length > 160) {
      res.status(400).json({ error: 'Заголовок темы должен содержать от 4 до 160 символов.' });
      return;
    }
    if (content.length < 10 || content.length > 4000) {
      res.status(400).json({ error: 'Текст сообщения должен содержать от 10 до 4000 символов.' });
      return;
    }
    if (!ALLOWED_FORUM_TOPICS.includes(topicType)) {
      res.status(400).json({ error: 'Некорректный тип темы.' });
      return;
    }

    let relatedIssueId: number | null = null;
    if (rawRelatedId !== undefined && rawRelatedId !== null && rawRelatedId !== '') {
      const parsedId = Number(rawRelatedId);
      if (!Number.isInteger(parsedId) || parsedId <= 0) {
        res.status(400).json({ error: 'Некорректная привязка к проблеме.' });
        return;
      }
      const existingIssue = getIssueById(parsedId);
      if (!existingIssue) {
        res.status(404).json({ error: 'Указанная проблема на карте не найдена.' });
        return;
      }
      relatedIssueId = parsedId;
    }

    const result = db
      .prepare(
        `INSERT INTO forum_posts (
          title, content, topic_type, district, related_issue_id, user_id, demo_flag
        ) VALUES (?, ?, ?, ?, ?, ?, 0)`
      )
      .run(
        title,
        content,
        topicType,
        district.slice(0, 80),
        relatedIssueId,
        req.user!.id
      );

    const created = getForumPostById(Number(result.lastInsertRowid), req.user!.id);
    res.status(201).json({ post: created });
  });

  app.post('/api/forum/:id/replies', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    const content = String(req.body?.content || '').trim();
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Некорректный ID обсуждения.' });
      return;
    }
    if (content.length < 2 || content.length > 2000) {
      res.status(400).json({ error: 'Ответ должен содержать от 2 до 2000 символов.' });
      return;
    }
    const existing = getForumPostById(id);
    if (!existing) {
      res.status(404).json({ error: 'Обсуждение не найдено.' });
      return;
    }

    db.transaction(() => {
      db.prepare('INSERT INTO forum_replies (post_id, user_id, content) VALUES (?, ?, ?)').run(
        id,
        req.user!.id,
        content
      );
      db.prepare("UPDATE forum_posts SET updated_at = datetime('now') WHERE id = ?").run(id);
    })();

    res.status(201).json({ post: getForumPostById(id, req.user!.id) });
  });

  app.post('/api/forum/:id/like', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Некорректный ID обсуждения.' });
      return;
    }
    const existing = getForumPostById(id);
    if (!existing) {
      res.status(404).json({ error: 'Обсуждение не найдено.' });
      return;
    }

    const already = db
      .prepare('SELECT id FROM forum_likes WHERE post_id = ? AND user_id = ?')
      .get(id, req.user!.id);

    if (already) {
      db.prepare('DELETE FROM forum_likes WHERE post_id = ? AND user_id = ?').run(
        id,
        req.user!.id
      );
    } else {
      db.prepare('INSERT INTO forum_likes (post_id, user_id) VALUES (?, ?)').run(
        id,
        req.user!.id
      );
    }

    res.json({ post: getForumPostById(id, req.user!.id) });
  });

  app.delete('/api/forum/:id', requireAuth, (req: AuthenticatedRequest, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Некорректный ID обсуждения.' });
      return;
    }
    const existing = getForumPostById(id);
    if (!existing) {
      res.status(404).json({ error: 'Обсуждение не найдено.' });
      return;
    }
    if (existing.user_id !== req.user!.id && req.user!.role !== 'admin') {
      res.status(403).json({ error: 'Удалить тему может только автор или администратор.' });
      return;
    }

    db.prepare('DELETE FROM forum_posts WHERE id = ?').run(id);
    res.json({ ok: true });
  });

  // --- ANALYTICS ---
  app.get('/api/analytics', (req, res) => {
    const overview = computeAnalytics({
      city: req.query.city ? String(req.query.city) : undefined,
      district: req.query.district ? String(req.query.district) : undefined,
      category: req.query.category ? String(req.query.category) : undefined,
      status: req.query.status ? String(req.query.status) : undefined,
      dateFrom: req.query.dateFrom ? String(req.query.dateFrom) : undefined,
      dateTo: req.query.dateTo ? String(req.query.dateTo) : undefined,
    });
    res.json({ overview });
  });

  // --- AI ROUTES (Server-side Gemini Proxy) ---
  app.post(
    '/api/ai/verify-photo',
    upload.single('photo'),
    async (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Загрузите фотографию для проверки подлинности.' });
        return;
      }
      if (!ALLOWED_IMAGE_MIME[req.file.mimetype]) {
        res.status(400).json({ error: 'Допустимы форматы JPEG, PNG или WebP.' });
        return;
      }
      const lang = (String(req.body?.lang || 'ru') as Language) || 'ru';

      try {
        const base64 = req.file.buffer.toString('base64');
        const authenticity = await verifyPhotoAuthenticity(
          base64,
          req.file.mimetype,
          lang,
          req.file.buffer
        );
        if (
          !authenticity.isRealPhoto ||
          authenticity.isAiGenerated ||
          authenticity.authenticityVerdict !== 'authentic'
        ) {
          res.status(422).json({
            error: 'AI_GENERATED_PHOTO_REJECTED',
            message: authenticity.reason || 'Фото отклонено: обнаружены признаки генерации ИИ.',
            authenticity,
          });
          return;
        }
        res.json({ authenticity });
      } catch (err: any) {
        if (err instanceof AiNotConfiguredError) {
          res.status(503).json({
            error: 'GEMINI_API_KEY_MISSING',
            message:
              'Для проверки подлинности фотографий необходимо добавить GEMINI_API_KEY в настройки секретов сервера (Settings > Secrets).',
          });
          return;
        }
        if (err instanceof AiUpstreamError) {
          console.error('Gemini photo authenticity upstream error:', err.code, err.message);
          res.status(err.statusCode).json({
            error: err.code,
            message: err.message,
          });
          return;
        }
        console.error('Gemini photo authenticity error:', err);
        res.status(500).json({
          error: 'AI_ERROR',
          message: 'Не удалось проверить подлинность фотографии через AI.',
        });
      }
    }
  );

  app.post(
    '/api/ai/analyze-photo',
    upload.single('photo'),
    async (req, res) => {
      if (!req.file) {
        res.status(400).json({ error: 'Загрузите фотографию для AI-анализа.' });
        return;
      }
      if (!ALLOWED_IMAGE_MIME[req.file.mimetype]) {
        res.status(400).json({ error: 'Допустимы форматы JPEG, PNG или WebP.' });
        return;
      }
      const lang = (String(req.body?.lang || 'ru') as Language) || 'ru';

      try {
        const base64 = req.file.buffer.toString('base64');
        const analysis = await analyzeIssuePhoto(
          base64,
          req.file.mimetype,
          lang,
          req.file.buffer
        );
        res.json({ analysis });
      } catch (err: any) {
        if (err instanceof AiGeneratedPhotoError) {
          res.status(422).json({
            error: 'AI_GENERATED_PHOTO_REJECTED',
            message: err.message,
            authenticity: err.authenticity,
          });
          return;
        }
        if (err instanceof AiNotConfiguredError) {
          res.status(503).json({
            error: 'GEMINI_API_KEY_MISSING',
            message:
              'Для работы AI-анализа фотографий необходимо добавить GEMINI_API_KEY в настройки секретов сервера (Settings > Secrets).',
          });
          return;
        }
        if (err instanceof AiUpstreamError) {
          console.error('Gemini Vision upstream error:', err.code, err.message);
          res.status(err.statusCode).json({
            error: err.code,
            message: err.message,
          });
          return;
        }
        console.error('Gemini Vision error:', err);
        res.status(500).json({
          error: 'AI_ERROR',
          message: 'Не удалось выполнить AI-анализ фотографии. Попробуйте заполнить поля вручную.',
        });
      }
    }
  );

  app.post('/api/ai/analytics-summary', async (req, res) => {
    const lang = (String(req.body?.lang || 'ru') as Language) || 'ru';
    const filters = req.body?.filters || {};
    const overview = computeAnalytics({
      city: filters.city,
      district: filters.district,
      category: filters.category,
      status: filters.status,
      dateFrom: filters.dateFrom,
      dateTo: filters.dateTo,
    });

    try {
      const result = await generateAnalyticsInsights(overview, lang);
      res.json({ ...result, overview });
    } catch (err: any) {
      if (err instanceof AiNotConfiguredError) {
        res.status(503).json({
          error: 'GEMINI_API_KEY_MISSING',
          message:
            'Для генерации AI-аналитики требуется настроить GEMINI_API_KEY на сервере.',
        });
        return;
      }
      if (err instanceof AiUpstreamError) {
        console.error('Gemini Analytics upstream error:', err.code, err.message);
        res.status(err.statusCode).json({
          error: err.code,
          message: err.message,
        });
        return;
      }
      console.error('Gemini Analytics error:', err);
      res.status(500).json({
        error: 'AI_ERROR',
        message: 'Ошибка при генерации AI-аналитики.',
      });
    }
  });

  app.post('/api/ai/assistant', async (req, res) => {
    const question = String(req.body?.question || '').trim();
    const lang = (String(req.body?.lang || 'ru') as Language) || 'ru';
    if (question.length < 2) {
      res.status(400).json({ error: 'Введите вопрос.' });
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
      const referencedIssues = response.referencedIssueIds
        .map((id) => matchedIssues.find((i) => i.id === id))
        .filter(Boolean);
      res.json({
        answer: response.answer,
        referencedIssues,
        matchedCount: matchedIssues.length,
      });
    } catch (err: any) {
      if (err instanceof AiNotConfiguredError) {
        res.status(503).json({
          error: 'GEMINI_API_KEY_MISSING',
          message:
            'Для работы AI-помощника требуется настроить GEMINI_API_KEY в Settings > Secrets.',
        });
        return;
      }
      if (err instanceof AiUpstreamError) {
        console.error('Gemini Assistant upstream error:', err.code, err.message);
        res.status(err.statusCode).json({
          error: err.code,
          message: err.message,
        });
        return;
      }
      console.error('Gemini Assistant error:', err);
      res.status(500).json({
        error: 'AI_ERROR',
        message: 'Не удалось получить ответ от AI-помощника.',
      });
    }
  });

  // Vite middleware in dev, static dist in production
  if (process.env.NODE_ENV === 'production') {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`QalaFix KZ server running on http://0.0.0.0:${port}`);
  });
}

startServer();
