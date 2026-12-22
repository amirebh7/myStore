import type { FoundationSnapshot } from '../../components/ChapterOneWorkspace.tsx';

export type CategoryIconKey =
  | 'drill'
  | 'laser'
  | 'tent'
  | 'stove'
  | 'backpack'
  | 'lamp'
  | 'wrench'
  | 'generator'
  | 'grid';

export interface HierarchicalCategory {
  id: number;
  slug: string;
  nameFa: string;
  domainType: 'CONSTRUCTION_TOOLS' | 'CAMPING_GEAR';
  requiresSerialTracking: boolean;
  parentSlug: string | null;
  iconKey: CategoryIconKey;
  sortOrder: number;
}

export interface ProductPromoMeta {
  discountPercent: number;
  originalPriceToman: number;
  isSpecialOffer: boolean;
  isBestSeller?: boolean;
  isNewArrival?: boolean;
  subcategorySlug?: string;
}

const DEFAULT_HIERARCHICAL_CATEGORIES: HierarchicalCategory[] = [
  {
    id: 1,
    slug: 'cordless-power-tools',
    nameFa: 'ابزارآلات برقی و شارژی',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: true,
    parentSlug: null,
    iconKey: 'drill',
    sortOrder: 1,
  },
  {
    id: 101,
    slug: 'cordless-drills',
    nameFa: 'دریل و پیچ‌گوشتی شارژی',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: true,
    parentSlug: 'cordless-power-tools',
    iconKey: 'drill',
    sortOrder: 1,
  },
  {
    id: 102,
    slug: 'angle-grinders',
    nameFa: 'فرز و سنگبری صنعتی',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: true,
    parentSlug: 'cordless-power-tools',
    iconKey: 'wrench',
    sortOrder: 2,
  },
  {
    id: 103,
    slug: 'generators',
    nameFa: 'دیزل ژنراتور و موتور برق',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: true,
    parentSlug: 'cordless-power-tools',
    iconKey: 'generator',
    sortOrder: 3,
  },
  {
    id: 3,
    slug: 'laser-measuring-tools',
    nameFa: 'ابزار اندازه‌گیری و لیزر',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: true,
    parentSlug: null,
    iconKey: 'laser',
    sortOrder: 2,
  },
  {
    id: 301,
    slug: 'laser-levels',
    nameFa: 'تراز لیزری ۳۶۰ درجه',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: true,
    parentSlug: 'laser-measuring-tools',
    iconKey: 'laser',
    sortOrder: 1,
  },
  {
    id: 302,
    slug: 'laser-meters',
    nameFa: 'متر لیزری مهندسی',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: true,
    parentSlug: 'laser-measuring-tools',
    iconKey: 'laser',
    sortOrder: 2,
  },
  {
    id: 2,
    slug: 'expedition-camping-gear',
    nameFa: 'تجهیزات کمپینگ و اکسپدیشن',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: true,
    parentSlug: null,
    iconKey: 'tent',
    sortOrder: 3,
  },
  {
    id: 201,
    slug: 'expedition-tents',
    nameFa: 'چادر کوهنوردی و ۴ فصل',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: true,
    parentSlug: 'expedition-camping-gear',
    iconKey: 'tent',
    sortOrder: 1,
  },
  {
    id: 202,
    slug: 'sleeping-gear',
    nameFa: 'کیسه خواب و زیرانداز',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: false,
    parentSlug: 'expedition-camping-gear',
    iconKey: 'tent',
    sortOrder: 2,
  },
  {
    id: 4,
    slug: 'camping-cooking-gear',
    nameFa: 'اجاق و ظروف تیتانیوم',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: false,
    parentSlug: null,
    iconKey: 'stove',
    sortOrder: 4,
  },
  {
    id: 401,
    slug: 'camping-stoves',
    nameFa: 'سرشعله و اجاق کوهنوردی',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: false,
    parentSlug: 'camping-cooking-gear',
    iconKey: 'stove',
    sortOrder: 1,
  },
  {
    id: 402,
    slug: 'titanium-cookware',
    nameFa: 'ظروف تیتانیوم و فلاسک',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: false,
    parentSlug: 'camping-cooking-gear',
    iconKey: 'stove',
    sortOrder: 2,
  },
  {
    id: 5,
    slug: 'backpacks-climbing',
    nameFa: 'کوله‌پشتی و لوازم صعود',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: true,
    parentSlug: null,
    iconKey: 'backpack',
    sortOrder: 5,
  },
  {
    id: 501,
    slug: 'expedition-packs',
    nameFa: 'کوله‌پشتی اکسپدیشن',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: false,
    parentSlug: 'backpacks-climbing',
    iconKey: 'backpack',
    sortOrder: 1,
  },
  {
    id: 502,
    slug: 'climbing-hardware',
    nameFa: 'کارابین و تجهیزات فنی',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: true,
    parentSlug: 'backpacks-climbing',
    iconKey: 'backpack',
    sortOrder: 2,
  },
  {
    id: 6,
    slug: 'lighting-lanterns',
    nameFa: 'روشنایی کمپ و کارگاهی',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: false,
    parentSlug: null,
    iconKey: 'lamp',
    sortOrder: 6,
  },
  {
    id: 601,
    slug: 'camp-lanterns',
    nameFa: 'چراغ کمپینگ و هدلامپ',
    domainType: 'CAMPING_GEAR',
    requiresSerialTracking: false,
    parentSlug: 'lighting-lanterns',
    iconKey: 'lamp',
    sortOrder: 1,
  },
  {
    id: 7,
    slug: 'hand-tools-safety',
    nameFa: 'ابزار دستی و ایمنی کار',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: false,
    parentSlug: null,
    iconKey: 'wrench',
    sortOrder: 7,
  },
  {
    id: 701,
    slug: 'hand-wrenches',
    nameFa: 'جعبه ابزار و آچار تخصصی',
    domainType: 'CONSTRUCTION_TOOLS',
    requiresSerialTracking: false,
    parentSlug: 'hand-tools-safety',
    iconKey: 'wrench',
    sortOrder: 1,
  },
];

export const PRODUCT_PROMO_META: Record<string, ProductPromoMeta> = {
  'TL-DRL-20V-PRO': {
    discountPercent: 18,
    originalPriceToman: 14450000,
    isSpecialOffer: true,
    isBestSeller: true,
    subcategorySlug: 'cordless-drills',
  },
  'CP-TNT-ALP-4S': {
    discountPercent: 15,
    originalPriceToman: 26350000,
    isSpecialOffer: true,
    isNewArrival: true,
    subcategorySlug: 'expedition-tents',
  },
  'TL-LSR-360-GRN': {
    discountPercent: 20,
    originalPriceToman: 22375000,
    isSpecialOffer: true,
    isBestSeller: true,
    subcategorySlug: 'laser-levels',
  },
  'CP-STV-TIT-UL': {
    discountPercent: 22,
    originalPriceToman: 9550000,
    isSpecialOffer: true,
    isBestSeller: true,
    subcategorySlug: 'camping-stoves',
  },
  'TL-HAM-18V-BOSCH': {
    discountPercent: 25,
    originalPriceToman: 19800000,
    isSpecialOffer: true,
    isNewArrival: true,
    subcategorySlug: 'cordless-drills',
  },
  'CP-LNT-LED-PRO': {
    discountPercent: 16,
    originalPriceToman: 4650000,
    isSpecialOffer: true,
    isNewArrival: true,
    subcategorySlug: 'camp-lanterns',
  },
  'TL-GEN-DSL-25KVA': {
    discountPercent: 0,
    originalPriceToman: 295000000,
    isSpecialOffer: false,
    subcategorySlug: 'generators',
  },
};

declare global {
  var _customCategoryNodes: HierarchicalCategory[] | undefined;
}

function getCustomNodes(): HierarchicalCategory[] {
  if (!global._customCategoryNodes) {
    global._customCategoryNodes = [];
  }
  return global._customCategoryNodes;
}

export function isBuiltInCategory(slug: string): boolean {
  return DEFAULT_HIERARCHICAL_CATEGORIES.some((category) => category.slug === slug);
}

export function removeCustomCategoryNode(slug: string): void {
  const custom = getCustomNodes();
  const index = custom.findIndex((category) => category.slug === slug);
  if (index >= 0) custom.splice(index, 1);
}

export function registerCustomCategoryNode(node: Omit<HierarchicalCategory, 'id' | 'sortOrder'>): HierarchicalCategory {
  const custom = getCustomNodes();
  const existingIdx = custom.findIndex((c) => c.slug === node.slug);
  const created: HierarchicalCategory = {
    ...node,
    id: existingIdx >= 0 ? custom[existingIdx].id : 900 + custom.length + 1,
    sortOrder: existingIdx >= 0 ? custom[existingIdx].sortOrder : 50 + custom.length + 1,
  };
  if (existingIdx >= 0) {
    custom[existingIdx] = created;
  } else {
    custom.push(created);
  }
  return created;
}

export function buildMergedHierarchicalCategories(
  dbCategories: Array<{
    id: number;
    slug: string;
    nameFa: string;
    domainType: string;
    requiresSerialTracking: boolean;
    parentSlug?: string | null;
    iconKey?: string;
    sortOrder?: number;
  }> = []
): HierarchicalCategory[] {
  const map = new Map<string, HierarchicalCategory>();

  for (const base of DEFAULT_HIERARCHICAL_CATEGORIES) {
    map.set(base.slug, base);
  }

  for (const dbCat of dbCategories) {
    const existing = map.get(dbCat.slug);
    if (existing) {
      map.set(dbCat.slug, {
        ...existing,
        id: dbCat.id,
        nameFa: dbCat.nameFa,
        requiresSerialTracking: dbCat.requiresSerialTracking,
        parentSlug:
          dbCat.parentSlug === undefined
            ? existing.parentSlug
            : dbCat.parentSlug || null,
        iconKey: (dbCat.iconKey as CategoryIconKey | undefined) || existing.iconKey,
        sortOrder: dbCat.sortOrder ?? existing.sortOrder,
      });
    } else {
      map.set(dbCat.slug, {
        id: dbCat.id,
        slug: dbCat.slug,
        nameFa: dbCat.nameFa,
        domainType:
          dbCat.domainType === 'CAMPING_GEAR'
            ? 'CAMPING_GEAR'
            : 'CONSTRUCTION_TOOLS',
        requiresSerialTracking: dbCat.requiresSerialTracking,
        parentSlug: dbCat.parentSlug || null,
        iconKey:
          (dbCat.iconKey as CategoryIconKey | undefined) ||
          (dbCat.domainType === 'CAMPING_GEAR' ? 'tent' : 'drill'),
        sortOrder: dbCat.sortOrder ?? 80 + dbCat.id,
      });
    }
  }

  for (const custom of getCustomNodes()) {
    map.set(custom.slug, custom);
  }

  return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
}

export function buildDefaultStorefrontSnapshot(): FoundationSnapshot {
  const nowIso = new Date().toISOString();
  return {
    vendors: [
      {
        id: 1,
        code: 'MAIN_STORE',
        nameFa: 'فروشگاه مرکزی فولاد و قله',
        isDefault: true,
        commissionRatePercent: 0,
        status: 'ACTIVE',
        createdAt: nowIso,
      },
    ],
    warehouses: [
      {
        id: 1,
        code: 'WH-TEH-TOOLS',
        nameFa: 'انبار مرکزی شماره ۱ — ابزارآلات صنعتی (تهران)',
        cityFa: 'تهران',
        isDefault: true,
        isMergedInChannels: true,
        priority: 1,
        createdAt: nowIso,
      },
      {
        id: 2,
        code: 'WH-TEH-CAMP',
        nameFa: 'انبار تخصصی شماره ۲ — تجهیزات کمپینگ (تهران)',
        cityFa: 'تهران',
        isDefault: false,
        isMergedInChannels: true,
        priority: 2,
        createdAt: nowIso,
      },
    ],
    categories: [
      {
        id: 1,
        slug: 'cordless-power-tools',
        nameFa: 'ابزارآلات برقی و شارژی',
        domainType: 'CONSTRUCTION_TOOLS',
        requiresSerialTracking: true,
      },
      {
        id: 2,
        slug: 'expedition-camping-gear',
        nameFa: 'تجهیزات کمپینگ و اکسپدیشن',
        domainType: 'CAMPING_GEAR',
        requiresSerialTracking: true,
      },
      {
        id: 3,
        slug: 'laser-measuring-tools',
        nameFa: 'ابزار اندازه‌گیری و لیزر',
        domainType: 'CONSTRUCTION_TOOLS',
        requiresSerialTracking: true,
      },
      {
        id: 4,
        slug: 'camping-cooking-gear',
        nameFa: 'اجاق و ظروف تیتانیوم',
        domainType: 'CAMPING_GEAR',
        requiresSerialTracking: false,
      },
      {
        id: 6,
        slug: 'lighting-lanterns',
        nameFa: 'روشنایی کمپ و کارگاهی',
        domainType: 'CAMPING_GEAR',
        requiresSerialTracking: false,
      },
    ],
    products: [
      {
        id: 1,
        vendorId: 1,
        categoryId: 1,
        skuBase: 'TL-DRL-20V-PRO',
        titleFa: 'دریل چکشی شارژی براش‌لس ۲۰ ولت صنعتی مدل VoltMaster Pro',
        slug: 'voltmaster-20v-brushless-hammer-drill',
        brandFa: 'ولت‌مستر (VoltMaster)',
        currencyCode: 'USD',
        baseCurrencyPrice: 145,
        floorMarginPercent: 15,
        isReturnable: true,
        requiresSerial: true,
        isInquireOnly: false,
        weightGrams: 2150,
        dimensionsCm: '34x28x11',
        imageKey: 'drill',
        searchKeywordsFa: 'دریل شارژی دریل چکشی پیچ گوشتی شارژی براشلس',
        specsJson: {
          'ولتاژ باتری': '۲۰ ولت لیتیوم-یون صنعتی',
          'حداکثر گشتاور': '۸۵ نیوتن‌متر واقعی',
          'نوع موتور': 'براش‌لس صنعتی',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: false,
        createdAt: nowIso,
      },
      {
        id: 2,
        vendorId: 1,
        categoryId: 2,
        skuBase: 'CP-TNT-ALP-4S',
        titleFa: 'چادر کوهنوردی دوپوش ۴ فصل ژئودزیک مدل Alpine X-Pro',
        slug: 'alpine-x-pro-4-season-geodesic-tent',
        brandFa: 'آلپاین گیر (AlpineGear)',
        currencyCode: 'USD',
        baseCurrencyPrice: 280,
        floorMarginPercent: 18,
        isReturnable: true,
        requiresSerial: true,
        isInquireOnly: false,
        weightGrams: 3400,
        dimensionsCm: '52x18x18',
        imageKey: 'tent',
        searchKeywordsFa: 'چادر کوهنوردی چادر کمپینگ چادر دوپوش ضدآب',
        specsJson: {
          ظرفیت: '۳ و ۴ نفره اکسپدیشن',
          'مقاومت آب': '۵۰۰۰ میلی‌متر PU',
          'جنس تیرک': 'آلومینیوم ۷۰۰۱ هوافضا',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: true,
        createdAt: nowIso,
      },
      {
        id: 3,
        vendorId: 1,
        categoryId: 3,
        skuBase: 'TL-LSR-360-GRN',
        titleFa: 'تراز لیزری ۳۶۰ درجه سه بعدی نور سبز مدل Rugby 640G',
        slug: 'rugby-640g-360-green-laser-level',
        brandFa: 'لایکا تکنیک (Leica Tech)',
        currencyCode: 'EUR',
        baseCurrencyPrice: 210,
        floorMarginPercent: 14,
        isReturnable: true,
        requiresSerial: true,
        isInquireOnly: false,
        weightGrams: 1850,
        dimensionsCm: '26x22x18',
        imageKey: 'laser',
        searchKeywordsFa: 'تراز لیزری نور سبز متر لیزری شاقول',
        specsJson: {
          'برد کاری': '۴۵ متر (با گیرنده ۱۲۰ متر)',
          'دقت تراز': '±۰.۲ میلی‌متر در متر',
          حفاظت: 'IP67 ضد آب و گردوغبار',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: false,
        createdAt: nowIso,
      },
      {
        id: 4,
        vendorId: 1,
        categoryId: 4,
        skuBase: 'CP-STV-TIT-UL',
        titleFa: 'ست سرشعله تیتانیومی تاشو و قابلمه آنادایز مدل Primus Ultra',
        slug: 'primus-ultra-titanium-stove-cookset',
        brandFa: 'پریموس (Primus)',
        currencyCode: 'USD',
        baseCurrencyPrice: 95,
        floorMarginPercent: 16,
        isReturnable: false,
        requiresSerial: false,
        isInquireOnly: false,
        weightGrams: 490,
        dimensionsCm: '15x15x14',
        imageKey: 'stove',
        searchKeywordsFa: 'سرشعله کمپینگ اجاق کوهنوردی ظروف تیتانیومی',
        specsJson: {
          'جنس سرشعله': 'تیتانیوم گرید ۵',
          'توان حرارتی': '۳۲۰۰ وات',
          'جرقه زن': 'پیزوالکتریک ضد باد',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: true,
        createdAt: nowIso,
      },
      {
        id: 5,
        vendorId: 1,
        categoryId: 1,
        skuBase: 'TL-HAM-18V-BOSCH',
        titleFa: 'بتن‌کن و چکش تخریب شارژی ۱۸ ولت براش‌لس سری ProCore',
        slug: 'procore-18v-rotary-hammer-drill',
        brandFa: 'بوش پرو (Bosch Pro)',
        currencyCode: 'EUR',
        baseCurrencyPrice: 185,
        floorMarginPercent: 14,
        isReturnable: true,
        requiresSerial: true,
        isInquireOnly: false,
        weightGrams: 2950,
        dimensionsCm: '38x29x12',
        imageKey: 'heroBanner',
        searchKeywordsFa: 'بتن کن چکش تخریب شارژی دریل چهارشیار',
        specsJson: {
          'انرژی ضربه': '۲.۶ ژول SDS-Plus',
          باتری: '۱۸ ولت ۴ آمپر ProCore',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: false,
        createdAt: nowIso,
      },
      {
        id: 6,
        vendorId: 1,
        categoryId: 6,
        skuBase: 'CP-LNT-LED-PRO',
        titleFa: 'فانوس شارژی کمپینگ ضدآب و چندکاره مدل Ledlenser Camp',
        slug: 'ledlenser-camp-rechargeable-lantern',
        brandFa: 'لدلنسر (Ledlenser)',
        currencyCode: 'USD',
        baseCurrencyPrice: 52,
        floorMarginPercent: 18,
        isReturnable: true,
        requiresSerial: false,
        isInquireOnly: false,
        weightGrams: 540,
        dimensionsCm: '18x11x11',
        imageKey: 'heroBanner',
        searchKeywordsFa: 'چراغ کمپینگ فانوس شارژی روشنایی چادر',
        specsJson: {
          'شدت نور': '۷۵۰ لومن قابل تنظیم',
          'نگهداری شارژ': 'تا ۸۰ ساعت حالت اکونومی',
        },
        syncTorob: true,
        syncDigikala: true,
        syncBasalam: true,
        createdAt: nowIso,
      },
      {
        id: 7,
        vendorId: 1,
        categoryId: 1,
        skuBase: 'TL-GEN-DSL-25KVA',
        titleFa: 'دیزل ژنراتور صنعتی سایلنت سه فاز ۲۵ کاوا مدل DG25K',
        slug: 'voltmaster-dg25k-silent-diesel-generator',
        brandFa: 'ولت‌مستر (VoltMaster)',
        currencyCode: 'USD',
        baseCurrencyPrice: 3850,
        floorMarginPercent: 12,
        isReturnable: false,
        requiresSerial: true,
        isInquireOnly: true,
        weightGrams: 685000,
        dimensionsCm: '195x90x115',
        imageKey: 'drill',
        searchKeywordsFa: 'دیزل ژنراتور موتور برق سه فاز سایلنت',
        specsJson: {
          'توان خروجی': '۲۵ کاوا سه فاز',
          کانوپی: 'سوپر سایلنت صنعتی',
        },
        syncTorob: false,
        syncDigikala: false,
        syncBasalam: false,
        createdAt: nowIso,
      },
    ],
    variants: [
      {
        id: 1,
        productId: 1,
        vendorId: 1,
        sku: 'TL-DRL-20V-PRO-YLW-2B',
        colorFa: 'زرد صنعتی / مشکی',
        sizeOrModelFa: 'پک ۲ باتری ۴ آمپر + کیف BMC',
        warrantyFa: '۲۴ ماه گارانتی تعویض طلایی',
        priceToman: 11850000,
        b2bPriceToman: 10400000,
        weightedAvgCostToman: 8900000,
        replacementCostToman: 9450000,
      },
      {
        id: 2,
        productId: 2,
        vendorId: 1,
        sku: 'CP-TNT-ALP-4S-NVY-3P',
        colorFa: 'سرمه‌ای / نوار قرمز',
        sizeOrModelFa: '۳ نفره دوپوش طوفان‌گیر',
        warrantyFa: '۱۸ ماه ضمانت تیرک و دوخت',
        priceToman: 22400000,
        b2bPriceToman: 19800000,
        weightedAvgCostToman: 16900000,
        replacementCostToman: 17800000,
      },
      {
        id: 3,
        productId: 3,
        vendorId: 1,
        sku: 'TL-LSR-360-GRN-SLV-STD',
        colorFa: 'نقره‌ای / مشکی',
        sizeOrModelFa: 'پک کامل با پایه مگنتی',
        warrantyFa: '۳۶ ماه گارانتی کالیبراسیون',
        priceToman: 17900000,
        b2bPriceToman: 15950000,
        weightedAvgCostToman: 13600000,
        replacementCostToman: 14200000,
      },
      {
        id: 4,
        productId: 4,
        vendorId: 1,
        sku: 'CP-STV-TIT-UL-GRY-1L',
        colorFa: 'خاکستری تیتانیوم',
        sizeOrModelFa: 'ست ۱.۲ لیتری + شلنگ استیل',
        warrantyFa: '۱۲ ماه ضمانت نازل سوخت',
        priceToman: 7450000,
        b2bPriceToman: 6600000,
        weightedAvgCostToman: 5400000,
        replacementCostToman: 5800000,
      },
      {
        id: 5,
        productId: 5,
        vendorId: 1,
        sku: 'TL-HAM-18V-PRO-STD',
        colorFa: 'سرمه‌ای / مشکی',
        sizeOrModelFa: 'پک با باتری ۱۸ ولت ProCore',
        warrantyFa: '۲۴ ماه گارانتی شرکتی',
        priceToman: 14850000,
        b2bPriceToman: 13200000,
        weightedAvgCostToman: 11200000,
        replacementCostToman: 11800000,
      },
      {
        id: 6,
        productId: 6,
        vendorId: 1,
        sku: 'CP-LNT-LED-PRO-GRN',
        colorFa: 'سبز زیتونی / مشکی',
        sizeOrModelFa: 'فانوس کمپ ۷۵۰ لومن + پاوربانک',
        warrantyFa: '۱۲ ماه گارانتی اصالت',
        priceToman: 3900000,
        b2bPriceToman: 3450000,
        weightedAvgCostToman: 2800000,
        replacementCostToman: 2950000,
      },
      {
        id: 7,
        productId: 7,
        vendorId: 1,
        sku: 'TL-GEN-DSL-25KVA-ATS',
        colorFa: 'زرد صنعتی',
        sizeOrModelFa: 'مدل کوپله فابریک با تابلو ATS',
        warrantyFa: '۱۲ ماه گارانتی محل پروژه',
        priceToman: 295000000,
        b2bPriceToman: 278000000,
        weightedAvgCostToman: 245000000,
        replacementCostToman: 258000000,
      },
    ],
    stocks: [
      { id: 1, variantId: 1, warehouseId: 1, vendorId: 1, onHand: 24, reserved: 3, reorderPoint: 6, updatedAt: nowIso },
      { id: 2, variantId: 2, warehouseId: 2, vendorId: 1, onHand: 11, reserved: 2, reorderPoint: 4, updatedAt: nowIso },
      { id: 3, variantId: 3, warehouseId: 1, vendorId: 1, onHand: 8, reserved: 1, reorderPoint: 5, updatedAt: nowIso },
      { id: 4, variantId: 4, warehouseId: 2, vendorId: 1, onHand: 19, reserved: 4, reorderPoint: 5, updatedAt: nowIso },
      { id: 5, variantId: 5, warehouseId: 1, vendorId: 1, onHand: 14, reserved: 2, reorderPoint: 4, updatedAt: nowIso },
      { id: 6, variantId: 6, warehouseId: 2, vendorId: 1, onHand: 28, reserved: 3, reorderPoint: 6, updatedAt: nowIso },
      { id: 7, variantId: 7, warehouseId: 1, vendorId: 1, onHand: 3, reserved: 0, reorderPoint: 2, updatedAt: nowIso },
    ],
    orders: [],
    auditLogs: [],
  };
}

/**
 * کوچک‌سازی خروجی SSR ویترین عمومی: فقط داده‌های موردنیاز کاتالوگ (دسته‌بندی، محصول، تنوع، موجودی)
 * به کلاینت ارسال می‌شود تا حجم HTML/RSC در موبایل کاهش یابد و داده داخلی/مدیریتی منتقل نشود.
 */
export function pickPublicStorefrontSnapshot(
  snapshot: FoundationSnapshot
): FoundationSnapshot {
  return {
    vendors: [],
    warehouses: [],
    categories: snapshot.categories || [],
    products: snapshot.products || [],
    variants: snapshot.variants || [],
    stocks: snapshot.stocks || [],
    orders: [],
    auditLogs: [],
  };
}
