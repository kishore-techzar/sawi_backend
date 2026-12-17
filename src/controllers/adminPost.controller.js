import { sendSuccess } from '../utils/response.js';
import { AppError } from '../utils/AppError.js';
import {
    listAdminPostsModel,
    getAdminPostDetailsModel,
    removeAdminPostModel,
    dismissPostReportsModel,
} from '../models/adminPost.model.js';

export const getAdminPosts = async (req, res, next) => {
    try {
        const { search, tab, status, user_id, sort_by } = req.query;
        const { page, limit } = req.pagination;
        const data = await listAdminPostsModel({
            search,
            tab,
            status,
            userId: user_id,
            sortBy: sort_by,
            page,
            limit,
        });
        return sendSuccess(res, data, 'Posts retrieved successfully', 200);
    } catch (err) {
        next(err);
    }
};

export const getAdminPostById = async (req, res, next) => {
    try {
        const post = await getAdminPostDetailsModel(req.params.id);
        if (!post) {
            throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');
        }
        return sendSuccess(res, post, 'Post details retrieved successfully', 200);
    } catch (err) {
        next(err);
    }
};

export const removeAdminPost = async (req, res, next) => {
    try {
        const post = await getAdminPostDetailsModel(req.params.id);
        if (!post) {
            throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');
        }
        await removeAdminPostModel(req.params.id);
        return sendSuccess(res, { id: Number(req.params.id), removed: true }, 'Post removed successfully', 200);
    } catch (err) {
        next(err);
    }
};

export const dismissPostReports = async (req, res, next) => {
    try {
        const post = await getAdminPostDetailsModel(req.params.id);
        if (!post) {
            throw new AppError(404, 'POST_NOT_FOUND', 'Post not found');
        }
        const dismissedCount = await dismissPostReportsModel(req.params.id, req.admin.id);
        return sendSuccess(res, { id: Number(req.params.id), dismissedCount }, 'Reports dismissed successfully', 200);
    } catch (err) {
        next(err);
    }
};
