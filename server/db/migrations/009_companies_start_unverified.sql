-- A company is verified only after an admin checks it. The old default marked every new company as verified.
ALTER TABLE moas.companies ALTER COLUMN verified SET DEFAULT false;
UPDATE moas.companies SET verified = false
WHERE verified = true AND verification_status <> 'verified' AND owner_user_id IS NOT NULL;
