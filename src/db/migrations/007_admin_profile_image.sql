-- Migration 007: Add profile_image column to admins table
-- Supports avatar images for Admin profiles in Admin Panel and RBAC accounts

ALTER TABLE admins
ADD COLUMN profile_image VARCHAR(500) NULL AFTER phone;
