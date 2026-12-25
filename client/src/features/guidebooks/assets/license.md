This page lists the software, services and assets the app is built with, what each one does, and the license or terms it is used under. Every license link goes to the official source: the project's own license file, its npm registry page, or the provider's own terms page.

---

# Chapter 1 — How to Read This Page

The app combines four kinds of building blocks. Each one is covered in its own chapter.

| Kind                        | What it means                                                                                                        | Chapter      |
| --------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------ |
| **Open-source software**    | Code anyone may use, change and share under the license named. Most entries use permissive licenses such as MIT.     | Chapters 2–8 |
| **Hosted services**         | Third-party platforms the app runs on or calls. They are used under each provider's terms of service, not a license. | Chapter 9    |
| **Proprietary products**    | Closed-source tools and the app's own brand material. They are used under their owner's terms.                       | Chapter 10   |
| **Fonts, icons and assets** | Typefaces, icon sets, illustrations, map data and images shown on screen.                                            | Chapter 11   |

The **Where** column uses these areas.

| Area            | Meaning                                                           |
| --------------- | ----------------------------------------------------------------- |
| **Web app**     | Code that runs in your browser or the installed app.              |
| **Server**      | Code that runs in the API and its background jobs.                |
| **Android app** | The Device app that runs on attendance tablets.                   |
| **Deployment**  | Containers, hosting and pipelines that publish the app.           |
| **Development** | Tools used only while building and testing. They are not shipped. |

Versions are the ones the lockfiles and build files resolve today. Each package also pulls in smaller packages of its own, called **transitive dependencies**. They are not listed one by one. Each is covered by its own license, which ships inside the package. Chapter 12 summarises them.

---

# Chapter 2 — Frontend (Web App)

## 2.1 Core and Interface

| Name                                           | Version      | Purpose                                                    | License                                                        | Where   |
| ---------------------------------------------- | ------------ | ---------------------------------------------------------- | -------------------------------------------------------------- | ------- |
| **React** (`react`)                            | 19.2.5       | Builds the screens from reusable components.               | [MIT](https://github.com/facebook/react/blob/main/LICENSE)     | Web app |
| **React DOM** (`react-dom`)                    | 19.2.5       | Draws React screens in the browser.                        | [MIT](https://github.com/facebook/react/blob/main/LICENSE)     | Web app |
| **MUI Material** (`@mui/material`)             | 9.1.0        | Buttons, dialogs, lists and the rest of the visual design. | [MIT](https://github.com/mui/material-ui/blob/master/LICENSE)  | Web app |
| **MUI System** (`@mui/system`)                 | 9.1.0        | Layout and theming helpers used with MUI Material.         | [MIT](https://github.com/mui/material-ui/blob/master/LICENSE)  | Web app |
| **MUI Lab** (`@mui/lab`)                       | 9.0.0-beta.3 | Extra interface pieces that are still in preview.          | [MIT](https://github.com/mui/material-ui/blob/master/LICENSE)  | Web app |
| **MUI Icons** (`@mui/icons-material`)          | 9.0.0        | The icons shown across the app.                            | [MIT](https://github.com/mui/material-ui/blob/master/LICENSE)  | Web app |
| **MUI X Date Pickers** (`@mui/x-date-pickers`) | 9.0.4        | Date and time pickers. The free Community edition is used. | [MIT](https://github.com/mui/mui-x/blob/master/LICENSE)        | Web app |
| **Emotion React** (`@emotion/react`)           | 11.14.0      | Applies styles to components.                              | [MIT](https://github.com/emotion-js/emotion/blob/main/LICENSE) | Web app |
| **Emotion Styled** (`@emotion/styled`)         | 11.14.1      | Creates styled components for MUI.                         | [MIT](https://github.com/emotion-js/emotion/blob/main/LICENSE) | Web app |
| **Day.js** (`dayjs`)                           | 1.11.20      | Formats and calculates dates and times.                    | [MIT](https://github.com/iamkun/dayjs/blob/dev/LICENSE)        | Web app |
| **React Virtuoso** (`react-virtuoso`)          | 4.18.10      | Keeps long lists fast by drawing only visible rows.        | [MIT](https://www.npmjs.com/package/react-virtuoso)            | Web app |
| **Socket.IO Client** (`socket.io-client`)      | 4.8.3        | Receives live updates from the server.                     | [MIT](https://github.com/socketio/socket.io/blob/main/LICENSE) | Web app |

## 2.2 Rich Text Editor

| Name                                                   | Version | Purpose                                                                                                       | License                                                                       | Where   |
| ------------------------------------------------------ | ------- | ------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ------- |
| **Tiptap Core** (`@tiptap/core`)                       | 3.34.0  | The engine behind the note and description editor.                                                            | [MIT](https://github.com/ueberdosis/tiptap/blob/main/LICENSE.md)              | Web app |
| **Tiptap React** (`@tiptap/react`)                     | 3.34.0  | Connects the editor to React screens.                                                                         | [MIT](https://github.com/ueberdosis/tiptap/blob/main/LICENSE.md)              | Web app |
| **Tiptap Starter Kit** (`@tiptap/starter-kit`)         | 3.34.0  | Basic formatting such as bold, lists and headings (including `@tiptap/extension-heading`).                    | [MIT](https://github.com/ueberdosis/tiptap/blob/main/LICENSE.md)              | Web app |
| **Tiptap extensions**                                  | 3.34.0  | Highlight, Image, Subscript, Superscript, Table, Task Item, Task List and Text Align (`@tiptap/extension-*`). | [MIT](https://github.com/ueberdosis/tiptap/blob/main/LICENSE.md)              | Web app |
| **Tiptap PM** (`@tiptap/pm`), bundling **ProseMirror** | 3.34.0  | The ProseMirror document model and view the editor is built on.                                               | [MIT](https://github.com/ProseMirror/prosemirror-model/blob/master/LICENSE)   | Web app |
| **lowlight** (`lowlight`)                              | 3.3.0   | Colours code blocks.                                                                                          | [MIT](https://www.npmjs.com/package/lowlight)                                 | Web app |
| **highlight.js** (via lowlight)                        | 11.11.2 | The language rules lowlight uses to colour code.                                                              | [BSD-3-Clause](https://github.com/highlightjs/highlight.js/blob/main/LICENSE) | Web app |

## 2.3 Markdown

| Name                                                      | Version | Purpose                                                       | License                                                               | Where   |
| --------------------------------------------------------- | ------- | ------------------------------------------------------------- | --------------------------------------------------------------------- | ------- |
| **react-markdown** (`react-markdown`)                     | 10.1.0  | Shows Markdown text, such as these guidebooks.                | [MIT](https://github.com/remarkjs/react-markdown/blob/main/license)   | Web app |
| **unified** (`unified`)                                   | 11.0.5  | The text-processing pipeline Markdown runs through.           | [MIT](https://github.com/unifiedjs/unified/blob/main/license)         | Web app |
| **remark-parse** (`remark-parse`)                         | 11.0.0  | Reads Markdown text.                                          | [MIT](https://github.com/remarkjs/remark/blob/main/license)           | Web app |
| **remark-gfm** (`remark-gfm`)                             | 4.0.1   | Adds tables, task lists and links in GitHub style.            | [MIT](https://github.com/remarkjs/remark-gfm/blob/main/license)       | Web app |
| **remark-rehype** (`remark-rehype`)                       | 11.1.2  | Turns Markdown into HTML structure.                           | [MIT](https://github.com/remarkjs/remark-rehype/blob/main/license)    | Web app |
| **rehype-raw** (`rehype-raw`)                             | 7.0.0   | Allows simple HTML inside Markdown.                           | [MIT](https://github.com/rehypejs/rehype-raw/blob/main/license)       | Web app |
| **rehype-sanitize** (`rehype-sanitize`)                   | 6.0.0   | Removes unsafe HTML before it is shown.                       | [MIT](https://github.com/rehypejs/rehype-sanitize/blob/main/license)  | Web app |
| **hast-util-to-jsx-runtime** (`hast-util-to-jsx-runtime`) | 2.3.6   | Turns HTML structure into React elements.                     | [MIT](https://www.npmjs.com/package/hast-util-to-jsx-runtime)         | Web app |
| **html-url-attributes** (`html-url-attributes`)           | 3.0.1   | Lists which HTML attributes hold links, for safe checking.    | [MIT](https://www.npmjs.com/package/html-url-attributes)              | Web app |
| **decode-named-character-reference**                      | 1.3.0   | Decodes HTML entities such as `&amp;` without a browser page. | [MIT](https://www.npmjs.com/package/decode-named-character-reference) | Web app |

## 2.4 Documents, Maps and Codes

| Name                       | Version | Purpose                                                   | License                                                              | Where   |
| -------------------------- | ------- | --------------------------------------------------------- | -------------------------------------------------------------------- | ------- |
| **PDF.js** (`pdfjs-dist`)  | 6.1.200 | Shows PDF files and draws their thumbnails.               | [Apache-2.0](https://github.com/mozilla/pdf.js/blob/master/LICENSE)  | Web app |
| **Leaflet** (`leaflet`)    | 1.9.4   | Shows the small map for a recorded location.              | [BSD-2-Clause](https://github.com/Leaflet/Leaflet/blob/main/LICENSE) | Web app |
| **node-qrcode** (`qrcode`) | 1.5.4   | Creates QR codes, for example to pair attendance devices. | [MIT](https://github.com/soldair/node-qrcode/blob/master/license)    | Web app |

## 2.5 File Previews

| Name                                   | Version | Purpose                                                                                         | License                                                                                    | Where   |
| -------------------------------------- | ------- | ----------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | ------- |
| **docx-preview** (`docx-preview`)      | 0.4.1   | Shows Word documents page by page.                                                              | [Apache-2.0](https://github.com/VolodymyrBaydalka/docxjs/blob/master/LICENSE)              | Web app |
| **pptx-preview** (`pptx-preview`)      | 1.0.7   | Shows PowerPoint presentations slide by slide.                                                  | [ISC](https://www.npmjs.com/package/pptx-preview)                                          | Web app |
| **rtf.js** (`rtf.js`)                  | 3.0.9   | Shows RTF documents.                                                                            | [MIT](https://github.com/tbluemel/rtf.js/blob/master/LICENSE)                              | Web app |
| **SheetJS Community Edition** (`xlsx`) | 0.20.3  | Reads Excel and OpenDocument spreadsheets. Installed from SheetJS's own download site, not npm. | [Apache-2.0](https://git.sheetjs.com/sheetjs/sheetjs)                                      | Web app |
| **JSZip** (`jszip`)                    | 3.10.2  | Opens the zipped files inside Word and PowerPoint documents for the two previewers above.       | [MIT or GPL-3.0](https://github.com/Stuk/jszip/blob/main/LICENSE.markdown), used under MIT | Web app |

Good to know:

- pptx-preview declares ISC in its npm entry but ships no license file and names no source repository.
- SheetJS stopped publishing new versions to npm, so the app installs version 0.20.3 from `cdn.sheetjs.com`. Its license file ships inside the package.

---

# Chapter 3 — Backend (Server)

| Name                                          | Version | Purpose                                                       | License                                                                     | Where  |
| --------------------------------------------- | ------- | ------------------------------------------------------------- | --------------------------------------------------------------------------- | ------ |
| **Express** (`express`)                       | 5.2.1   | The web framework that receives and answers API requests.     | [MIT](https://github.com/expressjs/express/blob/master/LICENSE)             | Server |
| **CORS** (`cors`)                             | 2.8.6   | Lets only the app's own web address call the API.             | [MIT](https://github.com/expressjs/cors/blob/master/LICENSE)                | Server |
| **Helmet** (`helmet`)                         | 8.3.0   | Adds security headers to every response.                      | [MIT](https://github.com/helmetjs/helmet/blob/main/LICENSE)                 | Server |
| **express-rate-limit** (`express-rate-limit`) | 8.6.0   | Limits how often one client can call the API.                 | [MIT](https://www.npmjs.com/package/express-rate-limit)                     | Server |
| **rate-limit-redis** (`rate-limit-redis`)     | 4.3.1   | Keeps those limits in Redis so every server copy shares them. | [MIT](https://www.npmjs.com/package/rate-limit-redis)                       | Server |
| **cookie** (via Express)                      | 0.7.2   | Reads cookies on incoming requests.                           | [MIT](https://github.com/jshttp/cookie/blob/master/LICENSE)                 | Server |
| **Morgan** (`morgan`)                         | 1.11.0  | Writes a short log line for each request.                     | [MIT](https://github.com/expressjs/morgan/blob/master/LICENSE)              | Server |
| **winston** (`winston`)                       | 3.19.0  | The server's main logger.                                     | [MIT](https://github.com/winstonjs/winston/blob/master/LICENSE)             | Server |
| **prom-client** (`prom-client`)               | 15.1.3  | Publishes health and performance numbers.                     | [Apache-2.0](https://github.com/siimon/prom-client/blob/master/LICENSE)     | Server |
| **Zod** (`zod`)                               | 4.4.3   | Checks that incoming data has the right shape.                | [MIT](https://github.com/colinhacks/zod/blob/main/LICENSE)                  | Server |
| **jsonwebtoken** (`jsonwebtoken`)             | 9.0.3   | Creates and checks sign-in tokens.                            | [MIT](https://github.com/auth0/node-jsonwebtoken/blob/master/LICENSE)       | Server |
| **Multer** (`multer`)                         | 2.2.0   | Receives uploaded files.                                      | [MIT](https://github.com/expressjs/multer/blob/main/LICENSE)                | Server |
| **sharp** (`sharp`)                           | 0.35.3  | Resizes and compresses uploaded images.                       | [Apache-2.0](https://github.com/lovell/sharp/blob/main/LICENSE)             | Server |
| **libvips** (via sharp, prebuilt)             | 1.3.2   | The image library sharp uses underneath.                      | [LGPL-3.0-or-later](https://github.com/libvips/libvips/blob/master/LICENSE) | Server |
| **Socket.IO** (`socket.io`)                   | 4.8.3   | Sends live updates to connected screens.                      | [MIT](https://github.com/socketio/socket.io/blob/main/LICENSE)              | Server |
| **Nodemailer** (`nodemailer`)                 | 9.0.3   | Sends emails through Gmail.                                   | [MIT-0](https://github.com/nodemailer/nodemailer/blob/master/LICENSE)       | Server |
| **Upstash Blob SDK** (`@upstash/blob`)        | 0.0.10  | Uploads, reads and deletes files in Upstash Blob storage.     | [MIT](https://www.npmjs.com/package/@upstash/blob)                          | Server |
| **dotenv** (`dotenv`)                         | 17.4.2  | Loads settings from a local file during development.          | [BSD-2-Clause](https://github.com/motdotla/dotenv/blob/master/LICENSE)      | Server |
| **app-module-path** (`app-module-path`)       | 2.2.0   | Lets server code import folders by short names.               | [BSD-2-Clause](https://www.npmjs.com/package/app-module-path)               | Server |

---

# Chapter 4 — Database and Cache

## 4.1 Database Access

| Name                                               | Version | Purpose                                                 | License                                                            | Where                   |
| -------------------------------------------------- | ------- | ------------------------------------------------------- | ------------------------------------------------------------------ | ----------------------- |
| **Prisma Client** (`@prisma/client`)               | 7.9.0   | Reads and writes database records.                      | [Apache-2.0](https://github.com/prisma/prisma/blob/main/LICENSE)   | Server                  |
| **Prisma Postgres adapter** (`@prisma/adapter-pg`) | 7.9.0   | Connects Prisma to PostgreSQL through node-postgres.    | [Apache-2.0](https://github.com/prisma/prisma/blob/main/LICENSE)   | Server                  |
| **Prisma CLI** (`prisma`)                          | 7.9.0   | Runs database migrations and generates the client.      | [Apache-2.0](https://github.com/prisma/prisma/blob/main/LICENSE)   | Server, Deployment      |
| **ZenStack runtime** (`@zenstackhq/runtime`)       | 2.22.3  | Adds access rules on top of Prisma.                     | [MIT](https://github.com/zenstackhq/zenstack/blob/main/LICENSE)    | Server                  |
| **ZenStack CLI** (`zenstack`)                      | 2.22.3  | Builds the Prisma schema from the ZenStack model.       | [MIT](https://github.com/zenstackhq/zenstack/blob/main/LICENSE)    | Development, Deployment |
| **node-postgres** (`pg`)                           | 8.22.0  | The PostgreSQL driver for Node.js.                      | [MIT](https://github.com/brianc/node-postgres/blob/master/LICENSE) | Server                  |
| **ioredis** (`ioredis`)                            | 5.11.1  | Talks to Redis for caches, sessions, limits and queues. | [MIT](https://github.com/redis/ioredis/blob/main/LICENSE)          | Server                  |

## 4.2 Database Servers

| Name                               | Version                      | Purpose                                                             | License                                                                                        | Where                   |
| ---------------------------------- | ---------------------------- | ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- | ----------------------- |
| **PostgreSQL**                     | 16 (tests and local setup)   | The main database for all durable records. Hosted on Neon.          | [PostgreSQL License](https://www.postgresql.org/about/licence/)                                | Server, Development     |
| **pg_trgm** (PostgreSQL extension) | Bundled with PostgreSQL      | Speeds up searching text by partial matches.                        | [PostgreSQL License](https://www.postgresql.org/about/licence/)                                | Server                  |
| **PgBouncer**                      | Debian 12 package / Homebrew | Pools database connections in the local and older container setups. | [ISC](https://github.com/pgbouncer/pgbouncer/blob/master/COPYRIGHT)                            | Deployment, Development |
| **Redis**                          | 7.x (containers)             | The fast store for caches, sessions, rate limits and queues.        | [RSALv2 or SSPLv1 for 7.4; BSD-3-Clause for 7.2 and earlier](https://redis.io/legal/licenses/) | Server, Deployment      |

Good to know:

- Redis changed its license. Version 7.2 and earlier are BSD-3-Clause. Version 7.4 uses a choice of RSALv2 or SSPLv1, which are source-available licenses rather than open-source ones. Version 8 and later add AGPLv3 as a third choice. The `7` image tags resolve to the newest 7.x release, and the local setup scripts install the newest Redis offered by the package manager.
- RSALv2 allows running Redis for your own app. It does not allow selling Redis itself as a managed service.

---

# Chapter 5 — Android App

The Device app runs on the attendance tablets. It recognises faces on the tablet itself: no photo leaves the device to be matched.

## 5.1 Language and Build

| Name                                                                                | Version | Purpose                                                           | License                                                                           | Where                   |
| ----------------------------------------------------------------------------------- | ------- | ----------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------------------- |
| **Kotlin**                                                                          | 2.4.21  | The programming language of the Android app.                      | [Apache-2.0](https://github.com/JetBrains/kotlin/blob/master/license/LICENSE.txt) | Android app             |
| **Kotlin Compose compiler plugin** (`org.jetbrains.kotlin.plugin.compose`)          | 2.4.21  | Compiles Jetpack Compose screens.                                 | [Apache-2.0](https://github.com/JetBrains/kotlin/blob/master/license/LICENSE.txt) | Development             |
| **Kotlin Serialization plugin** (`org.jetbrains.kotlin.plugin.serialization`)       | 2.4.21  | Generates the code that turns server replies into Kotlin objects. | [Apache-2.0](https://github.com/JetBrains/kotlin/blob/master/license/LICENSE.txt) | Development             |
| **KSP** (`com.google.devtools.ksp`)                                                 | 2.3.16  | Runs the code generators for Hilt and Room.                       | [Apache-2.0](https://github.com/google/ksp/blob/main/LICENSE)                     | Development             |
| **Android Gradle Plugin** (`com.android.application`)                               | 9.5.3   | Builds and signs the Android app.                                 | [Apache-2.0](https://source.android.com/docs/setup/about/licenses)                | Development, Deployment |
| **Gradle** (wrapper)                                                                | 9.6.0   | The build tool for the Android app.                               | [Apache-2.0](https://github.com/gradle/gradle/blob/master/LICENSE)                | Development, Deployment |
| **Foojay Toolchains resolver** (`org.gradle.toolchains.foojay-resolver-convention`) | 1.0.0   | Downloads the right Java version for Gradle when needed.          | [Apache-2.0](https://github.com/gradle/foojay-toolchains/blob/main/LICENSE)       | Development             |
| **Eclipse Temurin JDK**                                                             | 21      | The Java runtime the pipeline uses to build the app.              | [GPL-2.0-with-classpath-exception](https://adoptium.net/docs/faq/)                | Deployment              |

## 5.2 Screens and App Structure

| Name                                                                                                                              | Version    | Purpose                                                                | License                                                                                                | Where                    |
| --------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ------------------------ |
| **Jetpack Compose BOM** (`androidx.compose:compose-bom`)                                                                          | 2026.09.00 | Keeps all Compose libraries on matching versions.                      | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |
| **Compose UI** (`ui`, `ui-graphics`)                                                                                              | From BOM   | Draws the app's screens.                                               | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |
| **Compose UI Tooling** (`ui-tooling`, `ui-tooling-preview`)                                                                       | From BOM   | Previews screens while building them.                                  | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app, Development |
| **Compose Material 3** (`material3`)                                                                                              | From BOM   | Material Design buttons, text and colours.                             | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |
| **AndroidX Activity Compose** (`activity-compose`)                                                                                | 1.13.1     | Starts Compose screens inside an Android activity.                     | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |
| **AndroidX Core KTX** (`core-ktx`)                                                                                                | 1.20.0     | Kotlin-friendly helpers for core Android features.                     | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |
| **AndroidX Lifecycle** (`lifecycle-runtime-ktx`, `lifecycle-runtime-compose`, `lifecycle-viewmodel-compose`, `lifecycle-service`) | 2.11.1     | Follows when screens and the background service start, pause and stop. | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |
| **Hilt** (`hilt-android`, `hilt-compiler`), part of **Dagger**                                                                    | 2.61       | Connects the app's parts to each other.                                | [Apache-2.0](https://github.com/google/dagger/blob/master/LICENSE.txt)                                 | Android app, Development |
| **AndroidX Hilt for Compose** (`hilt-lifecycle-viewmodel-compose`)                                                                | 1.4.0      | Gives Compose screens their Hilt-built view models.                    | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |
| **Room** (`room-runtime`, `room-ktx`, `room-compiler`)                                                                            | 2.8.5      | Keeps employees, faces and queued attendance on the tablet.            | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app, Development |
| **AndroidX Security Crypto** (`security-crypto`)                                                                                  | 1.1.0      | Stores the device's login tokens encrypted.                            | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app              |

## 5.3 Camera and Face Recognition

| Name                                                                             | Version          | Purpose                                                                                                                                                                    | License                                                                                                | Where       |
| -------------------------------------------------------------------------------- | ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ----------- |
| **CameraX** (`camera-core`, `camera-camera2`, `camera-lifecycle`, `camera-view`) | 1.7.0            | Runs the front camera and its live preview.                                                                                                                                | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Android app |
| **ML Kit Face Detection** (`com.google.mlkit:face-detection`)                    | 16.1.7           | Finds faces in the camera picture and where the eyes and head point.                                                                                                       | [ML Kit Terms of Service](https://developers.google.com/ml-kit/terms)                                  | Android app |
| **ML Kit Barcode Scanning** (`com.google.mlkit:barcode-scanning`)                | 17.3.0           | Reads the pairing QR code shown in the web app.                                                                                                                            | [ML Kit Terms of Service](https://developers.google.com/ml-kit/terms)                                  | Android app |
| **LiteRT** (`com.google.ai.edge.litert:litert`), formerly TensorFlow Lite        | 2.5.0            | Runs the two face models below on the tablet.                                                                                                                              | [Apache-2.0](https://github.com/google-ai-edge/LiteRT/blob/main/LICENSE)                               | Android app |
| **MobileFaceNet model** (`mobilefacenet.tflite`)                                 | —                | Turns a face into numbers so it can be compared with saved faces. Taken from the FaceRecognitionAuth project by Marcos Carlomagno.                                         | [BSD-3-Clause](https://github.com/MCarlomagno/FaceRecognitionAuth/blob/master/LICENSE)                 | Android app |
| **Silent-Face-Anti-Spoofing models** (`antispoof.tflite`)                        | Commit `b6d5f04` | Checks that a real face is in front of the camera, not a photo or a screen. Minivision's MiniFASNetV2 and MiniFASNetV1SE, converted to LiteRT and combined into one model. | [Apache-2.0](https://github.com/minivision-ai/Silent-Face-Anti-Spoofing/blob/master/LICENSE)           | Android app |

Good to know:

- Both model licenses ship inside the app in `assets/licenses`, as their licenses ask.
- ML Kit is free to use but closed source. It runs on the tablet and is used under Google's ML Kit terms, which include the Google APIs Terms of Service.
- The FaceRecognitionAuth repository is archived. Its license still applies to the copy the app ships.

## 5.4 Network and Data

| Name                                                          | Version | Purpose                                                        | License                                                                               | Where       |
| ------------------------------------------------------------- | ------- | -------------------------------------------------------------- | ------------------------------------------------------------------------------------- | ----------- |
| **OkHttp** (`okhttp`)                                         | 5.5.1   | Sends the app's requests to the API.                           | [Apache-2.0](https://github.com/square/okhttp/blob/master/LICENSE.txt)                | Android app |
| **Retrofit** (`retrofit`, `converter-kotlinx-serialization`)  | 3.0.0   | Describes the API's routes as Kotlin functions.                | [Apache-2.0](https://github.com/square/retrofit/blob/trunk/LICENSE.txt)               | Android app |
| **kotlinx.serialization JSON** (`kotlinx-serialization-json`) | 1.13.0  | Reads and writes JSON.                                         | [Apache-2.0](https://github.com/Kotlin/kotlinx.serialization/blob/master/LICENSE.txt) | Android app |
| **kotlinx.coroutines** (`kotlinx-coroutines-android`)         | 1.11.0  | Runs camera, network and database work in the background.      | [Apache-2.0](https://github.com/Kotlin/kotlinx.coroutines/blob/master/LICENSE.txt)    | Android app |
| **Socket.IO Java client** (`io.socket:socket.io-client`)      | 2.1.2   | Receives live updates, such as new employees and screensavers. | [MIT](https://github.com/socketio/socket.io-client-java/blob/main/LICENSE)            | Android app |

## 5.5 Testing

| Name                                                       | Version  | Purpose                                    | License                                                                                                | Where       |
| ---------------------------------------------------------- | -------- | ------------------------------------------ | ------------------------------------------------------------------------------------------------------ | ----------- |
| **JUnit 4** (`junit`)                                      | 4.13.2   | Runs unit tests.                           | [EPL-1.0](https://junit.org/junit4/license.html)                                                       | Development |
| **kotlinx.coroutines test** (`kotlinx-coroutines-test`)    | 1.11.0   | Tests background work step by step.        | [Apache-2.0](https://github.com/Kotlin/kotlinx.coroutines/blob/master/LICENSE.txt)                     | Development |
| **MockWebServer** (`mockwebserver3-junit4`)                | 5.5.1    | Imitates the API in tests.                 | [Apache-2.0](https://github.com/square/okhttp/blob/master/LICENSE.txt)                                 | Development |
| **Compose UI Test** (`ui-test-junit4`, `ui-test-manifest`) | From BOM | Runs automated tests on Compose screens.   | [Apache-2.0](https://android.googlesource.com/platform/frameworks/support/+/androidx-main/LICENSE.txt) | Development |
| **AndroidX Test JUnit** (`androidx.test.ext:junit`)        | 1.1.5    | Runs tests on a device or emulator.        | [Apache-2.0](https://github.com/android/android-test/blob/main/LICENSE)                                | Development |
| **Espresso Core** (`espresso-core`)                        | 3.5.1    | Automates taps and checks in device tests. | [Apache-2.0](https://github.com/android/android-test/blob/main/LICENSE)                                | Development |

The Android SDK platform the app compiles against, ML Kit and the tablet's speech engine are covered by Google's own terms. See Chapter 10.

---

# Chapter 6 — Infrastructure and Containers

## 6.1 Runtimes and Container Tools

| Name                                             | Version                         | Purpose                                                      | License                                                                  | Where                           |
| ------------------------------------------------ | ------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------------------ | ------------------------------- |
| **Node.js**                                      | 22                              | Runs the server and all JavaScript build tools.              | [MIT](https://github.com/nodejs/node/blob/main/LICENSE)                  | Server, Development, Deployment |
| **npm**                                          | Bundled with Node.js 22         | Installs packages and runs project scripts.                  | [Artistic-2.0](https://github.com/npm/cli/blob/latest/LICENSE)           | Development, Deployment         |
| **Docker Engine** (`docker-ce`, `docker-ce-cli`) | Latest from Docker's repository | Builds and runs containers on Linux.                         | [Apache-2.0](https://github.com/moby/moby/blob/master/LICENSE)           | Development                     |
| **containerd** (`containerd.io`)                 | Latest from Docker's repository | The container runtime under Docker.                          | [Apache-2.0](https://github.com/containerd/containerd/blob/main/LICENSE) | Development                     |
| **Docker Buildx** (`docker-buildx-plugin`)       | Latest from Docker's repository | Builds container images.                                     | [Apache-2.0](https://github.com/docker/buildx/blob/master/LICENSE)       | Development                     |
| **Docker Compose** (`docker-compose-plugin`)     | Latest from Docker's repository | Starts the local set of containers together.                 | [Apache-2.0](https://github.com/docker/compose/blob/main/LICENSE)        | Development                     |
| **OpenSSL**                                      | Debian 12 package               | Encryption library installed in the server image for Prisma. | [Apache-2.0](https://openssl-library.org/source/license/)                | Deployment                      |
| **gosu**                                         | Debian 12 package               | Runs PgBouncer as a non-root user in its container.          | [Apache-2.0](https://github.com/tianon/gosu/blob/master/LICENSE)         | Deployment                      |
| **flyctl**                                       | Latest                          | Fly.io's command line, used to deploy the API and Redis.     | [Apache-2.0](https://github.com/superfly/flyctl/blob/master/LICENSE)     | Deployment, Development         |

## 6.2 Base Images

| Image                    | Purpose                                               | License                                                                                                   | Where                   |
| ------------------------ | ----------------------------------------------------- | --------------------------------------------------------------------------------------------------------- | ----------------------- |
| **node:22-slim**         | The base of the server container.                     | [MIT for Node.js; Debian packages under their own licenses](https://hub.docker.com/_/node)                | Deployment              |
| **redis:7-alpine**       | The Redis container on Fly.io and in the local setup. | [Redis license as in Chapter 4; Alpine packages under their own licenses](https://hub.docker.com/_/redis) | Deployment, Development |
| **redis:7**              | A temporary Redis for automated tests.                | [Redis license as in Chapter 4](https://hub.docker.com/_/redis)                                           | Deployment              |
| **postgres:16**          | A temporary PostgreSQL for automated tests.           | [PostgreSQL License](https://hub.docker.com/_/postgres)                                                   | Deployment              |
| **debian:bookworm-slim** | The base of the PgBouncer container.                  | [Debian Free Software Guidelines; per-package licenses](https://www.debian.org/legal/licenses/)           | Deployment, Development |

Container images bundle many operating-system packages. Each package keeps its own license, which is listed inside the image.

---

# Chapter 7 — Build and Development Tools

## 7.1 Building and Checking Code

| Name                                                            | Version | Purpose                                                         | License                                                                         | Where                   |
| --------------------------------------------------------------- | ------- | --------------------------------------------------------------- | ------------------------------------------------------------------------------- | ----------------------- |
| **TypeScript** (web app, `typescript`)                          | 6.0.2   | Checks types in the web app's code.                             | [Apache-2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt)     | Development             |
| **TypeScript** (server, `typescript`)                           | 7.0.2   | Checks types and builds the server's code.                      | [Apache-2.0](https://github.com/microsoft/TypeScript/blob/main/LICENSE.txt)     | Development, Deployment |
| **Vite** (`vite`)                                               | 8.0.16  | Runs the web app while developing and bundles it for release.   | [MIT](https://github.com/vitejs/vite/blob/main/LICENSE)                         | Development             |
| **Vite React plugin** (`@vitejs/plugin-react`)                  | 6.0.1   | Adds React support to Vite.                                     | [MIT](https://github.com/vitejs/vite-plugin-react/blob/main/LICENSE)            | Development             |
| **vite-tsconfig-paths** (`vite-tsconfig-paths`)                 | 6.1.1   | Lets Vite understand the project's short import paths.          | [MIT](https://www.npmjs.com/package/vite-tsconfig-paths)                        | Development             |
| **tsx** (`tsx`)                                                 | 4.23.1  | Runs TypeScript scripts directly, such as seeding the database. | [MIT](https://github.com/privatenumber/tsx/blob/master/LICENSE)                 | Development, Deployment |
| **ESLint** (`eslint`)                                           | 9.39.4  | Finds mistakes and risky patterns in web app code.              | [MIT](https://github.com/eslint/eslint/blob/main/LICENSE)                       | Development             |
| **ESLint JS rules** (`@eslint/js`)                              | 9.39.4  | ESLint's recommended JavaScript rules.                          | [MIT](https://github.com/eslint/eslint/blob/main/LICENSE)                       | Development             |
| **typescript-eslint** (`typescript-eslint`)                     | 8.58.1  | Lets ESLint check TypeScript.                                   | [MIT](https://github.com/typescript-eslint/typescript-eslint/blob/main/LICENSE) | Development             |
| **eslint-plugin-react-hooks** (`eslint-plugin-react-hooks`)     | 7.0.1   | Checks React hooks are used correctly.                          | [MIT](https://github.com/facebook/react/blob/main/LICENSE)                      | Development             |
| **eslint-plugin-react-refresh** (`eslint-plugin-react-refresh`) | 0.5.2   | Keeps components compatible with instant reload.                | [MIT](https://www.npmjs.com/package/eslint-plugin-react-refresh)                | Development             |
| **globals** (`globals`)                                         | 17.4.0  | Tells ESLint which browser names exist.                         | [MIT](https://github.com/sindresorhus/globals/blob/main/license)                | Development             |
| **Prettier** (`prettier`)                                       | 3.9.6   | Formats code in one consistent style.                           | [MIT](https://github.com/prettier/prettier/blob/main/LICENSE)                   | Development             |
| **concurrently** (`concurrently`)                               | 10.0.3  | Starts the server and web app together while developing.        | [MIT](https://github.com/open-cli-tools/concurrently/blob/main/LICENSE)         | Development             |
| **Git**                                                         | Any     | Version control. The build also reads the commit id.            | [GPL-2.0-only](https://git-scm.com/about/free-and-open-source)                  | Development, Deployment |
| **Homebrew**                                                    | Any     | Installs PostgreSQL, Redis, PgBouncer and Node.js on macOS.     | [BSD-2-Clause](https://github.com/Homebrew/brew/blob/main/LICENSE.txt)          | Development             |

## 7.2 Testing

| Name                                        | Version | Purpose                                                  | License                                                                       | Where       |
| ------------------------------------------- | ------- | -------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------- |
| **Vitest** (`vitest`)                       | 3.2.7   | Runs the automated tests for the web app and server.     | [MIT](https://github.com/vitest-dev/vitest/blob/main/LICENSE)                 | Development |
| **Vitest coverage** (`@vitest/coverage-v8`) | 3.2.7   | Measures how much code the tests cover.                  | [MIT](https://github.com/vitest-dev/vitest/blob/main/LICENSE)                 | Development |
| **fake-indexeddb** (`fake-indexeddb`)       | 6.2.5   | Imitates browser storage so tests run outside a browser. | [Apache-2.0](https://github.com/dumbmatter/fakeIndexedDB/blob/master/LICENSE) | Development |

## 7.3 Type Definitions

These packages describe other libraries to TypeScript. They are not shipped.

| Packages                                                                                                                                                                                     | Versions                                                                  | License                                                                       | Where       |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------- | ----------------------------------------------------------------------------- | ----------- |
| Web app: `@types/leaflet`, `@types/node`, `@types/qrcode`, `@types/react`, `@types/react-dom`                                                                                                | 1.9.22, 24.12.2, 1.5.6, 19.2.14, 19.2.3                                   | [MIT](https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/LICENSE) | Development |
| Server: `@types/app-module-path`, `@types/cookie`, `@types/cors`, `@types/express`, `@types/jsonwebtoken`, `@types/morgan`, `@types/multer`, `@types/node`, `@types/nodemailer`, `@types/pg` | 2.2.2, 0.6.0, 2.8.19, 5.0.6, 9.0.10, 1.9.10, 2.2.0, 26.1.1, 8.0.1, 8.20.0 | [MIT](https://github.com/DefinitelyTyped/DefinitelyTyped/blob/master/LICENSE) | Development |

---

# Chapter 8 — CI/CD (GitHub Actions)

| Action                                     | Version | Purpose                                                | License                                                                                   | Where      |
| ------------------------------------------ | ------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------- | ---------- |
| **actions/checkout**                       | v7      | Downloads the code into each pipeline run.             | [MIT](https://github.com/actions/checkout/blob/main/LICENSE)                              | Deployment |
| **actions/setup-node**                     | v7      | Installs Node.js 22 in the pipeline.                   | [MIT](https://github.com/actions/setup-node/blob/main/LICENSE)                            | Deployment |
| **actions/setup-java**                     | v5      | Installs the Temurin JDK to build the Android app.     | [MIT](https://github.com/actions/setup-java/blob/main/LICENSE)                            | Deployment |
| **superfly/flyctl-actions/setup-flyctl**   | master  | Installs flyctl to deploy the API and Redis to Fly.io. | [Apache-2.0](https://github.com/superfly/flyctl-actions/blob/master/LICENSE)              | Deployment |
| **FirebaseExtended/action-hosting-deploy** | v0      | Publishes the web app to Firebase Hosting.             | [Apache-2.0](https://github.com/FirebaseExtended/action-hosting-deploy/blob/main/LICENSE) | Deployment |

The pipelines run on GitHub-hosted Ubuntu 24.04 machines. The project's own workflows and helper scripts are part of this app's code.

---

# Chapter 9 — Hosted Services

These platforms are not installed with the app. The app uses them under each provider's terms of service, and paid plans are billed by the provider.

| Service                            | Purpose                                                                               | Terms                                                                                                                                                                                            | Where                   |
| ---------------------------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------- |
| **Fly.io**                         | Runs the API and the Redis container, in Singapore.                                   | [Fly.io Terms of Service](https://fly.io/legal/terms-of-service)                                                                                                                                 | Deployment              |
| **Neon**                           | Hosts the PostgreSQL database, with separate staging and production branches.         | [Neon Terms of Service](https://neon.com/terms-of-service)                                                                                                                                       | Deployment              |
| **Upstash Blob**                   | Stores uploaded files and serves app downloads, such as the Android app.              | [Upstash Terms of Service](https://upstash.com/trust/terms.pdf)                                                                                                                                  | Server, Deployment      |
| **Firebase Hosting** (Google)      | Serves the web app worldwide.                                                         | [Firebase Terms of Service](https://firebase.google.com/terms)                                                                                                                                   | Deployment              |
| **Google Cloud Run**               | An earlier hosting setup for the API, kept as templates.                              | [Google Cloud Terms of Service](https://cloud.google.com/terms)                                                                                                                                  | Deployment              |
| **GitHub**                         | Stores the code and its history.                                                      | [GitHub Terms of Service](https://docs.github.com/en/site-policy/github-terms/github-terms-of-service)                                                                                           | Development             |
| **GitHub Actions**                 | Runs checks and deployments on every change.                                          | [GitHub Terms for Additional Products and Features](https://docs.github.com/en/site-policy/github-terms/github-terms-for-additional-products-and-features)                                       | Deployment              |
| **Maytapi**                        | Sends WhatsApp messages, such as sign-in codes and reminders.                         | [Maytapi Terms of Service](https://maytapi.com/legal/terms)                                                                                                                                      | Server                  |
| **WhatsApp** (Meta)                | The messaging network Maytapi delivers to.                                            | [WhatsApp Terms of Service](https://www.whatsapp.com/legal/terms-of-service)                                                                                                                     | Server                  |
| **Gmail** (Google)                 | Sends app emails over SMTP.                                                           | [Google Terms of Service](https://policies.google.com/terms)                                                                                                                                     | Server                  |
| **OpenStreetMap tiles**            | Supplies the map images for recorded locations.                                       | [Tile Usage Policy](https://operations.osmfoundation.org/policies/tiles/); data under [ODbL-1.0](https://www.openstreetmap.org/copyright)                                                        | Web app                 |
| **BigDataCloud reverse geocoding** | Turns your device's location into a place name. The free client-side service is used. | [Terms and Conditions](https://www.bigdatacloud.com/terms-and-conditions) and [Fair Use Policy](https://www.bigdatacloud.com/support/fair-use-policy-for-free-client-side-reverse-geocoding-api) | Web app                 |
| **GoDaddy**                        | Manages the domain names and DNS records.                                             | [GoDaddy Universal Terms of Service](https://www.godaddy.com/legal/agreements/universal-terms-of-service-agreement)                                                                              | Deployment              |
| **npm registry**                   | Supplies the JavaScript packages.                                                     | [npm Terms of Use](https://docs.npmjs.com/policies/terms)                                                                                                                                        | Development, Deployment |
| **Docker Hub**                     | Supplies the base container images.                                                   | [Docker Terms of Service](https://www.docker.com/legal/docker-terms-service/)                                                                                                                    | Development, Deployment |
| **Google Maven and Maven Central** | Supply the Android and Java libraries.                                                | [Android SDK terms](https://developer.android.com/studio/terms) and [Maven Central Terms](https://central.sonatype.org/terms/)                                                                   | Development, Deployment |
| **NodeSource repository**          | Supplies Node.js 22 to Linux machines during local setup.                             | [NodeSource distributions (MIT)](https://github.com/nodesource/distributions/blob/master/LICENSE)                                                                                                | Development             |

---

# Chapter 10 — Proprietary Products and Apps

| Product                         | Purpose                                                                                                 | Terms                                                                                                                             | Where                   |
| ------------------------------- | ------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| **Android SDK**                 | The Android platform libraries and build tools the app compiles against (API level 37).                 | [Android Software Development Kit License Agreement](https://developer.android.com/studio/terms)                                  | Development, Deployment |
| **Android Studio**              | The editor the Android project is set up for.                                                           | [Android Studio terms](https://developer.android.com/studio/terms)                                                                | Development             |
| **Google ML Kit**               | Face detection and QR code reading on the tablet. See Chapter 5.3.                                      | [ML Kit Terms of Service](https://developers.google.com/ml-kit/terms)                                                             | Android app             |
| **Android text-to-speech**      | Speaks greetings and messages on the tablet, using the speech engine installed on it, usually Google's. | [Android Software Development Kit License Agreement](https://developer.android.com/studio/terms) and the engine maker's own terms | Android app             |
| **Docker Desktop**              | Optional way to run Docker on macOS or Windows for local checks.                                        | [Docker Subscription Service Agreement](https://www.docker.com/legal/docker-subscription-service-agreement/)                      | Development             |
| **This app's own brand assets** | The organisation's logo, app icons and employee ID card template.                                       | Owned by the organisation. Not for reuse.                                                                                         | Web app                 |

---

# Chapter 11 — Fonts, Icons and Other Assets

| Asset                                                         | Version | Purpose                                                                                                         | License                                                                           | Where       |
| ------------------------------------------------------------- | ------- | --------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | ----------- |
| **Montserrat** (`@fontsource/montserrat`)                     | 5.2.8   | The app's typeface, served with the app instead of from a font service.                                         | [OFL-1.1](https://github.com/JulietaUla/Montserrat/blob/master/OFL.txt)           | Web app     |
| **Material Icons** (via MUI Icons)                            | 9.0.0   | The icon shapes. MUI's package is MIT; the original icon designs are Google's.                                  | [Apache-2.0](https://github.com/google/material-design-icons/blob/master/LICENSE) | Web app     |
| **unDraw illustrations**                                      | —       | The pictures on empty lists. The Attendance and Performance ones credit artist Katerina Limpitsouni and unDraw. | [unDraw License](https://undraw.co/license)                                       | Web app     |
| **Leaflet marker images**                                     | 1.9.4   | The pin shown on location maps.                                                                                 | [BSD-2-Clause](https://github.com/Leaflet/Leaflet/blob/main/LICENSE)              | Web app     |
| **OpenStreetMap map data**                                    | —       | The streets and places drawn on location maps, credited on every map.                                           | [ODbL-1.0](https://www.openstreetmap.org/copyright)                               | Web app     |
| **Favicon and app icons**                                     | —       | Browser and home-screen icons, generated with RealFaviconGenerator from the organisation's logo.                | Owned by the organisation; see Chapter 10                                         | Web app     |
| **Sign-in carousel photos**                                   | —       | The six photos on the sign-in screen.                                                                           | No source is recorded in the project                                              | Web app     |
| **Bebas Neue** (`bebas_neue_regular.ttf`)                     | —       | The large clock and headings on the attendance tablet.                                                          | [OFL-1.1](https://github.com/dharmatype/Bebas-Neue/blob/master/OFL.txt)           | Android app |
| **Sound effects** (`sfx_success`, `sfx_warning`, `sfx_error`) | —       | The success, warning and error sounds on the attendance tablet.                                                 | No source is recorded in the project                                              | Android app |

The unDraw license allows free commercial use without credit. Montserrat and Bebas Neue may be bundled and shared with the apps, but the fonts themselves may not be sold on their own.

---

# Chapter 12 — Transitive Dependencies

Installing the direct packages above also installs about 660 smaller packages for the web app, about 640 for the server and about 20 for the root tools. Their licenses are recorded in each package and in the lockfiles. The Android libraries pull in further AndroidX, Google and Kotlin libraries through Gradle, almost all under Apache-2.0.

| License                                  | Where it appears                                                                                            |
| ---------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **MIT, ISC, BSD, Apache-2.0, 0BSD**      | The large majority of packages on both sides.                                                               |
| **MPL-2.0**                              | Lightning CSS, used by Vite while building the web app. Development only.                                   |
| **BlueOak-1.0.0, Python-2.0, CC-BY-4.0** | Small helpers used by ESLint, Vitest and browser-support data. Development only.                            |
| **LGPL-3.0-or-later**                    | The prebuilt libvips image library inside sharp, on the server. It is used unchanged as a separate library. |
| **EPL-2.0**                              | elkjs, a diagram-layout helper pulled in by the Prisma Studio tooling inside the Prisma CLI.                |
| **Unlicense, MIT-0**                     | A few small packages, plus Nodemailer.                                                                      |

A small number of transitive packages do not declare a license in their package data. Check each package's own files before redistributing it separately.
