-- Keep rich-text envelopes as JSON objects and preserve legacy notes verbatim as JSON strings.
CREATE FUNCTION pg_temp.employee_note_json(note_text TEXT) RETURNS JSON
LANGUAGE plpgsql STRICT AS $$
DECLARE
    document JSON;
BEGIN
    IF left(ltrim(note_text, E' \t\n\r'), 1) = '{' THEN
        document := note_text::JSON;
        IF document->>'format' = 'workflow.note'
            AND json_typeof(document->'version') = 'number'
            AND (document->>'version')::NUMERIC = 1
            AND document->>'alignment' IN ('left', 'center', 'right', 'justify')
            AND document->'content'->>'type' = 'doc'
        THEN
            RETURN document;
        END IF;
    END IF;

    RETURN to_json(note_text);
EXCEPTION WHEN data_exception THEN
    RETURN to_json(note_text);
END;
$$;

ALTER TABLE "Employee"
    ALTER COLUMN "note" TYPE JSON USING pg_temp.employee_note_json("note");

DROP FUNCTION pg_temp.employee_note_json(TEXT);
