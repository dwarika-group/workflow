# Form records

Moves `ChainlistRow.form_data` and `ChainlistRowTaskLink.form_data` JSON into the `ChainlistFormRecord` table, then drops both columns.

Each record belongs to one owner: `row_id` for a start card, `link_id` for a link step's copy. A check makes sure exactly one is set.

| Field type  | `type`     | `data`                                                      |
| ----------- | ---------- | ----------------------------------------------------------- |
| `options`   | `OPTION`   | The chosen option                                           |
| `number`    | `NUMBER`   | The number as text                                          |
| `text`      | `TEXT`     | The text                                                    |
| `photos`    | `PHOTO`    | One record per file, holding the file name                  |
| `documents` | `DOCUMENT` | One record per file, holding the file name                  |
| `location`  | `LOCATION` | JSON text: `["22.570000, 88.360000","Kolkata","Salt Lake"]` |
| `duration`  | `DURATION` | Minutes                                                     |
| `serial`    | `SERIAL`   | The entered serial number                                   |

`name` holds the field's label. Records keep the field order through `created_at`. Empty file fields and entries that are not file names are not carried over.
