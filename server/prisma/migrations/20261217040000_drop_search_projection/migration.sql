DROP TABLE "SearchDocument";
DROP TABLE "SearchProjection";

CREATE OR REPLACE FUNCTION search_duration_unit(value integer, singular text) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT value::text || ' ' || singular || CASE WHEN value = 1 THEN '' ELSE 's' END
$$;

CREATE OR REPLACE FUNCTION search_duration(minutes integer) RETURNS text
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE
AS $$
    SELECT CASE
        WHEN minutes / 60 = 0 THEN search_duration_unit(minutes % 60, 'minute')
        WHEN minutes % 60 <> 0 THEN search_duration_unit(minutes / 60, 'hour') || ' ' || search_duration_unit(minutes % 60, 'minute')
        WHEN minutes / 1440 = 0 THEN search_duration_unit(minutes / 60, 'hour')
        WHEN (minutes / 60) % 24 <> 0 THEN search_duration_unit(minutes / 1440, 'day') || ' ' || search_duration_unit((minutes / 60) % 24, 'hour')
        WHEN minutes / 43200 = 0 THEN search_duration_unit(minutes / 1440, 'day')
        WHEN (minutes / 1440) % 30 <> 0 THEN search_duration_unit(minutes / 43200, 'month') || ' ' || search_duration_unit((minutes / 1440) % 30, 'day')
        ELSE search_duration_unit(minutes / 43200, 'month')
    END
$$;
