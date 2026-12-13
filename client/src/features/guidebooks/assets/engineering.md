Follow a Checklist task from the moment you tap **Save** to the moment it appears on a colleague’s screen. The same journey explains how the app stores files, checks permissions, and ships updates.

---

# Chapter 1 — The Five Parts of the App

The app has four core tiers for everyday records. Counting the file bucket as a separate storage tier brings the total to five.

| Tier | What it does |
| --- | --- |
| **Client** | The progressive web app built with React that you can open in a browser or install on your home screen. It shows forms and lists, remembers preferences, and uses IndexedDB for saved records and queued actions. Firebase Hosting serves the web app. |
| **Server** | The Node.js and Express API on Fly.io. It checks who is making a request, applies the business rules, and returns the result. It also runs background jobs. |
| **Redis** | A fast store the server uses for cached lists and reports, session state, rate limits, and the notification queue. |
| **PostgreSQL** | The database on Neon. It keeps durable records such as tasks, employees, attendance punches, and daily Leaderboard points. The server uses Prisma to query it and migrations to change its structure. |
| **Object storage** | Upstash Blob stores uploaded files such as form attachments and profile photos. The database keeps the information that connects a file to its record. The API checks access when serving protected files. |

The client talks to the server. The server chooses which stores it needs for each request. For example, opening a cached task list can use Redis, while recording a new task requires a database write. Uploading a file also involves the bucket.

---

# Chapter 2 — From a Tap to a Saved Task

## 2.1 On the Client

The frontend follows **Model–View–ViewModel (MVVM)**. In Checklists, the **View** renders the form, cards, and buttons. The **ViewModel** handles interaction and screen state, such as what to show during the Undo countdown. The **Model** defines the data and rules the screen uses, such as how to order cards. A service sends the request to the API.

The frontend is feature-based. Checklists, Attendance, and Performance have their own folders. The same applies to submodules such as Leaderboard, while shared controls such as dialogs and pickers are reused across features.

## 2.2 On the Server

The backend follows **Model–View–Controller–Service (MVCS)**. Routes and middleware check access and validate the request. From there, each part has a specific job.

| Part | What it does for a Checklist task |
| --- | --- |
| **Controller** | Receives the request, calls the service, and sends back the result. |
| **Service** | Applies the assignment and due-date rules and coordinates the save and cache refresh. |
| **Model** | Reads and writes the database using Prisma. |
| **View** | Shapes database data into the response the app expects. |

The backend is also feature-based. For example, Checklists has separate Unplanned, Repeating, and Delegated submodules. Both sides use **TypeScript** to catch mismatched data shapes and function calls during development. The server also checks incoming data at runtime with **Zod**, because an API request can come from any client.

## 2.3 When the Change Reaches Other People

For actions that offer **Undo**, the app can show the change on your device before sending it. If you undo it during the countdown, the preview is reversed. If the change goes through, the server saves it and invalidates the cached data it affected. A database transaction lets related changes succeed or roll back together. **Socket.IO** carries live updates to connected clients. For Checklists, Chainlists, and Pipelines, the server limits recipients using the same module access and record visibility rules as the API.

Background jobs handle work that happens later. Examples include scheduled broadcasts, task reminders, and the nightly calculation of daily Leaderboard points. Outgoing messages go through a Redis-backed notification queue so delivery can happen separately from the original request.

---

# Chapter 3 — Why Lists and Reports Load Quickly

A **cache** keeps a copy of a recent result. If Redis has what the server needs, the server can reuse it. Otherwise, the server rebuilds the result from PostgreSQL. When data changes, the server clears the affected cache or changes its revision so the next request uses fresh data. The browser has its own cache in **IndexedDB**. A screen can show records saved on that device while it loads newer data.

Records in other modules refer to employees by ID. Those screens use the shared Employees registry for names, designations and photos, so an edit to a profile can update every screen that displays it. Timetables has a shared registry too. Attendance, Checklists and Chainlists use it for availability.

An **index** gives PostgreSQL a faster way to find rows. The app uses several kinds.

| Technique | Where it helps |
| --- | --- |
| **Primary and unique keys** | Find a record by ID and prevent duplicates. The Leaderboard allows one points row per employee per day. |
| **Compound indexes** | Look up records by several fields together. Attendance can find records for one employee and device across a date range. |
| **Date and ordering indexes** | Narrow a report to a period or help return rows in order. Performance uses dates to find the task and attendance records for a report. |

Many searches match individual words across several fields. For example, Workspace can match a word in a step name and another word in a doer’s designation. Checklists matches terms in PostgreSQL and indexes task dates. Chainlists and Pipelines build searchable fields for the current access scope, then match terms in PostgreSQL using a trigram index. Redis stores recent search results. IndexedDB stores regular list pages for offline viewing.

---

# Chapter 4 — Sign-In, Permissions, and Files

After you verify a sign-in code, the server issues two signed **JSON Web Tokens (JWTs)**. A short-lived **access token** accompanies protected requests. A longer-lived **refresh token** lets the server issue another access token while the session is valid. The browser sends the tokens in **HttpOnly cookies**, which keeps page scripts from reading them. Redis tracks refresh sessions so the server can revoke them when you sign out. The server determines whether either token has expired. The configured refresh lifetime is applied consistently to the token, cookies and Redis entry. Temporary server failures and rate limits defer renewal.

A valid session identifies the account. Permission checks then decide what that account can do. For example, managing Attendance Devices requires Write access. Requests that change data also use a **CSRF check**, which helps prevent another site from sending unwanted actions through your signed-in browser. The app’s PIN controls the lock screen as an additional step after sign-in.

Internal forms keep selected files in the draft during Undo. After the submission commits, the API checks and stores the attachments and links them to the entry. When someone opens a protected attachment, the server checks that they can access it.

---

# Chapter 5 — From a Code Change to a Release

The CI/CD pipeline uses GitHub Actions to verify changes and deliver them to separate environments.

1. **Test the code.** Vitest runs tests for the client and server. Unit tests exercise individual rules. Integration tests run workflows against PostgreSQL and Redis, such as checking that a Read user receives the correct response from a Write-only route.
2. **Verify the change.** The **Verify** workflow runs formatting, TypeScript, linting, and tests. It starts PostgreSQL and Redis and applies the database migrations.
3. **Deploy to staging.** The **Staging** workflow deploys updates on the development branch to a separate environment where the web app, API, database, Redis, and file storage can be exercised together.
4. **Promote to production.** The **Production** workflow promotes a commit that deployed successfully to staging. A release tag can start the release process too. **Staging** and **Production** both call **Target**, the workflow that runs the deployment steps. Database migrations run when the API is deployed.

Staging and production use separate configuration and credentials. The build number in the app identifies the source commit behind the installed build.
