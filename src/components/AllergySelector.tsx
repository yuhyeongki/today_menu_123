import {Check, RotateCcw} from 'lucide-react';
import {ALLERGEN_MAP} from '../types/meal';

interface AllergySelectorProps {
  selectedAllergens: number[];
  onToggleAllergen: (code: number) => void;
  onReset: () => void;
}

const ALLERGEN_ENTRIES = Object.entries(ALLERGEN_MAP).map(([code, name]) => ({
  code: Number(code),
  name,
}));

export function AllergySelector({
  selectedAllergens,
  onToggleAllergen,
  onReset,
}: AllergySelectorProps) {
  return (
    <section
      aria-label="알레르기 유발 식품 표시 설정"
      className="bg-white/90 border border-[#BCE6D8] rounded-3xl p-5 sm:p-6 shadow-[0_8px_24px_-12px_rgba(16,94,74,0.1)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-bold text-[#0F2E26]">
            알레르기 주의 식단 강조 설정
          </h2>
          <p className="text-xs text-[#4E756A] mt-0.5">
            선택한 성분이 포함된 메뉴에 주의 아이콘과 안내 문구를 표시합니다
          </p>
        </div>
        {selectedAllergens.length > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-semibold text-[#3D6358] hover:text-[#0F2E26] hover:bg-[#EAF8F2] inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-[#0D9473]"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            선택 초기화 ({selectedAllergens.length})
          </button>
        )}
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-7 gap-2">
        {ALLERGEN_ENTRIES.map(({code, name}) => {
          const isSelected = selectedAllergens.includes(code);
          return (
            <button
              key={code}
              type="button"
              onClick={() => onToggleAllergen(code)}
              aria-pressed={isSelected}
              className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center justify-between gap-1.5 border transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-[#0D9473] ${
                isSelected
                  ? 'bg-[#0D9473] border-[#0D9473] text-white'
                  : 'bg-[#F6FCF9] border-[#D3EDE4] text-[#244A40] hover:bg-[#E7F7F0] hover:border-[#9FD9C5]'
              }`}
            >
              <span className="truncate">
                <span className="font-mono tabular-nums opacity-75 mr-1">{code}.</span>
                {name}
              </span>
              {isSelected && <Check className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />}
            </button>
          );
        })}
      </div>
    </section>
  );
}
