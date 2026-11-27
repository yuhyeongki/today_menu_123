import {useEffect, useRef, useState, type FormEvent} from 'react';
import {Check, MapPin, Search, X} from 'lucide-react';
import type {SchoolInfo, SchoolsResponse} from '../types/meal';

interface SchoolSearchModalProps {
  isOpen: boolean;
  currentSchool: SchoolInfo;
  recentSchools: SchoolInfo[];
  onSelectSchool: (school: SchoolInfo) => void;
  onClose: () => void;
}

export function SchoolSearchModal({
  isOpen,
  currentSchool,
  recentSchools,
  onSelectSchool,
  onClose,
}: SchoolSearchModalProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SchoolInfo[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  async function handleSearch(event: FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (!trimmed) {
      setError('학교 이름을 입력해 주세요.');
      return;
    }

    setIsLoading(true);
    setError(null);
    setHasSearched(true);

    try {
      const res = await fetch(`/api/schools?query=${encodeURIComponent(trimmed)}`);
      const data = (await res.json()) as SchoolsResponse & {error?: string};
      if (!res.ok) {
        setError(data.error || '학교를 검색하지 못했습니다.');
        setResults([]);
        return;
      }
      setResults(data.schools || []);
    } catch {
      setError('서버와 연결하지 못했습니다. 잠시 후 다시 시도해 주세요.');
      setResults([]);
    } finally {
      setIsLoading(false);
    }
  }

  const displayedSchools = hasSearched ? results : recentSchools;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#09241D]/45 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="school-search-title"
    >
      <div className="w-full max-w-xl bg-white border border-[#BCE6D8] rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="flex items-center justify-between gap-4 px-6 py-5 border-b border-[#E3F2EC]">
          <div>
            <h2 id="school-search-title" className="text-lg font-bold text-[#0F2E26]">
              학교 선택
            </h2>
            <p className="text-xs text-[#486E63] mt-0.5">
              전국 초·중·고·특수학교 이름을 검색해 급식을 확인하세요
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="학교 검색 창 닫기"
            className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#486E63] hover:text-[#0F2E26] hover:bg-[#EDF9F4] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9473]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSearch} className="px-6 pt-5 pb-4 border-b border-[#E3F2EC]">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-[#5A7F74] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="예: 서울고등학교, 반포중학교"
                aria-label="학교 이름 입력"
                className="w-full min-h-[44px] pl-10 pr-4 py-2.5 bg-[#F4FBF8] border border-[#C6E8DC] rounded-xl text-sm text-[#0F2E26] placeholder:text-[#789B90] focus:outline-none focus:border-[#0D9473] focus:bg-white transition-colors"
              />
            </div>
            <button
              type="submit"
              disabled={isLoading}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0D9473] hover:bg-[#0A7A5F] disabled:opacity-60 text-white text-sm font-semibold whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9473]"
            >
              {isLoading ? '검색 중' : '검색'}
            </button>
          </div>
          {error && (
            <p className="mt-2.5 text-xs font-medium text-[#B91C1C]" role="alert">
              {error}
            </p>
          )}
        </form>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-semibold text-[#486E63]">
              {hasSearched ? `검색 결과 ${results.length}건` : '최근 선택한 학교'}
            </span>
            {hasSearched && (
              <button
                type="button"
                onClick={() => {
                  setHasSearched(false);
                  setQuery('');
                  setError(null);
                }}
                className="text-xs font-medium text-[#0D9473] hover:underline whitespace-nowrap shrink-0"
              >
                최근 목록 보기
              </button>
            )}
          </div>

          {isLoading ? (
            <div className="space-y-2.5 py-2">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-16 rounded-2xl bg-[#EDF9F4] animate-pulse"
                  aria-hidden="true"
                />
              ))}
            </div>
          ) : displayedSchools.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm font-medium text-[#3D6358]">
                {hasSearched
                  ? '일치하는 학교를 찾지 못했습니다.'
                  : '검색창에 학교 이름을 입력해 주세요.'}
              </p>
              <p className="text-xs text-[#64897E] mt-1">
                지역명을 빼고 정확한 학교명 일부(예: 서초고)로 검색해 보세요.
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-[#EAF5F0]">
              {displayedSchools.map((school) => {
                const isSelected =
                  school.officeCode === currentSchool.officeCode &&
                  school.schoolCode === currentSchool.schoolCode;

                return (
                  <li key={`${school.officeCode}-${school.schoolCode}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSchool(school);
                        onClose();
                      }}
                      className="w-full min-h-[56px] py-3 px-3 -mx-3 rounded-xl flex items-center justify-between gap-4 text-left hover:bg-[#EFFAF5] transition-colors focus-visible:outline-2 focus-visible:outline-[#0D9473]"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-[#0F2E26] truncate">
                            {school.schoolName}
                          </span>
                          <span className="text-xs text-[#557B70] whitespace-nowrap shrink-0">
                            {school.schoolKind}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 text-xs text-[#5A7F74] mt-0.5 truncate">
                          <MapPin className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span className="truncate">
                            {school.officeName} · {school.address || school.region}
                          </span>
                        </div>
                      </div>
                      {isSelected && (
                        <span className="flex items-center gap-1 text-xs font-semibold text-[#0D9473] whitespace-nowrap shrink-0">
                          <Check className="w-4 h-4" aria-hidden="true" />
                          선택됨
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
