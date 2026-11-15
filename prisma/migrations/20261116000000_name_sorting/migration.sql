-- 16 Nov 2026: names sort the way people read them, whatever case they were typed in.
-- The production database sorts byte by byte ("C.UTF-8"), which put "lim ah bu" after "Zul…"
-- and "LIM AH NGIAO" before "Lee…". No data changes; only the sort order of these columns.
ALTER TABLE "Student" ALTER COLUMN "name" TYPE TEXT COLLATE "en-x-icu";
ALTER TABLE "Student" ALTER COLUMN "parentName" TYPE TEXT COLLATE "en-x-icu";
ALTER TABLE "Teacher" ALTER COLUMN "name" TYPE TEXT COLLATE "en-x-icu";
ALTER TABLE "Subject" ALTER COLUMN "name" TYPE TEXT COLLATE "en-x-icu";
ALTER TABLE "FeePlan" ALTER COLUMN "label" TYPE TEXT COLLATE "en-x-icu";
ALTER TABLE "User" ALTER COLUMN "name" TYPE TEXT COLLATE "en-x-icu";
