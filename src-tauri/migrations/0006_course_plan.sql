ALTER TABLE courses ADD COLUMN plan_json TEXT
    CHECK (plan_json IS NULL OR json_valid(plan_json));
