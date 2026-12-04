-- FitSense schema V4: Support optional sport-specific goals (WALKING, RUNNING, CYCLING).
-- Existing goals retain NULL (apply across all sports/activities).

ALTER TABLE goals
    ADD COLUMN exercise_type VARCHAR(32) NULL AFTER goal_type;
