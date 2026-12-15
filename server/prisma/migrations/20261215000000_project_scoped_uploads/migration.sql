-- Run migrate-files.ts before applying this migration.
BEGIN;

CREATE FUNCTION pg_temp.upload_reference(value text, folder text)
RETURNS text LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT COALESCE(
        folder || '/' || CASE folder
            WHEN 'photos' THEN substring(value FROM '(?:^|/)([0-9]{26}\.webp)(?:/show)?(?:[?#].*)?$')
            WHEN 'documents' THEN substring(value FROM '(?:^|/)([0-9]{26}\.pdf)(?:/show)?(?:[?#].*)?$')
        END,
        value
    );
$$;

CREATE FUNCTION pg_temp.compact_form_uploads(fields jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE WHEN jsonb_typeof(fields) = 'array' THEN COALESCE((
        SELECT jsonb_agg(
            CASE WHEN field->>'type' IN ('photos', 'documents') AND jsonb_typeof(field->'data') = 'array'
                THEN jsonb_set(field, '{data}', COALESCE((
                    SELECT jsonb_agg(
                        CASE WHEN jsonb_typeof(value) = 'string'
                            THEN to_jsonb(pg_temp.upload_reference(value #>> '{}', field->>'type'))
                            ELSE value END
                        ORDER BY file_position)
                    FROM jsonb_array_elements(field->'data') WITH ORDINALITY AS files(value, file_position)
                ), '[]'::jsonb))
                ELSE field END
            ORDER BY field_position)
        FROM jsonb_array_elements(fields) WITH ORDINALITY AS entries(field, field_position)
    ), '[]'::jsonb) ELSE fields END;
$$;

UPDATE "ChainlistRow"
SET form_data = pg_temp.compact_form_uploads(form_data)
WHERE form_data IS DISTINCT FROM pg_temp.compact_form_uploads(form_data);

UPDATE "ChainlistRowTaskLink"
SET form_data = pg_temp.compact_form_uploads(form_data)
WHERE form_data IS DISTINCT FROM pg_temp.compact_form_uploads(form_data);

CREATE FUNCTION pg_temp.compact_step_uploads(attachments jsonb)
RETURNS jsonb LANGUAGE sql IMMUTABLE STRICT AS $$
    SELECT CASE WHEN jsonb_typeof(attachments) = 'array' THEN COALESCE((
        SELECT jsonb_agg(
            CASE WHEN attachment->>'type' IN ('photo', 'document') AND jsonb_typeof(attachment->'url') = 'string'
                THEN jsonb_set(attachment, '{url}', to_jsonb(pg_temp.upload_reference(
                    attachment->>'url',
                    CASE attachment->>'type' WHEN 'photo' THEN 'photos' ELSE 'documents' END
                )))
                ELSE attachment END
            ORDER BY position)
        FROM jsonb_array_elements(attachments) WITH ORDINALITY AS entries(attachment, position)
    ), '[]'::jsonb) ELSE attachments END;
$$;

UPDATE "ChainlistRowTask"
SET attachments = pg_temp.compact_step_uploads(attachments)
WHERE attachments IS DISTINCT FROM pg_temp.compact_step_uploads(attachments);

UPDATE "Employee"
SET avatar_url = pg_temp.upload_reference(avatar_url, 'photos')
WHERE avatar_url IS DISTINCT FROM pg_temp.upload_reference(avatar_url, 'photos');

UPDATE "EmployeeRecord"
SET url = pg_temp.upload_reference(url, 'documents')
WHERE url IS DISTINCT FROM pg_temp.upload_reference(url, 'documents');

COMMIT;
