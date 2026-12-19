import crypto from 'crypto';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from './index.ts';
import {
  auditLogs,
  blogPosts,
  categories,
  inventoryStocks,
  orders,
  productQuestions,
  productReviews,
  products,
  productVariants,
  users,
} from './schema.ts';
import { evaluateRbacAccess } from '../../lib/security/rbac-roles.ts';
import { normalizePersianDigits } from '../../lib/validators/iranian-zod.ts';
import {
  resolveProductImagePublicPath,
  type SeoFeedProductInput,
} from '../../lib/seo/seo-and-feeds.ts';

async function resolveStaffActor(actorUid: string) {
  const [staff] = await db
    .select()
    .from(users)
    .where(eq(users.uid, actorUid))
    .limit(1);
  if (!staff) {
    throw new Error(`اپراتور با شناسه «${actorUid}» در سیستم یافت نشد.`);
  }
  return staff;
}

function sanitizeSlug(raw: string): string {
  const cleaned = raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\u0600-\u06FF-]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 90);
  return cleaned || `article-${crypto.randomInt(1000, 9999)}`;
}

/**
 * تزریق داده‌های نمونه فصل ۹:
 * ۱. نظرات چندمعیاره واقعی (تاییدشده و در انتظار تایید RBAC) با نقاط قوت/ضعف و نشان خریدار واقعی
 * ۲. پرسش‌وپاسخ تخصصی محصولات (پاسخ‌داده‌شده برای FAQPage JSON-LD و در انتظار پاسخ)
 * ۳. ۳ مقاله سئومحور وبلاگ متصل به محصولات واقعی کاتالوگ
 */
export async function seedChapterNineFoundation() {
  const allProducts = await db.select().from(products);
  if (allProducts.length === 0) return;

  const drill = allProducts.find((p) => p.imageKey === 'drill') ?? allProducts[0];
  const tent = allProducts.find((p) => p.imageKey === 'tent') ?? allProducts[0];
  const laser = allProducts.find((p) => p.imageKey === 'laser') ?? allProducts[0];
  const stove = allProducts.find((p) => p.imageKey === 'stove') ?? allProducts[0];

  const existingReviews = await db.select().from(productReviews);
  if (existingReviews.length === 0) {
    await db
      .insert(productReviews)
      .values([
        {
          reviewCode: 'REV-1404-901',
          productId: drill.id,
          authorNameFa: 'مهندس امیرمحمد رادمنش',
          authorPhone: '09121112233',
          isVerifiedBuyer: true,
          overallRating: 5,
          buildQualityRating: 5,
          valueForMoneyRating: 5,
          ergonomicsDurabilityRating: 5,
          titleFa: 'گشتاور عالی در بتن و دوام بی‌نظیر باتری ۲ آمپر',
          bodyFa:
            'بیش از سه هفته است در پروژه نصب سینی کابل از این دریل استفاده می‌کنیم. موتور براش‌لس اصلاً داغ نمی‌کند و سه‌نظام فلزی با قفل خودکار هیچ لقی ندارد. ارسال با پیک مشهد هم همان روز انجام شد.',
          prosJson: [
            'موتور براش‌لس پرقدرت و بدون جرقه',
            'سه‌نظام تمام‌فلزی صنعتی ۱۳ میلی‌متر',
            'ثبت سریال گارانتی داخل فاکتور رسمی',
          ],
          consJson: ['وزن کمی بالاتر با باتری ۵ آمپر در کار طولانی بالای سر'],
          helpfulCount: 14,
          status: 'APPROVED',
          moderatedByUid: 'STAFF-SUPER-01',
          moderationNoteFa: 'خریدار واقعی سفارش ORD-1404-1001 تایید شد.',
        },
        {
          reviewCode: 'REV-1404-902',
          productId: tent.id,
          authorNameFa: 'سعید رحمانی (سرپرست تیم کوهنوردی)',
          authorPhone: '09128894411',
          isVerifiedBuyer: true,
          overallRating: 5,
          buildQualityRating: 5,
          valueForMoneyRating: 4,
          ergonomicsDurabilityRating: 5,
          titleFa: 'پایداری فوق‌العاده در باد ۷۰ کیلومتری جبهه شمالی دماوند',
          bodyFa:
            'در ارتفاع ۴۲۰۰ متری شب بسیار بادی داشتیم؛ تیرک‌های آلومینیوم ۷۰۰۱ و ساختار ژئودزیک بدون کوچک‌ترین خمیدگی ایستادگی کردند. دوخت آب‌بندی‌شده کف چادر هیچ رطوبتی عبور نداد.',
          prosJson: [
            'مقاومت عالی در برابر باد شدید و برف سنگین',
            'تهویه دوطرفه با کاهش چشمگیر تعرق داخلی',
            'بسته‌بندی مقاوم و گارانتی اصلی',
          ],
          consJson: ['برای صعودهای سرعتی تک‌نفره کمی سنگین است'],
          helpfulCount: 9,
          status: 'APPROVED',
          moderatedByUid: 'STAFF-FIN-RMA-04',
          moderationNoteFa: 'تاییدشده برای نمایش عمومی و اسکیمای Review.',
        },
        {
          reviewCode: 'REV-1404-903',
          productId: laser.id,
          authorNameFa: 'مهندس کیوان جعفری',
          authorPhone: '09153118822',
          isVerifiedBuyer: true,
          overallRating: 4,
          buildQualityRating: 5,
          valueForMoneyRating: 4,
          ergonomicsDurabilityRating: 5,
          titleFa: 'وضوح خط سبز در نور روز کارگاه و کالیبراسیون دقیق',
          bodyFa:
            'خطوط افقی و عمودی ۳۶۰ درجه در محیط نیمه‌روشن ساختمان تا ۲۵ متر بدون گیرنده کاملاً دیده می‌شود. سیستم تراز خودکار سریع قفل می‌شود و کیف حمل ضربه‌گیر بسیار محکمی دارد.',
          prosJson: [
            'نور سبز پرقدرت مناسب محیط‌های روشن',
            'پاندول خودتراز دقیق و مقاوم به ضربه',
          ],
          consJson: ['سه‌پایه بلند باید جداگانه تهیه شود'],
          helpfulCount: 6,
          status: 'APPROVED',
          moderatedByUid: 'STAFF-SUPER-01',
          moderationNoteFa: 'تاییدشده.',
        },
        {
          reviewCode: 'REV-1404-904',
          productId: stove.id,
          authorNameFa: 'فرهاد کریمی',
          authorPhone: '09192223344',
          isVerifiedBuyer: false,
          overallRating: 5,
          buildQualityRating: 5,
          valueForMoneyRating: 5,
          ergonomicsDurabilityRating: 4,
          titleFa: 'فوق‌العاده سبک برای بک‌پکینگ چندروزه',
          bodyFa:
            'در مقایسه با سرشعله‌های استیل معمولی، این مدل تیتانیومی هم خیلی سریع‌تر آب را به جوش می‌آورد و هم داخل قابلمه ۱ لیتری جا می‌گیرد. منتظر تایید نظرم توسط پشتیبانی هستم.',
          prosJson: ['وزن بسیار پایین تیتانیوم', 'شعله متمرکز مقاوم در نسیم'],
          consJson: ['کپسول گاز جداگانه فروخته می‌شود'],
          helpfulCount: 1,
          status: 'PENDING',
          moderatedByUid: null,
          moderationNoteFa: null,
        },
      ])
      .onConflictDoNothing();
  }

  const existingQuestions = await db.select().from(productQuestions);
  if (existingQuestions.length === 0) {
    await db
      .insert(productQuestions)
      .values([
        {
          questionCode: 'QA-1404-901',
          productId: drill.id,
          askerNameFa: 'حسین طاهری',
          questionFa:
            'آیا باتری ۲ آمپر و ۵ آمپر این دریل با شارژر سریع داخل جعبه مشترک هستند؟',
          answerFa:
            'بله؛ تمامی باتری‌های سری ۲۰ ولت VoltMaster Pro (۲، ۴ و ۵ آمپر) با پایه مشترک و شارژر سریع هوشمند موجود در پک سازگار هستند و زمان شارژ کامل باتری ۲ آمپر حدود ۳۵ دقیقه است.',
          answeredByNameFa: 'کارشناس فنی ابزارآلات فولاد و قله',
          answeredByUid: 'STAFF-SUPER-01',
          status: 'APPROVED',
          answeredAt: new Date(),
        },
        {
          questionCode: 'QA-1404-902',
          productId: drill.id,
          askerNameFa: 'رضا قاسمی',
          questionFa:
            'آیا امکان فعال‌سازی گارانتی ۲۴ ماهه با شماره سریال روی بدنه وجود دارد؟',
          answerFa:
            'بله؛ پیش از ارسال، شماره سریال یکتای دستگاه با بارکدخوان در انبار ثبت و روی فاکتور A4 چاپ می‌شود تا گارانتی ۲۴ ماهه شرکتی به‌صورت خودکار از تاریخ تحویل فعال گردد.',
          answeredByNameFa: 'واحد پشتیبانی و گارانتی فولاد و قله',
          answeredByUid: 'STAFF-FIN-RMA-04',
          status: 'APPROVED',
          answeredAt: new Date(),
        },
        {
          questionCode: 'QA-1404-903',
          productId: tent.id,
          askerNameFa: 'الهام کاظمی',
          questionFa:
            'آیا پوش دوم این چادر دارای برف‌گیر کامل برای کمپ زمستانی است؟',
          answerFa:
            'بله؛ مدل Alpine X-Pro مجهز به دامن برف‌گیر دورتادور با نوارهای بازتابنده نور و ستون آب ۵۰۰۰ میلی‌متری در پوش بیرونی و ۸۰۰۰ میلی‌متری در کف چادر است.',
          answeredByNameFa: 'مشاور تخصصی تجهیزات کوهنوردی',
          answeredByUid: 'STAFF-SUPER-01',
          status: 'APPROVED',
          answeredAt: new Date(),
        },
        {
          questionCode: 'QA-1404-904',
          productId: laser.id,
          askerNameFa: 'مسعود بهرامی',
          questionFa:
            'آیا ریموت کنترل و گیره آهنربایی دیوارکوب داخل جعبه تراز لیزری هست؟',
          answerFa: null,
          answeredByNameFa: null,
          answeredByUid: null,
          status: 'PENDING',
          answeredAt: null,
        },
      ])
      .onConflictDoNothing();
  }

  const existingPosts = await db.select().from(blogPosts);
  if (existingPosts.length === 0) {
    await db
      .insert(blogPosts)
      .values([
        {
          slug: 'guide-brushless-impact-drill-construction',
          titleFa:
            'راهنمای تخصصی انتخاب دریل چکشی شارژی براش‌لس برای کارگاه‌های ساختمانی',
          categoryFa: 'راهنمای خرید ابزار صنعتی',
          excerptFa:
            'بررسی تفاوت موتور براش‌لس و ذغالی، انتخاب گشتاور مناسب سوراخ‌کاری بتن و نقش ظرفیت باتری لیتیوم‌یون در راندمان روزانه پیمانکاران.',
          contentParagraphsJson: [
            'در پروژه‌های عمرانی و تاسیساتی امروز، جایگزینی ابزارهای سیمی با دریل‌های چکشی شارژی ۲۰ ولت براش‌لس سرعت اجرا را تا ۴۰ درصد افزایش داده است. نبود جاروبک ذغالی در موتور براش‌لس باعث حذف اصطکاک مکانیکی، کاهش محسوس گرما و افزایش عمر مفید باتری در هر چرخه شارژ می‌شود.',
            'هنگام انتخاب دریل چکشی صنعتی باید به سه شاخص کلیدی توجه کنید: گشتاور حداکثری (حداقل ۶۵ نیوتن‌متر برای بستن پیچ‌های سازه‌ای)، سه‌نظام تمام‌فلزی ۱۳ میلی‌متری با قفل اسپیندل، و مدار محافظ الکترونیکی در برابر قفل‌شدن مته (Kickback Control).',
            'اگر کار شما شامل سوراخ‌کاری ممتد در آجر و بتن سبک است، انتخاب پک دو باتری یا باتری ۵ آمپر سری ProCore باعث می‌شود هیچ‌گاه در میانه کارگاه معطل شارژ نمانید. در فروشگاه فولاد و قله تمام ابزارهای تخصصی پیش از ارسال با ثبت شماره سریال گارانتی تست و تحویل می‌شوند.',
          ],
          metaTitleFa:
            'راهنمای خرید دریل چکشی شارژی براش‌لس صنعتی | مجله تخصصی فولاد و قله',
          metaDescriptionFa:
            'چگونه بهترین دریل چکشی شارژی ۲۰ ولت براش‌لس را برای کارگاه ساختمانی انتخاب کنیم؟ مقایسه گشتاور، سه‌نظام فلزی و باتری‌های ۲ و ۵ آمپر.',
          focusKeywordFa: 'خرید دریل چکشی شارژی براش‌لس',
          readingTimeMinutes: 6,
          relatedProductIdsJson: [drill.id, laser.id],
          authorNameFa: 'تحریریه فنی ابزارآلات فولاد و قله',
          authorUid: 'STAFF-SUPER-01',
          status: 'PUBLISHED',
        },
        {
          slug: '4-season-geodesic-tent-buying-guide',
          titleFa:
            'چک‌لیست انتخاب چادر کوهنوردی ۴ فصل ژئودزیک برای صعودهای زمستانی',
          categoryFa: 'تجهیزات کوهنوردی و اکسپدیشن',
          excerptFa:
            'چرا ساختار تیرک‌های متقاطع ژئودزیک، آلیاژ آلومینیوم ۷۰۰۱ و شاخص ضدآبی ستون آب ۵۰۰۰ میلی‌متر در ارتفاعات بالای ۴۰۰۰ متر حیاتی است؟',
          contentParagraphsJson: [
            'در صعودهای زمستانی و کمپینگ در خط‌الراس‌های بادخیز، چادر تنها سرپناه ایمن تیم محسوب می‌شود. ساختار ژئودزیک با تقاطع چندین تیرک آلومینیومی ۷۰۰۱-T6 فشار باد و وزن برف انباشته‌شده را به‌صورت یکنواخت در کل اسکلت پخش می‌کند.',
            'یکی از اشتباهات رایج خریداران توجه صرف به وزن چادر و نادیده‌گرفتن شاخص ضدآبی (Hydrostatic Head) و سیستم تهویه است. وجود دو دریچه تهویه بالایی و دهلیز جادار برای آشپزی ایمن با سرشعله تیتانیومی، از یخ‌زدگی میعان بخار درون چادر جلوگیری می‌کند.',
            'پیش از هر برنامه زمستانی، چادر را یک بار در محیط شهری برپا کرده، چسب آب‌بندی درزها را بررسی کنید و از همراه داشتن میخ‌های برفی و طناب‌های کششی شب‌تاب مطمئن شوید.',
          ],
          metaTitleFa:
            'راهنمای انتخاب چادر کوهنوردی ۴ فصل ژئودزیک | وبلاگ فولاد و قله',
          metaDescriptionFa:
            'آشنایی با استانداردهای چادر ۴ فصل کوهنوردی، مقاومت در بادهای شدید، آلیاژ تیرک ۷۰۰۱ و انتخاب سرشعله تیتانیومی مکمل برای کمپینگ زمستانی.',
          focusKeywordFa: 'چادر کوهنوردی ۴ فصل ژئودزیک',
          readingTimeMinutes: 5,
          relatedProductIdsJson: [tent.id, stove.id],
          authorNameFa: 'گروه تخصصی کمپینگ و کوهنوردی فولاد و قله',
          authorUid: 'STAFF-SUPER-01',
          status: 'PUBLISHED',
        },
        {
          slug: 'green-360-laser-level-calibration-tips',
          titleFa:
            'مقایسه تراز لیزری ۳۶۰ درجه نور سبز و قرمز + اصول نگهداری در کارگاه',
          categoryFa: 'تجهیزات اندازه‌گیری و تراز',
          excerptFa:
            'چرا چشم انسان نور سبز ۵۱۵ نانومتری را تا ۴ برابر روشن‌تر می‌بیند و چگونه قفل پاندول تراز لیزری را هنگام جابه‌جایی ایمن نگه داریم؟',
          contentParagraphsJson: [
            'ترازهای لیزری سه‌بعدی ۳۶۰ درجه تحولی بزرگ در کاشی‌کاری، نصب سقف کاذب کناف و اجرای تاسیسات برقی ایجاد کرده‌اند. دیود لیزر سبز به دلیل طول موج بهینه، در فضاهای نیمه‌روشن تا فاصله ۳۰ متر بدون افت دقت قابل مشاهده است.',
            'مهم‌ترین اصل نگهداری تراز لیزری، قفل‌کردن پاندول پیش از هرگونه جابه‌جایی یا قرار دادن داخل کیف حمل است. ضربه به پاندول آزاد می‌تواند دقت میلی‌متری دستگاه را بر هم بزند و نیازمند کالیبراسیون مجدد شود.',
            'در انتخاب تراز لیزری صنعتی حتماً به استاندارد حفاظت IP54 در برابر گردوغبار گچ و پاشش آب و همچنین وجود باتری لیتیومی قابل تعویض توجه کنید.',
          ],
          metaTitleFa:
            'مقایسه تراز لیزری ۳۶۰ درجه نور سبز و قرمز | مجله فولاد و قله',
          metaDescriptionFa:
            'بررسی دقیق تفاوت تراز لیزری نور سبز و قرمز در محیط کارگاهی، استاندارد IP54 و نکات حیاتی نگهداری و کالیبراسیون پاندول.',
          focusKeywordFa: 'تراز لیزری ۳۶۰ درجه نور سبز',
          readingTimeMinutes: 4,
          relatedProductIdsJson: [laser.id, drill.id],
          authorNameFa: 'مهندس سجاد نوری — کارشناس ابزار دقیق',
          authorUid: 'STAFF-SUPER-01',
          status: 'PUBLISHED',
        },
      ])
      .onConflictDoNothing();
  }
}

function isDatabaseConnectivityError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as {
    code?: string;
    message?: string;
    cause?: { code?: string; message?: string };
  };
  const combined = `${err.code || ''} ${err.message || ''} ${err.cause?.code || ''} ${err.cause?.message || ''}`;
  return (
    combined.includes('ENOENT') ||
    combined.includes('ECONNREFUSED') ||
    combined.includes('ENOTFOUND') ||
    combined.includes('ETIMEDOUT') ||
    combined.includes('57P03') ||
    combined.includes('42P01') ||
    combined.includes('42703') ||
    combined.includes('Cloud SQL') ||
    combined.includes('Connection terminated')
  );
}

function buildFallbackSeoCatalog(): SeoFeedProductInput[] {
  const now = new Date();
  return [
    {
      id: 1,
      skuBase: 'FG-DRL-20V',
      slug: 'cordless-impact-drill-20v-pro',
      titleFa: 'دریل شارژی چکشی براش‌لس ۲۰ ولت صنعتی ولت‌مستر',
      brandFa: 'ولت‌مستر (VoltMaster)',
      categoryNameFa: 'ابزارآلات برقی و شارژی',
      isInquireOnly: false,
      syncTorob: true,
      specsJson: {
        توان: '20 ولت لیتیوم-یون (2 آمپر)',
        گشتاور: '65 نیوتن‌متر',
        سه‌نظام: '13 میلی‌متر تمام‌فلزی اتوماتیک',
      },
      imagePath: resolveProductImagePublicPath('drill'),
      variants: [
        {
          id: 1,
          sku: 'FG-DRL-20V-BLK-2A',
          colorFa: 'مشکی-نارنجی صنعتی',
          sizeOrModelFa: 'پک ۲ باتری ۲ آمپر + کیف BMC',
          warrantyFa: '۲۴ ماه گارانتی رسمی فولاد و قله',
          priceToman: 9850000,
          sellableQty: 14,
        },
      ],
      approvedReviews: [
        {
          authorNameFa: 'مهندس امیرمحمد رادمنش',
          overallRating: 5,
          buildQualityRating: 5,
          valueForMoneyRating: 5,
          ergonomicsDurabilityRating: 5,
          titleFa: 'گشتاور عالی در بتن و دوام بی‌نظیر باتری ۲ آمپر',
          bodyFa:
            'بیش از سه هفته است در پروژه نصب سینی کابل از این دریل استفاده می‌کنیم. موتور براش‌لس اصلاً داغ نمی‌کند.',
          isVerifiedBuyer: true,
          createdAt: now,
        },
      ],
      approvedQuestions: [
        {
          questionFa:
            'آیا باتری این دریل با بقیه ابزارهای ۲۰ ولت ولت‌مستر سازگار است؟',
          answerFa:
            'بله، کلیه ابزارهای سری 20V Pro ولت‌مستر از پایه باتری استاندارد مشترک بهره می‌برند.',
        },
      ],
    },
    {
      id: 2,
      skuBase: 'FG-TNT-4S',
      slug: 'alpine-geodesic-4season-tent',
      titleFa: 'چادر کوهنوردی ۴ فصل ژئودزیک دوپوش آلپاین پرو (۳ نفره)',
      brandFa: 'آلپاین گیر (AlpineGear)',
      categoryNameFa: 'تجهیزات کمپینگ و کوهنوردی',
      isInquireOnly: false,
      syncTorob: true,
      specsJson: {
        ظرفیت: '3 نفره اکسپدیشن',
        ستون_آب: '5000 میلی‌متر پوش بیرونی',
        آلیاژ_تیرک: 'آلومینیوم 7001-T6 هوانوردی',
      },
      imagePath: resolveProductImagePublicPath('tent'),
      variants: [
        {
          id: 2,
          sku: 'FG-TNT-4S-ORG-3P',
          colorFa: 'نارنجی برفی (High-Vis)',
          sizeOrModelFa: '۳ نفره + زیرانداز ضخیم',
          warrantyFa: '۱۸ ماه گارانتی دوخت و تیرک',
          priceToman: 16400000,
          sellableQty: 6,
        },
      ],
      approvedReviews: [],
      approvedQuestions: [],
    },
    {
      id: 3,
      skuBase: 'FG-LSR-360',
      slug: 'laser-level-360-green-3d',
      titleFa: 'تراز لیزری ۳۶۰ درجه سه‌بعدی نور سبز ۱۲ خط صنعتی',
      brandFa: 'لایکامتر (LeicaMeter)',
      categoryNameFa: 'ابزار دقیق و اندازه‌گیری',
      isInquireOnly: false,
      syncTorob: true,
      specsJson: {
        طول_موج: '515 نانومتر نور سبز',
        دقت: '±2 میلی‌متر در 10 متر',
        استاندارد: 'IP54 مقاوم در برابر غبار',
      },
      imagePath: resolveProductImagePublicPath('laser'),
      variants: [
        {
          id: 3,
          sku: 'FG-LSR-360-GRN-12L',
          colorFa: 'سبز فسفری-مشکی',
          sizeOrModelFa: '۱۲ خط + پایه مگنتی و ریموت',
          warrantyFa: '۲۴ ماه گارانتی کالیبراسیون',
          priceToman: 11200000,
          sellableQty: 9,
        },
      ],
      approvedReviews: [],
      approvedQuestions: [],
    },
    {
      id: 4,
      skuBase: 'FG-STV-TI',
      slug: 'titanium-expedition-camping-stove',
      titleFa: 'اجاق کوهنوردی تیتانیومی فوق‌سبک ۳۲۰۰ وات ضدباد',
      brandFa: 'تیتان‌پیک (TitanPeak)',
      categoryNameFa: 'تجهیزات کمپینگ و کوهنوردی',
      isInquireOnly: false,
      syncTorob: true,
      specsJson: {
        قدرت_حرارتی: '3200 وات',
        وزن: '98 گرم (تاشو)',
        سوخت: 'کپسول پیچی بوتان-پروپان',
      },
      imagePath: resolveProductImagePublicPath('stove'),
      variants: [
        {
          id: 4,
          sku: 'FG-STV-TI-SLV-3200',
          colorFa: 'تیتانیوم مات',
          sizeOrModelFa: 'تاشو + کیس ضدضربه',
          warrantyFa: '۱۲ ماه گارانتی تعویض شیر',
          priceToman: 3450000,
          sellableQty: 18,
        },
      ],
      approvedReviews: [],
      approvedQuestions: [],
    },
  ];
}

function buildFallbackBlogPosts() {
  const now = new Date();
  return [
    {
      id: 1,
      slug: 'brushless-cordless-drill-buying-guide',
      titleFa: 'راهنمای کامل خرید دریل شارژی براش‌لس برای کارگاه و نصب صنعتی',
      categoryFa: 'راهنمای خرید ابزارآلات',
      excerptFa:
        'چرا موتورهای براش‌لس تا ۴۰٪ راندمان بالاتر در هر شارژ باتری دارند و چگونه گشتاور واقعی دریل را قبل از خرید بسنجیم؟',
      contentParagraphsJson: [
        'انتخاب یک دریل شارژی صنعتی مناسب مستقیماً بر سرعت اجرا، خستگی اپراتور و هزینه نگهداری کارگاه اثر می‌گذارد. موتورهای بدون ذغال (Brushless) به دلیل حذف اصطکاک مکانیکی، هم حرارت کمتری تولید می‌کنند و هم عمر مفید باتری‌های لیتیومی ۲۰ ولت را افزایش می‌دهند.',
        'برای سوراخکاری در آهن، پروفیل و بتن سبک، وجود سه‌نظام تمام‌فلزی ۱۳ میلی‌متری با قفل خودکار (Auto-Lock) و گیربکس دو سرعته کاملاً حیاتی است.',
      ],
      metaTitleFa: 'راهنمای خرید دریل شارژی براش‌لس صنعتی | مجله فولاد و قله',
      metaDescriptionFa:
        'بررسی تخصصی گشتاور، سه‌نظام فلزی و باتری ۲۰ ولت دریل‌های شارژی براش‌لس به همراه مقایسه مدل‌های پرفروش کارگاهی.',
      focusKeywordFa: 'خرید دریل شارژی براش‌لس صنعتی',
      readingTimeMinutes: 4,
      relatedProductIdsJson: [1, 3],
      authorNameFa: 'مهندس سجاد نوری — کارشناس ابزار دقیق',
      authorUid: 'STAFF-SUPER-01',
      status: 'PUBLISHED',
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 2,
      slug: 'geodesic-4-season-tent-snow-wind-guide',
      titleFa: 'اصول انتخاب چادر کوهنوردی ۴ فصل ژئودزیک در باد و بوران ارتفاعات',
      categoryFa: 'تجهیزات کوهنوردی و بقا',
      excerptFa:
        'تفاوت ساختار ژئودزیک با چادرهای گنبدی معمولی چیست و چرا آلیاژ تیرک ۷۰۰۱-T6 و ستون آب ۵۰۰۰ میلی‌متر در صعود زمستانی حیاتی است؟',
      contentParagraphsJson: [
        'در کمپینگ زمستانی و صعودهای فنی، فشار باد جانبی و وزن برف نشسته روی پوش بیرونی چادر می‌تواند تیرک‌های ضعیف را در عرض چند دقیقه خم کند. طراحی ژئودزیک با تقاطع چندگانه تیرک‌ها، بار باد را به‌صورت یکنواخت در کل سازه توزیع می‌کند.',
        'داشتن دامن برفی (Snow Skirt) در دور تا دور پوش بیرونی و ستون آب حداقل ۵۰۰۰ میلی‌متر در کف چادر، از نفوذ رطوبت و سوز برف جلوگیری می‌کند.',
      ],
      metaTitleFa:
        'راهنمای انتخاب چادر کوهنوردی ۴ فصل ژئودزیک | وبلاگ فولاد و قله',
      metaDescriptionFa:
        'آشنایی با استانداردهای چادر ۴ فصل کوهنوردی، مقاومت در بادهای شدید، آلیاژ تیرک ۷۰۰۱ و انتخاب سرشعله تیتانیومی مکمل برای کمپینگ زمستانی.',
      focusKeywordFa: 'چادر کوهنوردی ۴ فصل ژئودزیک',
      readingTimeMinutes: 5,
      relatedProductIdsJson: [2, 4],
      authorNameFa: 'گروه تخصصی کمپینگ و کوهنوردی فولاد و قله',
      authorUid: 'STAFF-SUPER-01',
      status: 'PUBLISHED',
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    },
    {
      id: 3,
      slug: 'green-360-laser-level-calibration-tips',
      titleFa:
        'مقایسه تراز لیزری ۳۶۰ درجه نور سبز و قرمز + اصول نگهداری در کارگاه',
      categoryFa: 'تجهیزات اندازه‌گیری و تراز',
      excerptFa:
        'چرا چشم انسان نور سبز ۵۱۵ نانومتری را تا ۴ برابر روشن‌تر می‌بیند و چگونه قفل پاندول تراز لیزری را هنگام جابه‌جایی ایمن نگه داریم؟',
      contentParagraphsJson: [
        'ترازهای لیزری سه‌بعدی ۳۶۰ درجه تحولی بزرگ در کاشی‌کاری، نصب سقف کاذب کناف و اجرای تاسیسات برقی ایجاد کرده‌اند. دیود لیزر سبز در فضاهای نیمه‌روشن تا فاصله ۳۰ متر بدون افت دقت قابل مشاهده است.',
        'مهم‌ترین اصل نگهداری تراز لیزری، قفل‌کردن پاندول پیش از هرگونه جابه‌جایی یا قرار دادن داخل کیف حمل است.',
      ],
      metaTitleFa:
        'مقایسه تراز لیزری ۳۶۰ درجه نور سبز و قرمز | مجله فولاد و قله',
      metaDescriptionFa:
        'بررسی دقیق تفاوت تراز لیزری نور سبز و قرمز در محیط کارگاهی، استاندارد IP54 و نکات حیاتی نگهداری و کالیبراسیون پاندول.',
      focusKeywordFa: 'تراز لیزری ۳۶۰ درجه نور سبز',
      readingTimeMinutes: 4,
      relatedProductIdsJson: [3, 1],
      authorNameFa: 'مهندس سجاد نوری — کارشناس ابزار دقیق',
      authorUid: 'STAFF-SUPER-01',
      status: 'PUBLISHED',
      publishedAt: now,
      createdAt: now,
      updatedAt: now,
    },
  ];
}

/**
 * بارگذاری کامل محصولات به همراه تنوع، موجودی قابل فروش، نظرات تاییدشده و پرسش‌ها برای صفحات SSR و فید ترب/ایمالز
 */
export async function getStorefrontCatalogForSeo(): Promise<
  SeoFeedProductInput[]
> {
  try {
    await seedChapterNineFoundation();

    const [prodRows, catRows, varRows, stockRows, revRows, qaRows] =
      await Promise.all([
        db.select().from(products),
        db.select().from(categories),
        db.select().from(productVariants),
        db.select().from(inventoryStocks),
        db.select().from(productReviews).orderBy(desc(productReviews.createdAt)),
        db.select().from(productQuestions).orderBy(desc(productQuestions.createdAt)),
      ]);

    const catMap = new Map(catRows.map((c) => [c.id, c.nameFa]));

    return prodRows.map((p) => {
      const pVariants = varRows
        .filter((v) => v.productId === p.id)
        .map((v) => {
          const sellableQty = stockRows
            .filter((s) => s.variantId === v.id)
            .reduce((sum, s) => sum + Math.max(0, s.onHand - s.reserved), 0);
          return {
            id: v.id,
            sku: v.sku,
            colorFa: v.colorFa,
            sizeOrModelFa: v.sizeOrModelFa,
            warrantyFa: v.warrantyFa,
            priceToman: v.priceToman,
            sellableQty,
          };
        });

      const approvedReviews = revRows
        .filter((r) => r.productId === p.id && r.status === 'APPROVED')
        .map((r) => ({
          authorNameFa: r.authorNameFa,
          overallRating: r.overallRating,
          buildQualityRating: r.buildQualityRating,
          valueForMoneyRating: r.valueForMoneyRating,
          ergonomicsDurabilityRating: r.ergonomicsDurabilityRating,
          titleFa: r.titleFa,
          bodyFa: r.bodyFa,
          isVerifiedBuyer: r.isVerifiedBuyer,
          createdAt: r.createdAt,
        }));

      const approvedQuestions = qaRows
        .filter((q) => q.productId === p.id && q.status === 'APPROVED')
        .map((q) => ({
          questionFa: q.questionFa,
          answerFa: q.answerFa,
        }));

      return {
        id: p.id,
        skuBase: p.skuBase,
        slug: p.slug,
        titleFa: p.titleFa,
        brandFa: p.brandFa,
        categoryNameFa: catMap.get(p.categoryId) || 'تجهیزات تخصصی',
        isInquireOnly: p.isInquireOnly,
        syncTorob: p.syncTorob,
        specsJson: p.specsJson || {},
        imagePath: resolveProductImagePublicPath(p.imageKey),
        variants: pVariants,
        approvedReviews,
        approvedQuestions,
      };
    });
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      return buildFallbackSeoCatalog();
    }
    throw error;
  }
}

export async function getProductSsrDetailBySlug(slug: string) {
  try {
    await seedChapterNineFoundation();
    const [prod] = await db
      .select()
      .from(products)
      .where(eq(products.slug, slug))
      .limit(1);
    if (!prod) return null;

    const [catRows, varRows, stockRows, revRows, qaRows, postRows] =
      await Promise.all([
        db.select().from(categories).where(eq(categories.id, prod.categoryId)),
        db
          .select()
          .from(productVariants)
          .where(eq(productVariants.productId, prod.id)),
        db.select().from(inventoryStocks),
        db
          .select()
          .from(productReviews)
          .where(eq(productReviews.productId, prod.id))
          .orderBy(desc(productReviews.createdAt)),
        db
          .select()
          .from(productQuestions)
          .where(eq(productQuestions.productId, prod.id))
          .orderBy(desc(productQuestions.createdAt)),
        db
          .select()
          .from(blogPosts)
          .where(eq(blogPosts.status, 'PUBLISHED'))
          .orderBy(desc(blogPosts.publishedAt)),
      ]);

    const variantsWithStock = varRows.map((v) => {
      const sellableQty = stockRows
        .filter((s) => s.variantId === v.id)
        .reduce((sum, s) => sum + Math.max(0, s.onHand - s.reserved), 0);
      return {
        ...v,
        sellableQty,
      };
    });

    const relatedPosts = postRows.filter((post) =>
      (post.relatedProductIdsJson ?? []).includes(prod.id)
    );

    return {
      product: prod,
      categoryNameFa: catRows[0]?.nameFa || 'ابزارآلات و تجهیزات تخصصی',
      variants: variantsWithStock,
      approvedReviews: revRows.filter((r) => r.status === 'APPROVED'),
      approvedQuestions: qaRows.filter((q) => q.status === 'APPROVED'),
      relatedPosts,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const fallbackProd = buildFallbackSeoCatalog().find((p) => p.slug === slug);
      if (!fallbackProd) return null;
      const now = new Date();
      return {
        product: {
          id: fallbackProd.id,
          vendorId: 1,
          categoryId: 1,
          skuBase: fallbackProd.skuBase,
          titleFa: fallbackProd.titleFa,
          slug: fallbackProd.slug,
          brandFa: fallbackProd.brandFa,
          currencyCode: 'USD',
          baseCurrencyPrice: 120,
          floorMarginPercent: 15,
          isReturnable: true,
          requiresSerial: true,
          isInquireOnly: fallbackProd.isInquireOnly,
          weightGrams: 1800,
          dimensionsCm: '32x24x11',
          imageKey:
            fallbackProd.slug.includes('tent')
              ? 'tent'
              : fallbackProd.slug.includes('laser')
                ? 'laser'
                : fallbackProd.slug.includes('stove')
                  ? 'stove'
                  : 'drill',
          unboxingVideoUrl: null,
          catalogPdfUrl: null,
          searchKeywordsFa: fallbackProd.titleFa,
          specsJson: fallbackProd.specsJson,
          syncTorob: fallbackProd.syncTorob,
          syncDigikala: true,
          syncBasalam: true,
          createdAt: now,
        },
        categoryNameFa: fallbackProd.categoryNameFa,
        variants: fallbackProd.variants.map((v) => ({
          id: v.id,
          productId: fallbackProd.id,
          vendorId: 1,
          sku: v.sku,
          colorFa: v.colorFa,
          sizeOrModelFa: v.sizeOrModelFa,
          warrantyFa: v.warrantyFa,
          priceToman: v.priceToman,
          b2bPriceToman: Math.round(v.priceToman * 0.9),
          weightedAvgCostToman: Math.round(v.priceToman * 0.72),
          replacementCostToman: Math.round(v.priceToman * 0.75),
          sellableQty: v.sellableQty,
        })),
        approvedReviews: (fallbackProd.approvedReviews ?? []).map((r, idx) => ({
          id: idx + 1,
          reviewCode: `REV-1404-90${idx + 1}`,
          productId: fallbackProd.id,
          authorNameFa: r.authorNameFa,
          authorPhone: '09121112233',
          isVerifiedBuyer: r.isVerifiedBuyer,
          overallRating: r.overallRating,
          buildQualityRating: r.buildQualityRating,
          valueForMoneyRating: r.valueForMoneyRating,
          ergonomicsDurabilityRating: r.ergonomicsDurabilityRating,
          titleFa: r.titleFa,
          bodyFa: r.bodyFa,
          prosJson: ['کیفیت ساخت صنعتی', 'گارانتی رسمی'],
          consJson: [],
          helpfulCount: 12,
          status: 'APPROVED',
          moderatedByUid: 'STAFF-SUPER-01',
          moderationNoteFa: null,
          createdAt: r.createdAt,
          updatedAt: r.createdAt,
        })),
        approvedQuestions: (fallbackProd.approvedQuestions ?? []).map((q, idx) => ({
          id: idx + 1,
          questionCode: `QA-1404-80${idx + 1}`,
          productId: fallbackProd.id,
          askerNameFa: 'خریدار فنی',
          questionFa: q.questionFa,
          answerFa: q.answerFa,
          answeredByNameFa: 'کارشناس رسمی فولاد و قله',
          answeredByUid: 'STAFF-SUPER-01',
          status: 'APPROVED',
          answeredAt: now,
          createdAt: now,
        })),
        relatedPosts: buildFallbackBlogPosts().filter((post) =>
          post.relatedProductIdsJson.includes(fallbackProd.id)
        ),
      };
    }
    throw error;
  }
}

export async function getPublishedBlogPosts() {
  try {
    await seedChapterNineFoundation();
    return await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.status, 'PUBLISHED'))
      .orderBy(desc(blogPosts.publishedAt));
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      return buildFallbackBlogPosts();
    }
    throw error;
  }
}

export async function getBlogPostDetailBySlug(slug: string) {
  try {
    await seedChapterNineFoundation();
    const [post] = await db
      .select()
      .from(blogPosts)
      .where(eq(blogPosts.slug, slug))
      .limit(1);
    if (!post || post.status !== 'PUBLISHED') return null;

    const allSeoProducts = await getStorefrontCatalogForSeo();
    const relatedProducts = allSeoProducts.filter((p) =>
      (post.relatedProductIdsJson ?? []).includes(p.id)
    );

    return {
      post,
      relatedProducts,
    };
  } catch (error) {
    if (isDatabaseConnectivityError(error)) {
      const post = buildFallbackBlogPosts().find((p) => p.slug === slug);
      if (!post) return null;
      const relatedProducts = buildFallbackSeoCatalog().filter((p) =>
        post.relatedProductIdsJson.includes(p.id)
      );
      return { post, relatedProducts };
    }
    throw error;
  }
}

/**
 * ثبت نظر چندمعیاره جدید (تشخیص خودکار خریدار واقعی از جدول orders + ذخیره در صف تایید PENDING)
 */
export async function submitProductReview(params: {
  productId: number;
  authorNameFa: string;
  authorPhone?: string;
  buildQualityRating: number;
  valueForMoneyRating: number;
  ergonomicsDurabilityRating: number;
  titleFa: string;
  bodyFa: string;
  pros: string[];
  cons: string[];
  ipAddress: string;
}) {
  const authorNameFa = params.authorNameFa.trim().slice(0, 80);
  const titleFa = params.titleFa.trim().slice(0, 120);
  const bodyFa = params.bodyFa.trim().slice(0, 1000);
  if (authorNameFa.length < 2) {
    throw new Error('نام نویسنده نظر باید حداقل ۲ کاراکتر باشد.');
  }
  if (titleFa.length < 4 || bodyFa.length < 12) {
    throw new Error('عنوان و متن بررسی محصول باید کامل و حداقل ۱۲ کاراکتر باشد.');
  }

  const [prod] = await db
    .select()
    .from(products)
    .where(eq(products.id, params.productId))
    .limit(1);
  if (!prod) {
    throw new Error('محصول انتخاب‌شده در کاتالوگ یافت نشد.');
  }

  const clampStar = (n: number) => Math.max(1, Math.min(5, Math.round(n || 5)));
  const buildQ = clampStar(params.buildQualityRating);
  const valueQ = clampStar(params.valueForMoneyRating);
  const ergoQ = clampStar(params.ergonomicsDurabilityRating);
  const overall = clampStar((buildQ + valueQ + ergoQ) / 3);

  const normalizedPhone = params.authorPhone
    ? normalizePersianDigits(params.authorPhone).replace(/\s+/g, '').slice(0, 15)
    : null;

  // تشخیص خودکار خریدار واقعی بر اساس شماره موبایل ثبت‌شده در سفارش‌های پرداخت‌شده/تحویلی
  let isVerifiedBuyer = false;
  if (normalizedPhone && normalizedPhone.length >= 10) {
    const matchingOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.recipientPhone, normalizedPhone))
      .limit(5);
    if (
      matchingOrders.some((o) =>
        ['PAID', 'PREPARING', 'DISPATCHED', 'DELIVERED'].includes(o.status)
      )
    ) {
      isVerifiedBuyer = true;
    }
  }

  const cleanPros = params.pros
    .map((x) => x.trim().slice(0, 90))
    .filter(Boolean)
    .slice(0, 5);
  const cleanCons = params.cons
    .map((x) => x.trim().slice(0, 90))
    .filter(Boolean)
    .slice(0, 5);

  const reviewCode = `REV-1404-${crypto.randomInt(1000, 9999)}`;
  const [created] = await db
    .insert(productReviews)
    .values({
      reviewCode,
      productId: prod.id,
      authorNameFa,
      authorPhone: normalizedPhone,
      isVerifiedBuyer,
      overallRating: overall,
      buildQualityRating: buildQ,
      valueForMoneyRating: valueQ,
      ergonomicsDurabilityRating: ergoQ,
      titleFa,
      bodyFa,
      prosJson: cleanPros,
      consJson: cleanCons,
      helpfulCount: 0,
      status: 'PENDING',
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: normalizedPhone || 'STOREFRONT_GUEST',
    actorRole: isVerifiedBuyer ? 'VERIFIED_BUYER' : 'CUSTOMER',
    action: 'REVIEW_SUBMITTED_PENDING',
    entityType: 'PRODUCT_REVIEW',
    entityId: created.reviewCode,
    diffJson: {
      productId: prod.id,
      overallRating: overall,
      isVerifiedBuyer,
    },
    ipAddress: params.ipAddress,
  });

  return {
    review: created,
    messageFa: `نظر شما با کد ${created.reviewCode} ${
      isVerifiedBuyer ? 'با نشان «خریدار واقعی» ' : ''
    }ثبت شد و پس از تایید کارشناس پشتیبانی منتشر می‌شود.`,
  };
}

/**
 * تایید یا رد نظر مشتری با کنترل RBAC (MODERATE_REVIEWS_RMA)
 */
export async function moderateProductReview(params: {
  reviewId: number;
  decision: 'APPROVED' | 'REJECTED';
  moderationNoteFa?: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'MODERATE_REVIEWS_RMA',
  });
  if (!rbac.allowed) {
    throw new Error(`عملیات تایید/رد نظر مسدود شد: ${rbac.reasonFa}`);
  }

  const [updated] = await db
    .update(productReviews)
    .set({
      status: params.decision,
      moderatedByUid: staff.uid,
      moderationNoteFa:
        params.moderationNoteFa?.trim().slice(0, 200) ||
        (params.decision === 'APPROVED'
          ? 'تاییدشده برای انتشار عمومی و JSON-LD.'
          : 'ردشده به دلیل عدم انطباق با قوانین انتشار نظرات.'),
    })
    .where(eq(productReviews.id, params.reviewId))
    .returning();

  if (!updated) {
    throw new Error('نظر انتخاب‌شده در دیتابیس یافت نشد.');
  }

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: rbac.matchedRoles.join('+'),
    action:
      params.decision === 'APPROVED' ? 'REVIEW_APPROVED' : 'REVIEW_REJECTED',
    entityType: 'PRODUCT_REVIEW',
    entityId: updated.reviewCode,
    diffJson: { decision: params.decision },
    ipAddress: params.ipAddress,
  });

  return {
    review: updated,
    messageFa:
      params.decision === 'APPROVED'
        ? `نظر ${updated.reviewCode} تایید و به‌صورت زنده در صفحه SSR محصول و اسکیمای JSON-LD منتشر شد.`
        : `نظر ${updated.reviewCode} رد شد و از نمایش عمومی کنار گذاشته شد.`,
  };
}

/**
 * ثبت رأی «مفید بود» برای نظر تاییدشده
 */
export async function voteReviewHelpful(reviewId: number) {
  const [updated] = await db
    .update(productReviews)
    .set({
      helpfulCount: sql`${productReviews.helpfulCount} + 1`,
    })
    .where(eq(productReviews.id, reviewId))
    .returning();
  if (!updated) {
    throw new Error('نظر انتخاب‌شده یافت نشد.');
  }
  return {
    review: updated,
    messageFa: `رأی «مفید بود» برای نظر ${updated.reviewCode} ثبت شد.`,
  };
}

/**
 * ثبت پرسش جدید مشتری روی محصول
 */
export async function submitProductQuestion(params: {
  productId: number;
  askerNameFa: string;
  questionFa: string;
  ipAddress: string;
}) {
  const askerNameFa = params.askerNameFa.trim().slice(0, 80);
  const questionFa = params.questionFa.trim().slice(0, 500);
  if (askerNameFa.length < 2 || questionFa.length < 8) {
    throw new Error('لطفاً نام و متن پرسش فنی خود را کامل وارد کنید.');
  }

  const [prod] = await db
    .select()
    .from(products)
    .where(eq(products.id, params.productId))
    .limit(1);
  if (!prod) {
    throw new Error('محصول انتخاب‌شده یافت نشد.');
  }

  const questionCode = `QA-1404-${crypto.randomInt(1000, 9999)}`;
  const [created] = await db
    .insert(productQuestions)
    .values({
      questionCode,
      productId: prod.id,
      askerNameFa,
      questionFa,
      status: 'PENDING',
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: 'STOREFRONT_CUSTOMER',
    actorRole: 'CUSTOMER',
    action: 'PRODUCT_QUESTION_SUBMITTED',
    entityType: 'PRODUCT_QUESTION',
    entityId: created.questionCode,
    diffJson: { productId: prod.id },
    ipAddress: params.ipAddress,
  });

  return {
    question: created,
    messageFa: `پرسش شما با کد ${created.questionCode} ثبت شد و پس از پاسخ کارشناس منتشر خواهد شد.`,
  };
}

/**
 * ثبت پاسخ رسمی کارشناس و انتشار پرسش‌وپاسخ با کنترل RBAC (MODERATE_REVIEWS_RMA)
 */
export async function answerProductQuestion(params: {
  questionId: number;
  answerFa: string;
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'MODERATE_REVIEWS_RMA',
  });
  if (!rbac.allowed) {
    throw new Error(`ثبت پاسخ رسمی مسدود شد: ${rbac.reasonFa}`);
  }

  const answerFa = params.answerFa.trim().slice(0, 800);
  if (answerFa.length < 8) {
    throw new Error('متن پاسخ رسمی کارشناس باید حداقل ۸ کاراکتر باشد.');
  }

  const [updated] = await db
    .update(productQuestions)
    .set({
      answerFa,
      answeredByNameFa: staff.fullNameFa || 'کارشناس رسمی فولاد و قله',
      answeredByUid: staff.uid,
      status: 'APPROVED',
      answeredAt: new Date(),
    })
    .where(eq(productQuestions.id, params.questionId))
    .returning();

  if (!updated) {
    throw new Error('پرسش انتخاب‌شده یافت نشد.');
  }

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: rbac.matchedRoles.join('+'),
    action: 'PRODUCT_QUESTION_ANSWERED',
    entityType: 'PRODUCT_QUESTION',
    entityId: updated.questionCode,
    diffJson: { productId: updated.productId },
    ipAddress: params.ipAddress,
  });

  return {
    question: updated,
    messageFa: `پاسخ رسمی برای پرسش ${updated.questionCode} ثبت و در اسکیمای FAQPage صفحه محصول منتشر شد.`,
  };
}

/**
 * انتشار مقاله سئومحور جدید در وبلاگ با کنترل RBAC (MANAGE_SEO_BLOG)
 */
export async function createSeoBlogPost(params: {
  titleFa: string;
  slug?: string;
  categoryFa: string;
  excerptFa: string;
  contentBodyFa: string;
  metaTitleFa: string;
  metaDescriptionFa: string;
  focusKeywordFa: string;
  readingTimeMinutes: number;
  relatedProductIds: number[];
  actorUid: string;
  ipAddress: string;
}) {
  const staff = await resolveStaffActor(params.actorUid);
  const rbac = evaluateRbacAccess({
    userRoles: staff.roles,
    allowedWarehouseIds: staff.allowedWarehouseIds,
    permissionCode: 'MANAGE_SEO_BLOG',
  });
  if (!rbac.allowed) {
    throw new Error(`انتشار مقاله وبلاگ مسدود شد: ${rbac.reasonFa}`);
  }

  const titleFa = params.titleFa.trim().slice(0, 140);
  const excerptFa = params.excerptFa.trim().slice(0, 320);
  const paragraphs = params.contentBodyFa
    .split(/\n+/)
    .map((p) => p.trim())
    .filter((p) => p.length > 0)
    .slice(0, 20);

  if (titleFa.length < 6 || paragraphs.length === 0) {
    throw new Error('عنوان مقاله و حداقل یک پاراگراف محتوای تخصصی الزامی است.');
  }

  const baseSlug = sanitizeSlug(params.slug || titleFa);
  const uniqueSlug = `${baseSlug}-${crypto.randomInt(100, 999)}`;

  const cleanRelatedIds = Array.from(
    new Set(
      params.relatedProductIds
        .map((id) => Number(id))
        .filter((id) => Number.isInteger(id) && id > 0)
    )
  ).slice(0, 6);

  const [created] = await db
    .insert(blogPosts)
    .values({
      slug: uniqueSlug,
      titleFa,
      categoryFa: params.categoryFa.trim().slice(0, 60) || 'راهنمای خرید تخصصی',
      excerptFa: excerptFa || paragraphs[0].slice(0, 160),
      contentParagraphsJson: paragraphs,
      metaTitleFa:
        params.metaTitleFa.trim().slice(0, 90) || `${titleFa} | مجله فولاد و قله`,
      metaDescriptionFa:
        params.metaDescriptionFa.trim().slice(0, 180) ||
        excerptFa.slice(0, 160),
      focusKeywordFa:
        params.focusKeywordFa.trim().slice(0, 80) || titleFa.slice(0, 40),
      readingTimeMinutes: Math.max(
        1,
        Math.min(45, Math.round(params.readingTimeMinutes || 5))
      ),
      relatedProductIdsJson: cleanRelatedIds,
      authorNameFa: staff.fullNameFa || 'کارشناس سئو فولاد و قله',
      authorUid: staff.uid,
      status: 'PUBLISHED',
    })
    .returning();

  await db.insert(auditLogs).values({
    actorUid: staff.uid,
    actorRole: rbac.matchedRoles.join('+'),
    action: 'SEO_BLOG_POST_PUBLISHED',
    entityType: 'BLOG_POST',
    entityId: created.slug,
    diffJson: {
      titleFa: created.titleFa,
      focusKeywordFa: created.focusKeywordFa,
      relatedProductIds: cleanRelatedIds,
    },
    ipAddress: params.ipAddress,
  });

  return {
    post: created,
    messageFa: `مقاله سئومحور «${created.titleFa}» منتشر شد و به‌صورت خودکار در مسیر /blog/${created.slug} و sitemap.xml قرار گرفت.`,
  };
}
