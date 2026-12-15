# Project-scoped uploads

Pause uploads and Chainlist writes while copying files and applying the migration. Run the copy before deploying the API version that uses project-scoped keys. With the target database and storage configured in the environment or in `server/.env`, run from the repository root:

```sh
cd server
node --import tsx prisma/migrations/20261215000000_project_scoped_uploads/migrate-files.ts
npm run db:deploy
```

The script copies referenced Chainlist files into the corresponding project's `forms` or `steps` folders and verifies the destinations. It uses the configured Upstash bucket or the server's local uploads directory. If a referenced file is missing from both locations, resolve that error before applying the SQL migration. Employee files already use employee-scoped keys and require only the SQL migration.

After verifying the new deployment, rerun the copy command with `--delete-legacy` to remove the old keys for files it verified. Keep the legacy copies while rollback to the previous API version is still needed. The script only migrates files referenced by saved rows, linked rows, or steps.
