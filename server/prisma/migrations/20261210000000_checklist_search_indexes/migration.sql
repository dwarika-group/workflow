CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE FUNCTION checklist_search_date(value date) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT (ARRAY['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'])[EXTRACT(DOW FROM value)::int + 1]
        || ' ' || (ARRAY['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'])[EXTRACT(MONTH FROM value)::int]
        || ' ' || EXTRACT(DAY FROM value)::int
        || ' ' || EXTRACT(YEAR FROM value)::int
$$;

CREATE INDEX "ChecklistTask_name_search_idx" ON "ChecklistTask" USING gin (lower(name) gin_trgm_ops);
CREATE INDEX "ChecklistTask_planned_at_search_idx" ON "ChecklistTask" USING gin (checklist_search_date(planned_at) gin_trgm_ops);
CREATE INDEX "Employee_name_search_idx" ON "Employee" USING gin (lower(name) gin_trgm_ops);
CREATE INDEX "Employee_designation_search_idx" ON "Employee" USING gin (lower(designation) gin_trgm_ops);
CREATE INDEX "Employee_department_search_idx" ON "Employee" USING gin (lower(department) gin_trgm_ops);
CREATE INDEX "ChecklistTask_verified_at_idx" ON "ChecklistTask" (verified_at);
CREATE INDEX "ChecklistTask_priority_idx" ON "ChecklistTask" (priority);
