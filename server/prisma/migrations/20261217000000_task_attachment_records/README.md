# Task attachment records

Moves `ChainlistRowTask.attachments` JSON into the `ChainlistRowTaskAttachment` table, one row per entry, then drops the column.

| Entry                                            | `data`                         | `type`     |
| ------------------------------------------------ | ------------------------------ | ---------- |
| `{ "type": "photo", "name": "<name>" }`          | `<name>`                       | `PHOTO`    |
| `{ "type": "document", "name": "<name>" }`       | `<name>`                       | `DOCUMENT` |
| `{ "type": "location", "lat": 1.5, "lng": 2.5 }` | `["1.500000, 2.500000","",""]` | `LOCATION` |

A location is stored as JSON text in the same structure as a form location: coordinates, city and area. Older entries have no city or area, so those stay empty.

Entries keep their order through `created_at`. Rows are removed with their task.
