import pool from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { emitToUsers } from '../realtime/emitter.js';
import {
    touchUserActivityModel,
    getConversationRawByIdModel,
    getConversationDetailRowModel,
    insertMessageModel,
} from '../models/message.model.js';
import {
    lockConversationModel,
    lockListingModel,
    setListingStatusModel,
    lockDealByConversationModel,
    findOtherActiveDealForListingModel,
    createDealModel,
    resetDealMarkedSoldModel,
    setDealCompletedModel,
    setDealDeclinedModel,
    setDealReviewDismissedModel,
    getReviewByDealIdModel,
    insertReviewModel,
    getReviewDetailByIdModel,
    listPendingReviewsModel,
} from '../models/deal.model.js';

const formatMessage = (row, currentUserId) => {
    if (!row) return null;
    let metadata = row.metadata;
    if (typeof metadata === 'string') {
        try {
            metadata = JSON.parse(metadata);
        } catch {
            metadata = null;
        }
    }
    return {
        id: Number(row.id),
        conversation_id: Number(row.conversation_id),
        sender_id:
            row.sender_id === null || row.sender_id === undefined ? null : Number(row.sender_id),
        type: row.type,
        text: row.body,
        image_url: row.image_url,
        metadata: metadata ?? null,
        is_mine:
            row.sender_id !== null &&
            row.sender_id !== undefined &&
            Number(row.sender_id) === Number(currentUserId),
        created_at: row.created_at,
    };
};

const formatReviewDetail = (row) => ({
    id: Number(row.id),
    deal_id: row.deal_id === null || row.deal_id === undefined ? null : Number(row.deal_id),
    conversation_id:
        row.conversation_id === null || row.conversation_id === undefined
            ? null
            : Number(row.conversation_id),
    listing_id: Number(row.listing_id),
    reviewer_id: Number(row.reviewer_id),
    seller_id: Number(row.seller_id),
    rating: Number(row.rating),
    comment: row.review_text,
    created_at: row.created_at,
    listing: {
        id: Number(row.listing_id),
        title: row.listing_title,
        price: Number(row.deal_final_price ?? row.listing_price),
        currency: row.deal_currency || row.listing_currency,
        primary_image: row.listing_primary_image || null,
    },
    reviewer: {
        id: Number(row.reviewer_id),
        name: row.reviewer_name,
        avatar_url: row.reviewer_avatar_url,
    },
});

class DealService {
    async touchActivity(userId) {
        await touchUserActivityModel(userId);
    }

    async assertConversationParticipant(userId, conversationId) {
        const conversation = await getConversationRawByIdModel(conversationId);
        if (!conversation) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        const isBuyer = Number(conversation.buyer_id) === Number(userId);
        const isSeller = Number(conversation.seller_id) === Number(userId);
        if (!isBuyer && !isSeller) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        const deletedAt = isBuyer ? conversation.buyer_deleted_at : conversation.seller_deleted_at;
        if (deletedAt) {
            throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
        }

        return { conversation, isBuyer, isSeller };
    }

    formatDealRow(row, userId) {
        const isBuyer = Number(row.buyer_id) === Number(userId);
        const isSeller = Number(row.seller_id) === Number(userId);
        const status = row.deal_status;
        const hasReview = Boolean(row.review_id);
        const canReview = Boolean(isBuyer && status === 'marked_sold' && !hasReview);

        return {
            id: Number(row.deal_id),
            conversation_id: Number(row.id),
            listing_id: Number(row.listing_id),
            buyer_id: Number(row.buyer_id),
            seller_id: Number(row.seller_id),
            status,
            final_price:
                row.deal_final_price === null || row.deal_final_price === undefined
                    ? null
                    : Number(row.deal_final_price),
            currency: row.deal_currency,
            marked_sold_at: row.deal_marked_sold_at,
            buyer_confirmed_at: row.deal_buyer_confirmed_at,
            declined_at: row.deal_declined_at,
            decline_reason: row.deal_decline_reason,
            review_dismissed: Boolean(row.deal_review_dismissed_at),
            review_dismissed_at: row.deal_review_dismissed_at,
            has_review: hasReview,
            review: hasReview
                ? {
                      id: Number(row.review_id),
                      rating: Number(row.review_rating),
                      comment: row.review_text,
                      created_at: row.review_created_at,
                  }
                : null,
            can_mark_sold: Boolean(isSeller && status === 'declined'),
            can_review: canReview,
            can_decline: canReview,
            can_dismiss_review: Boolean(canReview && !row.deal_review_dismissed_at),
        };
    }

    async getDeal(userId, conversationId) {
        await this.touchActivity(userId);
        await this.assertConversationParticipant(userId, conversationId);

        const row = await getConversationDetailRowModel(conversationId);
        if (!row || !row.deal_id) {
            return { deal: null };
        }
        return { deal: this.formatDealRow(row, userId) };
    }

    async markSold(userId, conversationId, payload = {}) {
        await this.touchActivity(userId);

        const connection = await pool.getConnection();
        let systemMessage = null;
        let alreadyMarked = false;
        let conversation;

        try {
            await connection.beginTransaction();

            conversation = await lockConversationModel(connection, conversationId);
            if (!conversation) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }
            if (Number(conversation.seller_id) !== Number(userId)) {
                throw new AppError(403, 'FORBIDDEN', 'Only the seller can mark this item as sold');
            }
            if (conversation.seller_deleted_at) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }

            const listing = await lockListingModel(connection, conversation.listing_id);
            if (!listing) {
                throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing does not exist');
            }
            if (Number(listing.user_id) !== Number(userId)) {
                throw new AppError(403, 'FORBIDDEN', 'Only the listing owner can mark this item as sold');
            }

            const existingDeal = await lockDealByConversationModel(connection, conversationId);

            if (existingDeal && existingDeal.status === 'completed') {
                throw new AppError(
                    409,
                    'DEAL_ALREADY_COMPLETED',
                    'This deal is already completed'
                );
            }

            if (existingDeal && existingDeal.status === 'marked_sold') {
                alreadyMarked = true;
                await connection.commit();
            } else {
                const otherDeal = await findOtherActiveDealForListingModel(
                    conversation.listing_id,
                    conversationId,
                    connection
                );
                if (otherDeal) {
                    throw new AppError(
                        409,
                        'LISTING_ALREADY_SOLD',
                        'This item has already been marked as sold to another buyer'
                    );
                }

                const finalPrice =
                    payload.final_price !== undefined && payload.final_price !== null
                        ? Number(payload.final_price)
                        : Number(listing.price);
                const currency = listing.currency || 'AED';

                if (existingDeal) {
                    await resetDealMarkedSoldModel(connection, existingDeal.id, {
                        finalPrice,
                        currency,
                    });
                } else {
                    await createDealModel(connection, {
                        conversationId: Number(conversationId),
                        listingId: conversation.listing_id,
                        buyerId: conversation.buyer_id,
                        sellerId: conversation.seller_id,
                        finalPrice,
                        currency,
                    });
                }

                await setListingStatusModel(connection, conversation.listing_id, 'sold');

                const messageRow = await insertMessageModel(connection, {
                    conversationId: Number(conversationId),
                    senderId: null,
                    type: 'system',
                    body: 'The listing has been marked as sold.',
                    metadata: {
                        event: 'listing_marked_sold',
                        listing_id: Number(conversation.listing_id),
                        buyer_id: Number(conversation.buyer_id),
                        seller_id: Number(conversation.seller_id),
                    },
                    actorId: Number(userId),
                });
                systemMessage = formatMessage(messageRow, userId);

                await connection.commit();
            }
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }

        const { deal } = await this.getDeal(userId, conversationId);
        const listingRow = await getConversationDetailRowModel(conversationId);

        const participantIds = [Number(conversation.buyer_id), Number(conversation.seller_id)];
        if (systemMessage) {
            emitToUsers(participantIds, 'message:new', {
                conversation_id: Number(conversationId),
                message: systemMessage,
            });
        }
        emitToUsers(participantIds, 'deal:updated', {
            conversation_id: Number(conversationId),
            event: 'marked_sold',
            deal,
            listing: { id: Number(conversation.listing_id), status: listingRow?.listing_status || 'sold' },
        });

        return {
            deal,
            listing: {
                id: Number(conversation.listing_id),
                status: listingRow?.listing_status || 'sold',
            },
            message: systemMessage,
            already_marked: alreadyMarked,
        };
    }

    async declineDeal(userId, conversationId, payload = {}) {
        await this.touchActivity(userId);

        const connection = await pool.getConnection();
        let systemMessage = null;
        let alreadyDeclined = false;
        let conversation;

        try {
            await connection.beginTransaction();

            conversation = await lockConversationModel(connection, conversationId);
            if (!conversation) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }
            if (Number(conversation.buyer_id) !== Number(userId)) {
                throw new AppError(403, 'FORBIDDEN', 'Only the buyer can decline this deal');
            }
            if (conversation.buyer_deleted_at) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }

            const listing = await lockListingModel(connection, conversation.listing_id);
            const deal = await lockDealByConversationModel(connection, conversationId);
            if (!deal) {
                throw new AppError(404, 'DEAL_NOT_FOUND', 'No deal was found for this conversation');
            }
            if (deal.status === 'completed') {
                throw new AppError(
                    409,
                    'DEAL_ALREADY_COMPLETED',
                    'This deal is already completed and cannot be declined'
                );
            }

            if (deal.status === 'declined') {
                alreadyDeclined = true;
                await connection.commit();
            } else {
                await setDealDeclinedModel(connection, deal.id, payload.reason || null);

                if (listing && listing.status === 'sold') {
                    const otherDeal = await findOtherActiveDealForListingModel(
                        conversation.listing_id,
                        conversationId,
                        connection
                    );
                    if (!otherDeal) {
                        await setListingStatusModel(connection, conversation.listing_id, 'active');
                    }
                }

                const messageRow = await insertMessageModel(connection, {
                    conversationId: Number(conversationId),
                    senderId: null,
                    type: 'system',
                    body: "The buyer confirmed they didn't buy this item.",
                    metadata: {
                        event: 'sale_declined',
                        listing_id: Number(conversation.listing_id),
                        buyer_id: Number(conversation.buyer_id),
                        seller_id: Number(conversation.seller_id),
                    },
                    actorId: Number(userId),
                });
                systemMessage = formatMessage(messageRow, userId);

                await connection.commit();
            }
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }

        const { deal } = await this.getDeal(userId, conversationId);
        const listingRow = await getConversationDetailRowModel(conversationId);

        const participantIds = [Number(conversation.buyer_id), Number(conversation.seller_id)];
        if (systemMessage) {
            emitToUsers(participantIds, 'message:new', {
                conversation_id: Number(conversationId),
                message: systemMessage,
            });
        }
        emitToUsers(participantIds, 'deal:updated', {
            conversation_id: Number(conversationId),
            event: 'declined',
            deal,
            listing: { id: Number(conversation.listing_id), status: listingRow?.listing_status || 'active' },
        });

        return {
            deal,
            listing: {
                id: Number(conversation.listing_id),
                status: listingRow?.listing_status || 'active',
            },
            message: systemMessage,
            already_declined: alreadyDeclined,
        };
    }

    async submitReview(userId, conversationId, payload) {
        await this.touchActivity(userId);

        const connection = await pool.getConnection();
        let reviewId;

        try {
            await connection.beginTransaction();

            const conversation = await lockConversationModel(connection, conversationId);
            if (!conversation) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }
            if (Number(conversation.buyer_id) !== Number(userId)) {
                throw new AppError(403, 'FORBIDDEN', 'Only the buyer can review this deal');
            }
            if (conversation.buyer_deleted_at) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }

            const deal = await lockDealByConversationModel(connection, conversationId);
            if (!deal) {
                throw new AppError(404, 'DEAL_NOT_FOUND', 'No deal was found for this conversation');
            }

            const existingReview = await getReviewByDealIdModel(deal.id, connection);
            if (existingReview || deal.status === 'completed') {
                throw new AppError(
                    409,
                    'REVIEW_ALREADY_SUBMITTED',
                    'You have already reviewed this deal'
                );
            }
            if (deal.status === 'declined') {
                throw new AppError(
                    409,
                    'DEAL_DECLINED',
                    "This deal was declined and can't be reviewed"
                );
            }
            if (deal.status !== 'marked_sold') {
                throw new AppError(409, 'DEAL_NOT_REVIEWABLE', 'This deal is not eligible for review');
            }

            reviewId = await insertReviewModel(connection, {
                dealId: deal.id,
                conversationId: Number(conversationId),
                reviewerId: Number(userId),
                sellerId: conversation.seller_id,
                listingId: conversation.listing_id,
                rating: payload.rating,
                comment: payload.comment ?? null,
            });

            await setDealCompletedModel(connection, deal.id);

            await connection.commit();
        } catch (err) {
            await connection.rollback();
            if (err?.code === 'ER_DUP_ENTRY') {
                throw new AppError(
                    409,
                    'REVIEW_ALREADY_SUBMITTED',
                    'You have already reviewed this deal'
                );
            }
            throw err;
        } finally {
            connection.release();
        }

        const reviewRow = await getReviewDetailByIdModel(reviewId);
        const { deal } = await this.getDeal(userId, conversationId);
        const review = formatReviewDetail(reviewRow);

        emitToUsers([deal.buyer_id, deal.seller_id], 'deal:updated', {
            conversation_id: Number(conversationId),
            event: 'reviewed',
            deal,
            review,
        });

        return { review, deal };
    }

    async dismissReview(userId, conversationId) {
        await this.touchActivity(userId);

        const connection = await pool.getConnection();
        try {
            await connection.beginTransaction();

            const conversation = await lockConversationModel(connection, conversationId);
            if (!conversation) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }
            if (Number(conversation.buyer_id) !== Number(userId)) {
                throw new AppError(403, 'FORBIDDEN', 'Only the buyer can dismiss this review prompt');
            }
            if (conversation.buyer_deleted_at) {
                throw new AppError(404, 'CONVERSATION_NOT_FOUND', 'Conversation not found');
            }

            const deal = await lockDealByConversationModel(connection, conversationId);
            if (!deal) {
                throw new AppError(404, 'DEAL_NOT_FOUND', 'No deal was found for this conversation');
            }
            if (deal.status === 'completed') {
                throw new AppError(
                    409,
                    'REVIEW_ALREADY_SUBMITTED',
                    'You have already reviewed this deal'
                );
            }
            if (deal.status !== 'marked_sold') {
                throw new AppError(
                    409,
                    'REVIEW_NOT_AVAILABLE',
                    'There is no review prompt for this deal'
                );
            }

            await setDealReviewDismissedModel(connection, deal.id);
            await connection.commit();
        } catch (err) {
            await connection.rollback();
            throw err;
        } finally {
            connection.release();
        }

        const { deal } = await this.getDeal(userId, conversationId);
        emitToUsers([userId], 'deal:updated', {
            conversation_id: Number(conversationId),
            event: 'review_dismissed',
            deal,
        });
        return { deal };
    }

    async listPendingReviews(userId, query = {}) {
        await this.touchActivity(userId);

        const { rows, pagination } = await listPendingReviewsModel({
            buyerId: userId,
            includeDismissed: Boolean(query.include_dismissed),
            page: query.page || 1,
            limit: query.limit || 20,
        });

        const pendingReviews = rows.map((row) => ({
            deal_id: Number(row.deal_id),
            conversation_id: Number(row.conversation_id),
            status: row.status,
            final_price:
                row.final_price === null || row.final_price === undefined
                    ? Number(row.listing_price)
                    : Number(row.final_price),
            currency: row.currency || row.listing_currency,
            marked_sold_at: row.marked_sold_at,
            review_dismissed: Boolean(row.review_dismissed_at),
            review_dismissed_at: row.review_dismissed_at,
            listing: {
                id: Number(row.listing_id),
                title: row.listing_title,
                price: Number(row.listing_price),
                currency: row.listing_currency,
                status: row.listing_status,
                primary_image: row.listing_primary_image || null,
            },
            seller: {
                id: Number(row.seller_id),
                name: row.seller_name,
                avatar_url: row.seller_avatar_url,
            },
        }));

        return { pending_reviews: pendingReviews, pagination };
    }
}

export const dealService = new DealService();
