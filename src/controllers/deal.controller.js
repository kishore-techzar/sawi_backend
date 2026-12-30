import { sendSuccess } from '../utils/response.js';
import { dealService } from '../services/deal.service.js';

export const createDealController = () => {
    return {

        //  * GET /api/v1/conversations/:id/deal
        getDeal: async (req, res, next) => {
            try {
                const data = await dealService.getDeal(req.user.id, req.params.id);
                return sendSuccess(res, data, 'Deal retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations/:id/deal/mark-sold
         * Body: { final_price? }
         * Seller marks the listing as sold to the buyer in this conversation.
         */
        markSold: async (req, res, next) => {
            try {
                const data = await dealService.markSold(req.user.id, req.params.id, req.body);
                return sendSuccess(res, data, 'Listing marked as sold successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations/:id/deal/decline
         * Body: { reason? }
         * Buyer says "I didn't buy this item".
         */
        declineDeal: async (req, res, next) => {
            try {
                const data = await dealService.declineDeal(req.user.id, req.params.id, req.body);
                return sendSuccess(res, data, 'Deal declined successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations/:id/deal/review
         * Body: { rating, comment? }
         * Buyer rates the seller after a sold deal (verified purchase review).
         */
        submitReview: async (req, res, next) => {
            try {
                const data = await dealService.submitReview(req.user.id, req.params.id, req.body);
                return sendSuccess(res, data, 'Review submitted successfully', 201);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/conversations/:id/deal/dismiss-review
         * Buyer taps "Not now" on the review prompt.
         */
        dismissReview: async (req, res, next) => {
            try {
                const data = await dealService.dismissReview(req.user.id, req.params.id);
                return sendSuccess(res, data, 'Review prompt dismissed successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/reviews/pending?page=&limit=&include_dismissed=
         * Deals waiting for the authenticated buyer's review.
         */
        pendingReviews: async (req, res, next) => {
            try {
                const data = await dealService.listPendingReviews(req.user.id, req.query);
                return sendSuccess(res, data, 'Pending reviews retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },
    };
};
