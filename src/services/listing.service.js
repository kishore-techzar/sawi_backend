import fs from 'fs';
import path from 'path';
import sharp from 'sharp';
import crypto from 'crypto';
import pool from '../config/database.js';
import { AppError } from '../utils/AppError.js';
import { findCategoryById } from '../models/category.model.js';
import {
    getCategoryAttributesModel,
    createListingModel,
    getListingByIdModel,
    listListingsModel,
    findUserActiveListingByTitle,
    updateListingModel,
    deleteListingModel,
    updateListingStatusModel,
    findPendingReportByUser,
    createListingReport
} from '../models/listing.model.js';

export class ListingService {
    /**
     * Check if user is eligible to create a listing (auth + profile completed)
     */
    async checkEligibility(userId) {
        const [users] = await pool.query(
            `SELECT 
                u.id, 
                u.name,
                u.email,
                u.status, 
                u.profile_completed_at, 
                up.area_name, 
                up.emirate,
                up.city,
                up.lat, 
                up.lng
             FROM users u
             LEFT JOIN user_profiles up ON up.user_id = u.id
             WHERE u.id = ? LIMIT 1`,
            [userId]
        );

        if (!users.length) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User account not found');
        }

        const user = users[0];
        if (user.status !== 'active') {
            throw new AppError(403, 'ACCOUNT_SUSPENDED', 'Your account is suspended or inactive');
        }

        const isProfileComplete = Boolean(user.profile_completed_at);

        return {
            eligible: isProfileComplete,
            profile_completed: isProfileComplete,
            user_profile: {
                id: user.id,
                name: user.name || (user.email ? user.email.split('@')[0] : null),
                area_name: user.area_name || null,
                emirate: user.emirate || null,
                city: user.city || null,
                lat: user.lat ? Number(user.lat) : null,
                lng: user.lng ? Number(user.lng) : null,
            },
        };
    }

    /**
     * Get Category dynamic attributes for form rendering
     */
    async getCategoryAttributes(categoryId, subcategoryId = null, lang = 'en') {
        const category = await findCategoryById(categoryId);
        if (!category) {
            throw new AppError(404, 'CATEGORY_NOT_FOUND', 'Category does not exist');
        }

        if (subcategoryId) {
            const subcategory = await findCategoryById(subcategoryId);
            if (!subcategory || subcategory.parent_id !== Number(categoryId)) {
                throw new AppError(400, 'INVALID_SUBCATEGORY', 'Subcategory does not belong to the selected category');
            }
        }

        return await getCategoryAttributesModel(categoryId, subcategoryId, lang);
    }

    /**
     * Upload multiple listing images (WebP compression + deduplication)
     */
    async uploadListingImages(userId, files) {
        if (!files || files.length === 0) {
            throw new AppError(400, 'FILES_REQUIRED', 'At least one image is required');
        }

        if (files.length > 16) {
            throw new AppError(400, 'MAX_IMAGES_EXCEEDED', 'You can upload maximum 15 images and 1 video');
        }

        const uploadDir = path.join(process.cwd(), 'uploads', 'listings');
        if (!fs.existsSync(uploadDir)) {
            fs.mkdirSync(uploadDir, { recursive: true });
        }

        const uploadedImages = [];

        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex').slice(0, 16);
            const isVideo =
                file.mimetype?.toLowerCase().startsWith('video/') ||
                /\.(mp4|mov|avi|mkv|webm)$/i.test(file.originalname || '');

            if (isVideo) {
                const ext = path.extname(file.originalname || '').toLowerCase() || '.mp4';
                const fileName = `listing-u${userId}-${Date.now()}-${i}-${fileHash}${ext}`;
                const filePath = path.join(uploadDir, fileName);
                await fs.promises.writeFile(filePath, file.buffer);
                uploadedImages.push(`/uploads/listings/${fileName}`);
            } else {
                const fileName = `listing-u${userId}-${Date.now()}-${i}-${fileHash}.webp`;
                const filePath = path.join(uploadDir, fileName);

                await sharp(file.buffer).resize(1200, 1200, {
                    fit: 'inside',
                    withoutEnlargement: true,
                })
                    .webp({ quality: 80 })
                    .toFile(filePath);
                uploadedImages.push(`/uploads/listings/${fileName}`);
            }
        }

        return {
            images: uploadedImages,
            count: uploadedImages.length,
        };
    }

    /**
     * Create / Publish a New Listing
     */
    async createListing(userId, listingData, lang = 'en') {
        const eligibility = await this.checkEligibility(userId);
        if (!eligibility.eligible) {
            throw new AppError(
                403,
                'PROFILE_INCOMPLETE',
                'Please complete your profile before adding a new listing'
            );
        }

        const {
            category_id,
            subcategory_id,
            title,
            description,
            price,
            currency = 'AED',
            item_condition = 'used_good',
            country = 'United Arab Emirates',
            emirate = null,
            city = null,
            area_name = null,
            address = null,
            lat = null,
            lng = null,
            images = [],
            attributes = {},
        } = listingData;

        const cleanupOrphanedFiles = async () => {
            if (!Array.isArray(images) || images.length === 0) return;
            for (const imgPath of images) {
                if (typeof imgPath === 'string' && imgPath.startsWith('/uploads/listings/')) {
                    const fullPath = path.join(process.cwd(), imgPath.replace(/^\//, ''));
                    fs.promises.unlink(fullPath).catch(() => { });
                }
            }
        };

        try {
            const existingDuplicate = await findUserActiveListingByTitle(userId, title);
            if (existingDuplicate) {
                throw new AppError(
                    409,
                    'DUPLICATE_LISTING_TITLE',
                    'You already have an active listing with this title'
                );
            }
            // Verify parent category is active and has parent_id IS NULL
            const parentCategory = await findCategoryById(category_id);
            if (!parentCategory || parentCategory.parent_id !== null || parentCategory.status !== 'active') {
                throw new AppError(400, 'INVALID_CATEGORY', 'Selected category is invalid or inactive');
            }

            // Verify subcategory is active and child of category_id
            const subcategory = await findCategoryById(subcategory_id);
            if (!subcategory || subcategory.parent_id !== Number(category_id) || subcategory.status !== 'active') {
                throw new AppError(400, 'INVALID_SUBCATEGORY', 'Selected subcategory does not belong to the category or is inactive');
            }

            // Validate mandatory attributes defined for this category
            const requiredAttributes = await getCategoryAttributesModel(category_id, subcategory_id, lang);
            for (const reqAttr of requiredAttributes) {
                if (reqAttr.is_required) {
                    const val = attributes[reqAttr.field_name];
                    if (val === undefined || val === null || val === '') {
                        throw new AppError(
                            422,
                            'ATTRIBUTE_REQUIRED',
                            `${reqAttr.label || reqAttr.field_name} is required for this category`
                        );
                    }
                }
            }
        } catch (err) {
            await cleanupOrphanedFiles();
            throw err;
        }

        // Clean currency based on country (UAE default AED)
        const cleanCurrency = country.toLowerCase().includes('emirates') || country.toLowerCase() === 'uae'
            ? 'AED'
            : (currency || 'AED').toUpperCase();

        // Listing status: active (default marketplace publishing rule)
        const status = 'active';

        const listingId = await createListingModel({
            userId,
            categoryId: category_id,
            subcategoryId: subcategory_id,
            title,
            description,
            price,
            currency: cleanCurrency,
            itemCondition: item_condition,
            country,
            emirate,
            city,
            areaName: area_name,
            address,
            lat,
            lng,
            images,
            attributes,
            status,
        });

        return await getListingByIdModel(listingId, lang);
    }

    /**
     * Get Listing Details
     */
    async getListing(listingId, lang = 'en') {
        const listing = await getListingByIdModel(listingId, lang);
        if (!listing) {
            throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing does not exist');
        }
        return listing;
    }

    /**
     * Browse / Search Listings
     */
    async listListings(queryParams, lang = 'en', currentUserId = null) {
        let excludeUserId = null;
        if (queryParams.exclude_me && currentUserId) {
            excludeUserId = currentUserId;
        }

        return await listListingsModel({
            userId: queryParams.user_id,
            excludeUserId,
            categoryId: queryParams.category_id,
            subcategoryId: queryParams.subcategory_id,
            search: queryParams.search,
            emirate: queryParams.emirate,
            minPrice: queryParams.min_price,
            maxPrice: queryParams.max_price,
            condition: queryParams.condition,
            status: queryParams.status,
            sortBy: queryParams.sort_by,
            page: queryParams.page,
            limit: queryParams.limit,
            lat: queryParams.lat,
            lng: queryParams.lng,
            radiusKm: queryParams.radius_km,
            lang,
        });
    }

    /**
     * Update an existing listing (Enforces ownership check)
     */
    async updateListing(userId, listingId, updateData, lang = 'en') {
        if (!updateData || Object.keys(updateData).length === 0) {
            throw new AppError(400, 'NO_CHANGES', 'At least one field must be provided to update');
        }

        const existingListing = await getListingByIdModel(listingId, lang);
        if (!existingListing) {
            throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing does not exist');
        }

        // Ownership check: only the creator can update the listing
        if (Number(existingListing.user_id) !== Number(userId)) {
            throw new AppError(403, 'FORBIDDEN', 'You are not authorized to update this listing');
        }

        // Location fallback if passed as 'location' string
        const resolvedData = { ...updateData };
        if (updateData.location && !updateData.area_name) {
            resolvedData.area_name = updateData.location;
        }

        await updateListingModel(listingId, resolvedData);
        return await getListingByIdModel(listingId, lang);
    }

    /**
     * Delete an existing listing (Enforces ownership check)
     */
    async deleteListing(userId, listingId) {
        const existingListing = await getListingByIdModel(listingId);
        if (!existingListing) {
            throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing does not exist');
        }

        // Ownership check: only the creator can delete the listing
        if (Number(existingListing.user_id) !== Number(userId)) {
            throw new AppError(403, 'FORBIDDEN', 'You are not authorized to delete this listing');
        }

        await deleteListingModel(listingId);
        return { id: Number(listingId), deleted: true };
    }

    /**
     * Mark listing as sold (or change status: 'sold' | 'active')
     */
    async updateListingStatus(userId, listingId, status = 'sold', lang = 'en') {
        const existingListing = await getListingByIdModel(listingId, lang);
        if (!existingListing) {
            throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing does not exist');
        }

        // Ownership check: only the creator can change status
        if (Number(existingListing.user_id) !== Number(userId)) {
            throw new AppError(403, 'FORBIDDEN', 'You are not authorized to modify this listing');
        }

        await updateListingStatusModel(listingId, status);
        return await getListingByIdModel(listingId, lang);
    }

    /**
     * Report a listing (Buyer / User)
     */
    async reportListing(userId, listingId, { reason, details = null }) {
        const existingListing = await getListingByIdModel(listingId);
        if (!existingListing) {
            throw new AppError(404, 'LISTING_NOT_FOUND', 'Listing does not exist');
        }

        if (Number(existingListing.user_id) === Number(userId)) {
            throw new AppError(400, 'CANNOT_REPORT_OWN_LISTING', 'You cannot report your own listing');
        }

        const existingReport = await findPendingReportByUser(listingId, userId);
        if (existingReport) {
            throw new AppError(409, 'ALREADY_REPORTED', 'You have already reported this listing');
        }

        return await createListingReport(listingId, userId, reason, details, existingListing.user_id);
    }
}

export const listingService = new ListingService();
