# File name references

This migration stores file names instead of URLs.

| Column                                                     | Before                                                    | After                                                 |
| ---------------------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------- |
| `ChainlistRow.form_data`, `ChainlistRowTaskLink.form_data` | photo and document data as URL strings or `photos/<name>` | `{ "type": "photo" \| "document", "name": "<name>" }` |
| `ChainlistRowTask.attachments`                             | `{ "url": "...", "type": "photo" }`                       | `{ "type": "photo", "name": "<name>" }`               |

A name is 26 digits plus `.webp` (photos) or `.pdf` (documents). Values without such a name stay as they are. Running the SQL again changes nothing.

## Chainlist files

The files move to folders named by ids:

- Entry form files: `chainlists/{project}/{blueprint}/{photos|documents}/{name}`
- Step files and linked entry snapshots: `chainlists/{project}/{blueprint}/{step}/{photos|documents}/{name}`

Employee files do not move. Employee files are converted by `20261216010000_employee_photo_records`: `EmployeeRecord.url` is renamed to `data` and holds only the file name, existing rows become `DOCUMENT`, each `Employee.avatar_url` becomes two `PHOTO` rows named `Avatar` and `Photo` with the same file name, and `Employee.avatar_url` is dropped.

`src/scripts/moveChainlistFiles.ts` copies each referenced file to its new key. It reads the references from the database in the old or the new shape, so it works before or after the SQL. It takes the first old key that exists:

- `chainlists/forms/...`, `chainlists/form/...`, `chainlists/{project}/forms/...`
- `chainlists/tasks/...`, `chainlists/{project}/steps/...`

It checks the size of every copy. A file found nowhere is logged as a warning and skipped. A new key that already holds the file is skipped. It uses the Upstash bucket when `UPSTASH_BLOB_TOKEN` is set, else `server/uploads`.

## Deploy

Fly runs `npm run release` before every release. It runs the file move (`npm run files:move`), then `npm run db:deploy`. Both are safe to repeat.

The old API keeps serving while the release command runs. Pause uploads and Chainlist writes during the release, or files saved by the old API in that window stay at old keys.

## Run by hand

From `server/`, with the target database and storage in the environment:

| Step    | Command                                                                         |
| ------- | ------------------------------------------------------------------------------- |
| Preview | `npx tsx src/scripts/moveChainlistFiles.ts --dry-run`                           |
| Copy    | `npx tsx src/scripts/moveChainlistFiles.ts`                                     |
| On Fly  | `flyctl ssh console -a <app> -C "node /app/dist/scripts/moveChainlistFiles.js"` |

Outside production the script also reads `server/.env`.

After the new release is verified and a rollback is no longer needed, run it once with `--delete-legacy`. It deletes an old key only when every new key that uses it is verified. Add `--dry-run` to see what it would delete.
