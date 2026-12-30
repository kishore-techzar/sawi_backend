import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import sharp from 'sharp';
import pool from '../config/database.js';
import { AppError } from '../utils/AppError.js';

export class ProfileService {
    /**
     * 1. Upload Avatar (Sharp WebP conversion + user-scoped storage)
     */
    async uploadAvatar(userId, fileBuffer) {
        if (!fileBuffer) {
            throw new AppError(400, 'FILE_REQUIRED', 'Avatar image file is required');
        }

        const uploadsDir = path.join(process.cwd(), 'uploads', 'avatars');
        if (!fs.existsSync(uploadsDir)) {
            fs.mkdirSync(uploadsDir, { recursive: true });
        }

        const randomSuffix = crypto.randomBytes(6).toString('hex');
        const fileName = `avatar-user-${userId}-${Date.now()}-${randomSuffix}.webp`;
        const filePath = path.join(uploadsDir, fileName);

        // Resize and optimize to WebP
        await sharp(fileBuffer)
            .resize(500, 500, {
                fit: 'cover',
                position: 'center',
            })
            .webp({ quality: 80 })
            .toFile(filePath);

        const avatarUrl = `/uploads/avatars/${fileName}`;

        return {
            avatar_key: fileName,
            avatar_url: avatarUrl,
        };
    }

    /**
     * 2. Get User Profile
     */
    async getProfile(userId) {
        const query = `
            SELECT 
                u.id,
                u.name,
                u.email,
                u.phone,
                u.status,
                u.profile_completed_at,
                up.date_of_birth,
                up.avatar_url,
                up.emirate,
                up.city,
                up.area_name,
                up.lat,
                up.lng,
                up.address_line1,
                up.address_line2,
                up.created_at,
                up.updated_at
            FROM users u
            LEFT JOIN user_profiles up ON up.user_id = u.id
            WHERE u.id = ?
            LIMIT 1
        `;

        const [rows] = await pool.query(query, [userId]);
        if (!rows.length) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        return rows[0];
    }

    /**
     * 3. Create Profile (Initial Step 3 completion)
     * Enforces: Profile can only be completed ONCE.
     */
    async createProfile(userId, profileData) {
        const connection = await pool.getConnection();
        await connection.beginTransaction();

        try {
            // Check if profile is already completed
            const [users] = await connection.query(
                `SELECT phone, profile_completed_at FROM users WHERE id = ? FOR UPDATE`,
                [userId]
            );

            if (!users.length) {
                throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
            }

            if (users[0].profile_completed_at) {
                throw new AppError(
                    409,
                    'PROFILE_ALREADY_COMPLETED',
                    'Profile has already been completed. Use PATCH to update.'
                );
            }

            const {
                phone,
                date_of_birth,
                avatar_url,
                avatar_key,
                area_name,
                lat,
                lng,
                emirate = null,
                city = null,
                address_line1 = null,
                address_line2 = null,
            } = profileData;

            // Resolve final avatar URL
            let finalAvatarUrl = avatar_url || null;
            if (!finalAvatarUrl && avatar_key) {
                finalAvatarUrl = `/uploads/avatars/${avatar_key}`;
            }

            // Insert into user_profiles
            const insertProfileSql = `
                INSERT INTO user_profiles (
                    user_id,
                    date_of_birth,
                    avatar_url,
                    emirate,
                    city,
                    area_name,
                    lat,
                    lng,
                    address_line1,
                    address_line2
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON DUPLICATE KEY UPDATE
                    date_of_birth = VALUES(date_of_birth),
                    avatar_url = VALUES(avatar_url),
                    emirate = VALUES(emirate),
                    city = VALUES(city),
                    area_name = VALUES(area_name),
                    lat = VALUES(lat),
                    lng = VALUES(lng),
                    address_line1 = VALUES(address_line1),
                    address_line2 = VALUES(address_line2)
            `;

            await connection.query(insertProfileSql, [
                userId,
                date_of_birth,
                finalAvatarUrl,
                emirate,
                city,
                area_name,
                lat,
                lng,
                address_line1,
                address_line2,
            ]);

            // If user has no phone yet (e.g. Google/Apple sign-up), require & save it
            if (!users[0].phone) {
                if (!phone) {
                    throw new AppError(400, 'PHONE_REQUIRED', 'Phone number is required');
                }
                const [existingPhone] = await connection.query(
                    `SELECT id FROM users WHERE phone = ? AND id != ? LIMIT 1`,
                    [phone, userId]
                );
                if (existingPhone.length) {
                    throw new AppError(409, 'PHONE_ALREADY_EXISTS', 'Phone number is already registered');
                }
                await connection.query(
                    `UPDATE users SET phone = ?, profile_completed_at = CURRENT_TIMESTAMP(3) WHERE id = ?`,
                    [phone, userId]
                );
            } else {
                // Mark user profile as completed
                await connection.query(
                    `UPDATE users SET profile_completed_at = CURRENT_TIMESTAMP(3) WHERE id = ?`,
                    [userId]
                );
            }

            await connection.commit();

            return this.getProfile(userId);
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    /**
     * 4. Update Profile (Edit Profile)
     * Strictly disallows date_of_birth modification!
     */
    async updateProfile(userId, updateData) {
        // Verify user profile exists
        const currentProfile = await this.getProfile(userId);

        const {
            name,
            avatar_url,
            avatar_key,
            area_name,
            lat,
            lng,
            emirate,
            city,
            address_line1,
            address_line2,
        } = updateData;

        let finalAvatarUrl = avatar_url;
        if (avatar_key) {
            finalAvatarUrl = `/uploads/avatars/${avatar_key}`;
        }

        const fields = [];
        const values = [];

        const connection = await pool.getConnection();
        await connection.beginTransaction();

        try {
            if (name !== undefined && name !== currentProfile.name) {
                const [recentChanges] = await connection.query(
                    `SELECT changed_at FROM user_name_changes
                     WHERE user_id = ? AND changed_at >= NOW() - INTERVAL 30 DAY
                     ORDER BY changed_at ASC`,
                    [userId]
                );

                if (recentChanges.length >= 3) {
                    const nextDate = new Date(recentChanges[0].changed_at);
                    nextDate.setDate(nextDate.getDate() + 30);
                    const formattedDate = nextDate.toLocaleDateString('en-GB', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                    });
                    throw new AppError(
                        429,
                        'NAME_CHANGE_LIMIT_REACHED',
                        `You can change your name again on ${formattedDate}`
                    );
                }

                await connection.query(`UPDATE users SET name = ? WHERE id = ?`, [name, userId]);
                await connection.query(
                    `INSERT INTO user_name_changes (user_id, old_name, new_name) VALUES (?, ?, ?)`,
                    [userId, currentProfile.name || '', name]
                );
            }
        if (finalAvatarUrl !== undefined) {
            fields.push('avatar_url = ?');
            values.push(finalAvatarUrl);
        }
        if (area_name !== undefined) {
            fields.push('area_name = ?');
            values.push(area_name);
        }
        if (lat !== undefined) {
            fields.push('lat = ?');
            values.push(lat);
        }
        if (lng !== undefined) {
            fields.push('lng = ?');
            values.push(lng);
        }
        if (emirate !== undefined) {
            fields.push('emirate = ?');
            values.push(emirate);
        }
        if (city !== undefined) {
            fields.push('city = ?');
            values.push(city);
        }
        if (address_line1 !== undefined) {
            fields.push('address_line1 = ?');
            values.push(address_line1);
        }
        if (address_line2 !== undefined) {
            fields.push('address_line2 = ?');
            values.push(address_line2);
        }

            if (fields.length > 0) {
                values.push(userId);
                const updateSql = `UPDATE user_profiles SET ${fields.join(', ')} WHERE user_id = ?`;
                await connection.query(updateSql, values);
            }

            await connection.commit();
            return this.getProfile(userId);
        } catch (error) {
            await connection.rollback();
            throw error;
        } finally {
            connection.release();
        }
    }

    /**
     * 5. Public profile for mobile "View Profile" action in chat.
     * Exposes only public info, rating stats and latest reviews.
     */
    async getPublicProfile(currentUserId, targetUserId) {
        const [rows] = await pool.query(
            `SELECT
                u.id,
                u.name,
                COALESCE(up.avatar_url, u.avatar_url) AS avatar_url,
                up.emirate,
                up.city,
                up.area_name,
                u.created_at AS member_since,
                u.last_active_at,
                (u.last_active_at IS NOT NULL AND u.last_active_at >= DATE_SUB(NOW(), INTERVAL 5 MINUTE)) AS is_active_now,
                COALESCE((SELECT ROUND(AVG(r.rating), 1) FROM user_reviews r WHERE r.seller_id = u.id), 0) AS avg_rating,
                (SELECT COUNT(*) FROM user_reviews r WHERE r.seller_id = u.id) AS reviews_count,
                (SELECT COUNT(*) FROM listings l WHERE l.user_id = u.id AND l.status = 'active') AS active_listings_count,
                (SELECT COUNT(*) FROM listings l WHERE l.user_id = u.id AND l.status = 'sold') AS sold_listings_count,
                EXISTS(SELECT 1 FROM user_blocks b WHERE b.blocker_id = ? AND b.blocked_id = u.id) AS is_blocked_by_me,
                EXISTS(SELECT 1 FROM user_blocks b WHERE b.blocker_id = u.id AND b.blocked_id = ?) AS is_blocked_by_them
             FROM users u
             LEFT JOIN user_profiles up ON up.user_id = u.id
             WHERE u.id = ?
             LIMIT 1`,
            [currentUserId, currentUserId, targetUserId]
        );

        if (!rows.length) {
            throw new AppError(404, 'USER_NOT_FOUND', 'User not found');
        }

        const user = rows[0];
        const isBlockedByMe = Boolean(user.is_blocked_by_me);
        const isBlockedByThem = Boolean(user.is_blocked_by_them);

        const [reviews] = await pool.query(
            `SELECT
                r.id,
                r.rating,
                r.review_text,
                r.created_at,
                r.listing_id,
                l.title AS listing_title,
                rv.name AS reviewer_name,
                COALESCE(rp.avatar_url, rv.avatar_url) AS reviewer_avatar_url
             FROM user_reviews r
             LEFT JOIN listings l ON l.id = r.listing_id
             INNER JOIN users rv ON rv.id = r.reviewer_id
             LEFT JOIN user_profiles rp ON rp.user_id = r.reviewer_id
             WHERE r.seller_id = ?
             ORDER BY r.created_at DESC, r.id DESC
             LIMIT 5`,
            [targetUserId]
        );

        return {
            id: Number(user.id),
            name: user.name,
            avatar_url: user.avatar_url || null,
            emirate: user.emirate || null,
            city: user.city || null,
            area_name: user.area_name || null,
            is_active_now: Boolean(user.is_active_now),
            last_active_at: user.last_active_at,
            member_since: user.member_since,
            rating: {
                average: Number(user.avg_rating || 0),
                count: Number(user.reviews_count || 0),
            },
            stats: {
                active_listings: Number(user.active_listings_count || 0),
                sold_listings: Number(user.sold_listings_count || 0),
            },
            is_blocked_by_me: isBlockedByMe,
            is_blocked_by_them: isBlockedByThem,
            is_blocked: isBlockedByMe || isBlockedByThem,
            reviews: reviews.map((review) => ({
                id: Number(review.id),
                rating: Number(review.rating),
                comment: review.review_text,
                created_at: review.created_at,
                listing: review.listing_id
                    ? { id: Number(review.listing_id), title: review.listing_title }
                    : null,
                reviewer: {
                    name: review.reviewer_name,
                    avatar_url: review.reviewer_avatar_url || null,
                },
            })),
        };
    }
}

export const profileService = new ProfileService();