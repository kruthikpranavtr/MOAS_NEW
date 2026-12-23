-- New companies start without a rating, and applications without a score, until there is a real one
ALTER TABLE moas.companies ALTER COLUMN rating SET DEFAULT 0;
ALTER TABLE moas.applications ALTER COLUMN match_score DROP DEFAULT;

-- Remove the sample reviews that older versions added, then clear ratings that no review supports
DELETE FROM moas.company_ratings WHERE id IN ('rate-1', 'rate-2', 'rate-3');
UPDATE moas.companies c
SET rating = 0, reviews_count = 0, culture_rating = NULL, work_life_rating = NULL,
    growth_rating = NULL, compensation_rating = NULL, featured_review = NULL
WHERE NOT EXISTS (
  SELECT 1 FROM moas.company_ratings r WHERE r.company_id = c.id OR LOWER(r.company_name) = LOWER(c.name)
);
