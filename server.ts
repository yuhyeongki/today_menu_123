import 'dotenv/config';
import express, {type Request, type Response} from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';
import {createServer as createViteServer} from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const NEIS_BASE_URL = 'https://open.neis.go.kr/hub';
const PORT = Number(process.env.PORT) || 3000;

interface DishItem {
  name: string;
  allergens: number[];
}

interface NutritionItem {
  label: string;
  value: string;
}

interface ParsedMeal {
  id: string;
  date: string;
  mealCode: string;
  mealType: string;
  calories: string;
  calorieValue: number | null;
  dishes: DishItem[];
  nutrition: NutritionItem[];
  origins: string[];
}

interface NeisResult {
  CODE?: string;
  MESSAGE?: string;
}

function getNeisApiKey(): string {
  const raw = (process.env.NEIS_API_KEY || '').trim();
  return raw.replace(/^["']+|["']+$/g, '').trim();
}

function splitBreakLines(raw?: string): string[] {
  if (!raw || typeof raw !== 'string') return [];
  return raw
    .split(/<br\s*\/?>|\r?\n/gi)
    .map((line) => line.trim())
    .filter(Boolean);
}

function parseDishes(raw?: string): DishItem[] {
  return splitBreakLines(raw).map((line) => {
    const allergenMatch = line.match(/\(([0-9.\s]+)\)\s*$/);
    if (!allergenMatch) {
      return {
        name: line.replace(/\s+/g, ' ').trim(),
        allergens: [],
      };
    }

    const cleanName = line.slice(0, allergenMatch.index).replace(/\s+/g, ' ').trim();
    const allergens = Array.from(
      new Set(
        allergenMatch[1]
          .split('.')
          .map((token) => Number.parseInt(token.trim(), 10))
          .filter((num) => Number.isInteger(num) && num >= 1 && num <= 19)
      )
    ).sort((a, b) => a - b);

    return {
      name: cleanName || line,
      allergens,
    };
  });
}

function parseNutrition(raw?: string): NutritionItem[] {
  return splitBreakLines(raw).map((line) => {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) {
      return {label: line, value: ''};
    }
    return {
      label: line.slice(0, colonIdx).trim(),
      value: line.slice(colonIdx + 1).trim(),
    };
  });
}

function parseCalorieNumber(raw?: string): number | null {
  if (!raw) return null;
  const match = raw.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) ? parsed : null;
}

function isValidYmd(ymd: string): boolean {
  if (!/^\d{8}$/.test(ymd)) return false;
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function ymdDiffDays(fromYmd: string, toYmd: string): number {
  const from = Date.UTC(
    Number(fromYmd.slice(0, 4)),
    Number(fromYmd.slice(4, 6)) - 1,
    Number(fromYmd.slice(6, 8))
  );
  const to = Date.UTC(
    Number(toYmd.slice(0, 4)),
    Number(toYmd.slice(4, 6)) - 1,
    Number(toYmd.slice(6, 8))
  );
  return Math.round((to - from) / 86_400_000);
}

function parseXmlResult(text: string): Record<string, unknown> | null {
  const codeMatch = text.match(/<CODE>([^<]+)<\/CODE>/i);
  const msgMatch = text.match(/<MESSAGE>([^<]+)<\/MESSAGE>/i);
  if (codeMatch || msgMatch) {
    return {
      RESULT: {
        CODE: codeMatch?.[1]?.trim() || 'ERROR-XML',
        MESSAGE: msgMatch?.[1]?.trim() || 'NEIS 응답 형식이 올바르지 않습니다.',
      },
    };
  }
  return null;
}

async function fetchNeisJson(
  endpoint: 'schoolInfo' | 'mealServiceDietInfo',
  params: Record<string, string>,
  includeKey = true
): Promise<Record<string, unknown>> {
  const url = new URL(`${NEIS_BASE_URL}/${endpoint}`);
  const apiKey = includeKey ? getNeisApiKey() : '';

  if (apiKey) {
    url.searchParams.set('KEY', apiKey);
  }
  url.searchParams.set('Type', 'json');

  for (const [k, v] of Object.entries(params)) {
    url.searchParams.set(k, v);
  }

  const response = await fetch(url.toString(), {
    headers: {
      Accept: 'application/json, text/plain, */*',
      'User-Agent': 'Mozilla/5.0 (compatible; MintMealWidget/1.0)',
    },
    signal: AbortSignal.timeout(10000),
  });

  const text = await response.text();
  const trimmed = text.trim();

  if (trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed) as Record<string, unknown>;
    } catch {
      throw new Error(`NEIS_JSON_PARSE_ERROR_${response.status}`);
    }
  }

  const xmlResult = parseXmlResult(trimmed);
  if (xmlResult) {
    return xmlResult;
  }

  if (!response.ok) {
    throw new Error(`NEIS_HTTP_${response.status}`);
  }

  throw new Error(`NEIS_UNEXPECTED_BODY_${response.status}`);
}

function extractNeisResult(
  payload: Record<string, unknown>,
  rootKey: 'schoolInfo' | 'mealServiceDietInfo'
): {rows: Record<string, string>[]; result?: NeisResult} {
  if (payload.RESULT && typeof payload.RESULT === 'object') {
    return {rows: [], result: payload.RESULT as NeisResult};
  }

  const root = payload[rootKey];
  if (!Array.isArray(root)) {
    return {rows: []};
  }

  let result: NeisResult | undefined;
  let rows: Record<string, string>[] = [];

  for (const section of root) {
    if (!section || typeof section !== 'object') continue;
    const secObj = section as Record<string, unknown>;
    if (Array.isArray(secObj.head)) {
      for (const h of secObj.head) {
        if (h && typeof h === 'object' && 'RESULT' in h) {
          result = (h as {RESULT: NeisResult}).RESULT;
        }
      }
    }
    if (Array.isArray(secObj.row)) {
      rows = secObj.row as Record<string, string>[];
    }
  }

  return {rows, result};
}

function isApiKeyError(code?: string): boolean {
  return (
    code === 'INFO-300' ||
    code === 'ERROR-290' ||
    code === 'ERROR-337' ||
    code === 'INFO-100'
  );
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(getNeisApiKey()),
    });
  });

  app.get('/api/schools', async (req: Request, res: Response) => {
    const rawQuery = typeof req.query.query === 'string' ? req.query.query.trim() : '';

    if (!rawQuery || rawQuery.length > 50) {
      res.status(400).json({
        error: '검색할 학교 이름을 1자 이상 50자 이하로 입력해 주세요.',
      });
      return;
    }

    const apiKey = getNeisApiKey();
    const pSize = apiKey ? '20' : '5';

    try {
      const payload = await fetchNeisJson('schoolInfo', {
        pIndex: '1',
        pSize,
        SCHUL_NM: rawQuery,
      });

      const {rows, result} = extractNeisResult(payload, 'schoolInfo');
      if (result?.CODE && result.CODE !== 'INFO-000') {
        if (result.CODE === 'INFO-200') {
          res.json({schools: [], hasApiKey: Boolean(apiKey)});
          return;
        }
        if (isApiKeyError(result.CODE)) {
          res.status(401).json({
            error: `NEIS 인증 오류(${result.CODE}): ${result.MESSAGE || 'NEIS_API_KEY를 확인해 주세요.'}`,
            code: result.CODE,
            needsApiKey: true,
          });
          return;
        }
        res.status(502).json({
          error: result.MESSAGE || '학교 정보를 불러오는 중 오류가 발생했습니다.',
          code: result.CODE,
        });
        return;
      }

      const schools = rows.map((row) => ({
        officeCode: row.ATPT_OFCDC_SC_CODE || '',
        officeName: row.ATPT_OFCDC_SC_NM || '',
        schoolCode: row.SD_SCHUL_CODE || '',
        schoolName: row.SCHUL_NM || '',
        schoolKind: row.SCHUL_KND_SC_NM || '',
        region: row.LCTN_SC_NM || '',
        address: row.ORG_RDNMA || '',
      }));

      res.json({
        schools,
        hasApiKey: Boolean(apiKey),
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
      console.error('[NEIS schoolInfo error]', errMsg);
      res.status(502).json({
        error: `나이스(NEIS) 교육정보 서버에 연결하지 못했습니다. (${errMsg})`,
      });
    }
  });

  app.get('/api/meals', async (req: Request, res: Response) => {
    const officeCode = typeof req.query.officeCode === 'string' ? req.query.officeCode.trim() : '';
    const schoolCode = typeof req.query.schoolCode === 'string' ? req.query.schoolCode.trim() : '';
    const fromDate = typeof req.query.fromDate === 'string' ? req.query.fromDate.trim() : '';
    const toDate = typeof req.query.toDate === 'string' ? req.query.toDate.trim() : '';

    if (!/^[A-Z0-9]{2,6}$/.test(officeCode)) {
      res.status(400).json({error: '올바른 교육청 코드가 아닙니다.'});
      return;
    }

    if (!/^\d{4,12}$/.test(schoolCode)) {
      res.status(400).json({error: '올바른 학교 코드가 아닙니다.'});
      return;
    }

    if (!isValidYmd(fromDate) || !isValidYmd(toDate)) {
      res.status(400).json({error: '날짜 형식이 올바르지 않습니다. (YYYYMMDD)'});
      return;
    }

    const diffDays = ymdDiffDays(fromDate, toDate);
    if (diffDays < 0 || diffDays > 35) {
      res.status(400).json({error: '조회 기간은 최대 35일 이내여야 합니다.'});
      return;
    }

    const apiKey = getNeisApiKey();
    const pSize = apiKey ? '100' : '5';

    try {
      const payload = await fetchNeisJson('mealServiceDietInfo', {
        pIndex: '1',
        pSize,
        ATPT_OFCDC_SC_CODE: officeCode,
        SD_SCHUL_CODE: schoolCode,
        MLSV_FROM_YMD: fromDate,
        MLSV_TO_YMD: toDate,
      });

      const {rows, result} = extractNeisResult(payload, 'mealServiceDietInfo');
      if (result?.CODE && result.CODE !== 'INFO-000') {
        if (result.CODE === 'INFO-200') {
          res.json({
            meals: [],
            hasApiKey: Boolean(apiKey),
            sampleLimited: !apiKey,
          });
          return;
        }
        if (isApiKeyError(result.CODE)) {
          res.status(401).json({
            error: `NEIS 인증 오류(${result.CODE}): ${result.MESSAGE || 'Secrets 패널에서 NEIS_API_KEY를 확인해 주세요.'}`,
            code: result.CODE,
            needsApiKey: true,
          });
          return;
        }
        res.status(502).json({
          error: result.MESSAGE || '급식 정보를 불러오는 중 오류가 발생했습니다.',
          code: result.CODE,
        });
        return;
      }

      const meals: ParsedMeal[] = rows.map((row) => ({
        id: `${row.MLSV_YMD || ''}-${row.MMEAL_SC_CODE || ''}`,
        date: row.MLSV_YMD || '',
        mealCode: row.MMEAL_SC_CODE || '2',
        mealType: row.MMEAL_SC_NM || '중식',
        calories: row.CAL_INFO || '',
        calorieValue: parseCalorieNumber(row.CAL_INFO),
        dishes: parseDishes(row.DDISH_NM),
        nutrition: parseNutrition(row.NTR_INFO),
        origins: splitBreakLines(row.ORPLC_INFO),
      }));

      meals.sort((a, b) => {
        if (a.date !== b.date) return a.date.localeCompare(b.date);
        return a.mealCode.localeCompare(b.mealCode);
      });

      res.json({
        meals,
        hasApiKey: Boolean(apiKey),
        sampleLimited: !apiKey,
      });
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
      console.error('[NEIS mealServiceDietInfo error]', errMsg);
      res.status(502).json({
        error: `급식 정보를 불러오지 못했습니다. (${errMsg})`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
