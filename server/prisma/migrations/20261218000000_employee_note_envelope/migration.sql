UPDATE "Employee"
SET "note" = NULL
WHERE json_typeof("note") = 'string' AND "note"#>>'{}' = '';

UPDATE "Employee"
SET "note" = json_build_object(
    'format', 'workflow.note',
    'version', 1,
    'alignment', 'left',
    'content', json_build_object(
        'type', 'doc',
        'content', (
            SELECT json_agg(
                CASE WHEN line = '' THEN json_build_object('type', 'paragraph')
                ELSE json_build_object('type', 'paragraph', 'content', json_build_array(json_build_object('type', 'text', 'text', line)))
                END ORDER BY position
            )
            FROM unnest(string_to_array(replace("note"#>>'{}', E'\r\n', E'\n'), E'\n')) WITH ORDINALITY AS lines(line, position)
        )
    )
)
WHERE json_typeof("note") = 'string';

UPDATE "Employee"
SET "note" = NULL
WHERE "note" IS NOT NULL AND json_typeof("note") <> 'object';
