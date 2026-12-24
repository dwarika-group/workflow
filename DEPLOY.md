# Deploying

Work from the top to the bottom. Tick a box (change `[ ]` to `[x]`) only when the step is done and its **Check** passes. Every step that creates a value also says where to save it, so you never look anything up twice. Nothing secret is ever saved in a file on your computer: each secret goes straight into GitHub, and the pipeline passes it on.

There are two environments, built side by side. **Staging** is a complete copy of the app for testing. **Production** is the live app. Every push to `development` deploys to staging by itself. After you have tested it, you click one button in GitHub (**Production**) and the same commit goes live. You can also push a `Release-N` tag (for example `Release-3`): the tagged commit goes to staging first, unless it is already there, and then goes live by itself.

You need these before you start:

- admin access to the GitHub repository and to your GoDaddy account
- a card for Fly.io, Neon and Upstash (each is pay as you go)
- Docker and Node installed on your computer (two checks use them)
- the WhatsApp (Maytapi) and Gmail values the app uses today

The workflows only deploy once the secrets from Part 9 exist and something runs them (Part 10). Part 1 asks you to push your pending changes before then, because from Part 9 on every push to `development` deploys to staging.

1. GitHub
2. Firebase (two projects)
3. Neon (one project, two branches)
4. Upstash Blob (two buckets)
5. WhatsApp and email values
6. Fly.io account and command line
7. Redis on Fly (two apps)
8. API on Fly (two apps)
9. Finish GitHub
10. Launch staging
11. Promote to production
12. Afterwards

| Layer           | Provider                                                          | Region               |
| --------------- | ----------------------------------------------------------------- | -------------------- |
| Database        | Neon                                                              | AWS Singapore        |
| Cache           | Redis container and volume on Fly.io (`redis/fly.toml`)           | `sin` (Singapore)    |
| Files (and CDN) | Upstash Blob                                                      | global               |
| API             | Fly.io (`server/fly.toml`)                                        | `sin` (Singapore)    |
| Web             | Firebase Hosting                                                  | global               |
| Repo and CI/CD  | GitHub Actions (`deploy.yml`, `promote.yml`, `deploy-target.yml`) | `.github/workflows/` |

Neither Neon nor Fly has an Indian region, so everything sits in Singapore. The API, database and Redis must stay in the same region, because one request runs many queries one after another.

The two environments use these names. The domains in this guide are examples: use your own.

|                          | Staging                                                     | Production                                             |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------------------------ |
| Web address              | `staging.workflow.example.com`                              | `production.workflow.example.com`                      |
| API address              | `api.staging.workflow.example.com`                          | `api.production.workflow.example.com`                  |
| Firebase project         | your staging project                                        | your production project                                |
| Neon branch              | `staging`                                                   | `production` (one project, two branches)               |
| Upstash bucket           | `workflow-staging`                                          | `workflow-production`                                  |
| Fly API app              | `dwarika-workflow-api-staging` (`server/fly.staging.toml`)  | `dwarika-workflow-api-production` (`server/fly.toml`)  |
| Fly Redis app            | `dwarika-workflow-redis-staging` (`redis/fly.staging.toml`) | `dwarika-workflow-redis-production` (`redis/fly.toml`) |
| GitHub names that differ | start with `STAGING_`                                       | start with `PRODUCTION_`                               |
| Deployed                 | by itself on every push to `development`                    | by a `Release-N` tag or the **Production** button      |

## Part 1: GitHub

The code is already on the `development` branch of your GitHub repository. That first push also started the **Staging** workflow. It stops with an error at its first step that needs a secret, because nothing is configured yet. That red run is expected and harmless: it deploys nothing.

Every value exists twice, once for each environment, and its GitHub name starts with `STAGING_` or `PRODUCTION_`. The pipeline reads only these names. If you added any of them earlier without a prefix (for example `CLIENT_DOMAIN`, `FIREBASE_PROJECT_ID`, `DB_NAME`, `VITE_APP_NAME`, `MAYTAPI_API_KEY`), delete those entries: GitHub cannot rename an entry, and you add them again with the prefix in the right Part.

- [ ] **Choose the two domains.** Each is a bare, lowercase domain: no `https://`, no slash, no port. Use domains you own at GoDaddy, or subdomains of them. Production is for example `production.workflow.example.com` and staging `staging.workflow.example.com`. The API answers at `api.` followed by the web address. Neither web address may sit under the other: with `workflow.example.com` for production, a staging name such as `staging.workflow.example.com` would receive production's login cookies, and logins would fail in odd ways. Two names side by side, as in the example, are fine. The web address and the API address of one environment must sit under one registrable domain, because cookies are `SameSite=Strict` and the web app reads the CSRF cookie. The domains are never written in the code: each lives in one GitHub variable and the pipeline passes it on. The API reads it as `CLIENT_DOMAIN` and builds its login cookie domain from it.

    _Check:_ you can write down all four names, for example `production.workflow.example.com`, `api.production.workflow.example.com`, `staging.workflow.example.com` and `api.staging.workflow.example.com`.

- [ ] **Push everything that is waiting.** Run `git status` in the repository. If it lists changed files, commit them and push. Do this now: from Part 9 on, every push to `development` deploys to staging.

    ```sh
    git add -A
    git commit -m "added staging and promote to production"
    git push origin development
    ```

    _Check:_ `git status` says the working tree is clean, and on GitHub the latest commit on `development` is yours. Its **Staging** run fails early, which is fine. The **Verify** run is red as well for reasons that have nothing to do with hosting: see _The Verify workflow_ in the Reference.

- [ ] **Allow the actions the workflows use.** On GitHub open **Settings** → **Actions** → **General** and under **Actions permissions** choose **Allow all actions and reusable workflows**. If your organization restricts actions, allow `superfly/flyctl-actions/*` and `FirebaseExtended/action-hosting-deploy@*` as well as the GitHub ones (`actions/checkout`, `actions/setup-node`).

    _Check:_ the setting saves without a warning. If the options are greyed out, the organization's own Actions settings control them.

- [x] **Open the secrets and variables page.** Go to **Settings** → **Secrets and variables** → **Actions**. Everything below is added here as a repository secret or variable (see _Adding a secret or a variable_ in the Reference for the exact clicks, and the lists of all 112 entries in Part 9). The pipeline does not use GitHub Environments, because GitHub only offers them for private repositories on paid plans. The `STAGING_` and `PRODUCTION_` prefixes do the same job.

    _Check:_ you see the tabs **Secrets** and **Variables**.

- [x] **Add the app settings for each environment.** On the **Variables** tab click **New repository variable** once for each name below, twice: once with the `STAGING_` prefix and once with the `PRODUCTION_` prefix. Copy the value from `client/.env.example`, or keep the value you already use. For example, use `Workflow Staging` as the staging app name and `Workflow` as the production app name. The organization name can be the same in both environments.
    - `STAGING_VITE_APP_NAME` and `PRODUCTION_VITE_APP_NAME`
    - `STAGING_VITE_ORG_NAME` and `PRODUCTION_VITE_ORG_NAME`
    - `STAGING_VITE_ORG_TYPE` and `PRODUCTION_VITE_ORG_TYPE`
    - `STAGING_VITE_LS_KEY` and `PRODUCTION_VITE_LS_KEY`
    - `STAGING_VITE_TIMEZONE` and `PRODUCTION_VITE_TIMEZONE`
    - `STAGING_VITE_TOAST_TTL` and `PRODUCTION_VITE_TOAST_TTL`
    - `STAGING_VITE_COUNTRY_CODE` and `PRODUCTION_VITE_COUNTRY_CODE`
    - `STAGING_VITE_TIMELINE_TABS` and `PRODUCTION_VITE_TIMELINE_TABS`
    - `STAGING_VITE_PAGINATION_MAX` and `PRODUCTION_VITE_PAGINATION_MAX`
    - `STAGING_VITE_CLOUD_STORAGE_MAX` and `PRODUCTION_VITE_CLOUD_STORAGE_MAX`, the same number as that environment's `CLOUD_STORAGE_MAX` (Part 8)

    If you already added these without a prefix, delete those entries first. Do not add `VITE_APP_KEY`, `VITE_API_URL`, `VITE_API_HOST`, `VITE_API_PORT` or `VITE_COMMIT_ID`. The pipeline gives every build a new app key and sets `VITE_API_URL` to `https://api.` followed by the web address, the commit id comes from git, and the host and port only serve the local dev server. They stay in your local `client/.env` for reference.

    _Check:_ 20 variables are listed.

- [ ] **Add the two domain variables.** On the **Variables** tab add `STAGING_CLIENT_DOMAIN` with the staging web address and `PRODUCTION_CLIENT_DOMAIN` with the production web address, both without `https://`.

    _Check:_ both names are listed, 22 variables in all.

- [ ] **Create the six long-lived secrets.** Each environment has its own two JWT secrets, which sign the logins, and its own Redis password. They must be different in staging and production, so that a staging login can never open production. Print six random values. Nothing is written to a file:

    ```sh
    for env in STAGING PRODUCTION; do for name in JWT_ACCESS_SECRET JWT_REFRESH_SECRET REDIS_PASSWORD; do echo "${env}_${name}=$(openssl rand -hex 32)"; done; done
    ```

    On the **Secrets** tab click **New repository secret** once for each line: the name is the part before the `=`, the value is everything after it. Never change them later by accident, because new JWT secrets sign everyone out. You do not need a copy: GitHub keeps them, and if you ever lose track you can make new ones (see Notes).

    _Check:_ the six names are listed under Repository secrets.

The app key is the only other secret of this kind, and you do not create it. The web app sends it with every request and the API compares it (`VITE_APP_KEY` in the web build, `APP_KEY` in the API). The pipeline generates a new random key for every deploy and gives the same one to both.

## Part 2: Firebase (two projects)

Each environment has its own Firebase project, so the key that deploys staging can never touch production. Verification and the certificates can take hours, so start them early and carry on with the next parts while you wait.

- [ ] **Create the two projects.** Open the Firebase console and click **Add project** twice: one for staging and one for production. Name them as you like, for example `workflow-staging` and `workflow-production`, and switch Google Analytics off. In each, open **Hosting and serverless** → **Hosting** (older consoles: **Build** → **Hosting**) and click **Get started**. Do not choose **App Hosting**, which is a different product, then click through the wizard. Nothing needs installing, because the pipeline deploys for you.

    _Check:_ the Hosting page of each project shows its own default `*.web.app` address.

- [ ] **Save the two project ids.** In each project open **Settings** → **Project settings** (older consoles: the gear icon) → **General** and copy the **Project ID**. It can differ from the name. On the **Variables** tab add `STAGING_FIREBASE_PROJECT_ID` and `PRODUCTION_FIREBASE_PROJECT_ID`.

    _Check:_ both variables are listed (24 variables now), and each holds the id of the matching project.

- [ ] **Start connecting the domains.** In the staging project open Hosting, click **Add custom domain**, enter the staging web address and click **Continue**. Do the same in the production project with the production web address. Each shows a TXT record that proves you own the name.

- [ ] **Add the TXT records at GoDaddy.** Follow _Adding a DNS record at GoDaddy_ in the Reference, once for each project, with Type `TXT` and the Value exactly as that project shows it. Keep these records for good: Firebase checks them again later.

    _Check:_ back in Firebase the ownership check passes in both projects. If it does not, wait a few minutes and try again.

- [ ] **Add the records that send the domain to Firebase at GoDaddy.** Firebase now shows what it needs for each web address: either A records (and AAAA records), or one CNAME that points to the project's default address, `<project id>.web.app`. Add exactly what it shows, the same way as before, with that environment's web name as Name. A CNAME cannot sit next to another record with the same name, so if GoDaddy refuses it because a TXT record with the same name exists, tell Firebase's screen which records it lists and add them in the order it asks. Delete any other A, AAAA or CNAME record with the same name, such as an old server or a parked page.

    _Check:_ Firebase lists both domains as pending. Each turns to **Connected** when its certificate is ready, which can take up to 24 hours. You check them again in Parts 10 and 11.

- [ ] **Create the two deploy keys.** Open the Google Cloud console and select the staging project (the picker is at the top). Go to **IAM & Admin** → **Service Accounts** → **Create service account**. Name it `github-deploy`, click **Create and continue**, add the roles `Firebase Hosting Admin`, `API Keys Viewer` and `Service Usage Consumer`, and click **Done**. Open the new account, go to **Keys** → **Add key** → **Create new key**, choose **JSON** and click **Create**. A `.json` file downloads. Then do all of it again in the production project.

    _Check:_ you have two `.json` files, one per project. Keep them out of the repository. If Google refuses to create a key, see Troubleshooting.

- [ ] **Save the keys as GitHub secrets.** Open the staging file in a text editor, copy everything and add the repository secret `STAGING_FIREBASE_SERVICE_ACCOUNT` with that content. Do the same with the production file and `PRODUCTION_FIREBASE_SERVICE_ACCOUNT`. Then delete the downloaded files or move them to your password manager.

    _Check:_ both names are listed under Repository secrets.

## Part 3: Neon (one project, two branches)

Both environments live in one Neon project. Its first branch is production. A second branch, `staging`, starts as a copy of it and gets its own database server address, so testing never touches live data. Every branch has its own hosts and its own role passwords.

- [ ] **Create the project.** Sign up at neon.com and click **New project**. Name it `workflow`, choose the **AWS** provider and the region **Asia Pacific (Singapore)**, and keep the default database and role names. Its first branch is production. If that branch is called `main`, you can rename it: **Branches** → the three-dot menu of the branch → **Rename** → `production`.

    _Check:_ the project dashboard opens, shows the region, and **Branches** lists a branch called `production`.

- [ ] **Create the staging branch.** Open **Branches** and click **Create branch** (the labels may differ a little). Name it `staging` and choose `production` as the parent. Take the current data (production is still empty) and make sure the branch gets its own compute with **Scale to zero** on. Do not set an expiry date, or Neon deletes the branch.

    _Check:_ the branch list shows `production` and `staging`, and `staging` has its own compute.

- [ ] **Choose the plan and compute settings.** Under **Billing** choose the **Launch** plan (pay as you go; the free plan's 100 compute-hours leave no headroom for the live app). The plan belongs to your whole Neon account. For each branch open its compute settings. On `production` keep **Scale to zero** on and set autoscaling to 0.25 CU minimum and 0.5 CU maximum. On `staging` keep **Scale to zero** on and set the maximum to 0.25 CU. Staging sleeps when nobody uses it, so it costs very little.

    _Check:_ the compute settings of each branch show those values.

- [ ] **Give each branch its own password.** A new branch starts with a copy of its parent's roles and passwords, so right now both branches accept the same password. In the `staging` branch open **Roles**, choose `neondb_owner` and click **Reset password**. Do the same in the `production` branch. Keep the new passwords only for the GitHub secrets two steps below.

    _Check:_ the passwords of the two branches differ (**Show password** reveals each one).

- [ ] **Copy the connection details of each branch.** The project and branch names are only labels and are not part of the connection. Do this once for `staging` and once for `production`:
    1. On the project dashboard click **Connect**. A box opens with dropdowns for **Branch**, **Database** and **Role**. Choose the branch, and keep the default database and role.
    2. Switch **Connection pooling** on. The box shows a connection string like this one (a view called **Parameters only** lists the same parts one by one):

        ```
        postgresql://neondb_owner:<password>@ep-cool-name-123456-pooler.c-4.ap-southeast-1.aws.neon.tech/neondb?sslmode=require
        ```

    3. Read the parts out of it:

        | Part                                               | Example                                                       | Used as (with the environment's prefix) |
        | -------------------------------------------------- | ------------------------------------------------------------- | --------------------------------------- |
        | between `//` and `:`                               | `neondb_owner`                                                | `DB_USER`                               |
        | between `:` and `@` (**Show password** reveals it) | the password                                                  | `DB_PASSWORD`                           |
        | between `@` and `/`                                | `ep-cool-name-123456-pooler.c-4.ap-southeast-1.aws.neon.tech` | `DB_HOST` (the pooled host)             |
        | after the last `/`, before `?`                     | `neondb`                                                      | `DB_NAME`, the database in the branch   |
        | not in the string                                  | `5432`                                                        | `DB_PORT` and `DB_DIRECT_PORT`          |

    4. Switch **Connection pooling** off. The host loses `-pooler`: that is `DB_DIRECT_HOST`. The user, password and database name stay the same.

    Ignore anything after the `?` in the string, such as `channel_binding=require`: the app adds its own SSL setting. `DB_NAME` is the name of the database inside the branch, usually `neondb`.

    _Check:_ for each branch you have the user, password, database name, the pooled host (it contains `-pooler`) and the direct host (it does not). The two branches have different `ep-…` ids, and the hosts end in `.ap-southeast-1.aws.neon.tech`, which is Singapore.

- [ ] **Save the hosts, ports and database names as variables.** On the **Variables** tab click **New repository variable** once for each name below. The port is 5432 for both hosts of both branches, but each environment has its own entries, so a change for one never touches the other.
    - `STAGING_DB_HOST`: the staging pooled host
    - `STAGING_DB_PORT`: `5432`
    - `STAGING_DB_DIRECT_HOST`: the staging direct host
    - `STAGING_DB_DIRECT_PORT`: `5432`
    - `STAGING_DB_NAME`: the staging database name
    - `PRODUCTION_DB_HOST`: the production pooled host
    - `PRODUCTION_DB_PORT`: `5432`
    - `PRODUCTION_DB_DIRECT_HOST`: the production direct host
    - `PRODUCTION_DB_DIRECT_PORT`: `5432`
    - `PRODUCTION_DB_NAME`: the production database name

    _Check:_ the `_DB_HOST` values contain `-pooler`, the `_DB_DIRECT_HOST` values do not, and the ten names are listed (34 variables now).

- [ ] **Save the users and passwords as secrets.** On the **Secrets** tab click **New repository secret** once for each name: `STAGING_DB_USER` and `STAGING_DB_PASSWORD` from the `staging` branch, `PRODUCTION_DB_USER` and `PRODUCTION_DB_PASSWORD` from the `production` branch. Use the passwords you set in the reset step.

    _Check:_ the four names are listed under Repository secrets. GitHub never shows a secret again, so to fix a typo, create the secret again with the same name.

- [ ] **Test both logins.** From any terminal, once with the staging values and once with the production values. `psql` asks for the password, so paste it there: it is not saved anywhere.

    ```sh
    docker run --rm -it postgres:16-alpine psql "host=<direct host> port=5432 user=<user> dbname=<database name> sslmode=require" -c 'select 1'
    ```

    _Check:_ it prints a table with the value `1` both times, and each password works only on its own branch. The first call after a branch slept takes a second longer.

## Part 4: Upstash Blob (two buckets)

- [ ] **Create the buckets.** Sign up at upstash.com, open **Blob** and create two buckets, `workflow-staging` and `workflow-production`. Make both **private**: files are streamed through the API after the login check, so they are never public. The free plan stops at 1 GB, 10,000 reads and 2,000 writes, which is enough for staging but not for production, so use the pay-as-you-go plan for the live bucket.

    _Check:_ both bucket pages open and show the bucket as private.

- [ ] **Save their tokens.** Copy the token of each bucket and add it as a repository secret: `STAGING_UPSTASH_BLOB_TOKEN` for the staging bucket and `PRODUCTION_UPSTASH_BLOB_TOKEN` for the production bucket. Do not skip this or leave it empty: without a token the API silently stores files on its own disk, which Fly wipes on every deploy. Copy the whole token: the API checks its format when it starts, and a cut-off or mistyped token stops the API at boot with `token: unsupported format`.

    _Check:_ both names are listed under Repository secrets.

## Part 5: WhatsApp and email values

Each environment has its own WhatsApp (Maytapi) and Gmail entries. You may put the same values in both, but then staging sends real WhatsApp messages and emails through your live accounts: OTPs, reminders and birthday wishes to everyone in the staging database. It is safer to use a separate Maytapi phone and Gmail account for staging. Whatever you choose, seed staging only with your own phone number and email (Part 10) and never add real employees to it.

- [ ] **Save them in GitHub.** The API sends OTPs through Maytapi (WhatsApp) and Gmail. On the **Secrets** tab click **New repository secret** once for each name below, twice: once with the `STAGING_` prefix and once with the `PRODUCTION_` prefix. Take the values from your Maytapi and Gmail pages. Your dev `server/.env` has the same values under the names without a prefix. If you already added them without a prefix, delete those entries first: GitHub cannot rename an entry.
    - `STAGING_MAYTAPI_PRODUCT_ID` and `PRODUCTION_MAYTAPI_PRODUCT_ID`
    - `STAGING_MAYTAPI_PHONE_ID` and `PRODUCTION_MAYTAPI_PHONE_ID`
    - `STAGING_MAYTAPI_API_KEY` and `PRODUCTION_MAYTAPI_API_KEY`
    - `STAGING_GMAIL_EMAIL_ID` and `PRODUCTION_GMAIL_EMAIL_ID`
    - `STAGING_GMAIL_APP_KEY` and `PRODUCTION_GMAIL_APP_KEY`

    _Check:_ the ten names are listed under Repository secrets (25 secrets now).

## Part 6: Fly.io account and command line

- [ ] **Create the account.** Sign up at fly.io and add a payment method under **Billing**. Fly has no free plan.

    _Check:_ the Fly dashboard opens and shows your organization.

- [ ] **Install the command line tool.**

    ```sh
    curl -L https://fly.io/install.sh | sh
    ```

    Add the folder the installer prints to your `PATH` (usually `export PATH="$HOME/.fly/bin:$PATH"` in `~/.bashrc`) and open a new terminal.

    _Check:_ `fly version` prints a version.

- [ ] **Sign in.**

    ```sh
    fly auth login
    ```

    _Check:_ `fly auth whoami` prints your email.

## Part 7: Redis on Fly (two apps)

Redis is its own small Fly app with a 1 GB volume, so it keeps its data across restarts. Each environment has one. Nothing is exposed to the internet: the API reaches it at `<redis app>.internal:6379` over Fly's private network. Here you only create the apps and their volumes. The pipeline deploys Redis and gives it its password in Parts 10 and 11.

- [ ] **Create the apps.** From the repository root:

    ```sh
    cd redis
    fly apps create dwarika-workflow-redis-staging
    fly apps create dwarika-workflow-redis-production
    ```

    Pick your personal organization if Fly asks. If Fly says a name is taken, choose another one, set it as `app` in the matching `redis/fly.toml` or `redis/fly.staging.toml` and set `REDIS_HOST` in the matching `server/fly.toml` or `server/fly.staging.toml` to `<name>.internal`.

    _Check:_ `fly apps list` shows both apps.

- [ ] **Create the volumes.** Each app needs its own. `--yes` accepts Fly's warning that a single volume has no redundancy, which is expected here.

    ```sh
    fly volumes create redis_data --region sin --size 1 --yes -a dwarika-workflow-redis-staging
    fly volumes create redis_data --region sin --size 1 --yes -a dwarika-workflow-redis-production
    ```

    _Check:_ `fly volumes list -a dwarika-workflow-redis-staging` and `fly volumes list -a dwarika-workflow-redis-production` each show `redis_data` in `sin`.

- [ ] **Save the deploy tokens.** The pipeline uses them to deploy Redis and to give it its password.

    ```sh
    fly tokens create deploy -a dwarika-workflow-redis-staging
    fly tokens create deploy -a dwarika-workflow-redis-production
    ```

    Copy each whole output, including the `FlyV1 ` at the start. Add the first as the repository secret `STAGING_FLY_REDIS_TOKEN` and the second as `PRODUCTION_FLY_REDIS_TOKEN`.

    _Check:_ both names are listed under Repository secrets.

## Part 8: API on Fly (two apps)

The Docker image contains no configuration, and nothing is passed to `docker build`. Every setting reaches the container when it starts: the pipeline reads them from GitHub (the variables and secrets of that environment), stores them as Fly secrets right before the deploy, and Fly puts them into the machine's environment at boot. The only value left in the Fly files is `NODE_ENV`. Here you create the apps and save the API's fixed settings as variables. The pipeline deploys the apps in Parts 10 and 11.

- [ ] **Create the apps.**

    ```sh
    cd ../server
    fly apps create dwarika-workflow-api-staging
    fly apps create dwarika-workflow-api-production
    ```

    If a name is taken, choose another one and set it as `app` in the matching file.

    _Check:_ `fly apps list` shows both apps.

- [ ] **Save the API settings as variables.** These are the fixed settings of the API: ports, login lifetimes, the rate limit, the time zone and so on. On the **Variables** tab click **New repository variable** once for each name in the table, twice: once with the `STAGING_` prefix and once with the `PRODUCTION_` prefix. Use the same app and organization names as the matching frontend variables.

    | Name after the prefix   | Staging value                             | Production value                             |
    | ----------------------- | ----------------------------------------- | -------------------------------------------- |
    | `APP_NAME`              | `Workflow Staging`                        | `Workflow`                                   |
    | `ORG_NAME`              | `Dwarika Group`                           | `Dwarika Group`                              |
    | `APP_DEBUG`             | `false`                                   | `false`                                      |
    | `APP_PORT`              | `5001`                                    | `5001`                                       |
    | `APP_HTTPS`             | `true`                                    | `true`                                       |
    | `CLIENT_PORT`           | `443`                                     | `443`                                        |
    | `CLIENT_HTTPS`          | `true`                                    | `true`                                       |
    | `JWT_ACCESS_TTL`        | `15m`                                     | `15m`                                        |
    | `JWT_REFRESH_TTL`       | `30d`                                     | `30d`                                        |
    | `DB_SSL`                | `true`                                    | `true`                                       |
    | `REDIS_HOST`            | `dwarika-workflow-redis-staging.internal` | `dwarika-workflow-redis-production.internal` |
    | `REDIS_PORT`            | `6379`                                    | `6379`                                       |
    | `REDIS_TLS`             | `false`                                   | `false`                                      |
    | `REDIS_DB`              | `0`                                       | `0`                                          |
    | `REDIS_TTL`             | `3600`                                    | `3600`                                       |
    | `RATE_LIMIT_MAX`        | `3600`                                    | `3600`                                       |
    | `ATTENDANCE_MIN`        | `100`                                     | `100`                                        |
    | `PAGINATION_MAX`        | `100`                                     | `100`                                        |
    | `REPEATING_MAX`         | `100`                                     | `100`                                        |
    | `DEVICE_MAX`            | `100`                                     | `100`                                        |
    | `LEADERBOARD_RANKS_MAX` | `100`                                     | `100`                                        |
    | `LEADERBOARD_DAYS_MAX`  | `100`                                     | `100`                                        |
    | `ORPHAN_DELETE_TTL`     | `3600`                                    | `3600`                                       |
    | `CLOUD_STORAGE_MAX`     | `5`                                       | `5`                                          |
    | `TIMEZONE`              | `Asia/Kolkata`                            | `Asia/Kolkata`                               |

    `APP_NAME` sets the sender name and subject of notification emails. `ORG_NAME` signs birthday greetings sent by email and WhatsApp. `APP_PORT` must stay `5001`, the same as `internal_port` in `server/fly.toml` and `server/fly.staging.toml`: Fly sends traffic to that port, so changing only one of them takes the API offline. `RATE_LIMIT_MAX` is how many API requests one person's device may make per hour. `LEADERBOARD_RANKS_MAX` is how many people the leaderboard ranks, at least 3. `LEADERBOARD_DAYS_MAX` is how many past days of points count towards the leaderboard score; older points are kept but left out. `DEVICE_MAX` is how many attendance devices the app allows. `ORPHAN_DELETE_TTL` is how many seconds an uploaded file that was never saved is kept before it is deleted. `CLOUD_STORAGE_MAX` is the largest Storage size, in GB, an employee can be given; keep it equal to that environment's `VITE_CLOUD_STORAGE_MAX`. `JWT_ACCESS_TTL` and `JWT_REFRESH_TTL` are how long the short and the long login last. `REDIS_HOST` is the `.internal` name of that environment's Redis app. To change a value later, edit the variable and run the workflow again.

    _Check:_ the **Variables** tab lists 84 names, and the 50 new ones all start with `STAGING_` or `PRODUCTION_`.

- [ ] **Save the API deploy tokens.** The pipeline uses them to set the API's secrets and to deploy it.

    ```sh
    fly tokens create deploy -a dwarika-workflow-api-staging
    fly tokens create deploy -a dwarika-workflow-api-production
    ```

    Copy each whole output, including the `FlyV1 ` at the start. Add the first as the repository secret `STAGING_FLY_API_TOKEN` and the second as `PRODUCTION_FLY_API_TOKEN`.

    _Check:_ both names are listed under Repository secrets.

## Part 9: Finish GitHub

- [ ] **Check the full list.** Open **Settings** → **Secrets and variables** → **Actions**. The repository must have exactly these 112 entries, grouped by type. The rule: a host, port or name is a **Variable** and goes on the **Variables** tab, and a password, key, token or ID is a **Secret** and goes on the **Secrets** tab. GitHub never shows a secret again, so for secrets you only check the names.

    **Variables (84)**

    | No. | Name                                | What it holds                                                                                        | Added in |
    | --- | ----------------------------------- | ---------------------------------------------------------------------------------------------------- | -------- |
    | 1   | `STAGING_VITE_APP_NAME`             | the app name used in the browser title and installation metadata                                     | Part 1   |
    | 2   | `STAGING_VITE_ORG_TYPE`             | the line shown under that name, from `client/.env.example`                                           | Part 1   |
    | 3   | `STAGING_VITE_LS_KEY`               | the prefix of the data the browser saves, from `client/.env.example`                                 | Part 1   |
    | 4   | `STAGING_VITE_TIMEZONE`             | the time zone the app shows, for example `Asia/Kolkata`                                              | Part 1   |
    | 5   | `STAGING_VITE_TOAST_TTL`            | milliseconds each toast stays active, including the Undo window, for example `15000`                 | Part 1   |
    | 6   | `STAGING_VITE_COUNTRY_CODE`         | the phone country code offered first, for example `+91`                                              | Part 1   |
    | 7   | `STAGING_VITE_TIMELINE_TABS`        | how many Timeline tabs can be open, for example `3`                                                  | Part 1   |
    | 8   | `STAGING_VITE_PAGINATION_MAX`       | how many items each list loads at a time, for example `100`                                          | Part 1   |
    | 9   | `PRODUCTION_VITE_APP_NAME`          | the app name used in the browser title and installation metadata                                     | Part 1   |
    | 10  | `PRODUCTION_VITE_ORG_TYPE`          | the line shown under that name, from `client/.env.example`                                           | Part 1   |
    | 11  | `PRODUCTION_VITE_LS_KEY`            | the prefix of the data the browser saves, from `client/.env.example`                                 | Part 1   |
    | 12  | `PRODUCTION_VITE_TIMEZONE`          | the time zone the app shows, for example `Asia/Kolkata`                                              | Part 1   |
    | 13  | `PRODUCTION_VITE_TOAST_TTL`         | milliseconds each toast stays active, including the Undo window, for example `15000`                 | Part 1   |
    | 14  | `PRODUCTION_VITE_COUNTRY_CODE`      | the phone country code offered first, for example `+91`                                              | Part 1   |
    | 15  | `PRODUCTION_VITE_TIMELINE_TABS`     | how many Timeline tabs can be open, for example `3`                                                  | Part 1   |
    | 16  | `PRODUCTION_VITE_PAGINATION_MAX`    | how many items each list loads at a time, for example `100`                                          | Part 1   |
    | 17  | `STAGING_CLIENT_DOMAIN`             | the staging web address, for example `staging.workflow.example.com`                                  | Part 1   |
    | 18  | `PRODUCTION_CLIENT_DOMAIN`          | the production web address, for example `production.workflow.example.com`                            | Part 1   |
    | 19  | `STAGING_FIREBASE_PROJECT_ID`       | the Firebase project id of staging                                                                   | Part 2   |
    | 20  | `PRODUCTION_FIREBASE_PROJECT_ID`    | the Firebase project id of production                                                                | Part 2   |
    | 21  | `STAGING_DB_HOST`                   | the staging Neon pooled host (contains `-pooler`)                                                    | Part 3   |
    | 22  | `STAGING_DB_PORT`                   | `5432`                                                                                               | Part 3   |
    | 23  | `STAGING_DB_DIRECT_HOST`            | the staging Neon direct host                                                                         | Part 3   |
    | 24  | `STAGING_DB_DIRECT_PORT`            | `5432`                                                                                               | Part 3   |
    | 25  | `STAGING_DB_NAME`                   | the database inside the staging branch, usually `neondb`                                             | Part 3   |
    | 26  | `PRODUCTION_DB_HOST`                | the production Neon pooled host (contains `-pooler`)                                                 | Part 3   |
    | 27  | `PRODUCTION_DB_PORT`                | `5432`                                                                                               | Part 3   |
    | 28  | `PRODUCTION_DB_DIRECT_HOST`         | the production Neon direct host                                                                      | Part 3   |
    | 29  | `PRODUCTION_DB_DIRECT_PORT`         | `5432`                                                                                               | Part 3   |
    | 30  | `PRODUCTION_DB_NAME`                | the database inside the production branch, usually `neondb`                                          | Part 3   |
    | 31  | `STAGING_APP_NAME`                  | the sender name and subject of notification emails                                                   | Part 8   |
    | 32  | `STAGING_APP_DEBUG`                 | `false`, no debug output                                                                             | Part 8   |
    | 33  | `STAGING_APP_PORT`                  | `5001`, must equal `internal_port` in the Fly file                                                   | Part 8   |
    | 34  | `STAGING_APP_HTTPS`                 | `true`, the API is served over HTTPS                                                                 | Part 8   |
    | 35  | `STAGING_CLIENT_PORT`               | `443`, the port of the web address                                                                   | Part 8   |
    | 36  | `STAGING_CLIENT_HTTPS`              | `true`, the web address uses HTTPS                                                                   | Part 8   |
    | 37  | `STAGING_JWT_ACCESS_TTL`            | `15m`, how long an access token lasts                                                                | Part 8   |
    | 38  | `STAGING_JWT_REFRESH_TTL`           | `30d`, how long a refresh token lasts                                                                | Part 8   |
    | 39  | `STAGING_DB_SSL`                    | `true`, Neon needs an encrypted connection                                                           | Part 8   |
    | 40  | `STAGING_REDIS_HOST`                | the `.internal` name of the staging Redis app                                                        | Part 8   |
    | 41  | `STAGING_REDIS_PORT`                | `6379`, the port of Redis                                                                            | Part 8   |
    | 42  | `STAGING_REDIS_TLS`                 | `false`, Redis is only reached over Fly's private network                                            | Part 8   |
    | 43  | `STAGING_REDIS_DB`                  | `0`, the Redis database number                                                                       | Part 8   |
    | 44  | `STAGING_REDIS_TTL`                 | `3600`, seconds a cached result stays in Redis                                                       | Part 8   |
    | 45  | `STAGING_RATE_LIMIT_MAX`            | `3600`, API requests one device may make per hour                                                    | Part 8   |
    | 46  | `STAGING_ATTENDANCE_MIN`            | `100`, the minimum number of activity entries a day needs before its attendance result is worked out | Part 8   |
    | 47  | `STAGING_PAGINATION_MAX`            | `100`, how many rows one page of a list returns                                                      | Part 8   |
    | 48  | `STAGING_TIMEZONE`                  | `Asia/Kolkata`, the time zone of the system device and the scheduled jobs                            | Part 8   |
    | 49  | `PRODUCTION_APP_NAME`               | the sender name and subject of notification emails                                                   | Part 8   |
    | 50  | `PRODUCTION_APP_DEBUG`              | `false`, no debug output                                                                             | Part 8   |
    | 51  | `PRODUCTION_APP_PORT`               | `5001`, must equal `internal_port` in the Fly file                                                   | Part 8   |
    | 52  | `PRODUCTION_APP_HTTPS`              | `true`, the API is served over HTTPS                                                                 | Part 8   |
    | 53  | `PRODUCTION_CLIENT_PORT`            | `443`, the port of the web address                                                                   | Part 8   |
    | 54  | `PRODUCTION_CLIENT_HTTPS`           | `true`, the web address uses HTTPS                                                                   | Part 8   |
    | 55  | `PRODUCTION_JWT_ACCESS_TTL`         | `15m`, how long an access token lasts                                                                | Part 8   |
    | 56  | `PRODUCTION_JWT_REFRESH_TTL`        | `30d`, how long a refresh token lasts                                                                | Part 8   |
    | 57  | `PRODUCTION_DB_SSL`                 | `true`, Neon needs an encrypted connection                                                           | Part 8   |
    | 58  | `PRODUCTION_REDIS_HOST`             | the `.internal` name of the production Redis app                                                     | Part 8   |
    | 59  | `PRODUCTION_REDIS_PORT`             | `6379`, the port of Redis                                                                            | Part 8   |
    | 60  | `PRODUCTION_REDIS_TLS`              | `false`, Redis is only reached over Fly's private network                                            | Part 8   |
    | 61  | `PRODUCTION_REDIS_DB`               | `0`, the Redis database number                                                                       | Part 8   |
    | 62  | `PRODUCTION_REDIS_TTL`              | `3600`, seconds a cached result stays in Redis                                                       | Part 8   |
    | 63  | `PRODUCTION_RATE_LIMIT_MAX`         | `3600`, API requests one device may make per hour                                                    | Part 8   |
    | 64  | `PRODUCTION_ATTENDANCE_MIN`         | `100`, the minimum number of activity entries a day needs before its attendance result is worked out | Part 8   |
    | 65  | `PRODUCTION_PAGINATION_MAX`         | `100`, how many rows one page of a list returns                                                      | Part 8   |
    | 66  | `PRODUCTION_TIMEZONE`               | `Asia/Kolkata`, the time zone of the system device and the scheduled jobs                            | Part 8   |
    | 67  | `STAGING_VITE_ORG_NAME`             | the organization name shown on the staging sign-in screen and app bar                                | Part 1   |
    | 68  | `PRODUCTION_VITE_ORG_NAME`          | the organization name shown on the production sign-in screen and app bar                             | Part 1   |
    | 69  | `STAGING_ORG_NAME`                  | the organization name used to sign staging birthday greetings                                        | Part 8   |
    | 70  | `PRODUCTION_ORG_NAME`               | the organization name used to sign production birthday greetings                                     | Part 8   |
    | 71  | `STAGING_REPEATING_MAX`             | `100`, repeating tasks one doer or project may have per frequency                                    | Part 8   |
    | 72  | `PRODUCTION_REPEATING_MAX`          | `100`, repeating tasks one doer or project may have per frequency                                    | Part 8   |
    | 73  | `STAGING_DEVICE_MAX`                | `100`, how many attendance devices the app allows                                                    | Part 8   |
    | 74  | `PRODUCTION_DEVICE_MAX`             | `100`, how many attendance devices the app allows                                                    | Part 8   |
    | 75  | `STAGING_LEADERBOARD_RANKS_MAX`     | `100`, how many people the leaderboard ranks, at least 3                                             | Part 8   |
    | 76  | `PRODUCTION_LEADERBOARD_RANKS_MAX`  | `100`, how many people the leaderboard ranks, at least 3                                             | Part 8   |
    | 77  | `STAGING_LEADERBOARD_DAYS_MAX`      | `100`, how many past days of points count towards the leaderboard                                    | Part 8   |
    | 78  | `PRODUCTION_LEADERBOARD_DAYS_MAX`   | `100`, how many past days of points count towards the leaderboard                                    | Part 8   |
    | 79  | `STAGING_ORPHAN_DELETE_TTL`         | `3600`, seconds an uploaded file that was never saved is kept                                        | Part 8   |
    | 80  | `PRODUCTION_ORPHAN_DELETE_TTL`      | `3600`, seconds an uploaded file that was never saved is kept                                        | Part 8   |
    | 81  | `STAGING_CLOUD_STORAGE_MAX`         | `5`, the largest Storage size in GB the API allows                                                   | Part 8   |
    | 82  | `PRODUCTION_CLOUD_STORAGE_MAX`      | `5`, the largest Storage size in GB the API allows                                                   | Part 8   |
    | 83  | `STAGING_VITE_CLOUD_STORAGE_MAX`    | `5`, the largest Storage size in GB the employee dialog offers                                       | Part 1   |
    | 84  | `PRODUCTION_VITE_CLOUD_STORAGE_MAX` | `5`, the largest Storage size in GB the employee dialog offers                                       | Part 1   |

    **Secrets (28)**

    | No. | Name                                  | What it holds                                                                  | Added in |
    | --- | ------------------------------------- | ------------------------------------------------------------------------------ | -------- |
    | 1   | `STAGING_JWT_ACCESS_SECRET`           | random value that signs the short-lived tokens on staging                      | Part 1   |
    | 2   | `STAGING_JWT_REFRESH_SECRET`          | random value that signs the long-lived tokens on staging                       | Part 1   |
    | 3   | `STAGING_REDIS_PASSWORD`              | random password of the staging Redis app                                       | Part 1   |
    | 4   | `PRODUCTION_JWT_ACCESS_SECRET`        | random value that signs the short-lived tokens on production                   | Part 1   |
    | 5   | `PRODUCTION_JWT_REFRESH_SECRET`       | random value that signs the long-lived tokens on production                    | Part 1   |
    | 6   | `PRODUCTION_REDIS_PASSWORD`           | random password of the production Redis app                                    | Part 1   |
    | 7   | `STAGING_FIREBASE_SERVICE_ACCOUNT`    | the JSON key of the `github-deploy` account in the staging Firebase project    | Part 2   |
    | 8   | `PRODUCTION_FIREBASE_SERVICE_ACCOUNT` | the JSON key of the `github-deploy` account in the production Firebase project | Part 2   |
    | 9   | `STAGING_DB_USER`                     | the staging Neon user (role)                                                   | Part 3   |
    | 10  | `STAGING_DB_PASSWORD`                 | the staging Neon password                                                      | Part 3   |
    | 11  | `PRODUCTION_DB_USER`                  | the production Neon user (role)                                                | Part 3   |
    | 12  | `PRODUCTION_DB_PASSWORD`              | the production Neon password                                                   | Part 3   |
    | 13  | `STAGING_UPSTASH_BLOB_TOKEN`          | the token of the staging Blob bucket                                           | Part 4   |
    | 14  | `PRODUCTION_UPSTASH_BLOB_TOKEN`       | the token of the production Blob bucket                                        | Part 4   |
    | 15  | `STAGING_MAYTAPI_PRODUCT_ID`          | Maytapi product id for staging                                                 | Part 5   |
    | 16  | `STAGING_MAYTAPI_PHONE_ID`            | Maytapi phone id for staging                                                   | Part 5   |
    | 17  | `STAGING_MAYTAPI_API_KEY`             | Maytapi API key for staging                                                    | Part 5   |
    | 18  | `STAGING_GMAIL_EMAIL_ID`              | the Gmail address that sends mail for staging                                  | Part 5   |
    | 19  | `STAGING_GMAIL_APP_KEY`               | the Gmail app password for staging                                             | Part 5   |
    | 20  | `PRODUCTION_MAYTAPI_PRODUCT_ID`       | Maytapi product id for production                                              | Part 5   |
    | 21  | `PRODUCTION_MAYTAPI_PHONE_ID`         | Maytapi phone id for production                                                | Part 5   |
    | 22  | `PRODUCTION_MAYTAPI_API_KEY`          | Maytapi API key for production                                                 | Part 5   |
    | 23  | `PRODUCTION_GMAIL_EMAIL_ID`           | the Gmail address that sends mail for production                               | Part 5   |
    | 24  | `PRODUCTION_GMAIL_APP_KEY`            | the Gmail app password for production                                          | Part 5   |
    | 25  | `STAGING_FLY_REDIS_TOKEN`             | the deploy token of `dwarika-workflow-redis-staging`                           | Part 7   |
    | 26  | `PRODUCTION_FLY_REDIS_TOKEN`          | the deploy token of `dwarika-workflow-redis-production`                        | Part 7   |
    | 27  | `STAGING_FLY_API_TOKEN`               | the deploy token of `dwarika-workflow-api-staging`                             | Part 8   |
    | 28  | `PRODUCTION_FLY_API_TOKEN`            | the deploy token of `dwarika-workflow-api-production`                          | Part 8   |

    _Check:_ the **Variables** tab lists 84 names and the **Secrets** tab lists 28. Do not add anything else: the app key is made by the pipeline. If a value is missing or empty, the first deploy stops and names it. From now on every push to `development` deploys to staging.

## Part 10: Launch staging

- [ ] **Run the staging pipeline for the first time.** On GitHub open **Actions** → **Staging** (in the list on the left) → **Run workflow**, keep the branch `development` and click the green **Run workflow** button. A manual run deploys all three parts, and this is the first time the staging Redis and API are deployed. The `redis` job gives Redis its password. The `api` job sets the API's secrets from GitHub, then Fly builds the image on its own builder, moves any Chainlist files still at old storage keys and runs the database migrations in a temporary machine (the release command `npm run release`, which runs `npm run files:move`, then `npm run db:deploy` against the direct Neon host, then `npm run files:queue` to convert file deletions queued in the old format) and starts the API. Once the new API is live, the job deletes the old copies of the Chainlist files it moved (`npm run files:clean`, which only deletes a copy after checking its new copy) and drops the Checklists, Chainlists, Pipelines and Employees caches once (`npm run cache:drop`). The `web` job builds alongside the API and Redis, then deploys its successful build directly to Firebase.

    _Check:_ the `changes` job prints `Deploy: web=true api=true redis=true`, and the jobs `redis`, `api` and `web` all finish green, usually within 5 to 10 minutes. If the `api` job lists names that are empty or missing, add them under Secrets or Variables and run the workflow again. For any other failure open the log and look in Troubleshooting. From now on every push or merged pull request on `development` deploys the changed folders to staging.

- [ ] **Check staging Redis and the API.** The scheduled jobs run inside the API process, so each app must have exactly one machine. The pipeline passes `--ha=false` to make sure of that.

    ```sh
    fly status -a dwarika-workflow-redis-staging
    fly status -a dwarika-workflow-api-staging
    curl https://dwarika-workflow-api-staging.fly.dev/health
    ```

    _Check:_ each app lists exactly one machine, started, with its check passing, and `curl` prints `{"success":true,"message":"Server is healthy."}`. `fly logs -a dwarika-workflow-redis-staging` shows `Ready to accept connections`, and `fly logs -a dwarika-workflow-api-staging` shows `PostgreSQL Ready`, `Redis Ready: dwarika-workflow-redis-staging.internal:6379` and `Server Ready`. If an app lists two machines, run `fly scale count 1 -a <app>`.

- [ ] **Seed staging with test users.** The seed creates the people listed at the top of `server/prisma/prisma.seed.ts` (sign-in is by phone number and OTP), plus the weeks, holidays and the system device. For staging use only your own phone number and email: edit that list first if it names real people, because staging sends real messages (Part 5). It is safe to run again, because it updates by phone number. `TIMEZONE` is stored on the system device, so use the same value as the `STAGING_TIMEZONE` variable. It runs on your computer against the direct Neon host of the **staging** branch. Copy the host, user and database name again from Neon's **Connect** box, because GitHub does not show them. The shell asks for the password and keeps it only in this terminal. From the repository root (run `npm ci` in `server/` first if you never installed its packages):

    ```sh
    cd server
    read -rsp "Staging Neon password: " DB_PASSWORD; echo; export DB_PASSWORD
    DB_DIRECT_HOST=<staging direct host> DB_DIRECT_PORT=5432 DB_USER=<staging user> DB_NAME=<staging database name> DB_SSL=true TIMEZONE=Asia/Kolkata npm run db:seed
    unset DB_PASSWORD
    ```

    _Check:_ it prints `[Seed] Employee upserted` lines and ends with `[Seed] System device upserted`, without an error.

- [ ] **Check the staging web domain.** In the staging Firebase project, Hosting should show the staging web address as **Connected**. If it is still pending, carry on: the site opens at that address as soon as it turns.

- [ ] **Ask Fly for the staging API certificate.** From `server/`:

    ```sh
    export STAGING_DOMAIN=<staging web address>
    fly certs add api.$STAGING_DOMAIN -a dwarika-workflow-api-staging
    fly certs setup api.$STAGING_DOMAIN -a dwarika-workflow-api-staging
    ```

    The second command lists the DNS options Fly accepts. Use the CNAME option. Its target belongs to this certificate and looks like `<code>.dwarika-workflow-api-staging.fly.dev`, so copy it from the output instead of typing it.

- [ ] **Add the CNAME at GoDaddy.** Follow _Adding a DNS record at GoDaddy_ in the Reference, with Type `CNAME`, the staging API name as Name and the CNAME target from that output as Value. Fly may also list an `_acme-challenge` CNAME. It is optional, because it only serves wildcard certificates and issuing the certificate before traffic arrives, so you can skip it.

- [ ] **Wait for the certificate.**

    ```sh
    fly certs check api.$STAGING_DOMAIN -a dwarika-workflow-api-staging
    ```

    Repeat every few minutes. DNS usually works within minutes. GoDaddy says it can take up to 48 hours.

    _Check:_ the certificate shows as issued, and `curl https://api.$STAGING_DOMAIN/health` prints `{"success":true,"message":"Server is healthy."}`.

- [ ] **Test the app on staging.** Go to the staging web address and sign in with a phone number from the seed. The OTP arrives on WhatsApp or by email. This is where you test what you changed before it goes live.

    _Check:_ all of these work:
    - the dashboard loads and the browser console shows no CORS or cookie errors
    - open the app in two browsers: a change in one appears in the other without a reload (live updates)
    - upload a photo or PDF, reload and open it again (Upstash Blob)
    - `fly logs -a dwarika-workflow-api-staging` shows no errors

## Part 11: Promote to production

Production is only ever deployed by the **Production** workflow. When you start it by hand, it takes the commit of the newest green **Staging** run, so you release exactly what you tested, and it builds that commit again with the production values. A `Release-N` tag starts it too (see _How releases work_ in the Reference).

- [ ] **Check what you are releasing.** Open **Actions** → **Staging** and look at the newest green run: its commit is the one the promotion will use. Make sure you tested that commit on staging (Part 10).

- [ ] **Run the Production workflow.** Open **Actions** → **Production** (in the list on the left) → **Run workflow**, keep the branch `development`, leave **everything** unticked and click the green **Run workflow** button. The first run deploys all three parts, because production has no earlier release.

    _Check:_ the `source` job's summary names the commit it promotes, the `changes` job prints `Deploy: web=true api=true redis=true`, and the jobs `redis`, `api` and `web` all finish green, usually within 5 to 10 minutes. If the `source` job says no successful staging deploy was found, finish Part 10 first.

- [ ] **Check production Redis and the API.**

    ```sh
    fly status -a dwarika-workflow-redis-production
    fly status -a dwarika-workflow-api-production
    curl https://dwarika-workflow-api-production.fly.dev/health
    ```

    _Check:_ each app lists exactly one machine, started, with its check passing, and `curl` prints `{"success":true,"message":"Server is healthy."}`. `fly logs -a dwarika-workflow-redis-production` shows `Ready to accept connections`, and `fly logs -a dwarika-workflow-api-production` shows `PostgreSQL Ready`, `Redis Ready: dwarika-workflow-redis-production.internal:6379` and `Server Ready`. If an app lists two machines, run `fly scale count 1 -a <app>`.

- [ ] **Seed production with the real users.** Same command as in Part 10, now with the **production** branch's values and the people you really want: edit the list at the top of `server/prisma/prisma.seed.ts` first if needed. `TIMEZONE` must match the `PRODUCTION_TIMEZONE` variable. From the repository root:

    ```sh
    cd server
    read -rsp "Production Neon password: " DB_PASSWORD; echo; export DB_PASSWORD
    DB_DIRECT_HOST=<production direct host> DB_DIRECT_PORT=5432 DB_USER=<production user> DB_NAME=<production database name> DB_SSL=true TIMEZONE=Asia/Kolkata npm run db:seed
    unset DB_PASSWORD
    ```

    _Check:_ it prints `[Seed] Employee upserted` lines and ends with `[Seed] System device upserted`, without an error.

- [ ] **Check the production web domain.** In the production Firebase project, Hosting should show the production web address as **Connected**. If it is still pending, carry on.

- [ ] **Ask Fly for the production API certificate.** From `server/`:

    ```sh
    export PRODUCTION_DOMAIN=<production web address>
    fly certs add api.$PRODUCTION_DOMAIN -a dwarika-workflow-api-production
    fly certs setup api.$PRODUCTION_DOMAIN -a dwarika-workflow-api-production
    ```

    The second command lists the DNS options Fly accepts. Use the CNAME option. Its target belongs to this certificate and looks like `<code>.dwarika-workflow-api-production.fly.dev`, so copy it from the output instead of typing it.

- [ ] **Add the CNAME at GoDaddy.** Follow _Adding a DNS record at GoDaddy_ in the Reference, with Type `CNAME`, the production API name as Name and the CNAME target from that output as Value.

- [ ] **Wait for the certificate.**

    ```sh
    fly certs check api.$PRODUCTION_DOMAIN -a dwarika-workflow-api-production
    ```

    _Check:_ the certificate shows as issued, and `curl https://api.$PRODUCTION_DOMAIN/health` prints `{"success":true,"message":"Server is healthy."}`.

- [ ] **Open the live app.** Go to the production web address and sign in with a phone number from the seed.

    _Check:_ all of these work:
    - the dashboard loads and the browser console shows no CORS or cookie errors
    - upload a photo or PDF, reload and open it again (Upstash Blob)
    - `fly logs -a dwarika-workflow-api-production` shows no errors

From now on every release is the same: merge to `development`, test on staging, then click **Production** or push a `Release-N` tag (see _How releases work_ in the Reference).

## Part 12: Afterwards

- [ ] **Add an uptime monitor.** Create a free monitor (for example UptimeRobot) for `https://api.<production web address>/health` every 5 minutes with an email alert.
- [ ] **Add your attendance devices** to production if you use them. In the app open **Attendance** → **Devices** and tap **+**. _Check:_ the device is listed under **Devices**.
- [ ] **Look at the first bills after a week** (Fly, Neon, Upstash). The expected amounts are in Costs below.
- [ ] **Delete the files of the old Google Cloud setup** if you do not use them locally: `cloudrun/`, `pgbouncer/` and `docker-compose.yml`.
- [ ] **Enable Redis TLS later.** Start in staging. Add a TLS listener on port `6380` with a certificate for the Redis `.internal` hostname, and configure the API to trust its issuing CA. Then set `STAGING_REDIS_PORT=6380` and `STAGING_REDIS_TLS=true`. Once the API passes `/health`, move the Redis health check to port `6380` and close the plaintext listener.

## Reference

### Adding a secret or a variable

1. On GitHub open **Settings** → **Secrets and variables** → **Actions**.
2. For a secret open the **Secrets** tab and click **New repository secret**. For a variable open the **Variables** tab and click **New repository variable**.
3. Type the **Name** exactly as written in this guide, in capitals. Put the value in the **Secret** (or **Value**) box, with nothing before or after it. Click **Add secret** (or **Add variable**).
4. A saved secret cannot be read again, not even by you. To change one, click the pencil next to it and paste the new value. A variable can be read and edited. A name cannot be changed: delete the entry and add it again.
5. After changing a secret or a variable, run the workflow of that environment by hand (**Staging**, or **Production** with **everything** ticked) so that Fly and the web app get the new value.

### Adding a DNS record at GoDaddy

1. Sign in to GoDaddy and go to **Domain Portfolio** → the domain you bought → its **DNS** tab.
2. Click **Add New Record**. Choose the **Type**, fill in **Name**, **Value** and **TTL** (the default is fine), then save.
3. **Name** is the host part without the domain you bought. If you bought `example.com`, production is `production.workflow.example.com` and staging `staging.workflow.example.com`, the web names are `production.workflow` and `staging.workflow`, and the API names are `api.production.workflow` and `api.staging.workflow`. If a web address is `example.com` itself, use `@` for the web and `api` for the API.
4. Delete any older record with the same name that points somewhere else, such as an old A or CNAME record or a "Parked" record. A CNAME cannot share its name with another record, and Firebase wants other A, AAAA and CNAME records for its name gone.
5. A new record usually works within minutes. GoDaddy says it can take up to 48 hours.

The records you end up with, for each environment:

| Type                              | Name          | Value                                                                                      |
| --------------------------------- | ------------- | ------------------------------------------------------------------------------------------ |
| TXT, plus A and AAAA or one CNAME | that web name | as shown by that environment's Firebase project (a CNAME points to `<project id>.web.app`) |
| CNAME                             | that API name | the CNAME target that `fly certs setup` prints for that API name                           |

### How releases work

The three deployment workflows are **Staging** (`deploy.yml`), **Production** (`promote.yml`), and **Target** (`deploy-target.yml`). Staging and Production call Target with the settings for their environment. The separate **Verify** workflow runs the checks.

1. **Merge to `development`.** Every push (a merge is one) runs **Staging**. It works out which folders changed since its last successful run and deploys only those.
2. **Test on staging.** Open the staging web address and try what you changed.
3. **Run Production or push a release tag.** The button takes the commit of the newest green **Staging** run (not necessarily the newest commit), builds it again with the production names and deploys the folders that changed since the last release. Tick **everything** to deploy all three parts again, for example after changing a secret.

A release tag is named `Release-` and a number, for example `Release-3`. Other spellings, such as `release-3` or `Release-3a`, start nothing. Pushing one starts two runs for the tagged commit:

- **Staging** deploys that commit. If that commit already had a green staging run, it deploys nothing and finishes green.
- **Production** waits for a green staging run of that commit, then deploys it to production. If staging fails or is cancelled, production is left alone.

The tagged commit must be on `development` and must already contain this release-tag setup, because GitHub runs the workflow files of the tagged commit.

| Changed                | Job   | What it does                                                                         |
| ---------------------- | ----- | ------------------------------------------------------------------------------------ |
| `server/` or `client/` | api   | Set the Fly secrets from GitHub plus a new app key, Docker build, then deploy to Fly |
| `server/` or `client/` | web   | Build React and deploy the successful build directly to Firebase                     |
| `redis/`               | redis | Set the Redis password from GitHub, Docker build, then deploy to Fly                 |

Changes to the client or server trigger both builds with the same generated app key. Firebase can publish before the API finishes. The new web app can authenticate once the API serves the matching key. A change outside those folders deploys nothing, and neither does a change to the workflows themselves. Running **Staging** by hand deploys all three parts. A job fails with a clear message if a domain variable is empty or is not a bare lowercase domain.

The web app needs a rebuild for each environment, because it carries its own API address and app key. That is why production is built again from the tested commit instead of copying the staging build. To undo a release, revert the commit on `development`, let staging deploy it, test, and promote again.

After change detection, all selected build jobs start independently. For a few minutes after the API restarts, a page that was loaded before the deploy is rejected until it is reloaded (see Notes). The deploys do not wait for the Verify workflow either.

The web app is static, so it can only take its settings at build time: the `web` job builds it with that environment's `VITE_` variables, the app key generated for the run and `https://api.` followed by that environment's web address as the API address. The commit id shown in the app comes from git.

### How the API gets its configuration

The image holds no configuration. A container gets its variables from these places, all injected when it starts:

| Source                                                     | Holds                                                                                                          | Changed by                                   |
| ---------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| `[env]` in `server/fly.toml` and `server/fly.staging.toml` | only `NODE_ENV`                                                                                                | editing the file, then an API deploy         |
| GitHub `STAGING_` and `PRODUCTION_` secrets and variables  | every other setting, per environment: database, JWT, Redis, Upstash, WhatsApp, Gmail, domain, ports and limits | editing the entry, then running the workflow |
| The pipeline, every deploy                                 | `APP_KEY` (and `VITE_APP_KEY` in the web build)                                                                | nothing: it is new on every deploy           |

`server/fly.staging.toml` and `redis/fly.staging.toml` are copies of the production files that differ only in the app names. When you change one file, make the same change in its twin.

Before every API deploy the `api` job runs `flyctl secrets set --stage` with the values of those entries plus `CLIENT_DOMAIN` (the web address) and a new `APP_KEY`, and the deploy that follows starts the new machine with them in its environment. It stops with a message naming every secret or variable that is empty or missing. A value you remove from GitHub stays in Fly until you run `fly secrets unset`. If a step that sets secrets is refused, the deploy token cannot set secrets: create the tokens with `fly tokens create org` instead (the Redis ones too).

### Redis and its volume

The volume holds Redis's append-only file, synced every second, so a restart keeps the data: users stay signed in, queued WhatsApp and email notifications survive and the caches stay filled. A crash loses at most about a second of writes. The API's own deploys do not touch Redis. The pipeline redeploys Redis only when something in `redis/` changes, and it sets its password from the `_REDIS_PASSWORD` secret of that environment. A Redis deploy stops it for a few seconds, and every API request waits or fails meanwhile because each one checks Redis, so promote such changes at a quiet time.

A volume lives on one host's disk and is not replicated. If that host dies, Redis stays down until you restore the newest snapshot (up to a day old) into a new volume, as Fly's volume docs describe: `fly volumes snapshots list <volume-id>`, then `fly volumes create redis_data --region sin --snapshot-id <snapshot-id> -a <redis app>`. Anyone who signed in after that snapshot has to sign in again.

### Neon

Neon sleeps after 5 minutes without queries, and the hourly jobs wake it, so it is awake about 396 hours a month. The first request after a sleep is a fraction of a second slower. The app waits up to 15 seconds for a connection and 10 seconds for a transaction to start, so it rides that out. The API uses the pooled host for normal work and the direct host only for migrations. A migration therefore runs on staging first, against test data, before it ever reaches production.

Staging is a branch of the same project, so its schema starts out identical to production and each branch scales to zero on its own. Never use **Reset from parent** on `staging` once production holds real data: it would copy real people's phone numbers into staging, and staging sends real WhatsApp messages and emails. If you want production-like data on staging, create a schema-only branch instead.

### Attendance devices

Each device stores the API address it is given when you add it with **Add device**, and it posts its scans there. The **Edit** dialog cannot change that address. If you ever change a web address, the devices have to be removed and added again, and the database refuses to remove a device that already has attendance records. Settle the domains before the devices collect history, and add devices to production only.

### The Verify workflow

`Verify` (`.github/workflows/verify.yml`) runs on pull requests and on every push. It is red today, for reasons that have nothing to do with hosting, and the deploy does not wait for it:

- the client type check reports 9 errors in four test files (`chosenDoerPlannedAt`, `markdownWorker`, `progressiveRowScheduler` and `stepCardTraits`)
- the workflow gives the server tests only a few of the variables the app reads (no `REDIS_DB`, `REDIS_TTL`, `PAGINATION_MAX` and others), so about 30 tests fail
- with every variable set, 5 integration tests still fail, because they expect data that only a developer's own database has: three employees, an employee without write access, and certain holidays

Fixing these is a separate job. Do not make `Verify` a required check until it is green.

### Costs

Expected monthly bill of **production** for 100 users working 12 hours a day, with everything in Singapore:

| Item                      | Per month  | Note                                                                          |
| ------------------------- | ---------- | ----------------------------------------------------------------------------- |
| Neon Launch               | $10.51     | about 99 compute-hours because it sleeps when idle; always on would be $19.36 |
| API machine on Fly        | $6.24      | $4.68 for the machine and $1.56 for about 39 GB of traffic                    |
| Redis machine and disk    | $2.93      | $2.78 for the machine and $0.15 for the 1 GB volume                           |
| Upstash Blob              | $0.30      | in month 1; it grows by about $0.17 a month as files grow 100 GB a year       |
| Firebase, GitHub, Actions | $0         |                                                                               |
| **Total**                 | **$19.98** | about $21.81 after a year and $25.81 after three years (300 GB of files)      |

**Staging** is meant for 5 to 10 testers, while production is sized for about 50 users, so it is kept small: about $9 a month. Its API and Redis machines are the same sizes as production's and run all the time, like production (`auto_stop_machines = 'off'` and `min_machines_running = 1` in `server/fly.staging.toml`): about $4.68 for the API and $2.93 for Redis with its 1 GB volume (Fly's smallest size). The API's hourly jobs wake the staging database every hour, so Neon adds about $1.60 even on days nobody tests. Upstash adds cents.

The numbers are estimates from the price pages. Heavy file downloads add Fly traffic costs: about $5.50 a month if 150 GB of files are downloaded.

### Troubleshooting

| What you see                                                       | Likely cause                                                                        | What to do                                                                                                   |
| ------------------------------------------------------------------ | ----------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| The API deploy fails in the release command                        | wrong Neon values, or the database was asleep                                       | repeat the sign-in test in Part 3, fix the `_DB_` secrets and variables, run the workflow                    |
| API log shows `Redis Error` with NOAUTH or WRONGPASS               | a `_REDIS_PASSWORD` secret was changed and only one of the two apps was deployed    | run the workflow of that environment with everything ticked (or **Staging** by hand)                         |
| API log shows `ENOTFOUND` for a `.internal` Redis name             | Redis stopped, renamed or in another organization                                   | run `fly status -a <redis app>` and check `REDIS_HOST` in the matching `server/fly*.toml`                    |
| The browser shows a CORS or cookie error                           | the `_CLIENT_DOMAIN` variable is not the address you opened                         | check the variable and `fly secrets list -a <api app>` for `CLIENT_DOMAIN`                                   |
| Sign-in fails only after you used the other environment            | one web address sits under the other, so their cookies mix                          | make sure neither web address is a subdomain of the other (Part 1)                                           |
| Every request is rejected                                          | the page was loaded before the last deploy, or web and api came from different runs | reload the page; if it stays, run the workflow so both are rebuilt together                                  |
| A job stops at once with a `_CLIENT_DOMAIN` message                | the variable is empty, or has `https://`, capitals or a `/`                         | fix it under Variables                                                                                       |
| A job says the action is not allowed                               | the organization restricts third-party actions                                      | allow them under Settings → Actions → General (Part 1)                                                       |
| The `api` or `redis` job cannot set secrets                        | a Fly deploy token may not set secrets, or it is wrong                              | check the `_FLY_API_TOKEN` and `_FLY_REDIS_TOKEN` secrets, or create them with `fly tokens create org`       |
| The `web` job gets a 403 from Firebase                             | the service account lacks a role, or the project id is wrong                        | check the `_FIREBASE_PROJECT_ID` variable and add the role `Cloud Run Viewer` to the account                 |
| Google refuses to create the JSON key                              | an organization policy blocks service account keys                                  | ask your Google Cloud admin to allow keys for this project                                                   |
| The `api` job stops and lists names                                | a secret or variable is empty or missing (the message names it)                     | add it under Secrets or Variables, then run the workflow                                                     |
| Promote says no successful staging deploy was found                | **Staging** never finished green                                                    | run **Staging** by hand and wait for it to pass                                                              |
| Promote says staging was not deployed for a commit                 | that commit's **Staging** run failed or was cancelled                               | fix the cause and re-run that run; when it is green, re-run **Production**                                   |
| A run says the tag is not on the development branch                | the tagged commit has not been pushed to `development`                              | push `development`, then re-run **Staging** and **Production** for the tag                                   |
| Pushing a tag started nothing                                      | the name is not `Release-` and a number, or the commit is older than this setup     | use a name like `Release-3`, on a commit that contains the release-tag workflows                             |
| Production does not show my newest commit                          | Promote releases the commit of the newest green staging run, not the newest commit  | wait for staging to deploy and pass, then promote again                                                      |
| Nothing deployed after a push                                      | only changed folders deploy                                                         | run **Staging** by hand                                                                                      |
| `fly status` lists two machines                                    | the app was deployed by hand without `--ha=false`                                   | run `fly scale count 1 -a <app>`                                                                             |
| The API restarts during big uploads                                | the 512 MB machine runs out of memory                                               | set `memory = '1gb'` under `[[vm]]` in both `server/fly*.toml` files (about $3 more a month) and deploy      |
| The API stops at boot and its log says `token: unsupported format` | an `_UPSTASH_BLOB_TOKEN` secret is not the whole token                              | copy the token again from the bucket page, create the secret again with the same name, then run the workflow |
| Files disappear after a deploy                                     | an `_UPSTASH_BLOB_TOKEN` secret is missing, so files went to local disk             | set the secret and run the workflow; files saved in the meantime are lost                                    |
| Firebase keeps the domain pending                                  | the TXT record is missing or an old record is left                                  | check the records at GoDaddy                                                                                 |

### Notes

- `/metrics` is public, as before.
- This guide starts with empty databases and no files.
- A page that was open during a deploy keeps the old app key and gets "Invalid or missing app certificate" until it is reloaded. The key is not a secret: it is part of the public web app, so it only keeps casual traffic out.
- To change the JWT secrets of an environment, create its `_JWT_ACCESS_SECRET` and `_JWT_REFRESH_SECRET` again with new random values (the command in Part 1), then run the workflow of that environment. Everyone on that environment has to sign in again. To change a Redis password, create its `_REDIS_PASSWORD` again and run the workflow: both apps of that environment get the new one. `APP_KEY` changes by itself on every deploy.
- PDFs are stored as uploaded: the image has no Ghostscript, so the compression step quietly falls back. Photos are still resized to 1600 px WebP. To compress PDFs, install `ghostscript` in the runtime stage of `server/Dockerfile`.
- Upstash Blob is the newest part of this stack. Its SDK is version 0.0.10, and here it has only been loaded with a placeholder token, never used against the real service. The upload check in Part 10, on staging, is the first real test.
- The Docker build and `npm ci` need the lockfiles, so `package-lock.json` files are tracked. Commit the updated lockfile whenever you change a dependency.
