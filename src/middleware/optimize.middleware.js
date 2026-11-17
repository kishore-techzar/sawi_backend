// // For single file

// import sharp from 'sharp';
// import path from 'path';
// import fs from 'fs';
// import { AppError } from '../utils/AppError.js';

// // Ensure upload directories exist
// const getUploadDir = (subfolder) => {
//     const uploadDir = path.join(process.cwd(), 'uploads', subfolder);
//     if (!fs.existsSync(uploadDir)) {
//         fs.mkdirSync(uploadDir, { recursive: true });
//     }
//     return uploadDir;
// };

// /**
//  * Middleware to optimize and resize uploaded category images
//  */
// export const optimizeCategoryThumbnail = async (req, res, next) => {
//     try {
//         if (!req.file) {
//             return next(); // If no file, let the controller handle validation
//         }

//         const subfolder = 'categories';
//         const uploadDir = getUploadDir(subfolder);

//         const filename = `cat-${Date.now()}-${Math.round(Math.random() * 1e9)}.webp`;
//         const filepath = path.join(uploadDir, filename);

//         // Process image with Sharp:
//         // 1. Resize to max width/height 800px (maintaining aspect ratio)
//         // 2. Convert format to WebP with 80% quality (great compression & clarity)
//         await sharp(req.file.buffer)
//             .resize(800, 800, {
//                 fit: 'inside',
//                 withoutEnlargement: true,
//             })
//             .webp({ quality: 80 })
//             .toFile(filepath);

//         // Attach the generated public path to req.file so your controller can use it
//         req.file.filename = filename;
//         req.file.path = filepath;
//         req.file.imageUrl = `/uploads/${subfolder}/${filename}`;

//         next();
//     } catch (error) {
//         next(new AppError(500, 'IMAGE_OPTIMization_FAILED', `Failed to process image: ${error.message}`));
//     }
// };

// multiple images
// import sharp from 'sharp';
// import path from 'path';
// import fs from 'fs';
// import { AppError } from '../utils/AppError.js';

// const getUploadDir = (subfolder) => {
//     const uploadDir = path.join(process.cwd(), 'uploads', subfolder);
//     if (!fs.existsSync(uploadDir)) {
//         fs.mkdirSync(uploadDir, { recursive: true });
//     }
//     return uploadDir;
// };

// export const optimizeCategoryThumbnail = async (req, res, next) => {
//     try {
//         let filesToProcess = [];
//         if (req.file) {
//             filesToProcess.push(req.file);
//         } else if (Array.isArray(req.files)) {
//             filesToProcess = req.files;
//         } else if (req.files && typeof req.files === 'object') {
//             filesToProcess = Object.values(req.files).flat();
//         }

//         if (filesToProcess.length === 0) {
//             return next();
//         }

//         const subfolder = 'categories';
//         const uploadDir = getUploadDir(subfolder);

//         for (const file of filesToProcess) {
//             const filename = `cat-${Date.now()}-${Math.round(Math.random() * 1e9)}.webp`;
//             const filepath = path.join(uploadDir, filename);

//             await sharp(file.buffer).resize(800, 800, {
//                 fit: 'inside',
//                 withoutEnlargement: true,
//             })
//                 .webp({ quality: 80 })
//                 .toFile(filepath);

//             file.filename = filename;
//             file.path = filepath;
//             file.imageUrl = `/uploads/${subfolder}/${filename}`;
//         }

//         next();
//     } catch (error) {
//         next(new AppError(500, 'IMAGE_OPTIMIZATION_FAILED', `Failed to process image: ${error.message}`));
//     }
// };

// common for both single and multiple image upload
import crypto from 'crypto';
import sharp from 'sharp';
import path from 'path';
import fs from 'fs';
import { AppError } from '../utils/AppError.js';

const getUploadDir = (subfolder) => {
    const uploadDir = path.join(process.cwd(), 'uploads', subfolder);
    if (!fs.existsSync(uploadDir)) {
        fs.mkdirSync(uploadDir, { recursive: true });
    }
    return uploadDir;
};

/**
 * Factory middleware to optimize single or multiple images dynamically
 * with auto-deduplication (prevents storing duplicate identical images).
 */
export const optimizeImage = (subfolder = 'categories') => {
    return async (req, res, next) => {
        try {
            let filesToProcess = [];

            // 1. Handle both single file (req.file) and multiple files (req.files) automatically
            if (req.file) {
                filesToProcess.push(req.file);
            } else if (Array.isArray(req.files)) {
                filesToProcess = req.files;
            } else if (req.files && typeof req.files === 'object') {
                filesToProcess = Object.values(req.files).flat();
            }

            if (filesToProcess.length === 0) {
                return next(); // No files, move to controller
            }

            const uploadDir = getUploadDir(subfolder);

            for (const file of filesToProcess) {
                // 2. Generate SHA-256 hash based on image binary content to prevent duplicates
                const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex').slice(0, 20);
                const prefix = subfolder.slice(0, -1); // e.g., 'categories' -> 'categorie'
                const filename = `${prefix}-${fileHash}.webp`;
                const filepath = path.join(uploadDir, filename);

                // 3. Check if exact image already exists on disk
                if (!fs.existsSync(filepath)) {
                    // Compress and save only if it's a new unique image
                    await sharp(file.buffer)
                        .resize(800, 800, {
                            fit: 'inside',
                            withoutEnlargement: true,
                        })
                        .webp({ quality: 80 })
                        .toFile(filepath);
                }

                // 4. Attach processed metadata for the controller
                file.filename = filename;
                file.path = filepath;
                file.imageUrl = `/uploads/${subfolder}/${filename}`;
            }

            next();
        } catch (error) {
            next(newAppError(500, 'IMAGE_OPTIMIZATION_FAILED', `Failed to process image: ${error.message}`));
        }
    };
};