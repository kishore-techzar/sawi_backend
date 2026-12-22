import { sendSuccess } from '../utils/response.js';
import { listingService } from '../services/listing.service.js';
import { AppError } from '../utils/AppError.js';
import { REPORT_REASONS } from '../validators/listing.validator.js';
export const createListingController = () => {
    return {
        /**
         * GET /api/v1/listings/eligibility
         * Check if current user is logged in & has profile completed
         */
        checkEligibility: async (req, res, next) => {
            try {
                const data = await listingService.checkEligibility(req.user.id);
                return sendSuccess(res, data, 'Eligibility checked successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/listings/attributes/:categoryId
         * Get dynamic attribute definitions for category/subcategory
         */
        getCategoryAttributes: async (req, res, next) => {
            try {
                const { categoryId } = req.params;
                const { subcategory_id } = req.query;
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';

                const data = await listingService.getCategoryAttributes(categoryId, subcategory_id, lang);
                return sendSuccess(res, data, 'Category attributes retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/listings/upload-images
         * Upload multiple listing images (up to 10)
         */
        uploadImages: async (req, res, next) => {
            try {
                const data = await listingService.uploadListingImages(req.user.id, req.files);
                return sendSuccess(res, data, 'Listing images uploaded successfully', 201);
            } catch (err) {
                next(err);
            }
        },

        /**
         * POST /api/v1/listings
         * Create / publish a new marketplace listing
         */
        createListing: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const data = await listingService.createListing(req.user.id, req.body, lang);
                return sendSuccess(res, data, 'Listing published successfully', 201);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/listings/:id
         * Get listing details by ID this is Public API 
         */
        getListingById: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const data = await listingService.getListing(req.params.id, lang);
                return sendSuccess(res, data, 'Listing details retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/listings
         * Browse & search listings
         */
        listListings: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const queryParams = req.validatedQuery || req.query;
                const currentUserId = req.user?.id || null;
                const data = await listingService.listListings(queryParams, lang, currentUserId);
                return sendSuccess(res, data, 'Listings retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/listings/user/my-listings
         * Dedicated endpoint for Logged-in User Profile Screen
         * Supports: ?status=active or ?status=sold or ?status=all
         */
        getMyListings: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const queryParams = {
                    ...req.query,
                    user_id: req.user.id,
                    status: req.query.status || 'active',
                };
                const data = await listingService.listListings(queryParams, lang);
                return sendSuccess(res, data, 'My listings retrieved successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * PUT /api/v1/listings/:id
         * Update an existing listing (Owner only)
         */
        updateListing: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const data = await listingService.updateListing(req.user.id, req.params.id, req.body, lang);
                return sendSuccess(res, data, 'Listing updated successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * DELETE /api/v1/listings/:id
         * Delete a listing (Owner only)
         */
        deleteListing: async (req, res, next) => {
            try {
                const data = await listingService.deleteListing(req.user.id, req.params.id);
                return sendSuccess(res, data, 'Listing deleted successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * PATCH /api/v1/listings/:id/sold
         * Mark listing as sold (Owner only)
         */
        markAsSold: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const data = await listingService.updateListingStatus(req.user.id, req.params.id, 'sold', lang);
                return sendSuccess(res, data, 'Listing marked as sold successfully', 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * PATCH /api/v1/listings/:id/status
         * Toggle status ('active' | 'sold')
         */
                updateStatus: async (req, res, next) => {
            try {
                const lang = req.headers['accept-language']?.startsWith('ar') ? 'ar' : 'en';
                const status = req.body.status || 'sold';

                if (!['active', 'sold'].includes(status)) {
                    return next(new AppError(400, 'INVALID_STATUS', "Status must be 'active' or 'sold'"));
                }

                const data = await listingService.updateListingStatus(req.user.id, req.params.id, status, lang);
                return sendSuccess(res, data, `Listing status updated to ${status}`, 200);
            } catch (err) {
                next(err);
            }
        },

        /**
         * GET /api/v1/listings/report-reasons
         * Get allowed report reasons for listings
         */
        getReportReasons: async (_req, res) => {
            return sendSuccess(res, { reasons: REPORT_REASONS }, 'Report reasons retrieved successfully', 200);
        },

        /**
         * POST /api/v1/listings/:id/report
         * Report a listing (Authenticated user)
         */
        reportListing: async (req, res, next) => {
            try {
                const data = await listingService.reportListing(req.user.id, req.params.id, req.body);
                return sendSuccess(res, data, 'Listing reported successfully', 201);
            } catch (err) {
                next(err);
            }
        },
    };
};
