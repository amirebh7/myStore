-- Persist category tree and presentation metadata for the admin category editor.
ALTER TABLE categories ADD COLUMN IF NOT EXISTS parent_slug text;
ALTER TABLE categories ADD COLUMN IF NOT EXISTS icon_key text NOT NULL DEFAULT 'grid';
ALTER TABLE categories ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;

-- Restore the built-in storefront tree for rows created before these columns existed.
UPDATE categories SET parent_slug = 'cordless-power-tools' WHERE slug IN ('cordless-drills', 'angle-grinders', 'generators');
UPDATE categories SET parent_slug = 'laser-measuring-tools' WHERE slug IN ('laser-levels', 'laser-meters');
UPDATE categories SET parent_slug = 'expedition-camping-gear' WHERE slug IN ('expedition-tents', 'sleeping-gear');
UPDATE categories SET parent_slug = 'camping-cooking-gear' WHERE slug IN ('camping-stoves', 'titanium-cookware');
UPDATE categories SET parent_slug = 'backpacks-climbing' WHERE slug IN ('expedition-packs', 'climbing-hardware');
UPDATE categories SET parent_slug = 'lighting-lanterns' WHERE slug IN ('camp-lanterns');
UPDATE categories SET parent_slug = 'hand-tools-safety' WHERE slug IN ('hand-wrenches');
