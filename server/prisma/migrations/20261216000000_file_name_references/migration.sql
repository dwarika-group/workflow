CREATE OR REPLACE FUNCTION pg_temp.file_name(value text, extension text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT substring(value FROM '(?:^|/)([0-9]{26}\.' || extension || ')(?:/show)?/?(?:[?#].*)?$');
$$;

CREATE OR REPLACE FUNCTION pg_temp.file_extension(file_type text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE file_type WHEN 'photo' THEN 'webp' WHEN 'document' THEN 'pdf' END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.form_file(value jsonb, file_type text)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE
        WHEN jsonb_typeof(value) = 'string'
            AND pg_temp.file_name(value #>> '{}', pg_temp.file_extension(file_type)) IS NOT NULL
        THEN jsonb_build_object(
            'type', file_type,
            'name', pg_temp.file_name(value #>> '{}', pg_temp.file_extension(file_type))
        )
        ELSE value
    END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.form_files(fields jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE WHEN jsonb_typeof(fields) = 'array' THEN COALESCE((
        SELECT jsonb_agg(
            CASE WHEN jsonb_typeof(field) = 'object'
                AND field->>'type' IN ('photos', 'documents')
                AND jsonb_typeof(field->'data') = 'array'
            THEN jsonb_set(field, '{data}', COALESCE((
                SELECT jsonb_agg(pg_temp.form_file(value, rtrim(field->>'type', 's')) ORDER BY file_position)
                FROM jsonb_array_elements(field->'data') WITH ORDINALITY AS files(value, file_position)
            ), '[]'::jsonb))
            ELSE field END
            ORDER BY field_position)
        FROM jsonb_array_elements(fields) WITH ORDINALITY AS entries(field, field_position)
    ), '[]'::jsonb) ELSE fields END;
$$;

CREATE OR REPLACE FUNCTION pg_temp.step_files(attachments jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE WHEN jsonb_typeof(attachments) = 'array' THEN COALESCE((
        SELECT jsonb_agg(
            CASE WHEN jsonb_typeof(attachment) = 'object'
                AND attachment->>'type' IN ('photo', 'document')
                AND jsonb_typeof(attachment->'url') = 'string'
                AND pg_temp.file_name(attachment->>'url', pg_temp.file_extension(attachment->>'type')) IS NOT NULL
            THEN (attachment - 'url') || jsonb_build_object(
                'name', pg_temp.file_name(attachment->>'url', pg_temp.file_extension(attachment->>'type'))
            )
            ELSE attachment END
            ORDER BY position)
        FROM jsonb_array_elements(attachments) WITH ORDINALITY AS entries(attachment, position)
    ), '[]'::jsonb) ELSE attachments END;
$$;

UPDATE "ChainlistRow"
SET form_data = pg_temp.form_files(form_data)
WHERE form_data IS DISTINCT FROM pg_temp.form_files(form_data);

UPDATE "ChainlistRowTaskLink"
SET form_data = pg_temp.form_files(form_data)
WHERE form_data IS DISTINCT FROM pg_temp.form_files(form_data);

UPDATE "ChainlistRowTask"
SET attachments = pg_temp.step_files(attachments)
WHERE attachments IS DISTINCT FROM pg_temp.step_files(attachments);
