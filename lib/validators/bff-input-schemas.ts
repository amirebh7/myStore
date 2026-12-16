import { z } from 'zod';
import {
  nonNegativeAmountInput,
  nonNegativeIntegerInput,
  positiveIntegerInput,
} from './api-request.ts';

const shortText = (max: number) => z.string().trim().max(max);
const requiredText = (min: number, max: number) => z.string().trim().min(min).max(max);
const optionalText = (max: number) => shortText(max).optional();
const sessionKey = z.string().trim().min(1).max(120).regex(/^[A-Za-z0-9._:-]+$/);
const phone = requiredText(7, 24);

export const cartRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.enum(['ADD_OR_UPDATE_ITEM', 'RESERVE_ITEM']),
    sessionKey: sessionKey.optional(),
    variantId: positiveIntegerInput,
    warehouseId: positiveIntegerInput.optional(),
    quantityDelta: z.preprocess((v) => (v === undefined ? 1 : v), z.union([
      z.number().int().min(-20).max(20).refine((v) => v !== 0),
      z.string().regex(/^-?\d+$/).transform(Number).pipe(z.number().int().min(-20).max(20).refine((v) => v !== 0)),
    ])),
  }),
  z.object({
    action: z.literal('ADD_ITEM'),
    sessionKey: sessionKey.optional(),
    variantId: positiveIntegerInput,
    quantity: z.preprocess((v) => (v === undefined ? 1 : v), positiveIntegerInput.pipe(z.number().max(20))),
  }),
  z.object({
    action: z.literal('MERGE_WITH_OTP'),
    sessionKey: sessionKey.optional(),
    phone: phone.optional(),
    phoneRaw: phone.optional(),
    otpCode: requiredText(4, 8).optional(),
    otpCodeRaw: requiredText(4, 8).optional(),
  }).refine((data) => Boolean(data.phone || data.phoneRaw), { path: ['phone'], message: 'شماره موبایل الزامی است.' })
    .refine((data) => Boolean(data.otpCode || data.otpCodeRaw), { path: ['otpCode'], message: 'کد تایید الزامی است.' }),
  z.object({
    action: z.literal('APPLY_DISCOUNT'),
    sessionKey: sessionKey.optional(),
    discountCode: shortText(80).optional(),
    candidateCodeRaw: shortText(80).optional(),
    forceReplace: z.boolean().optional().default(false),
  }).refine((data) => Boolean(data.discountCode || data.candidateCodeRaw), { path: ['discountCode'], message: 'کد تخفیف الزامی است.' }),
  z.object({ action: z.enum(['TRIGGER_BULLMQ_EXPIRY', 'REVALIDATE_ABANDONED_CART']), sessionKey: sessionKey.optional() }),
]);

export const otpRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('REQUEST_OTP'),
    phone,
    smsProvider: z.enum(['KAVENEGAR', 'MELIPAYAMAK', 'SMSIR']).optional().default('KAVENEGAR'),
    simulateFloodAttack: z.boolean().optional().default(false),
  }),
  z.object({ action: z.literal('VERIFY_OTP'), phone, otpCode: requiredText(4, 8) }),
  z.object({ action: z.literal('SILENT_REFRESH') }),
  z.object({ action: z.literal('LOGOUT_BFF') }),
]);

export const catalogRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('SUBMIT_PRICE_INQUIRY'),
    productId: positiveIntegerInput,
    customerNameFa: requiredText(2, 120),
    phone,
    companyNameFa: optionalText(160),
    requestedQty: z.preprocess((v) => (v === undefined || v === '' ? 1 : v), positiveIntegerInput.pipe(z.number().max(100000))),
    projectNoteFa: optionalText(2000),
  }),
  z.object({
    action: z.literal('ADD_MATRIX_VARIANT'),
    productId: positiveIntegerInput,
    sku: requiredText(1, 80),
    colorFa: requiredText(1, 80),
    sizeOrModelFa: requiredText(1, 120),
    warrantyFa: shortText(160).optional().default(''),
    priceToman: nonNegativeAmountInput,
    b2bPriceToman: z.preprocess((v) => (v === undefined || v === '' ? 0 : v), nonNegativeAmountInput),
    warehouseId: positiveIntegerInput.optional().default(1),
    initialOnHand: z.preprocess((v) => (v === undefined || v === '' ? 10 : v), nonNegativeIntegerInput.pipe(z.number().max(100000))),
  }),
]);

export const storefrontSeoRequestSchema = z.discriminatedUnion('action', [
  z.object({
    action: z.literal('SUBMIT_REVIEW'),
    productId: positiveIntegerInput,
    authorNameFa: requiredText(2, 100),
    authorPhone: optionalText(24),
    buildQualityRating: z.preprocess((v) => (v === undefined ? 5 : v), positiveIntegerInput.pipe(z.number().min(1).max(5))),
    valueForMoneyRating: z.preprocess((v) => (v === undefined ? 5 : v), positiveIntegerInput.pipe(z.number().min(1).max(5))),
    ergonomicsDurabilityRating: z.preprocess((v) => (v === undefined ? 5 : v), positiveIntegerInput.pipe(z.number().min(1).max(5))),
    titleFa: requiredText(2, 160),
    bodyFa: requiredText(5, 5000),
    pros: z.array(shortText(160)).max(20).optional(),
    cons: z.array(shortText(160)).max(20).optional(),
    prosText: shortText(1000).optional(),
    consText: shortText(1000).optional(),
  }),
  z.object({ action: z.literal('MODERATE_REVIEW'), reviewId: positiveIntegerInput, decision: z.enum(['APPROVED', 'REJECTED']), moderationNoteFa: optionalText(1000) }),
  z.object({ action: z.literal('VOTE_REVIEW_HELPFUL'), reviewId: positiveIntegerInput }),
  z.object({ action: z.literal('SUBMIT_QUESTION'), productId: positiveIntegerInput, askerNameFa: requiredText(2, 100), questionFa: requiredText(5, 3000) }),
  z.object({ action: z.literal('ANSWER_QUESTION'), questionId: positiveIntegerInput, answerFa: requiredText(2, 5000) }),
  z.object({
    action: z.literal('CREATE_BLOG_POST'),
    titleFa: requiredText(3, 180),
    slug: z.string().trim().max(180).regex(/^[\p{L}\p{N}-]+$/u).optional(),
    categoryFa: shortText(100).optional(),
    excerptFa: requiredText(10, 1000),
    contentBodyFa: requiredText(30, 50000),
    metaTitleFa: shortText(180).optional(),
    metaDescriptionFa: shortText(320).optional(),
    focusKeywordFa: shortText(120).optional(),
    readingTimeMinutes: z.preprocess((v) => (v === undefined || v === '' ? 5 : v), positiveIntegerInput.pipe(z.number().max(300))),
    relatedProductIds: z.array(positiveIntegerInput).max(50).optional().default([]),
  }),
]);

export const shippingPaymentRequestSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('CALCULATE_SHIPPING'), sessionKey: sessionKey.optional(), destinationCityFa: shortText(100).optional(), customLengthCm: z.preprocess((v) => (v === undefined || v === '' ? undefined : v), nonNegativeAmountInput.optional()), customWidthCm: z.preprocess((v) => (v === undefined || v === '' ? undefined : v), nonNegativeAmountInput.optional()), customHeightCm: z.preprocess((v) => (v === undefined || v === '' ? undefined : v), nonNegativeAmountInput.optional()) }),
  z.object({ action: z.literal('UPDATE_SHIPPING_CONFIG'), marginPercent: z.preprocess((v) => (v === undefined ? 15 : v), nonNegativeAmountInput.pipe(z.number().max(100))), freeShippingThresholdToman: z.preprocess((v) => (v === undefined ? 18000000 : v), nonNegativeAmountInput), mashhadCourierBaseToman: z.preprocess((v) => (v === undefined ? 75000 : v), nonNegativeAmountInput) }),
  z.object({ action: z.literal('INITIATE_SHAPARAK_PAYMENT'), sessionKey: sessionKey.optional(), gatewayCode: z.enum(['SAMAN_SEP', 'ZARINPAL', 'BEHPARDAKHT_MELLAT']).optional(), destinationCityFa: shortText(100).optional(), shippingCarrier: z.enum(['POST', 'TIPAX', 'MASHHAD_COURIER']).optional(), customerPhoneRaw: phone.optional() }),
  z.object({ action: z.literal('SIMULATE_SHAPARAK_CALLBACK'), transactionNumber: requiredText(1, 120), outcome: z.enum(['VERIFY_FAILED', 'VERIFY_SUCCESS']) }),
  z.object({ action: z.literal('TRIGGER_SHIPMENT_STAGE_SMS'), orderNumber: requiredText(1, 120), recipientPhoneRaw: phone, shippingCarrier: z.enum(['POST', 'TIPAX', 'MASHHAD_COURIER']).optional(), stage: z.enum(['STAGE_1_PREPARING', 'STAGE_2_DISPATCHED', 'STAGE_3_DELIVERED_REVIEW', 'EMERGENCY_DELIVERY_ALERT']).optional(), customTrackingCode: optionalText(120) }),
]);
