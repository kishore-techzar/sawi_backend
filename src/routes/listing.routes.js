import { Router } from 'express';
import { createListingController } from '../controllers/listing.controller.js';
import { authenticateUser } from '../middleware/auth.middleware.js';
import { uploadListingImages } from '../middleware/upload.middleware.js';
import { createListingSchema, updateListingSchema, listingQuerySchema, reportListingSchema } from '../validators/listing.validator.js';
import { validate } from '../middleware/validate.js';

// const validate = (schema) => (req, _res, next) => {
//     const result = schema.safeParse(req.body);
//     if (!result.success) {
//         return next(
//             Object.assign(new Error('Validation failed'), {
//                 statusCode: 422,
//                 details: result.error.flatten(),
//             })
//         );
//     }
//     req.body = result.data;
//     next();
// };

const validateQuery = (schema) => (req, _res, next) => {
    const result = schema.safeParse(req.query);
    if (!result.success) {
        return next(
            Object.assign(new Error('Validation failed'), {
                statusCode: 422,
                details: result.error.flatten(),
            })
        );
    }
    req.validatedQuery = result.data;
    next();
};

export default function listingRoutes({ pool, config }) {
    const router = Router();
    const c = createListingController();
    const auth = authenticateUser({ pool, config });

    // All listing routes require an authenticated user
    router.use(auth);

    // Listing browsing & details
    router.get('/', validateQuery(listingQuerySchema), c.listListings);
    router.get('/report-reasons', c.getReportReasons);
    router.get('/attributes/:categoryId', c.getCategoryAttributes);
    router.get('/:id', c.getListingById);

    // User-specific listing actions
    // 1. My Listings for Profile Screen (Active / Sold toggle)
    router.get('/user/my-listings', c.getMyListings);

    // 2. Accept both GET  for eligibility check convenience
    router.get('/user/eligibility', c.checkEligibility);
    router.post('/upload-images', uploadListingImages, c.uploadImages);
    router.post('/', validate(createListingSchema), c.createListing);

    // 3. Update, Delete, and Mark as Sold (Owner only)
    router.put('/:id', validate(updateListingSchema), c.updateListing);
    router.patch('/:id/sold', c.markAsSold);
    router.patch('/:id/status', c.updateStatus);
    router.post('/:id/report', validate(reportListingSchema), c.reportListing);
    router.delete('/:id', c.deleteListing);

    return router;
}
