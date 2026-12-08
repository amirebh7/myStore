import { normalizePersianDigits } from '../validators/iranian-zod.ts';

/**
 * یکسان‌سازی کامل حروف فارسی/عربی، نیم‌فاصله‌ها و ارقام برای موتور جستجو
 */
export function normalizePersianSearchText(raw: string): string {
  if (!raw) return '';
  let text = normalizePersianDigits(raw).toLowerCase();
  text = text
    .replace(/[يئ]/g, 'ی')
    .replace(/ك/g, 'ک')
    .replace(/ة/g, 'ه')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[\u064B-\u065F\u0670]/g, '') // حذف اعراب
    .replace(/[\u200C\u200B-\u200D\uFEFF]/g, ' ') // تبدیل نیم‌فاصله به فاصله استاندارد
    .replace(/\s+/g, ' ')
    .trim();
  return text;
}

/**
 * محاسبه فاصله ویرایشی Levenshtein برای تشخیص و تصحیح غلط املایی (Typo Tolerance)
 */
export function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp: number[][] = Array.from({ length: m + 1 }, () =>
    Array(n + 1).fill(0)
  );
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[m][n];
}

/**
 * دیکشنری واژگان تخصصی ابزارآلات ساختمانی و تجهیزات کمپینگ برای تصحیح خودکار غلط املایی
 */
const DOMAIN_DICTIONARY_FA: string[] = [
  'دریل',
  'چکشی',
  'شارژی',
  'براشلس',
  'ولت',
  'چادر',
  'کوهنوردی',
  'کمپینگ',
  'ژئودزیک',
  'اکسپدیشن',
  'تراز',
  'لیزری',
  'لایکا',
  'سرشعله',
  'تیتانیومی',
  'پریموس',
  'قابلمه',
  'آنادایز',
  'ژنراتور',
  'دیزلی',
  'موتور',
  'برق',
  'صنعتی',
  'باتری',
  'لیتیوم',
  'آلپاین',
  'گارانتی',
];

/**
 * بررسی و پیشنهاد اصلاح غلط املایی ("آیا منظور شما ... بود؟")
 */
export function suggestTypoCorrection(rawQuery: string): {
  normalizedQuery: string;
  correctedQuery: string;
  hasTypoCorrection: boolean;
} {
  const normalizedQuery = normalizePersianSearchText(rawQuery);
  if (!normalizedQuery) {
    return {
      normalizedQuery: '',
      correctedQuery: '',
      hasTypoCorrection: false,
    };
  }

  const tokens = normalizedQuery.split(' ').filter(Boolean);
  let hasTypoCorrection = false;

  const correctedTokens = tokens.map((token) => {
    if (token.length < 3 || DOMAIN_DICTIONARY_FA.includes(token)) {
      return token;
    }

    let bestCandidate = token;
    let bestDist = 99;

    for (const dictWord of DOMAIN_DICTIONARY_FA) {
      if (Math.abs(dictWord.length - token.length) > 2) continue;
      const dist = levenshteinDistance(token, dictWord);
      const maxAllowedDist = dictWord.length >= 6 ? 2 : 1;
      if (dist > 0 && dist <= maxAllowedDist && dist < bestDist) {
        bestDist = dist;
        bestCandidate = dictWord;
      }
    }

    if (bestCandidate !== token) {
      hasTypoCorrection = true;
    }
    return bestCandidate;
  });

  return {
    normalizedQuery,
    correctedQuery: correctedTokens.join(' '),
    hasTypoCorrection,
  };
}

export interface SearchableProductItem {
  id: number;
  skuBase: string;
  titleFa: string;
  brandFa: string;
  categoryId: number;
  imageKey: string;
  isReturnable: boolean;
  isInquireOnly: boolean;
  searchKeywordsFa?: string | null;
  specsJson: Record<string, string>;
}

/**
 * اجرای جستجوی هوشمند فازی (Meilisearch / pg_trgm style) روی محصولات
 */
export function runSmartCatalogSearch<T extends SearchableProductItem>(
  products: T[],
  rawQuery: string
): {
  items: T[];
  normalizedQuery: string;
  correctedQuery: string;
  hasTypoCorrection: boolean;
} {
  const { normalizedQuery, correctedQuery, hasTypoCorrection } =
    suggestTypoCorrection(rawQuery);

  if (!normalizedQuery) {
    return {
      items: products,
      normalizedQuery: '',
      correctedQuery: '',
      hasTypoCorrection: false,
    };
  }

  const queryTokens = correctedQuery.split(' ').filter(Boolean);
  const rawTokens = normalizedQuery.split(' ').filter(Boolean);

  const scored = products
    .map((item) => {
      const haystack = normalizePersianSearchText(
        [
          item.titleFa,
          item.brandFa,
          item.skuBase,
          item.searchKeywordsFa || '',
          ...Object.keys(item.specsJson || {}),
          ...Object.values(item.specsJson || {}),
        ].join(' ')
      );

      let score = 0;
      for (const token of queryTokens) {
        if (haystack.includes(token)) {
          score += 15;
        } else {
          // بررسی شباهت فازی با کلمات متن محصول
          const haystackWords = haystack.split(' ');
          for (const hw of haystackWords) {
            if (hw.length >= 3 && levenshteinDistance(token, hw) <= 1) {
              score += 8;
              break;
            }
          }
        }
      }

      for (const rt of rawTokens) {
        if (haystack.includes(rt)) {
          score += 10;
        }
      }

      return { item, score };
    })
    .filter((entry) => entry.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((entry) => entry.item);

  return {
    items: scored,
    normalizedQuery,
    correctedQuery,
    hasTypoCorrection,
  };
}

/**
 * استخراج فیلترهای پویا بر اساس ویژگی‌های تخصصی هر دسته‌بندی (Dynamic Category Attribute Facets)
 */
export function extractDynamicAttributeFacets<T extends SearchableProductItem>(
  products: T[]
): Array<{
  specKey: string;
  values: string[];
}> {
  const facetMap = new Map<string, Set<string>>();

  for (const prod of products) {
    const specs = prod.specsJson || {};
    for (const [k, v] of Object.entries(specs)) {
      if (!facetMap.has(k)) {
        facetMap.set(k, new Set());
      }
      facetMap.get(k)!.add(v);
    }
  }

  return Array.from(facetMap.entries())
    .map(([specKey, valSet]) => ({
      specKey,
      values: Array.from(valSet),
    }))
    .slice(0, 6);
}
