export interface SchoolInfo {
  officeCode: string;
  officeName: string;
  schoolCode: string;
  schoolName: string;
  schoolKind: string;
  region: string;
  address: string;
}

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
  date: string; // YYYYMMDD
  mealCode: string; // "1" 조식, "2" 중식, "3" 석식
  mealType: string; // "조식" | "중식" | "석식"
  calories: string;
  calorieValue: number | null;
  dishes: DishItem[];
  nutrition: NutritionItem[];
  origins: string[];
}

export interface MealsResponse {
  meals: ParsedMeal[];
  hasApiKey: boolean;
  sampleLimited: boolean;
  notice?: string;
}

export interface SchoolsResponse {
  schools: SchoolInfo[];
  hasApiKey: boolean;
}

export const ALLERGEN_MAP: Record<number, string> = {
  1: '난류',
  2: '우유',
  3: '메밀',
  4: '땅콩',
  5: '대두',
  6: '밀',
  7: '고등어',
  8: '게',
  9: '새우',
  10: '돼지고기',
  11: '복숭아',
  12: '토마토',
  13: '아황산류',
  14: '호두',
  15: '닭고기',
  16: '쇠고기',
  17: '오징어',
  18: '조개류',
  19: '잣',
};

export const DEFAULT_SCHOOL: SchoolInfo = {
  officeCode: 'B10',
  officeName: '서울특별시교육청',
  schoolCode: '7010083',
  schoolName: '서울고등학교',
  schoolKind: '고등학교',
  region: '서울특별시',
  address: '서울특별시 서초구 효령로 197',
};
