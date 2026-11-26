import { GoogleGenAI, Type } from '@google/genai';
import type {
  AIVisionAnalysis,
  AnalyticsOverview,
  IssueRecord,
  Language,
} from '../src/types/qalafix.ts';

export class AiNotConfiguredError extends Error {
  constructor() {
    super('GEMINI_API_KEY is not configured on the server.');
    this.name = 'AiNotConfiguredError';
  }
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

export async function analyzeIssuePhoto(
  base64Data: string,
  mimeType: string,
  lang: Language = 'ru'
): Promise<AIVisionAnalysis> {
  const ai = getClient();
  const targetLang = languageName(lang);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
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

  const raw = (response.text ?? '{}').trim();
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
  };
}

export async function generateAnalyticsInsights(
  overview: AnalyticsOverview,
  lang: Language = 'ru'
): Promise<{ summary: string; insights: string[] }> {
  const ai = getClient();
  const targetLang = languageName(lang);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `You are analyzing urban issue database metrics from QalaFix KZ.
Respond in ${targetLang}.
STRICT RULE: Only cite numbers, categories, districts, cities, and patterns that explicitly exist in the JSON data below. Never invent any statistics or external numbers. Explicitly note when demo records are included (${overview.demoCount} demo vs ${overview.realCount} citizen records).

Database Metrics JSON:
${JSON.stringify(overview)}`,
    config: {
      systemInstruction:
        'Provide concise, factual analytical takeaways strictly grounded in the provided JSON database metrics.',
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

  const raw = (response.text ?? '{}').trim();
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

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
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

  const raw = (response.text ?? '{}').trim();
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
