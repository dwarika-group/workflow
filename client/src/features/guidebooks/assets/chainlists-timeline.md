# Chapter 1 — Overview

Chainlists has a tab bar along the bottom with two tabs: **Workspace** and **Timeline**.

- The app remembers the tab you opened last.
- The first time, you land on Workspace.
- While steps wait for you, you also get reminders on WhatsApp and email. When and how often is explained in the Checklists guide, section 7.2.

A count badge on a tab shows what is waiting for you:

| Tab           | What the badge counts                                                 |
| ------------- | --------------------------------------------------------------------- |
| **Workspace** | The number of tasks listed                                            |
| **Timeline**  | The number of active steps you can act on in what that tab is showing |

| Tab           | What it is                                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Timeline**  | Where you follow one project. Pick a project to see every submission laid out step by step, and resolve each step when it is due. Chapters 2 to 8 cover this tab.                  |
| **Workspace** | A personal view, across all blueprints, of everything assigned to you. You do not need to open each project's Timeline to find your work. the **Workspace** guide covers this tab. |

About Timeline tabs:

- On a desktop-width screen, you can keep up to three projects open at once, each in its own tab.
- Selected projects stay in order. When there is room, the final Timeline tab is empty so you can choose another project.
- On a narrow (mobile) screen, the Timeline tabs are not available. Only **Workspace** is shown.

# Chapter 2 — Selecting a Project

To open a project:

1. Tap the **+** button to open the **Select project** dialog.
2. Choose a **Project** (required). Projects are grouped under the name of their blueprint.

Good to know:

- Each Timeline tab shows one project at a time.
- Open the empty Timeline tab and tap **+** to choose another project. To replace the project in the current tab, use **Select project** in its options menu (Chapter 7).
- A project that is already open in another Timeline tab is not offered again.
- The app remembers the last project you viewed in each Timeline tab.
- Opening a populated Timeline closes the main menu and Note drawer. Returning to Workspace or an empty Timeline restores them if you did not manually change either drawer.
- If that project is deleted, or you can no longer open it, its tab closes the next time it tries to load. A toast gives the reason, for example "Project could not be found.". The other tabs stay as they are.
- It also remembers which linked-blueprint tab you had open. When you reopen the project, you return to the same tab, at the same horizontal scroll position. It does not reset to the main blueprint tab.
- Timelines work only on a desktop-width screen. On a narrow (mobile) screen you see only Workspace (the **Workspace** guide).

Which projects you can pick depends on your access:

| Your access                | Projects you see                                    |
| -------------------------- | --------------------------------------------------- |
| Write access to Chainlists | Every project                                       |
| No write access            | Only projects that include you (see the next table) |

Without write access, it depends on the project's **Doer Access**:

| Project's Doer Access | You see it if                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| **Everyone**          | You are a doer on at least one step in its chain                                                      |
| **Blacklist**         | You are a doer on at least one step in its chain, and you are not on its list                         |
| **Whitelist**         | You are on its list. You still need to be a doer on at least one step in the chain to see its entries |

Doer Access is set when the project is modified in Pipelines. If it changes while you use the app:

- the project appears in your list, or drops out of it, straight away;
- a project that drops out is closed if it was open.

# Chapter 3 — Reading the Timeline

The view has three parts:

- **Left:** the project's details. These are the project name, the name of the blueprint you are viewing, and the blueprint tabs (Chapter 6).
- **Top:** the chain of steps. Drag a step card left or right with your mouse to scroll the timeline. A blue question mark on a step shows that it does not have a planned date yet.
- **Below:** a grid of step cards. There is one row per submission and one column per step.

Rows are listed by serial number, highest first. Rows that share a serial number, such as linked entries for the same parent row, are listed newest first. See 3.3 to reverse this.

Each row starts with its own **Start Card**. It shows:

- the row's serial number (`#N`);
- a **Timestamp** for when the row was created;
- the row's own form answers. You can select and copy each answer or the serial number with **Ctrl+A** or **Cmd+A** after selecting text in that cell.

Next to the Start Card:

- A **Preview** button is enabled whenever the row has uploaded photos or documents. It opens them for review.
- With write access to Chainlists, a **Remove** button deletes the entry (3.4).

A row created by a repeating schedule has two answers of its own: **Frequency** (for example Daily) and **Name**.

## 3.1 Step Card Types

| Card                   | What it is                                                                                                                                                                                                                                                                                                                          |
| ---------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Future**             | An empty, dashed placeholder. It becomes active once the chain reaches it.                                                                                                                                                                                                                                                          |
| **Normal**             | An active or resolved step. It shows the planned time (day/month and time) and a **Status** field. It also shows any extras the step allows. These are a remarks box, **Preview** and **Upload** buttons, and the chosen **Doer** on a Choose Doer step. A distributed step shows **Everyone** under **Doers** instead (Chapter 5). |
| **Utility**            | A step with Utility Mode on (see the Pipelines guide). It can show remarks, form links or **Preview** and **Upload** buttons, depending on the step settings. It has no timestamps and no **Status** field. It completes itself and never blocks the chain. Its doers can still use its enabled tools afterwards.                   |
| **Link**               | Stands for a Link step (see the Pipelines guide). Details are below.                                                                                                                                                                                                                                                                |
| **Pending Assignment** | A Choose Doer step that the chain has just reached. It still needs a doer to be picked (Chapter 5).                                                                                                                                                                                                                                 |
| **Skipped**            | A Choose Doer step that was skipped instead of assigned. Also any step that a **Continue (Jump)** bypassed on its way to a later step (Chapter 4). Also a step added to the blueprint after the entry had already moved past it or finished.                                                                                        |

**The Link card**

It has a strip you can scroll sideways. Next to it is a rotated counter. What the counter and the strip show depends on the link's **Independent Form** setting:

With Independent Form **off**:

| Part        | What it shows                                                                                   |
| ----------- | ----------------------------------------------------------------------------------------------- |
| **Counter** | A `done/total` fraction. It counts how many of the spawned row’s own steps are finished or skipped. |
| **Strip**   | Shows no field data. Always reads "No response yet."                                            |

A linked workflow’s progress includes skipped steps in the completed count. The progress card stays highlighted until every counted step is complete.

If the Link step has **Forward Uploads** on, open the linked entry’s Start card preview to see files copied from the parent’s earlier steps alongside the files from its Start form. The linked entry keeps its copies if you later replace or remove the originals, or delete the parent entry.

With Independent Form **on**:

| Part        | What it shows                                                                                                                                                                      |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Counter** | `NX` (for example `3X`). It is the number of rows in the target blueprint that share this row's serial number.                                                                     |
| **Strip**   | Lists the spawned row's own field values. Every `number` field is summed across every row that shares its serial number. Reads "No response yet." until the first such row exists. |

Also:

- When a field has nothing in it, the strip shows a dash (`—`), not a blank.
- When on, a link does not create a single row to count steps on. That is why the counter reads `NX`.

**Computed Columns** (see the Pipelines guide's chapter on Linking Blueprints):

- They appear as extra columns after the raw field values.
- They are recalculated live from the spawned row's current data.
- They show only once the strip already has at least one raw field. An empty strip still reads "No response yet" and does not try to calculate.
- A column named in a `HIDE(...)` formula is left out of the strip completely. This applies to a raw field or another computed column.
- `TINT(...)` shows a colored bullet or colored text. Use a palette number, or use `TINT.E` for error, `TINT.W` for warning or `TINT.S` for success.

**The step-chain header** at the top shows each step's:

| Part            | What it shows                                                                                                                                                                                                                       |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Number and name | The step's number and name                                                                                                                                                                                                          |
| Duration chip   | The duration. For Link steps it shows a **Sync** or **Async** chip. For utility steps it shows **Async**.                                                                                                                           |
| Doers chip      | The first doer's name plus "+ N others" (you come first if you are one of them). **Unassigned** when the step has no doers. **System** for a Link step. Hover to see each doer’s full name, designation, photo and activity status. |

## 3.2 Reading a Resolved Step

Once a normal step is resolved, its card shows a timestamp with a mark:

| Mark        | Meaning                          |
| ----------- | -------------------------------- |
| Green check | Completed on time                |
| Amber check | Completed after its planned time |
| Red cross   | Marked as not done               |

## 3.3 Scrolling, Searching and Filtering

**Scrolling**

You can select and copy the text in the Start card and in Link steps that have Independent Form on.

- Scroll down to see older entries. More load automatically when you reach the bottom.
- Scroll sideways or drag the non-interactive area of the Timeline with your mouse. Form answer tables can be dragged sideways when they overflow.
- The start cards on the left move with the step cards as you scroll up and down. If you use the wheel over a form response that is too wide for its card, the response scrolls sideways. This also applies to Link steps with **Independent Form**. If the answers fit, the wheel moves the timeline up and down as usual.
- The step-chain header moves with them as you scroll sideways.
- On a desktop screen, the left column narrows when you scroll sideways, to leave more room for the steps. It widens again when you scroll back to the start.
- The **Expand** / **Collapse** button at the top of the project card controls this auto-collapse. **Expand** switches it off and keeps the column at full width. **Collapse** switches it back on.
- The app remembers your choice for each project and blueprint tab.

**Searching**

- Select a project to enable **Search timeline…**. An empty Timeline tab shows **Search is unavailable…**.
- All terms must match. Search by serial number, answers, remarks, date or year (such as `2026`), or a doer’s name, designation or department. Use double quotes to search for a phrase such as `"night shift"`.
- It lists only the matching entries for the blueprint tab you are on. Clear the search to see everything again.
- Search terms can be up to 50 characters.

**Sort order**

Use the sort icon in the search bar to switch between **Oldest** and **Newest**. The order applies to lists and search results. Timeline sorts by serial number, then by when the entry was created. Scroll to load more entries.

## 3.4 Removing an Entry

With write access to Chainlists, the **Remove** button on a Start Card deletes that whole entry.

1. Tap **Remove**.
2. Confirm "Do you really want to remove this entry?"
3. The entry disappears at once, while an undo toast counts down (4.1).

What to know:

- Removing an entry permanently deletes its files. These are the photos and documents on its form, and everything attached to its steps.
- The entry vanishes for everyone viewing the project, including from their Workspace.
- Only that entry is removed. Entries it created in linked blueprints stay where they are. To remove them, use their own blueprint tab.
- If the blueprint's Link step has **Independent Form** on, removing an entry also takes its `number` values out of the parent's Link card totals.
- The button is greyed out while the entry is still being created.

# Chapter 4 — Resolving a Step

**Who can resolve a step**

- Only the step's assigned doer can resolve it. If the step used Choose Doer, it is the doer who was picked.
- If the step was distributed instead, any of its doers can resolve it.
- **Having write access to Chainlists does not by itself let you resolve someone else's step.**

**How to resolve**

On a step you are the doer for, set the **Status** field:

| Status  | Meaning              |
| ------- | -------------------- |
| **Yes** | The step is complete |
| **No**  | The step is not done |

The step's **File Upload** setting may be **Block Yes**, **Block No** or **Block Both** (see the Pipelines guide). Then the matching option is disabled in the Status picker. It is not removed. It unlocks automatically once at least one file is attached.

**Files**

If the step allows file uploads:

- The **Upload** button lets you attach files.
- The **Preview** button lets you review what is attached so far.

| Limit                               | Value             |
| ----------------------------------- | ----------------- |
| Files per step                      | Up to 10 in total |
| Photos (JPEG, PNG, WebP, HEIC/HEIF) | Up to 10MB each   |
| PDFs                                | Up to 100MB each  |

More about files:

- If a selection would take the step past 10 files, none of it is uploaded. A message tells you.
- You can keep adding files after answering **Yes**, but not after **No**.
- To delete an uploaded file, open the preview and choose **Remove** from the file's **Options** button. You are asked "Do you really want to remove this file?" Deleting needs write access to Chainlists. Uploading only needed you to be the doer.

**Remarks**

If the step has **Doer Remarks** turned on, its card has a remarks box. It reads "No remarks yet" until someone writes in it.

- The step's doer can click in and type, up to 300 characters of plain text.
- The doer can do this even after the step is resolved.
- Click outside the box to save. Use **Undo** to restore the previous remark.
- Everyone else sees it read-only.

**Location**

If the step has **Record Location** turned on:

1. When you resolve the step, the app first asks your browser for your location. Allow it when prompted.
2. The step is resolved only once your location is captured.
3. If access is denied, the request times out, or location is not available, a message says so. The step stays as it was.
4. The recorded spot appears as a map labelled **Location** when you open the step's **Preview**.

**What happens next**

It depends on the step's **Yes Action** and **No Action**. They were set when the step was designed (see the Pipelines guide).

| Action               | What it does                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Continue (Next)**  | Moves the chain to the very next step                                                                                                                                                                                                                                                                                                                                                         |
| **Continue (Jump)**  | Moves the chain straight to a specific later step chosen when the blueprint was designed. Everything in between shows as **Skipped** (3.1), not **Future**.                                                                                                                                                                                                                                   |
| **Previous (Purge)** | Sends the entry back to the step before. Both steps and any utility steps between them are reset. Purging clears timestamps, Yes or No decisions, doer selections, remarks, location and uploaded files for the affected steps. The previous step is planned again, or waits for a new doer pick if it uses Choose Doer. This step waits for it, unless the previous step runs in Async Mode. |
| **Restart** options  | Either wipe the current submission back to step 1 (discarding the files and remarks on its steps), or create a duplicate alongside it                                                                                                                                                                                                                                                         |
| **Stop**             | Leaves the chain where it is                                                                                                                                                                                                                                                                                                                                                                  |

If you are not sure which applies, ask whoever designed the blueprint.

## 4.1 The Undo Window

Most actions in Chainlists do not reach the server straight away. The app shows the change at once, with a toast that has an **Undo** button and a countdown.

| Action                                    | Toast message                                                               |
| ----------------------------------------- | --------------------------------------------------------------------------- |
| Resolving a step                          | "Step will be updated"                                                      |
| Editing remarks                           | "Remarks will be updated"                                                   |
| Uploading files                           | "Files will be uploaded"                                                    |
| Choosing a doer, distributing or skipping | "Doer will be assigned" / "Doers will be assigned" / "Step will be skipped" |
| Submitting with **Form submit**           | "Form will be submitted"                                                    |
| Removing an entry                         | "Entry will be deleted"                                                     |
| Removing a photo or document              | "Photo will be removed" / "Document will be removed"                        |
| Saving **Form settings**                  | "Form will be updated"                                                      |

You have a **30-second undo window**.

- Tap **Undo** and the change is reverted. For **Form submit** and **Form settings**, the dialog reopens with what you entered, so nothing is lost.
- If you have moved to another module by then, the app brings you back to Chainlists first.
- Or do nothing. The change is sent when the window closes.
- Other people see the change only after it is sent.

If the server refuses the change (for example because of the entry limit in 7.1):

- The change is rolled back and a toast explains why.
- This works the same way in Timeline and in Workspace.

Uploads and remark edits also have an Undo window. Undo cancels a pending upload or restores the previous remark.

# Chapter 5 — Choosing a Doer

Some steps do not have fixed doers. When the chain reaches one, it shows as **Pending Assignment**.

Whoever did the step before then does one of these:

- picks who does the step from the **Doer** dropdown (limited to that step's doer list);
- selects **Everyone** to give the step to all of its doers; or
- selects **Skip** to bypass the step without assigning anyone.

Picking a doer or selecting **Everyone** opens the undo window immediately (4.1). **Skip** asks “Do you really want to skip this step?” before opening its undo window.

After that:

| Choice                  | Result                                                                                                                                                                                |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A doer is assigned      | The step appears in their Workspace. The previous step’s doer can still change the selection until the step has a Yes or No decision.                                                 |
| You select **Everyone** | The Doer field shows **Everyone**. The step appears in each doer’s Workspace. Any listed doer can answer it, and the previous step’s doer can still choose a specific person or skip. |
| You skip                | The step shows as **Skipped**. What happens next is the step's **Skip Action**. By default the chain carries on to the next step.                                                     |

Only whoever did the step before can choose. Write access to Chainlists does not grant it.

| The step before                     | Who chooses                          |
| ----------------------------------- | ------------------------------------ |
| Had a doer picked for it            | Only that person                     |
| Was distributed, or has fixed doers | Any of its doers                     |
| Was skipped                         | Whoever did the step before that one |

- If the chain jumped here, it is whoever did the step that jumped.
- Utility steps in between are passed over.
- Being one of this step's doers does not stop you choosing. You can even pick yourself.

Pending assignments also appear in the Workspace of whoever can choose (the **Workspace** guide).

# Chapter 6 — Working Across Linked Blueprints

Some blueprints link out to others, using Link steps built in Pipelines. For such a project:

- The project card has a tab along its bottom for the project's own blueprint, and one for every blueprint reachable from it.
- Its header shows the name of the blueprint you are on.
- Switch tabs to see the timeline rows of that part of the chain.
- Each tab keeps its own scroll position and its own **Expand** / **Collapse** setting (3.3).

Which tabs you see:

| Your access     | Tabs you see                                                                                                                                                                   |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Write access    | A tab for every blueprint in the chain                                                                                                                                         |
| No write access | Every tab, if you are a doer on at least one step anywhere in the chain. This is true even for blueprints you are not a doer on. If you are not a doer anywhere, you see none. |

A linked blueprint whose Link step has **Independent Form** on has its own submission form. So **Form submit** and **Form settings** are also available on its tab (Chapter 7).

# Chapter 7 — Starting a New Submission

Open the options menu on the project card. What you see depends on your access and on the blueprint tab you are on.

- **Select project** — always available. It switches to a different project (Chapter 2).
- **Form submit** — lets you fill in the blueprint's form yourself to start a new timeline row.
    - It is available only on the project's main blueprint tab. The exception is a linked blueprint's tab whose Link step has **Independent Form** on. That blueprint then has its own form.
    - **Accept Internal Responses** controls whether the dialog displays the form and accepts a submission. When responses are off, the dialog shows “Form is not accepting responses.” The same rule applies from Timeline, Feedbacks and step links.
- **Form settings** — switches the internal and external submission paths on or off, and manages the project's public form (Chapter 8).
    - It is available on the same tabs as **Form submit**.
    - You need write access to Chainlists, or you must be a doer on at least one step anywhere in the project's chain.
    - It is greyed out while a change you just saved is still in its undo window (4.1).
- **Close project** — closes the project on this Timeline tab. If you have several tabs open, the tab is removed. Otherwise it returns to the empty state, where the **+** button picks another project. Always available.

The same fields appear in **Form submit**, on the public link and in the Pipelines preview. If your organization has set up **Feedbacks**, open it from the main menu below **Guidebooks**. It uses the same form dialog. An open form updates when its fields, password or access settings change.

- Number fields accept whole numbers by default. A Blueprint number field with **Decimal** on also accepts decimal values.
- Text answers can be up to 100 characters. The Blueprint sets each field's minimum and maximum, and its **Required** and pattern rules still apply.

Photos and documents stay on your device until you submit.

After you confirm **Form submit**:

- The new row appears in the timeline at once, while the undo toast "Form will be submitted" counts down (4.1).
- If the server refuses the submission, the row disappears again. A toast gives the reason, and the form reopens with your answers still filled in.
- Reasons include **Accept Internal Responses** being switched off in the meantime, or the entry limit below.

If a step has **Form Submit** enabled, select a link beside its remarks to open the named form. Hover over the link to see **Submit a new form response**. The destination form checks its own access and password settings. Submitting from a step link or **Feedbacks** also shows **Form will be submitted**. Choose **Undo** to reopen the same form with its answers and attachments ready to submit again.

### Prefilling a form

Use the exact field label as the query parameter name. For example, `?Item%20Name=Wood%20%26%20Steel` fills **Item Name** with “Wood & Steel”. You can edit the answer before submitting. File fields use the form’s upload controls.

In a Blueprint step link, use `HEAD("Item Name")` to copy a value from the Timeline row’s Start card or `STEP(2, "Quantity")` to copy from the linked form at step 2. A reference like `STEP("Quantity")` uses the most recent previous linked step with a response. If a reference has no value, the destination field uses its usual default.

The form submission API accepts query parameters by label alongside the existing request body. When both supply a value for a label, the body value wins.

## 7.1 Entry Limit

A project can hold at most **100,000 entries per blueprint**.

- The count is kept separately for each blueprint in the chain. A project with two linked blueprints can hold 100,000 entries of each.
- Once a blueprint is full, every way of adding to it is refused. These are:
    - **Form submit**;
    - the public form page and its endpoint;
    - repeating schedules;
    - a Link step creating its linked entry;
    - a **Restart (Duplicate)** step.

What you see depends on where it happens:

| Where                                                            | What you see                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Form submit**                                                  | The new row disappears again. A toast shows "Blueprint entry limit reached." The form reopens with your answers kept.                                                                                                                                                  |
| **Public form page**                                             | The form is replaced by an error with that same message. The form comes back on its own if entries are removed. Anything posting to the endpoint gets the same message back.                                                                                           |
| **Resolving a step** that would add an entry to a full blueprint | This covers a Link step's linked entry and a Restart (Duplicate). The step is not resolved. It keeps its previous state, and a toast gives the reason. In Workspace, the card returns with the same toast. Remove entries from the full blueprint (3.4) and try again. |
| **Repeating schedules**                                          | A schedule cannot add entries to a full blueprint. Its daily check skips it until there is room.                                                                                                                                                                       |

# Chapter 8 — Form Settings, the Public Form & Connecting External Tools

Open **Form settings** from the project card's options menu. It controls how the project's blueprint form can be submitted, from inside the app or from outside it.

The dialog opens for the blueprint tab you are on. Each blueprint that has a form of its own (Chapter 7) has its own toggles, link and endpoint.

| Toggle                         | What it does                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Accept Internal Responses**  | Off by default. Allows signed-in users to open and submit the form in the app, including from **Feedbacks** (Chapter 7).                                                 |
| **Accept External Responses**  | Off by default. Allows opening the public form in a browser and sending responses through the public link or its API.                                                    |
| **Password Protect Responses** | Off by default. Its text reads "Require users to enter a password to open and submit the form". When it is on, anyone opening or submitting the form needs its password. |

The response switches are independent. A form checks whether it accepts responses for the way you opened it, then checks its limits, then asks for its password if one is set.

Turn on **Limit Responses** to close the form at a serial number, after a future date, or whichever comes first. The defaults are the highest serial number in the loaded Timeline rows plus one and tomorrow’s date. The serial number limit includes that submission. A **Date Limit** includes the selected day in the app’s time zone. Clear one field to use the other limit on its own. An open public form updates when another response arrives or when form settings change. Removing a limit reopens the form if it accepts responses and any password requirement is satisfied.

About **Password Protect Responses**:

- Turning it on fills in a random 10-character password with small letters, capital letters and numbers. Keep it or type your own.
- Clearing the password shows "Password is required." under the box, and **Save** stays off until you enter a valid password.
- Turning it off removes the password.
- Switching external responses off or on does not change it.

When you save a change:

- You see the undo toast "Form will be updated".
- You see the settings update in Timeline during the undo window. Once saved, open settings and submission forms refresh for other users.

At the top of the dialog, above the toggles, you find what you need to share the form or connect it to another system.

- Everyone who can open **Form settings** sees the **Password** (while the form is protected) and the **Form Link**, and can flip the toggles.
- The rest is shown only to people with write access to Chainlists.

| Item                                                                 | What it is                                                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Password**                                                         | Shown while **Password Protect Responses** is on. It starts as a random 10-character password with small letters, capital letters and numbers. You can type your own: 5 to 300 letters, numbers or symbols, with no spaces. Tap the eye icon to show or hide it, or the copy icon to copy it. |
| **Form Link**                                                        | A read-only link to the public submission page, with a copy button. Anyone with the link can fill in and submit the form without signing in, unless it is password protected. It is ideal for sharing with people outside the app.                                                            |
| **Submission Endpoint POST**                                         | A read-only URL for the same submission, offered as a plain `POST` endpoint with no sign-in. Use it to connect the form to an external tool, script or app that should submit entries by itself.                                                                                              |
| **Photo Upload Endpoint POST** and **Document Upload Endpoint POST** | Read-only URLs for sending files to a `photos` or `documents` field.                                                                                                                                                                                                                          |
| **Header**                                                           | Shown while the form is password protected. The header every request must carry, in the form `X-Form-Password: <password>`, with a copy button. The eye icon on **Password** hides or shows the password here too. Copying always copies the real password.                                   |
| **Body JSON**                                                        | A read-only example of the data the endpoint expects. It is generated from the blueprint's current form. Copy it as a starting template for an integration.                                                                                                                                   |

**Using the Submission Endpoint**

- Send the body as JSON. It is an array with one item per field.
- Each item's `label` must match the field's label exactly.
- The same **Required**, length and pattern rules apply.
- A rejected submission comes back with a message that lists what is wrong.
- If the form is password protected, send the password in the `X-Form-Password` header. The upload endpoints need it too.
- Without it, the request is refused with "Password is required.". With a wrong one, it is refused with "Password is incorrect.".

**Using the upload endpoints**

- Post the files as multipart form data, under the name `files`. You can send up to 10 per request.
- The response lists the URLs of the stored files.
- Put those URLs in that field's `data` when you submit.

**Body JSON** shows one item per field, each with its `label` and `data`.

**The public form page** shows the blueprint's form. Visitors do not sign in.

Its header shows:

- the project name;
- the blueprint name;
- a chip previewing the serial number the next submission will get (or, if the form has a **Serial Number** field, whatever you type there).

All three stay live on the page.

While the page is open, it updates automatically, without a refresh, when:

- the project or blueprint is renamed;
- fields are added, removed or changed in the form (anything already typed into a field that stays the same is kept);
- another submission comes in, or an entry is removed;
- **Accept External Responses** is switched off or on.

More about how it behaves:

- Switching it off replaces the form with the "not accepting responses" message straight away. Switching it back on brings the form back with what was already typed.
- If the connection drops for a moment, the page catches up on everything it missed as soon as it reconnects.
- Submitting creates a new timeline entry for that project, exactly as if you had used **Form submit** yourself.
- When done, it shows a confirmation: "Submitted", then "Thank you, your request #N has been recorded."

What visitors see when the form is not available:

| Situation                                               | Message                                                            |
| ------------------------------------------------------- | ------------------------------------------------------------------ |
| The link is invalid, or the project no longer exists    | "Form was not found in our system."                                |
| The project exists but Accept External Responses is off | "Form is not accepting responses."                                 |
| The blueprint reached its entry limit (7.1)             | An error saying so. It clears on its own once entries are removed. |

Also:

- The same "not found" message replaces an open form the moment it is taken down. For example, when the project is deleted or the blueprint is left without steps. The form returns on its own if it becomes available again.
- In each case the message replaces the form. It is not shown beside it.
- A submission the server rejects also shows its reason in place of the form.

**Password protected forms**

- The page asks for the password before it shows the form. Its header shows the project and blueprint names, above a **Password** box with an eye icon to show or hide what you type.
- Tap **Unlock**, or press Enter. The right password opens the form. A wrong one shows "Password is incorrect." under the box.
- The page keeps using the password while it stays open, for file uploads and for submitting.
- If the password is set or changed while the page is open, the page asks for it again. Anything already typed is kept.
- If the password is removed, the form opens again on its own.
- Both the in-app form dialog and the public page check whether responses are enabled before they ask for a configured password.

**File fields on the public form**

| Field       | Accepts                                            |
| ----------- | -------------------------------------------------- |
| `photos`    | JPEG, PNG, WebP or HEIC/HEIF only, up to 10MB each |
| `documents` | PDF only, up to 100MB each                         |

This is different from the doer upload in Chapter 4. The public page keeps the two kinds of attachment separate. It does not accept both in one field.
