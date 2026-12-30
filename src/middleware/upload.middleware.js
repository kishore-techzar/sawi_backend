import multer from 'multer';
import { AppError } from '../utils/AppError.js';

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
    const allowedTypes = /jpeg|jpg|png|webp|avif|mp4/;
    const extname = allowedTypes.test(file.originalname.toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);

    if (extname && mimetype) {
        return cb(null, true);
    }
    cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only image files (JPEG, JPG, PNG, WEBP, AVIF) are allowed!'));
};

export const uploadCategoryImg = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter,
}).single('image');

/**
 * Avatar upload middleware (Accepts 'avatar', 'profile_image', or 'image')
 */
export const uploadAvatar = (req, res, next) => {
    const upload = multer({
        storage,
        limits: { fileSize: 5 * 1024 * 1024 },
        fileFilter: (req, file, cb) => {
            const allowedTypes = /jpeg|jpg|png|webp|avif/;
            const extname = allowedTypes.test(file.originalname.toLowerCase());
            const mimetype = allowedTypes.test(file.mimetype);

            if (extname && mimetype) {
                return cb(null, true);
            }
            cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only image files (JPEG, JPG, PNG, WEBP, AVIF) are allowed for avatar!'));
        },
    }).fields([
        { name: 'avatar', maxCount: 1 },
        { name: 'profile_image', maxCount: 1 },
        { name: 'image', maxCount: 1 },
    ]);

    upload(req, res, (err) => {
        if (err) return next(err);
        if (req.files) {
            req.file = req.files['avatar']?.[0] || req.files['profile_image']?.[0] || req.files['image']?.[0] || null;
        }
        next();
    });
};

// multiple image upload

// import multer from 'multer';
// import path from 'path';
// import { AppError } from '../utils/AppError.js';

// const storage = multer.memoryStorage();

// const fileFilter = (req, file, cb) => {
//     const allowedImages = /jpeg|jpg|png|webp|avif/;
//     const allowedVideos = /mp4|mov|avi|mkv|webm/;

//     const ext = path.extname(file.originalname).toLowerCase();
//     const mimetype = file.mimetype;

//     if (file.fieldname === 'image' || file.fieldname === 'images') {
//         if (allowedImages.test(ext) && allowedImages.test(mimetype)) {
//             return cb(null, true);
//         }
//         return cb(new AppError(400, 'INVALID_IMAGE_TYPE', 'Only image files are allowed!'));
//     }

//     if (file.fieldname === 'video') {
//         if (allowedVideos.test(ext) || mimetype.startsWith('video/')) {
//             return cb(null, true);
//         }
//         return cb(new AppError(400, 'INVALID_VIDEO_TYPE', 'Only video files are allowed!'));
//     }

//     cb(new AppError(400, 'UNEXPECTED_FIELD', `Unexpected file field name '${file.fieldname}'`));
// };

// const multerUpload = multer({
//     storage,
//     limits: { fileSize: 50 * 1024 * 1024 },
//     fileFilter,
// });

// /**
//  * 1. Middleware for Categories (Accepts multiple files under key 'images')
//  */
// export const uploadCategoryImg = multerUpload.array('images', 15);

// /**
//  * 2. Middleware for Listing Posts (Up to 15 photos + 1 video)
//  */
// export const uploadPostMedia = multerUpload.fields([
//     { name: 'images', maxCount: 15 },
//     { name: 'video', maxCount: 1 }
// ]);

/**
 * Chat image upload middleware (accepts field 'image' or 'file')
 */
export const uploadMessageImage = (req, res, next) => {
    const upload = multer({
        storage,
        limits: { fileSize: 10 * 1024 * 1024 },
        fileFilter: (req, file, cb) => {
            const allowedTypes = /jpeg|jpg|png|webp|avif|heic|heif/;
            const extname = allowedTypes.test(file.originalname.toLowerCase());
            const mimetype = allowedTypes.test(file.mimetype) || file.mimetype.startsWith('image/');

            if (extname && mimetype) {
                return cb(null, true);
            }
            cb(
                new AppError(
                    400,
                    'INVALID_FILE_TYPE',
                    'Only image files (JPEG, JPG, PNG, WEBP, AVIF) are allowed for chat images!'
                )
            );
        },
    }).fields([
        { name: 'image', maxCount: 1 },
        { name: 'file', maxCount: 1 },
    ]);

    upload(req, res, (err) => {
        if (err) return next(err);
        if (req.files) {
            req.file = req.files['image']?.[0] || req.files['file']?.[0] || null;
        }
        next();
    });
};

/**
 * Listing media upload middleware (Accepts up to 15 images + 1 video with key 'images')
 */
export const uploadListingImages = multer({
    storage,
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowedImages = /jpeg|jpg|png|webp|avif|heic|heif/;
        const allowedVideos = /mp4|mov|avi|mkv|webm/;
        const name = file.originalname.toLowerCase();
        const mimetype = file.mimetype.toLowerCase();

        const isImage = allowedImages.test(name) && (allowedImages.test(mimetype) || mimetype.startsWith('image/'));
        const isVideo = allowedVideos.test(name) || mimetype.startsWith('video/');

        if (isImage || isVideo) {
            return cb(null, true);
        }
        cb(new AppError(400, 'INVALID_FILE_TYPE', 'Only image (JPEG, JPG, PNG, WEBP, AVIF) and video (MP4, MOV, AVI, MKV, WEBM) files are allowed!'));
    },
}).array('images', 16);
