import {useState} from 'react';
import {AlertTriangle, Moon, Sun, Utensils} from 'lucide-react';
import {ALLERGEN_MAP, type ParsedMeal} from '../types/meal';

interface MealCardProps {
  meal: ParsedMeal;
  selectedAllergens: number[];
}

type CardTab = 'menu' | 'nutrition' | 'origins';

function MealTypeIcon({mealCode}: {mealCode: string}) {
  if (mealCode === '1') {
    return <Sun className="w-4 h-4 text-[#0D9473]" aria-hidden="true" />;
  }
  if (mealCode === '3') {
    return <Moon className="w-4 h-4 text-[#0D9473]" aria-hidden="true" />;
  }
  return <Utensils className="w-4 h-4 text-[#0D9473]" aria-hidden="true" />;
}

export function MealCard({meal, selectedAllergens}: MealCardProps) {
  const [activeTab, setActiveTab] = useState<CardTab>('menu');

  const flaggedDishCount = meal.dishes.filter((dish) =>
    dish.allergens.some((code) => selectedAllergens.includes(code))
  ).length;

  return (
    <article className="bg-white border border-[#BCE6D8] rounded-3xl p-6 shadow-[0_14px_34px_-16px_rgba(16,94,74,0.14)] flex flex-col">
      <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#E8F4EF]">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MealTypeIcon mealCode={meal.mealCode} />
            <h3 className="text-xl font-bold tracking-tight text-[#0F2E26] whitespace-nowrap">
              {meal.mealType}
            </h3>
          </div>
          <p className="text-xs text-[#4E756A] mt-1 tabular-nums">
            총 {meal.dishes.length}가지 메뉴
            {flaggedDishCount > 0 && (
              <>
                <span aria-hidden="true"> · </span>
                <span className="font-semibold text-[#B45309]">
                  알레르기 주의 {flaggedDishCount}건
                </span>
              </>
            )}
          </p>
        </div>

        <div className="text-right shrink-0">
          <span className="text-lg font-bold font-mono tabular-nums text-[#0D9473]">
            {meal.calorieValue !== null ? meal.calorieValue.toLocaleString('ko-KR') : '-'}
          </span>
          <span className="text-xs font-medium text-[#5A7F74] ml-1">kcal</span>
        </div>
      </div>

      <div
        className="flex items-center gap-1 p-1 mt-4 bg-[#EEF9F4] rounded-xl"
        role="tablist"
        aria-label={`${meal.mealType} 상세 정보 탭`}
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'menu'}
          onClick={() => setActiveTab('menu')}
          className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
            activeTab === 'menu'
              ? 'bg-white text-[#0F2E26] shadow-xs'
              : 'text-[#486E63] hover:text-[#0F2E26]'
          }`}
        >
          식단 메뉴
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'nutrition'}
          onClick={() => setActiveTab('nutrition')}
          className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
            activeTab === 'nutrition'
              ? 'bg-white text-[#0F2E26] shadow-xs'
              : 'text-[#486E63] hover:text-[#0F2E26]'
          }`}
        >
          영양정보
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'origins'}
          onClick={() => setActiveTab('origins')}
          className={`flex-1 min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
            activeTab === 'origins'
              ? 'bg-white text-[#0F2E26] shadow-xs'
              : 'text-[#486E63] hover:text-[#0F2E26]'
          }`}
        >
          원산지
        </button>
      </div>

      <div className="mt-4 flex-1">
        {activeTab === 'menu' && (
          <ul className="divide-y divide-[#EEF7F3]">
            {meal.dishes.map((dish, idx) => {
              const matchedAllergens = dish.allergens.filter((code) =>
                selectedAllergens.includes(code)
              );
              const hasWarning = matchedAllergens.length > 0;

              return (
                <li
                  key={`${meal.id}-dish-${idx}`}
                  className={`py-3 px-2.5 -mx-2.5 rounded-xl transition-colors ${
                    hasWarning ? 'bg-[#FFF5EB]' : ''
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <span className="text-[15px] font-medium text-[#0F2E26] leading-snug">
                      {dish.name}
                    </span>
                    {dish.allergens.length > 0 && (
                      <span
                        className="text-xs font-mono tabular-nums text-[#6B8F84] shrink-0"
                        title={dish.allergens
                          .map((code) => `${code}.${ALLERGEN_MAP[code] || ''}`)
                          .join(', ')}
                      >
                        {dish.allergens.join('·')}
                      </span>
                    )}
                  </div>
                  {hasWarning && (
                    <div className="flex items-center gap-1.5 mt-1 text-xs font-semibold text-[#B45309]">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        주의 성분:{' '}
                        {matchedAllergens
                          .map((code) => ALLERGEN_MAP[code] || `${code}번`)
                          .join(', ')}
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}

        {activeTab === 'nutrition' && (
          <div>
            {meal.nutrition.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#5A7F74]">
                제공된 영양 정보가 없습니다.
              </p>
            ) : (
              <dl className="divide-y divide-[#EEF7F3]">
                {meal.nutrition.map((item, idx) => (
                  <div
                    key={`${meal.id}-ntr-${idx}`}
                    className="py-2.5 flex items-center justify-between gap-4 text-sm"
                  >
                    <dt className="text-[#456B60] font-medium">{item.label}</dt>
                    <dd className="font-mono tabular-nums font-semibold text-[#0F2E26]">
                      {item.value}
                    </dd>
                  </div>
                ))}
              </dl>
            )}
          </div>
        )}

        {activeTab === 'origins' && (
          <div>
            {meal.origins.length === 0 ? (
              <p className="py-8 text-center text-sm text-[#5A7F74]">
                제공된 원산지 정보가 없습니다.
              </p>
            ) : (
              <ul className="divide-y divide-[#EEF7F3]">
                {meal.origins.map((origin, idx) => (
                  <li
                    key={`${meal.id}-org-${idx}`}
                    className="py-2.5 text-sm text-[#23483E] leading-relaxed"
                  >
                    {origin}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
    </article>
  );
}
