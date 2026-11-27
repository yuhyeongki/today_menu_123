const NEIS_BASE_URL = 'https://open.neis.go.kr/hub';

export interface DishItem {
  name: string;
  allergens: number[];
}

export interface NutritionItem {
  label: string;
  value: string;
}

export interface ParsedMeal {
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

export interface HandlerResult {
  status: number;
  body: Record<string, unknown>;
}

export function getNeisApiKey(): string {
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
  params: Record<string, string>
): Promise<Record<string, unknown>> {
  const url = new URL(`${NEIS_BASE_URL}/${endpoint}`);
  const apiKey = getNeisApiKey();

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

export async function handleSearchSchools(rawQueryInput: string): Promise<HandlerResult> {
  const rawQuery = rawQueryInput.trim();
  if (!rawQuery || rawQuery.length > 50) {
    return {
      status: 400,
      body: {error: '검색할 학교 이름을 1자 이상 50자 이하로 입력해 주세요.'},
    };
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
        return {status: 200, body: {schools: [], hasApiKey: Boolean(apiKey)}};
      }
      if (isApiKeyError(result.CODE)) {
        return {
          status: 401,
          body: {
            error: `NEIS 인증 오류(${result.CODE}): ${result.MESSAGE || 'NEIS_API_KEY를 확인해 주세요.'}`,
            code: result.CODE,
            needsApiKey: true,
          },
        };
      }
      return {
        status: 502,
        body: {
          error: result.MESSAGE || '학교 정보를 불러오는 중 오류가 발생했습니다.',
          code: result.CODE,
        },
      };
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

    return {
      status: 200,
      body: {
        schools,
        hasApiKey: Boolean(apiKey),
      },
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    console.error('[NEIS schoolInfo error]', errMsg);
    return {
      status: 502,
      body: {error: `나이스(NEIS) 교육정보 서버에 연결하지 못했습니다. (${errMsg})`},
    };
  }
}

export async function handleGetMeals(input: {
  officeCode: string;
  schoolCode: string;
  fromDate: string;
  toDate: string;
}): Promise<HandlerResult> {
  const officeCode = input.officeCode.trim();
  const schoolCode = input.schoolCode.trim();
  const fromDate = input.fromDate.trim();
  const toDate = input.toDate.trim();

  if (!/^[A-Z0-9]{2,6}$/.test(officeCode)) {
    return {status: 400, body: {error: '올바른 교육청 코드가 아닙니다.'}};
  }

  if (!/^\d{4,12}$/.test(schoolCode)) {
    return {status: 400, body: {error: '올바른 학교 코드가 아닙니다.'}};
  }

  if (!isValidYmd(fromDate) || !isValidYmd(toDate)) {
    return {status: 400, body: {error: '날짜 형식이 올바르지 않습니다. (YYYYMMDD)'}};
  }

  const diffDays = ymdDiffDays(fromDate, toDate);
  if (diffDays < 0 || diffDays > 35) {
    return {status: 400, body: {error: '조회 기간은 최대 35일 이내여야 합니다.'}};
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
        return {
          status: 200,
          body: {
            meals: [],
            hasApiKey: Boolean(apiKey),
            sampleLimited: !apiKey,
          },
        };
      }
      if (isApiKeyError(result.CODE)) {
        return {
          status: 401,
          body: {
            error: `NEIS 인증 오류(${result.CODE}): ${result.MESSAGE || 'NEIS_API_KEY를 확인해 주세요.'}`,
            code: result.CODE,
            needsApiKey: true,
          },
        };
      }
      return {
        status: 502,
        body: {
          error: result.MESSAGE || '급식 정보를 불러오는 중 오류가 발생했습니다.',
          code: result.CODE,
        },
      };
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

    return {
      status: 200,
      body: {
        meals,
        hasApiKey: Boolean(apiKey),
        sampleLimited: !apiKey,
      },
    };
  } catch (err) {
    const errMsg = err instanceof Error ? err.message : 'UNKNOWN_ERROR';
    console.error('[NEIS mealServiceDietInfo error]', errMsg);
    return {
      status: 502,
      body: {error: `급식 정보를 불러오지 못했습니다. (${errMsg})`},
    };
  }
}
