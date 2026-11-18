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