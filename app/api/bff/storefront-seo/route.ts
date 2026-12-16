import { NextRequest, NextResponse } from 'next/server';
import { getChapterOneFoundationSnapshot } from '../../../../src/db/queries.ts';
import {
  answerProductQuestion,
  createSeoBlogPost,
  moderateProductReview,
  submitProductQuestion,
  submitProductReview,
  voteReviewHelpful,
} from '../../../../src/db/chapter9-queries.ts';
import {
  BffAuthenticationError,
  requireBffStaffActor,
  resolveOptionalBffActorUid,
} from '../../../../lib/security/bff-actor.ts';
import { readJsonRequest } from '../../../../lib/validators/api-request.ts';
import { storefrontSeoRequestSchema } from '../../../../lib/validators/bff-input-schemas.ts';

/**
 * لایه BFF فصل ۹ — ثبت و تایید RBAC نظرات چندمعیاره، پرسش‌وپاسخ رسمی و انتشار مقالات وبلاگ سئومحور
 */
export async function POST(req: NextRequest) {
  try {
    const bffHeader = req.headers.get('x-requested-with');
    if (bffHeader !== 'BFF-Client') {
      return NextResponse.json(
        {
          ok: false,
          error:
            'دسترسی مستقیم مجاز نیست؛ درخواست باید از طریق لایه BFF ارسال شود.',
        },
        { status: 403 }
      );
    }

    const parsedBody = await readJsonRequest(req, storefrontSeoRequestSchema);
    if (!parsedBody.success) return parsedBody.response;
    const body = parsedBody.data;
    const action = body.action;
    const ipAddress =
      req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || '127.0.0.1';
    const publicActions = new Set(['SUBMIT_REVIEW', 'VOTE_REVIEW_HELPFUL', 'SUBMIT_QUESTION']);
    const permissionCode = action === 'CREATE_BLOG_POST' ? 'MANAGE_SEO_BLOG' : 'MODERATE_REVIEWS_RMA';
    const actorUid = publicActions.has(action)
      ? (await resolveOptionalBffActorUid(req)).actorUid
      : (await requireBffStaffActor(req, permissionCode)).actorUid;

    if (body.action === 'SUBMIT_REVIEW') {
      const pros = Array.isArray(body.pros)
        ? body.pros.map((x: unknown) => String(x))
        : String(body.prosText || '')
            .split(/[،,\n]+/)
            .map((x) => x.trim())
            .filter(Boolean);
      const cons = Array.isArray(body.cons)
        ? body.cons.map((x: unknown) => String(x))
        : String(body.consText || '')
            .split(/[،,\n]+/)
            .map((x) => x.trim())
            .filter(Boolean);

      const result = await submitProductReview({
        productId: Number(body.productId),
        authorNameFa: String(body.authorNameFa || ''),
        authorPhone: body.authorPhone ? String(body.authorPhone) : undefined,
        buildQualityRating: Number(body.buildQualityRating || 5),
        valueForMoneyRating: Number(body.valueForMoneyRating || 5),
        ergonomicsDurabilityRating: Number(body.ergonomicsDurabilityRating || 5),
        titleFa: String(body.titleFa || ''),
        bodyFa: String(body.bodyFa || ''),
        pros,
        cons,
        ipAddress,
      });

      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
      });
    }

    if (body.action === 'MODERATE_REVIEW') {
      const decision =
        body.decision === 'REJECTED' ? 'REJECTED' : 'APPROVED';
      const result = await moderateProductReview({
        reviewId: Number(body.reviewId),
        decision,
        moderationNoteFa: body.moderationNoteFa
          ? String(body.moderationNoteFa)
          : undefined,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (body.action === 'VOTE_REVIEW_HELPFUL') {
      const result = await voteReviewHelpful(Number(body.reviewId));
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
      });
    }

    if (body.action === 'SUBMIT_QUESTION') {
      const result = await submitProductQuestion({
        productId: Number(body.productId),
        askerNameFa: String(body.askerNameFa || ''),
        questionFa: String(body.questionFa || ''),
        ipAddress,
      });

      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
      });
    }

    if (body.action === 'ANSWER_QUESTION') {
      const result = await answerProductQuestion({
        questionId: Number(body.questionId),
        answerFa: String(body.answerFa || ''),
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    if (body.action === 'CREATE_BLOG_POST') {
      const relatedProductIds = Array.isArray(body.relatedProductIds)
        ? body.relatedProductIds.map((id: unknown) => Number(id))
        : [];
      const result = await createSeoBlogPost({
        titleFa: String(body.titleFa || ''),
        slug: body.slug ? String(body.slug) : undefined,
        categoryFa: String(body.categoryFa || 'راهنمای خرید تخصصی'),
        excerptFa: String(body.excerptFa || ''),
        contentBodyFa: String(body.contentBodyFa || ''),
        metaTitleFa: String(body.metaTitleFa || ''),
        metaDescriptionFa: String(body.metaDescriptionFa || ''),
        focusKeywordFa: String(body.focusKeywordFa || ''),
        readingTimeMinutes: Number(body.readingTimeMinutes || 5),
        relatedProductIds,
        actorUid,
        ipAddress,
      });

      const snapshot = await getChapterOneFoundationSnapshot();
      return NextResponse.json({
        ok: true,
        action,
        result,
        message: result.messageFa,
        snapshot,
      });
    }

    return NextResponse.json(
      { ok: false, error: 'عملیات درخواستی فصل ۹ نامعتبر است.' },
      { status: 400 }
    );
  } catch (error) {
    if (error instanceof BffAuthenticationError) {
      return NextResponse.json(
        { ok: false, error: error.message },
        { status: error.statusCode }
      );
    }
    const message =
      error instanceof Error
        ? error.message
        : 'خطای داخلی در لایه BFF ویترین و سئوی فصل ۹.';
    return NextResponse.json(
      { ok: false, error: message },
      { status: message.includes('403') ? 403 : 400 }
    );
  }
}
