-- Keep stored attachment URLs on the same path as the renamed Chainlists routes.
UPDATE "ChainlistRow"
SET form_data = regexp_replace(
    form_data::text,
    '"/api/v1/chainlists/project/([^/"]+)/blueprint/([^/"]+)/form/upload/((photo|document)/[^/"]+/show")',
    '"/api/v1/chainlists/projects/\1/blueprints/\2/form/uploads/\3',
    'g'
)::jsonb
WHERE form_data::text LIKE '%"/api/v1/chainlists/project/%';

UPDATE "ChainlistRowTaskLink"
SET form_data = regexp_replace(
    form_data::text,
    '"/api/v1/chainlists/project/([^/"]+)/blueprint/([^/"]+)/form/upload/((photo|document)/[^/"]+/show")',
    '"/api/v1/chainlists/projects/\1/blueprints/\2/form/uploads/\3',
    'g'
)::jsonb
WHERE form_data::text LIKE '%"/api/v1/chainlists/project/%';

UPDATE "ChainlistRowTask"
SET attachments = regexp_replace(
    attachments::text,
    '"/api/v1/chainlists/project/([^/"]+)/task/([^/"]+)/upload/((photo|document)/[^/"]+/show")',
    '"/api/v1/chainlists/projects/\1/tasks/\2/uploads/\3',
    'g'
)::jsonb
WHERE attachments::text LIKE '%"/api/v1/chainlists/project/%';
