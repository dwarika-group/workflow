The architecture separates client state, business rules, durable records, cached data, and file storage. Each layer can be developed and deployed around its own responsibilities.

---

# Chapter 1 — The Five Parts of the App

The app has four core tiers for everyday records. Counting the file bucket as a separate storage tier brings the total to five.

| Tier               | What it does                                                                                                                                                                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Client**         | The progressive web app built with React that you can open in a browser or install on your home screen. It shows forms and lists, remembers preferences, and uses IndexedDB for saved records and queued actions. Firebase Hosting serves the web app. |
| **Server**         | The Node.js and Express API on Fly.io. It checks who is making a request, applies the business rules, and returns the result. It also runs background jobs.                                                                                            |
| **Redis**          | A fast store on Fly.io that the server uses for cached lists and reports, session state, rate limits, and queues for notifications and file deletions.                                                                                                 |
| **PostgreSQL**     | The database on Neon. It keeps durable records such as tasks, employees, attendance punches, and daily Leaderboard points. The server uses Prisma to query it and migrations to change its structure.                                                  |
| **Object storage** | Upstash Blob stores uploaded files such as form attachments and profile photos. The database keeps the information that connects a file to its record. The API checks access when serving protected files.                                             |

An **Android app** turns a phone into an attendance device. You download it from the device dialog in Attendance, and it talks to the same server.

The client talks to the server. The server chooses which stores it needs for each request. For example, opening a cached task list can use Redis, while recording a new task requires a database write. Uploading a file also involves the bucket.

---

# Chapter 2 — Application Boundaries and Data Flow

## 2.1 On the Client

The client follows **Model–View–ViewModel (MVVM)**. Models define data and transformation rules, ViewModels coordinate state and service calls, and views render that state. Feature modules and submodules own their domain logic, while shared clients and registries provide API access, caching, and live updates.

## 2.2 On the Server

The backend follows **Model–View–Controller–Service (MVCS)**. Routes and middleware check access and validate the request. From there, each part has a specific job.

| Part           | What it does for a Checklist task                                                     |
| -------------- | ------------------------------------------------------------------------------------- |
| **Controller** | Receives the request, calls the service, and sends back the result.                   |
| **Service**    | Applies the assignment and due-date rules and coordinates the save and cache refresh. |
| **Model**      | Reads and writes the database using Prisma.                                           |
| **View**       | Shapes database data into the response the app expects.                               |

The backend is also feature-based. For example, Checklists has separate Unplanned, Repeating, and Delegated submodules. Both sides use **TypeScript** to catch mismatched data shapes and function calls during development. The server also checks incoming data at runtime with **Zod**, because an API request can come from any client.

## 2.3 Transactions and Event Delivery

The client can apply a pending change locally before sending it. PostgreSQL transactions let related writes succeed or roll back together. After a successful write, the server invalidates affected caches and uses **Socket.IO** to notify connected clients. Checklists, Chainlists, and Pipelines scope those notifications using the same module access and record visibility rules as their APIs.

Background workers run scheduled and batch work outside the request path. Redis-backed queues separate notification delivery and physical file deletion from the writes that schedule them. The deletion worker retries storage errors and checks whether another form still references an attachment before removing it.

---

# Chapter 3 — Why Lists and Reports Load Quickly

The API uses **Redis** to serve repeated reads. On a cache miss, it rebuilds the result from PostgreSQL. Where reads use revisioned keys, a write advances the revision so later requests use a fresh key, even if an earlier read is still finishing. Concurrent misses for the same key can share a database read within one API process. Varying cache lifetimes spreads repopulation work over time. The client uses **IndexedDB** for local list snapshots and reconciles them with fresh responses.

Records in other modules refer to employees by ID. Those screens use the shared Employees registry for names, designations and photos, so an edit to a profile can update every screen that displays it. Timetables has a shared registry too. Attendance, Checklists and Chainlists use it for availability.

An **index** gives PostgreSQL a faster way to find rows. The app uses several kinds.

| Technique                     | Where it helps                                                                                                                         |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **Primary and unique keys**   | Find a record by ID and prevent duplicates. The Leaderboard allows one points row per employee per day.                                |
| **Compound indexes**          | Look up records by several fields together. Attendance can find records for one employee and device across a date range.               |
| **Date and ordering indexes** | Narrow a report to a period or help return rows in order. Performance uses dates to find the task and attendance records for a report. |

Search splits a query into words and keeps quoted phrases together. A record can match any term across its searchable fields. Employees and Timetables use the shared matcher on their local registries. Checklists matches terms in PostgreSQL and indexes task dates. Chainlists and Pipelines build searchable fields for the current access scope, then match terms in PostgreSQL using a trigram index. Redis stores recent search results. IndexedDB stores regular list pages for offline viewing.

---

# Chapter 4 — Sign-In, Permissions, and Files

After you verify a sign-in code, the server issues two signed **JSON Web Tokens (JWTs)**. A short-lived **access token** accompanies protected requests. A longer-lived **refresh token** lets the server issue another access token while the session is valid. The browser sends the tokens in **HttpOnly cookies**, which keeps page scripts from reading them. Redis tracks refresh sessions so the server can revoke them when you sign out. The server determines whether either token has expired. The configured refresh lifetime is applied consistently to the token, cookies and Redis entry. Temporary server failures and rate limits defer renewal. Each token names who it is for, so a token made for one part of the app is refused by the others.

An attendance device signs in on its own. Previewing a device in Attendance shows a pairing code as a QR code that lasts 5 minutes. The device scans it and receives its own access and refresh tokens. The server keeps one refresh session per device, so pairing again disconnects the old device.

A valid session identifies the account. Server-side permission checks determine which operations and records that account can access. Requests that change data also use a **CSRF check**, which helps prevent another site from sending unwanted actions through a signed-in browser.

Object storage holds file contents, while database records hold references. The API checks record access when a client requests a protected file.

---

# Chapter 5 — From a Code Change to a Release

The CI/CD pipeline uses GitHub Actions to verify changes and deliver them to separate environments.

1. **Test the code.** Vitest runs tests for the client and server. Unit tests exercise individual rules. Integration tests run workflows against PostgreSQL and Redis, such as checking that a Read user receives the correct response from a Write-only route.
2. **Verify the change.** The **Verify** workflow runs formatting, TypeScript, linting, and tests. It starts PostgreSQL and Redis and applies the database migrations.
3. **Deploy to staging.** The **Staging** workflow deploys updates on the development branch to a separate environment where the web app, API, database, Redis, and file storage can be exercised together.
4. **Promote to production.** The **Production** workflow promotes a commit that deployed successfully to staging. A release tag can start the release process too. **Staging** and **Production** both call **Target**, the workflow that runs the deployment steps. Database migrations run when the API is deployed. Target compares the commit with the last successful deploy and skips parts that did not change. The web app and API always deploy together. When the Android app changes, Target builds and signs it and uploads it to file storage, where the device dialog downloads it.

Staging and production use separate configuration and credentials. The build number in the app identifies the source commit behind the installed build. The API's health check at `/health` reports its version, uptime and whether the database, Redis, file storage and background jobs are working.
