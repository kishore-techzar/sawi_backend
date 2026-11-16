
ALTER TABLE categories
ADD COLUMN created_by INT NULL AFTER display_order,
ADD COLUMN updated_by INT NULL AFTER created_by,
ADD INDEX idx_categories_created_by (created_by),
ADD INDEX idx_categories_updated_by (updated_by);

ALTER TABLE categories
ADD CONSTRAINT fk_categories_created_by
FOREIGN KEY (created_by)
REFERENCES admins(id)
ON DELETE SET NULL;

ALTER TABLE categories
ADD CONSTRAINT fk_categories_updated_by
FOREIGN KEY (updated_by)
REFERENCES admins(id)
ON DELETE SET NULL;
