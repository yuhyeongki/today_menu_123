import {useCallback, useEffect, useMemo, useState} from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  ShieldAlert,
  UtensilsCrossed,
} from 'lucide-react';
import {AllergySelector} from './components/AllergySelector';
import {MealCard} from './components/MealCard';
import {SchoolSearchModal} from './components/SchoolSearchModal';
import {
  ALLERGEN_MAP,
  DEFAULT_SCHOOL,
  type MealsResponse,
  type ParsedMeal,
  type SchoolInfo,
} from './types/meal';
import {
  addDaysYmd,
  formatKoreanFullDate,
  formatShortDate,
  getDayNumber,
  getKstTodayYmd,
  getRelativeDayLabel,
  getSevenDayWindow,
  getWeekdayIndex,
  getWeekdayLabel,
} from './utils/date';

const MASCOT_IMAGE_PATH = '/src/assets/images/cute_meal_mascot_1795759489636.jpg';
const EMPTY_IMAGE_PATH = '/src/assets/images/cute_lunch_empty_1795759488885.jpg';

const STORAGE_SCHOOL_KEY = 'mint_meal_selected_school_v1';
const STORAGE_RECENT_KEY = 'mint_meal_recent_schools_v1';
const STORAGE_ALLERGY_KEY = 'mint_meal_selected_allergens_v1';

function normalizeSchool(school: SchoolInfo): SchoolInfo {
  if (school.officeCode === 'B10' && school.schoolCode === '7010057') {
    return DEFAULT_SCHOOL;
  }
  return school;
}

function readStoredSchool(): SchoolInfo {
  try {
    const raw = window.localStorage.getItem(STORAGE_SCHOOL_KEY);
    if (!raw) return DEFAULT_SCHOOL;
    const parsed = JSON.parse(raw) as SchoolInfo;
    if (parsed?.officeCode && parsed?.schoolCode && parsed?.schoolName) {
      return normalizeSchool(parsed);
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_SCHOOL;
}

function readRecentSchools(): SchoolInfo[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_RECENT_KEY);
    if (!raw) return [DEFAULT_SCHOOL];
    const parsed = JSON.parse(raw) as SchoolInfo[];
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed.map(normalizeSchool);
    }
  } catch {
    // ignore storage errors
  }
  return [DEFAULT_SCHOOL];
}

function readStoredAllergens(): number[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_ALLERGY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as number[];
    if (Array.isArray(parsed)) {
      return parsed.filter((n) => Number.isInteger(n) && n >= 1 && n <= 19);
    }
  } catch {
    // ignore storage errors
  }
  return [];
}

function parseMacroGrams(meal: ParsedMeal, keyword: string): number | null {
  const item = meal.nutrition.find((n) => n.label.includes(keyword));
  if (!item) return null;
  const match = item.value.match(/([0-9]+(?:\.[0-9]+)?)/);
  if (!match) return null;
  const val = Number.parseFloat(match[1]);
  return Number.isFinite(val) ? val : null;
}

export default function App() {
  const todayYmd = useMemo(() => getKstTodayYmd(), []);
  const tomorrowYmd = useMemo(() => addDaysYmd(todayYmd, 1), [todayYmd]);
  const dayAfterYmd = useMemo(() => addDaysYmd(todayYmd, 2), [todayYmd]);

  const [selectedSchool, setSelectedSchool] = useState<SchoolInfo>(readStoredSchool);
  const [recentSchools, setRecentSchools] = useState<SchoolInfo[]>(readRecentSchools);
  const [selectedDate, setSelectedDate] = useState<string>(tomorrowYmd);
  const [selectedAllergens, setSelectedAllergens] = useState<number[]>(readStoredAllergens);

  const [meals, setMeals] = useState<ParsedMeal[]>([]);
  const [upcomingMeals, setUpcomingMeals] = useState<ParsedMeal[]>([]);
  const [hasApiKey, setHasApiKey] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [needsApiKey, setNeedsApiKey] = useState<boolean>(false);

  const [isSearchOpen, setIsSearchOpen] = useState<boolean>(false);
  const [isAllergyOpen, setIsAllergyOpen] = useState<boolean>(false);
  const [mascotImgFailed, setMascotImgFailed] = useState<boolean>(false);
  const [emptyImgFailed, setEmptyImgFailed] = useState<boolean>(false);

  const fetchMeals = useCallback(
    async (school: SchoolInfo, targetDate: string) => {
      setIsLoading(true);
      setError(null);
      setNeedsApiKey(false);

      try {
        const healthRes = await fetch('/api/health');
        const healthData = (await healthRes.json()) as {hasApiKey?: boolean};
        const serverHasKey = Boolean(healthData.hasApiKey);
        setHasApiKey(serverHasKey);

        const toDate = serverHasKey ? addDaysYmd(targetDate, 7) : targetDate;
        const params = new URLSearchParams({
          officeCode: school.officeCode,
          schoolCode: school.schoolCode,
          fromDate: targetDate,
          toDate,
        });

        const res = await fetch(`/api/meals?${params.toString()}`);
        const data = (await res.json()) as MealsResponse & {
          error?: string;
          needsApiKey?: boolean;
        };

        if (!res.ok) {
          setError(data.error || '급식 정보를 불러오지 못했습니다.');
          setNeedsApiKey(Boolean(data.needsApiKey));
          setMeals([]);
          setUpcomingMeals([]);
          return;
        }

        const allFetched = data.meals || [];
        setHasApiKey(data.hasApiKey);
        setMeals(allFetched.filter((m) => m.date === targetDate));
        setUpcomingMeals(allFetched.filter((m) => m.date > targetDate));
      } catch {
        setError('급식 정보를 불러오는 중 네트워크 오류가 발생했습니다.');
        setMeals([]);
        setUpcomingMeals([]);
      } finally {
        setIsLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    void fetchMeals(selectedSchool, selectedDate);
  }, [selectedSchool, selectedDate, fetchMeals]);

  function handleSelectSchool(school: SchoolInfo) {
    setSelectedSchool(school);
    try {
      window.localStorage.setItem(STORAGE_SCHOOL_KEY, JSON.stringify(school));
      const updatedRecent = [
        school,
        ...recentSchools.filter(
          (item) =>
            !(
              item.officeCode === school.officeCode &&
              item.schoolCode === school.schoolCode
            )
        ),
      ].slice(0, 6);
      setRecentSchools(updatedRecent);
      window.localStorage.setItem(STORAGE_RECENT_KEY, JSON.stringify(updatedRecent));
    } catch {
      // ignore storage errors
    }
  }

  function handleToggleAllergen(code: number) {
    setSelectedAllergens((prev) => {
      const next = prev.includes(code)
        ? prev.filter((item) => item !== code)
        : [...prev, code].sort((a, b) => a - b);
      try {
        window.localStorage.setItem(STORAGE_ALLERGY_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }

  function handleResetAllergens() {
    setSelectedAllergens([]);
    try {
      window.localStorage.removeItem(STORAGE_ALLERGY_KEY);
    } catch {
      // ignore storage errors
    }
  }

  function handleJumpToNextMealDay() {
    if (upcomingMeals.length > 0) {
      setSelectedDate(upcomingMeals[0].date);
      return;
    }
    let candidate = addDaysYmd(selectedDate, 1);
    for (let i = 0; i < 7; i += 1) {
      const weekday = getWeekdayIndex(candidate);
      if (weekday !== 0 && weekday !== 6) {
        setSelectedDate(candidate);
        return;
      }
      candidate = addDaysYmd(candidate, 1);
    }
    setSelectedDate(addDaysYmd(selectedDate, 1));
  }

  const relativeLabel = getRelativeDayLabel(selectedDate, todayYmd);
  const weekWindow = useMemo(() => getSevenDayWindow(selectedDate), [selectedDate]);
  const primaryMeal = meals.find((m) => m.mealCode === '2') || meals[0] || null;
  const totalDayCalories = meals.reduce((sum, m) => sum + (m.calorieValue || 0), 0);

  const macroSummary = useMemo(() => {
    if (!primaryMeal) return null;
    const carbs = parseMacroGrams(primaryMeal, '탄수화물');
    const protein = parseMacroGrams(primaryMeal, '단백질');
    const fat = parseMacroGrams(primaryMeal, '지방');
    if (carbs === null && protein === null && fat === null) return null;
    const c = carbs || 0;
    const p = protein || 0;
    const f = fat || 0;
    const total = c + p + f;
    return {
      carbs: c,
      protein: p,
      fat: f,
      carbsPct: total > 0 ? Math.round((c / total) * 100) : 0,
      proteinPct: total > 0 ? Math.round((p / total) * 100) : 0,
      fatPct: total > 0 ? Math.round((f / total) * 100) : 0,
    };
  }, [primaryMeal]);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Top School Header: 학교 이름이 가장 위에 표시 */}
      <header className="bg-white/80 backdrop-blur-md border-b border-[#BCE6D8] sticky top-0 z-30">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-[#0F2E26] truncate">
              {selectedSchool.schoolName}
            </h1>
            <p className="text-xs text-[#486E63] truncate">
              {selectedSchool.officeName}
              {selectedSchool.schoolKind && (
                <>
                  <span aria-hidden="true"> · </span>
                  {selectedSchool.schoolKind}
                </>
              )}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setIsAllergyOpen((prev) => !prev)}
              aria-expanded={isAllergyOpen}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
                isAllergyOpen || selectedAllergens.length > 0
                  ? 'bg-[#E3F7EF] border-[#8CD4BC] text-[#0A6A52]'
                  : 'bg-white border-[#CBEADF] text-[#264D42] hover:bg-[#F2FBF7]'
              }`}
            >
              <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                알레르기 표시
                {selectedAllergens.length > 0 ? ` (${selectedAllergens.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0D9473] hover:bg-[#0A7A5F] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9473]"
            >
              <Search className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>학교 변경</span>
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
        {isAllergyOpen && (
          <AllergySelector
            selectedAllergens={selectedAllergens}
            onToggleAllergen={handleToggleAllergen}
            onReset={handleResetAllergens}
          />
        )}

        {/* Tomorrow's Meal Widget Hero Card */}
        <section
          aria-label="급식 날짜 및 위젯 요약"
          className="bg-white/95 border border-[#BCE6D8] rounded-3xl p-5 sm:p-7 shadow-[0_16px_38px_-18px_rgba(16,94,74,0.16)]"
        >
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex items-center gap-4 sm:gap-5 min-w-0">
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl overflow-hidden bg-[#E8F9F3] border border-[#CBEADF] shrink-0 flex items-center justify-center">
                {mascotImgFailed ? (
                  <UtensilsCrossed className="w-9 h-9 text-[#0D9473]" aria-hidden="true" />
                ) : (
                  <img
                    src={MASCOT_IMAGE_PATH}
                    alt="귀여운 민트 곰돌이 급식 셰프 캐릭터"
                    referrerPolicy="no-referrer"
                    onError={() => setMascotImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                )}
              </div>

              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#0D9473] flex items-center gap-1.5">
                  <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{relativeLabel ? `${relativeLabel} 급식 위젯` : '날짜별 급식 위젯'}</span>
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#0F2E26] mt-1 text-balance">
                  {formatKoreanFullDate(selectedDate)}
                </h2>
                <p className="text-sm text-[#486E63] mt-1 tabular-nums">
                  {isLoading
                    ? '식단표를 불러오고 있습니다...'
                    : meals.length > 0
                      ? `${meals.length}끼 식단 제공 · 총 ${Math.round(totalDayCalories).toLocaleString('ko-KR')} kcal`
                      : '등록된 급식 식단이 없는 날입니다'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <div className="inline-flex items-center p-1 bg-[#ECF9F4] rounded-xl border border-[#D4EFE5]">
                <button
                  type="button"
                  onClick={() => setSelectedDate(todayYmd)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
                    selectedDate === todayYmd
                      ? 'bg-white text-[#0F2E26] shadow-xs'
                      : 'text-[#486E63] hover:text-[#0F2E26]'
                  }`}
                >
                  오늘
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(tomorrowYmd)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
                    selectedDate === tomorrowYmd
                      ? 'bg-[#0D9473] text-white shadow-xs'
                      : 'text-[#486E63] hover:text-[#0F2E26]'
                  }`}
                >
                  내일
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(dayAfterYmd)}
                  className={`min-h-[40px] px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
                    selectedDate === dayAfterYmd
                      ? 'bg-white text-[#0F2E26] shadow-xs'
                      : 'text-[#486E63] hover:text-[#0F2E26]'
                  }`}
                >
                  모레
                </button>
              </div>

              <div className="inline-flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDaysYmd(selectedDate, -1))}
                  aria-label="이전 날짜"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#F4FBF8] border border-[#D4EFE5] text-[#244A40] hover:bg-[#E4F6EE] transition-colors focus-visible:outline-2 focus-visible:outline-[#0D9473]"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(addDaysYmd(selectedDate, 1))}
                  aria-label="다음 날짜"
                  className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-[#F4FBF8] border border-[#D4EFE5] text-[#244A40] hover:bg-[#E4F6EE] transition-colors focus-visible:outline-2 focus-visible:outline-[#0D9473]"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          {/* 7-day Horizontal Date Strip */}
          <div className="mt-5 pt-5 border-t border-[#E8F4EF] grid grid-cols-7 gap-1.5 sm:gap-2">
            {weekWindow.map((ymd) => {
              const isSelected = ymd === selectedDate;
              const isTomorrow = ymd === tomorrowYmd;
              const weekdayIdx = getWeekdayIndex(ymd);
              const isWeekend = weekdayIdx === 0 || weekdayIdx === 6;

              return (
                <button
                  key={ymd}
                  type="button"
                  onClick={() => setSelectedDate(ymd)}
                  aria-pressed={isSelected}
                  className={`min-h-[60px] py-2 px-1 rounded-2xl flex flex-col items-center justify-center gap-0.5 border transition-colors focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
                    isSelected
                      ? 'bg-[#0D9473] border-[#0D9473] text-white'
                      : 'bg-[#F7FCFA] border-[#E1F2EC] text-[#244A40] hover:bg-[#E9F8F2] hover:border-[#A8DFCC]'
                  }`}
                >
                  <span
                    className={`text-[11px] font-medium ${
                      isSelected
                        ? 'text-white/90'
                        : isWeekend
                          ? 'text-[#B45309]'
                          : 'text-[#5A7F74]'
                    }`}
                  >
                    {isTomorrow ? '내일' : getWeekdayLabel(ymd)}
                  </span>
                  <span className="text-sm sm:text-base font-bold font-mono tabular-nums">
                    {getDayNumber(ymd)}
                  </span>
                  <span
                    className={`text-[10px] font-mono tabular-nums hidden sm:inline ${
                      isSelected ? 'text-white/80' : 'text-[#6E9388]'
                    }`}
                  >
                    {formatShortDate(ymd)}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Main Content Area: Loading / Error / Empty / Meal Widget Cards */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6" aria-busy="true">
            {[0, 1].map((idx) => (
              <div
                key={idx}
                className="bg-white/80 border border-[#BCE6D8] rounded-3xl p-6 h-80 animate-pulse"
              />
            ))}
          </div>
        ) : error ? (
          <section
            role="alert"
            className="bg-white border border-[#F5C2C0] rounded-3xl p-8 text-center shadow-[0_12px_30px_-14px_rgba(16,94,74,0.12)]"
          >
            <div className="w-12 h-12 rounded-2xl bg-[#FEF2F2] text-[#B91C1C] mx-auto flex items-center justify-center">
              <AlertCircle className="w-6 h-6" aria-hidden="true" />
            </div>
            <h3 className="text-lg font-bold text-[#0F2E26] mt-4">
              급식 정보를 가져오지 못했습니다
            </h3>
            <p className="text-sm text-[#486E63] mt-1.5 max-w-lg mx-auto leading-relaxed">
              {error}
            </p>
            {needsApiKey && (
              <p className="text-xs text-[#64897E] mt-2 max-w-lg mx-auto">
                AI Studio 좌측 Secrets 설정에서 <span className="font-mono font-semibold">NEIS_API_KEY</span> 환경변수를 추가한 뒤 다시 불러와 주세요.
              </p>
            )}
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => void fetchMeals(selectedSchool, selectedDate)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D9473] hover:bg-[#0A7A5F] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9473]"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                <span>다시 불러오기</span>
              </button>
            </div>
          </section>
        ) : meals.length === 0 ? (
          <section className="bg-white border border-[#BCE6D8] rounded-3xl p-8 sm:p-10 shadow-[0_14px_34px_-16px_rgba(16,94,74,0.14)] flex flex-col md:flex-row items-center gap-8">
            <div className="w-full max-w-[260px] aspect-[4/3] rounded-2xl overflow-hidden bg-[#E8F9F3] border border-[#CBEADF] shrink-0 flex items-center justify-center">
              {emptyImgFailed ? (
                <UtensilsCrossed className="w-12 h-12 text-[#0D9473]" aria-hidden="true" />
              ) : (
                <img
                  src={EMPTY_IMAGE_PATH}
                  alt="민트 식탁보 위 미소 짓는 밥그릇 일러스트"
                  referrerPolicy="no-referrer"
                  onError={() => setEmptyImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              )}
            </div>

            <div className="text-center md:text-left">
              <h3 className="text-xl font-bold text-[#0F2E26]">
                {formatKoreanFullDate(selectedDate)}은 급식이 쉬는 날이에요
              </h3>
              <p className="text-sm text-[#486E63] mt-2 leading-relaxed max-w-md">
                주말이나 공휴일, 방학 기간에는 급식 식단이 제공되지 않습니다. 아래 버튼을 눌러 다음 급식이 있는 날을 바로 확인해 보세요.
              </p>
              <div className="mt-5 flex flex-wrap items-center justify-center md:justify-start gap-3">
                <button
                  type="button"
                  onClick={handleJumpToNextMealDay}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D9473] hover:bg-[#0A7A5F] text-white text-sm font-semibold inline-flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9473]"
                >
                  <span>다음 급식일 보기</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => setSelectedDate(tomorrowYmd)}
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#EFFAF5] hover:bg-[#E1F4EC] text-[#1D4A3E] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473]"
                >
                  내일로 돌아가기
                </button>
              </div>
            </div>
          </section>
        ) : meals.length === 1 ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7">
              <MealCard meal={meals[0]} selectedAllergens={selectedAllergens} />
            </div>

            <aside className="lg:col-span-5 bg-white border border-[#BCE6D8] rounded-3xl p-6 shadow-[0_14px_34px_-16px_rgba(16,94,74,0.14)] space-y-6">
              <div className="pb-4 border-b border-[#E8F4EF]">
                <h3 className="text-lg font-bold text-[#0F2E26]">영양 밸런스 & 참고 안내</h3>
                <p className="text-xs text-[#4E756A] mt-0.5">
                  {meals[0].mealType} 기준 주요 3대 영양소 및 알레르기 안내
                </p>
              </div>

              {macroSummary ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-3 gap-3 text-center">
                    <div className="py-3 px-2 rounded-2xl bg-[#F4FBF8]">
                      <div className="text-xs text-[#4E756A]">탄수화물</div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#0F2E26] mt-0.5">
                        {macroSummary.carbs}g
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#0D9473]">
                        {macroSummary.carbsPct}%
                      </div>
                    </div>
                    <div className="py-3 px-2 rounded-2xl bg-[#F4FBF8]">
                      <div className="text-xs text-[#4E756A]">단백질</div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#0F2E26] mt-0.5">
                        {macroSummary.protein}g
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#0D9473]">
                        {macroSummary.proteinPct}%
                      </div>
                    </div>
                    <div className="py-3 px-2 rounded-2xl bg-[#F4FBF8]">
                      <div className="text-xs text-[#4E756A]">지방</div>
                      <div className="text-base font-bold font-mono tabular-nums text-[#0F2E26] mt-0.5">
                        {macroSummary.fat}g
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-[#0D9473]">
                        {macroSummary.fatPct}%
                      </div>
                    </div>
                  </div>

                  <div
                    className="h-2.5 w-full rounded-full overflow-hidden flex bg-[#E6F5EF]"
                    aria-label="탄수화물, 단백질, 지방 비율"
                  >
                    <div
                      style={{width: `${macroSummary.carbsPct}%`}}
                      className="bg-[#0D9473] h-full"
                    />
                    <div
                      style={{width: `${macroSummary.proteinPct}%`}}
                      className="bg-[#34D399] h-full"
                    />
                    <div
                      style={{width: `${macroSummary.fatPct}%`}}
                      className="bg-[#A7F3D0] h-full"
                    />
                  </div>
                </div>
              ) : (
                <p className="text-sm text-[#4E756A]">
                  상세 영양소 비율은 왼쪽 카드의 영양정보 탭에서 확인할 수 있습니다.
                </p>
              )}

              <div className="pt-4 border-t border-[#E8F4EF] space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-[#0F2E26]">알레르기 번호 안내</span>
                  <button
                    type="button"
                    onClick={() => setIsAllergyOpen(true)}
                    className="text-xs font-semibold text-[#0D9473] hover:underline whitespace-nowrap shrink-0"
                  >
                    내 알레르기 선택
                  </button>
                </div>
                <p className="text-xs text-[#4E756A] leading-relaxed">
                  {Object.entries(ALLERGEN_MAP)
                    .map(([num, label]) => `${num}.${label}`)
                    .join(' · ')}
                </p>
              </div>
            </aside>
          </div>
        ) : (
          <div
            className={`grid grid-cols-1 gap-6 ${
              meals.length === 2 ? 'md:grid-cols-2' : 'md:grid-cols-2 lg:grid-cols-3'
            }`}
          >
            {meals.map((meal) => (
              <MealCard
                key={meal.id}
                meal={meal}
                selectedAllergens={selectedAllergens}
              />
            ))}
          </div>
        )}
      </main>

      <footer className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 text-xs text-[#3D6358] flex flex-wrap items-center justify-between gap-2">
        <span>나이스(NEIS) 교육정보 개방 포털 급식식단정보 기준</span>
        {!hasApiKey && (
          <span>
            현재 샘플 모드로 동작 중 · 전체 기간 조회를 위해 Secrets에 NEIS_API_KEY를 설정하세요
          </span>
        )}
      </footer>

      <SchoolSearchModal
        isOpen={isSearchOpen}
        currentSchool={selectedSchool}
        recentSchools={recentSchools}
        onSelectSchool={handleSelectSchool}
        onClose={() => setIsSearchOpen(false)}
      />
    </div>
  );
}
