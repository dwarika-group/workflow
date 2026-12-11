CREATE OR REPLACE FUNCTION checklist_search_date(value date) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT (ARRAY['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'])[EXTRACT(DOW FROM value)::int + 1]
        || ' ' || (ARRAY['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'])[EXTRACT(MONTH FROM value)::int]
        || ' ' || EXTRACT(DAY FROM value)::int
        || ' ' || EXTRACT(YEAR FROM value)::int
        || ' ' || EXTRACT(MONTH FROM value)::int
        || ' ' || lpad(EXTRACT(MONTH FROM value)::int::text, 2, '0')
$$;

REINDEX INDEX "ChecklistTask_planned_at_search_idx";
REINDEX INDEX "PerformanceDiscredit_day_trgm_idx";
