import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import crypto from 'crypto';
import type {
  AIVisionAnalysis,
  AnalyticsOverview,
  IssueRecord,
  Language,
  PhotoAuthenticityResult,
} from '../src/types/qalafix.ts';

export class AiNotConfiguredError extends Error {
  constructor() {
    super('GEMINI_API_KEY is not configured on the server.');
    this.name = 'AiNotConfiguredError';
  }
}

export class AiGeneratedPhotoError extends Error {
  public readonly authenticity: PhotoAuthenticityResult;
  constructor(authenticity: PhotoAuthenticityResult) {
    super(authenticity.reason || 'Изображение распознано как сгенерированное ИИ или ненастоящее фото.');
    this.name = 'AiGeneratedPhotoError';
    this.authenticity = authenticity;
  }
}

export class AiUpstreamError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'AiUpstreamError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

export function classifyGeminiError(err: unknown): AiUpstreamError | AiNotConfiguredError | AiGeneratedPhotoError {
  if (
    err instanceof AiNotConfiguredError ||
    err instanceof AiGeneratedPhotoError ||
    err instanceof AiUpstreamError
  ) {
    return err;
  }
  const anyErr = err as any;
  let rawMsg = String(anyErr?.message || anyErr || 'Unknown Gemini API error');
  let rawStatus = Number(anyErr?.status || anyErr?.statusCode || anyErr?.code || 0);

  // Unwrap nested JSON error returned by @google/genai when present
  if (rawMsg.trim().startsWith('{')) {
    try {
      const parsed = JSON.parse(rawMsg);
      if (parsed?.error?.message) {
        rawMsg = String(parsed.error.message);
      }
      if (!rawStatus && parsed?.error?.code) {
        rawStatus = Number(parsed.error.code);
      }
    } catch {
      // keep rawMsg
    }
  }

  if (
    rawStatus === 403 ||
    rawMsg.includes('PERMISSION_DENIED') ||
    rawMsg.includes('API_KEY_INVALID') ||
    rawMsg.includes('API key not valid')
  ) {
    return new AiUpstreamError(
      rawStatus === 400 ? 400 : 403,
      'GEMINI_API_KEY_INVALID',
      `Ошибка доступа к Gemini API (${rawStatus || 403}). Проверьте GEMINI_API_KEY в Settings > Secrets: ${rawMsg}`
    );
  }
  if (rawStatus === 429 || rawMsg.includes('RESOURCE_EXHAUSTED') || rawMsg.includes('quota')) {
    return new AiUpstreamError(
      429,
      'GEMINI_QUOTA_EXCEEDED',
      `Превышена квота или лимит запросов Gemini API (429). Проверьте лимиты или ключ в Settings > Secrets: ${rawMsg}`
    );
  }
  if (rawStatus === 404 || rawMsg.includes('NOT_FOUND')) {
    return new AiUpstreamError(
      404,
      'GEMINI_MODEL_NOT_FOUND',
      `Модель Gemini недоступна (404): ${rawMsg}`
    );
  }
  if (rawStatus === 503 || rawMsg.includes('UNAVAILABLE') || rawMsg.includes('high demand')) {
    return new AiUpstreamError(
      503,
      'GEMINI_TEMPORARILY_UNAVAILABLE',
      `Сервис Gemini временно перегружен (503). Повторите попытку через несколько секунд.`
    );
  }
  return new AiUpstreamError(
    rawStatus >= 400 && rawStatus < 600 ? rawStatus : 502,
    'AI_UPSTREAM_ERROR',
    rawMsg
  );
}

async function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => {
          reject(new AiUpstreamError(504, 'GEMINI_TIMEOUT', `Превышено время ожидания ответа от Gemini (${label}).`));
        }, ms);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function generateWithRetry(
  ai: GoogleGenAI,
  params: Omit<Parameters<GoogleGenAI['models']['generateContent']>[0], 'model'>
) {
  const models = ['gemini-4-hydrogen', 'gemini-3.1-flash-lite'] as const;
  let lastError: unknown;

  for (const model of models) {
    const config =
      model === 'gemini-3.1-flash-lite' && params.config
        ? (() => {
            const { thinkingConfig: _omit, ...rest } = params.config;
            return rest;
          })()
        : params.config;

    try {
      const t0 = Date.now();
      const res = await withTimeout(
        ai.models.generateContent({
          ...params,
          config,
          model,
        }),
        10000,
        model
      );
      console.log(`[AI] ${model} succeeded in ${Date.now() - t0}ms`);
      return res;
    } catch (err) {
      lastError = err;
      const classified = classifyGeminiError(err);
      console.warn(`[AI] ${model} failed (${classified.message})`);
      const transient =
        classified instanceof AiUpstreamError &&
        (classified.statusCode === 503 || classified.statusCode === 429 || classified.statusCode === 504);
      if (!transient) {
        throw classified;
      }
    }
  }
  throw classifyGeminiError(lastError);
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new AiNotConfiguredError();
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function languageName(lang: Language): string {
  if (lang === 'kz') return 'Kazakh (Қазақша)';
  if (lang === 'en') return 'English';
  return 'Russian (Русский)';
}

// Short-lived SHA-256 verification cache so pre-upload checks aren't billed/delayed twice
const photoAuthCache = new Map<
  string,
  { result: PhotoAuthenticityResult; expiresAt: number }
>();

function normalizeVerdict(
  raw: string | undefined,
  isAiGenerated: boolean,
  isRealPhoto: boolean
): PhotoAuthenticityResult['authenticityVerdict'] {
  if (
    raw === 'authentic' ||
    raw === 'ai_generated' ||
    raw === 'manipulated' ||
    raw === 'not_a_real_photo'
  ) {
    return raw;
  }
  if (isAiGenerated) return 'ai_generated';
  if (!isRealPhoto) return 'not_a_real_photo';
  return 'authentic';
}

export async function verifyPhotoAuthenticity(
  base64Data: string,
  mimeType: string,
  lang: Language = 'ru',
  bufferForHash?: Buffer
): Promise<PhotoAuthenticityResult> {
  const hash = bufferForHash
    ? crypto.createHash('sha256').update(bufferForHash).digest('hex') + ':' + lang
    : null;

  if (hash) {
    const cached = photoAuthCache.get(hash);
    if (cached && cached.expiresAt > Date.now()) {
      return cached.result;
    }
  }

  const ai = getClient();
  const targetLang = languageName(lang);

  let raw = '{}';
  try {
    const response = await generateWithRetry(ai, {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text: `Perform a strict forensic authenticity check on this uploaded image for a Kazakhstan civic infrastructure reporting platform (QalaFix KZ).
Respond strictly in ${targetLang}.

Determine whether this is an AUTHENTIC real-world camera photograph OR an AI-generated / synthetic / manipulated / non-photographic image.
Inspect carefully for:
1. AI image generation signatures (Midjourney, DALL-E, Flux, Stable Diffusion, Imagen/Gemini, Sora): overly smooth or painterly asphalt/brick/foliage textures, surreal HDR glow, plastic perfection, impossible architecture/poles/wires, warped car wheels/pedestrians, garbled or unreadable Cyrillic/Latin characters on signs, license plates, or storefronts, or AI watermarks/sparkles.
2. CGI / 3D renders, drawings, digital illustrations, cartoons, memes, or obvious photo manipulation/compositing.
3. Screenshots of another screen or downloaded AI artwork rather than a genuine street/courtyard photo.

Be strict against AI-generated images: if you detect clear signs of AI generation or digital fabrication, set isAiGenerated=true, isRealPhoto=false, authenticityVerdict="ai_generated".
If it is a genuine real-world camera/smartphone photo (even with ordinary compression, grain, overcast lighting, or motion blur), set isRealPhoto=true, isAiGenerated=false, authenticityVerdict="authentic".

Return JSON with:
- isRealPhoto: boolean
- isAiGenerated: boolean
- authenticityVerdict: one of ["authentic", "ai_generated", "manipulated", "not_a_real_photo"]
- confidence: integer 0-100
- reason: 1-2 clear sentences in ${targetLang} explaining the decision
- detectedSignals: array of 2-3 short visual observations in ${targetLang}`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are a strict digital forensics and AI-generated image detection specialist protecting QalaFix KZ against synthetic, AI-generated, and fake urban issue photos.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            isRealPhoto: { type: Type.BOOLEAN },
            isAiGenerated: { type: Type.BOOLEAN },
            authenticityVerdict: { type: Type.STRING },
            confidence: { type: Type.INTEGER },
            reason: { type: Type.STRING },
            detectedSignals: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: [
            'isRealPhoto',
            'isAiGenerated',
            'authenticityVerdict',
            'confidence',
            'reason',
            'detectedSignals',
          ],
        },
      },
    });
    raw = (response.text ?? '{}').trim();
  } catch (err) {
    throw classifyGeminiError(err);
  }
  const parsed = JSON.parse(raw) as Partial<PhotoAuthenticityResult>;

  const isAiGenerated = Boolean(parsed.isAiGenerated);
  const isRealPhoto = Boolean(parsed.isRealPhoto) && !isAiGenerated;
  const verdict = normalizeVerdict(parsed.authenticityVerdict, isAiGenerated, isRealPhoto);

  const result: PhotoAuthenticityResult = {
    isRealPhoto: verdict === 'authentic' && !isAiGenerated,
    isAiGenerated: isAiGenerated || verdict === 'ai_generated',
    authenticityVerdict: verdict,
    confidence: Math.max(0, Math.min(100, Number(parsed.confidence ?? 80))),
    reason: parsed.reason || '',
    detectedSignals: Array.isArray(parsed.detectedSignals)
      ? parsed.detectedSignals.slice(0, 4)
      : [],
  };

  if (hash) {
    if (photoAuthCache.size > 300) photoAuthCache.clear();
    photoAuthCache.set(hash, { result, expiresAt: Date.now() + 15 * 60 * 1000 });
  }

  return result;
}

export async function analyzeIssuePhoto(
  base64Data: string,
  mimeType: string,
  lang: Language = 'ru',
  bufferForHash?: Buffer
): Promise<AIVisionAnalysis> {
  const authenticity = await verifyPhotoAuthenticity(
    base64Data,
    mimeType,
    lang,
    bufferForHash
  );

  if (!authenticity.isRealPhoto || authenticity.isAiGenerated || authenticity.authenticityVerdict !== 'authentic') {
    throw new AiGeneratedPhotoError(authenticity);
  }

  const ai = getClient();
  const targetLang = languageName(lang);

  let raw = '{}';
  try {
    const response = await generateWithRetry(ai, {
      contents: {
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Data,
            },
          },
          {
            text: `Analyze this urban infrastructure photograph for a civic issue reporting platform in Kazakhstan (QalaFix KZ).
Respond strictly in ${targetLang}.
Return structured JSON describing:
- issueType: concise classification of what is visible
- category: strictly one of ['roads', 'lighting', 'sidewalks', 'cleanliness', 'safety', 'public_spaces', 'other']
- title: concise clear title (max 80 chars)
- description: factual, neutral, verifiable 2-3 sentence description of what is visible and why inspection may be needed. NEVER state that the issue is officially confirmed or verified by authorities. Use careful phrasing like "на изображении заметно..." / "рекомендуется проверка состояния участка".
- preliminarySeverity: short label in ${targetLang} (e.g. "Средняя предварительная серьёзность")
- preliminaryPriority: strictly one of ['low', 'medium', 'high', 'critical'] as a preliminary estimate
- duplicateHints: 2-3 short search keywords in ${targetLang} useful for checking similar nearby issues
- disclaimer: a 1-sentence note in ${targetLang} stating this is an automated preliminary AI assessment requiring human/admin verification.`,
          },
        ],
      },
      config: {
        systemInstruction:
          'You are an urban infrastructure computer-vision assistant for QalaFix KZ. Provide factual, verifiable preliminary observations only. Never claim official confirmation.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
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
              items: { type: Type.STRING },
            },
            disclaimer: { type: Type.STRING },
          },
          required: [
            'issueType',
            'category',
            'title',
            'description',
            'preliminarySeverity',
            'preliminaryPriority',
            'duplicateHints',
            'disclaimer',
          ],
        },
      },
    });
    raw = (response.text ?? '{}').trim();
  } catch (err) {
    throw classifyGeminiError(err);
  }
  const parsed = JSON.parse(raw) as AIVisionAnalysis;

  const allowedCategories = new Set([
    'roads',
    'lighting',
    'sidewalks',
    'cleanliness',
    'safety',
    'public_spaces',
    'other',
  ]);
  const allowedPriorities = new Set(['low', 'medium', 'high', 'critical']);

  return {
    issueType: parsed.issueType || '',
    category: allowedCategories.has(parsed.category) ? parsed.category : 'other',
    title: parsed.title || '',
    description: parsed.description || '',
    preliminarySeverity: parsed.preliminarySeverity || '',
    preliminaryPriority: allowedPriorities.has(parsed.preliminaryPriority)
      ? parsed.preliminaryPriority
      : 'medium',
    duplicateHints: Array.isArray(parsed.duplicateHints)
      ? parsed.duplicateHints.slice(0, 4)
      : [],
    disclaimer: parsed.disclaimer || '',
    authenticity,
  };
}

export async function generateAnalyticsInsights(
  overview: AnalyticsOverview,
  lang: Language = 'ru'
): Promise<{ summary: string; insights: string[] }> {
  const ai = getClient();
  const targetLang = languageName(lang);

  let raw = '{}';
  try {
    const response = await generateWithRetry(ai, {
      contents: `You are analyzing urban issue database metrics from QalaFix KZ.
Respond in ${targetLang}.
STRICT RULE: Only cite numbers, categories, districts, cities, and patterns that explicitly exist in the JSON data below. Never invent any statistics or external numbers. Explicitly note when demo records are included (${overview.demoCount} demo vs ${overview.realCount} citizen records).

Database Metrics JSON:
${JSON.stringify(overview)}`,
      config: {
        systemInstruction:
          'Provide concise, factual analytical takeaways strictly grounded in the provided JSON database metrics.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            summary: { type: Type.STRING },
            insights: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['summary', 'insights'],
        },
      },
    });
    raw = (response.text ?? '{}').trim();
  } catch (err) {
    throw classifyGeminiError(err);
  }
  const parsed = JSON.parse(raw) as { summary: string; insights: string[] };
  return {
    summary: parsed.summary || '',
    insights: Array.isArray(parsed.insights) ? parsed.insights : [],
  };
}

export async function askCityAssistant(
  question: string,
  matchedIssues: IssueRecord[],
  overview: AnalyticsOverview,
  lang: Language = 'ru'
): Promise<{ answer: string; referencedIssueIds: number[] }> {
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
    confirmations_count: issue.confirmations_count,
  }));

  let raw = '{}';
  try {
    const response = await generateWithRetry(ai, {
      contents: `User question: "${question}"
Respond strictly in ${targetLang}.
STRICT GROUNDING RULES:
1. Answer ONLY using the matched issues and aggregate database stats below.
2. NEVER invent addresses, counts, issues, or official confirmations that are not present in the JSON below.
3. If an issue has demo_flag=true, clearly mention that it is a demonstration record (тестовая/демонстрационная запись), not an official municipal status.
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
  byDistrict: overview.byDistrict,
})}

Matched Issues from Database:
${JSON.stringify(compactIssues)}`,
      config: {
        systemInstruction:
          'You are the QalaFix KZ AI City Assistant. You answer residents and analysts strictly based on retrieved database records without hallucinating any data.',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            answer: { type: Type.STRING },
            referencedIssueIds: {
              type: Type.ARRAY,
              items: { type: Type.INTEGER },
            },
          },
          required: ['answer', 'referencedIssueIds'],
        },
      },
    });
    raw = (response.text ?? '{}').trim();
  } catch (err) {
    throw classifyGeminiError(err);
  }
  const parsed = JSON.parse(raw) as {
    answer: string;
    referencedIssueIds: number[];
  };
  const validIds = new Set(compactIssues.map((i) => i.id));
  return {
    answer: parsed.answer || '',
    referencedIssueIds: Array.isArray(parsed.referencedIssueIds)
      ? parsed.referencedIssueIds.filter((id) => validIds.has(id))
      : [],
  };
}
