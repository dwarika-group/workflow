# Chapter 1 — Overview

The Chainlists bottom navigation shows **Workspace**, **Forms** and **Timeline** on desktop. On a phone, the navigation shows **Workspace** and **Forms**.

- The app remembers the tab you opened last.
- The first time, you land on Workspace.
- While steps wait for you, you also get reminders on WhatsApp and email. When and how often is explained in the Checklists guide, section 7.2.

A count badge on a tab shows what is waiting for you:

| Tab           | What the badge counts                                                 |
| ------------- | --------------------------------------------------------------------- |
| **Workspace** | The number of tasks listed                                            |
| **Timeline**  | The number of active steps you can act on in what that tab is showing |

The **Forms** tab has no badge.

| Tab           | What it is                                                                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Timeline**  | Where you follow one project. Pick a project to see every submission laid out step by step, and resolve each step when it is due. Chapters 2 to 8 cover this tab.                  |
| **Workspace** | A personal view, across all blueprints, of everything assigned to you. You do not need to open each project's Timeline to find your work. The **Workspace** guide covers this tab. |
| **Forms**     | A list of the project forms you can submit. The **Forms** guide covers this tab.                                                                                                   |

About Timeline tabs:

- On a desktop-width screen, you can keep up to three projects open at once, each in its own tab.
- With one tab the label reads **Timeline**. With more, they read **Timeline 1**, **Timeline 2** and so on.
- Selected projects stay in order. When there is room, the final Timeline tab is empty so you can choose another project.
- On a phone, the Timeline tabs are hidden and any open projects are closed. Use **Workspace** for tasks and **Forms** for submissions.

When a tab has nothing to show, it reads **Nothing here yet** with a hint:

| Tab                   | Hint                             |
| --------------------- | -------------------------------- |
| **Workspace**         | "Pending tasks will appear here" |
| **Forms**             | "Forms will appear here"         |
| An empty Timeline tab | "Tap + to select a project"      |

# Chapter 2 — Selecting a Project

To open a project:

1. On an empty Timeline tab, tap the **+** button (tooltip **Select project**) to open the **Select project** dialog.
2. Choose a **Project** (required). Projects are grouped under the name of their blueprint.
3. Tap **Save**. If nothing is chosen, the field shows "Please select a project."

Good to know:

- Each Timeline tab shows one project at a time.
- Open the empty Timeline tab and tap **+** to choose another project. To replace the project in the current tab, use **Select Project** in its options menu (Chapter 7).
- A project that is already open in another Timeline tab is not offered again.
- A project with a Pipelines change still in its undo window is shown greyed out and cannot be picked yet.
- The app remembers the last project you viewed in each Timeline tab.
- Opening a populated Timeline closes the main menu and Note drawer. Returning to Workspace or an empty Timeline restores them if you did not manually change either drawer.
- If a project is deleted or you lose access, its tab closes when the app receives the update. The remaining projects keep their relative order.
- It also remembers which linked-blueprint tab you had open. When you reopen the project, you return to the same tab, at the same horizontal scroll position. It does not reset to the main blueprint tab.
- Timelines work on desktop-width screens. On a phone, open **Forms** to submit a response.

Which projects you can pick depends on your access:

| Your access                | Projects you see                                    |
| -------------------------- | --------------------------------------------------- |
| Write access to Chainlists | Projects whose Doer Access allows you               |
| No write access            | Only projects that include you (see the next table) |

For readers, the project’s **Doer Access** determines eligibility:

| Project's Doer Access | You see it if                                                                                         |
| --------------------- | ----------------------------------------------------------------------------------------------------- |
| **Everyone**          | You are a doer on at least one step in its chain                                                      |
| **Blacklist**         | You are a doer on at least one step in its chain, and you are not on its list                         |
| **Whitelist**         | You are on its list. You still need to be a doer on at least one step in the chain to see its entries |

Doer Access is set when the project is modified in Pipelines. If it changes while you use the app:

- the project appears in your list, or drops out of it, straight away;
- a project that drops out is closed if it was open.

Your own Pipelines changes preview during Undo. Undo restores any Timeline tabs hidden by that preview.

# Chapter 3 — Reading the Timeline

The view has three parts:

- **Left:** the project's details. These are the project name, the name of the blueprint you are viewing, and the blueprint tabs (Chapter 6).
- **Top:** the chain of steps. Drag a step card left or right with your mouse to scroll the timeline.
- **Below:** a grid of step cards. There is one row per submission and one column per step.

Rows are listed by serial number, highest first. Rows that share a serial number, such as linked entries for the same parent row, are listed newest first. See 3.3 to reverse this.

Each row starts with its own **Start Card**. It shows:

- the row's serial number (`#N`);
- a **Timestamp** for when the row was created;
- the row's own form answers. You can select and copy each answer or the serial number with **Ctrl+A** or **Cmd+A** after selecting text in that cell.

Next to the Start Card:

- **Preview** opens the row’s uploaded photos or documents. Pending entries unlock their controls after saving or Undo.
- With write access to Chainlists, a **Remove** button deletes the entry (3.4).

A row created by a repeating schedule has two answers of its own: **Frequency** (for example Daily) and **Name**.

## 3.1 Step Card Types

| Card                   | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Future**             | An empty, dashed placeholder. It becomes active once the chain reaches it.                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Normal**             | An active or resolved step. It shows the planned time (day/month and time) next to a blue question-mark dot, and a **Status** field. The planned time reads **Unassigned** while no doer has been picked yet. The card also shows any extras the step allows. These are a remarks box, form links, **Preview** and **Upload** buttons, and the chosen **Doer** on a Choose Doer step. A distributed step shows **Everyone** under **Doers** instead (Chapter 5). Active steps have a highlighted border. |
| **Utility**            | A step with Utility Mode on (see the Pipelines guide). It can show remarks, form links or **Preview** and **Upload** buttons, depending on the step settings. Without remarks, it shows how many files are attached (for example "2 files"). It has no timestamps and no **Status** field. It completes itself and never blocks the chain. Its doers can still use its enabled tools afterwards.                                                                                                         |
| **Link**               | Stands for a Link step (see the Pipelines guide). Details are below.                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| **Pending Assignment** | A Choose Doer step that the chain has just reached. It still needs a doer to be picked (Chapter 5).                                                                                                                                                                                                                                                                                                                                                                                                      |
| **Skipped**            | A plain card with a skip icon. It marks a Choose Doer step that was skipped instead of assigned. Also any step that a **Continue (Jump)** bypassed on its way to a later step (Chapter 4). Also a step added to the blueprint after the entry had already moved past it or finished.                                                                                                                                                                                                                     |

**The Link card**

What it shows depends on the link's **Independent Form** setting.

With Independent Form **off**, the card shows a single line such as "2/5 completed". It counts how many of the linked entry's own steps are finished or skipped, out of all its steps (utility steps are not counted). The card stays highlighted until every counted step is done.

With Independent Form **on**, the card has a strip you can scroll sideways, with a rotated counter next to it.

If the Link step has **Forward Uploads** on, open the linked entry’s Start card preview to see files copied from the parent’s earlier steps alongside the files from its Start form. The linked entry keeps its copies if you later replace or remove the originals, or delete the parent entry.

| Part        | What it shows                                                                                                                                                                |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Counter** | `NX` (for example `3X`). It is the number of rows in the linked blueprint that share this row's serial number.                                                               |
| **Strip**   | Lists the linked rows' field values. Every number field is added up across every row that shares the serial number. Reads "No response yet" until the first such row exists. |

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

| Part            | What it shows                                                                                                                                                                                                                                                                                                                                         |
| --------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Number and name | The step's number and name                                                                                                                                                                                                                                                                                                                            |
| Duration chip   | The duration. For Link steps it shows a **Sync** or **Async** chip. For utility steps it shows **Async**.                                                                                                                                                                                                                                             |
| Doers chip      | The first doer's first name (shortened if long) plus "+ N other(s)" when there are more (you come first if you are one of them). **Unassigned** when the step has no doers. **System** for a Link step. Hover to see each doer’s name, designation, photo and activity status. Names and designations longer than 25 characters end with an ellipsis. |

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
- A record appears if any word or quoted phrase matches. Search by serial number, answers, remarks, a step name, **Yes** / **No**, a created, planned or resolved date or year, or a doer’s name, designation or department. Use double quotes to search for a phrase such as `"night shift"`.
- It lists only the matching entries for the blueprint tab you are on. Switch blueprint tabs to see the matches there. Clear the search with the **×** button to see everything again.
- Search terms can be up to 50 characters. An open search refreshes when you reconnect.

**Sort order**

Use the sort icon in the search bar to switch between **Oldest** and **Newest**. The order applies to lists and search results. Timeline sorts by serial number, then by when the entry was created. Scroll to load more entries.

## 3.4 Removing an Entry

With write access to Chainlists, the **Remove** button on a Start Card deletes that whole entry.

1. Tap **Remove**.
2. Confirm "Do you really want to remove this entry?"
3. The entry disappears at once, while the undo toast "Entry will be removed" counts down (4.1).

What to know:

- Removing an entry permanently deletes its files. These are the photos and documents on its form, and everything attached to its steps.
- The entry vanishes for everyone viewing the project, including from their Workspace.
- Only that entry is removed. Entries it created in linked blueprints stay where they are. To remove them, use their own blueprint tab.
- If the blueprint's Link step has **Independent Form** on, removing an entry also takes its `number` values out of the parent's Link card totals.
- The button is greyed out while the entry is still being created, or while another change to it is in its undo window.
- With write access, you can also remove a single photo or document from the entry: open the Start Card's **Preview** and choose **Remove** from the file's **Options** button.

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

- If a selection would take the step past 10 files, none of it is uploaded. The toast "File exceeds the count limit." tells you. **Upload** is greyed out once the step has 10 files.
- You can keep adding files after answering **Yes**, but not after **No**.
- **Preview** is greyed out until something is attached.
- In the preview, the file's **Options** button offers **Download**. With write access to Chainlists it also offers **Remove**. You are asked "Do you really want to remove this file?" Uploading only needs you to be the doer.

**Remarks**

If the step has **Doer Remarks** turned on, its card has a remarks box. It reads "No remarks yet" until someone writes in it.

- The step's doer can click in and type, up to 300 characters of plain text. While typing, an empty box reads "Type your remarks here…".
- The doer can do this even after the step is resolved.
- Click outside the box to save. Use **Undo** to restore the previous remark.
- Everyone else sees it read-only.

**Location**

If the step has **Record Location** turned on:

1. When you resolve the step, the app first asks your browser for your location. Allow it when prompted.
2. The step is resolved only once your location is captured.
3. If access is denied, the request times out, or location is not available, a message says so. The step stays as it was.
4. The recorded spot appears as a map when you open the step's **Preview**. It is labelled with the area and city, or **Location** if those are not known.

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
| Submitting with **Form Submit**           | "Form will be submitted"                                                    |
| Removing an entry                         | "Entry will be removed"                                                     |
| Removing a photo or document              | "Photo will be removed" / "Document will be removed"                        |

You have a **{{UNDO_SECONDS}}-second undo window**.

- Tap **Undo** and the change is reverted. For **Form Submit**, the dialog reopens with what you entered, so nothing is lost.
- If you have moved to another module by then, the app brings you back to Chainlists first.
- Or do nothing. The change is sent when the window closes.
- Other people see the change only after it is sent.

If the server refuses the change (for example because of the entry limit in 7.1):

- The change is rolled back and a toast explains why.
- This works the same way in Timeline and in Workspace.

Uploads and remark edits also have an Undo window. Undo cancels a pending upload or restores the previous remark.

In Workspace, skipping a step shows "Step will be updated" instead, because the card leaves your list.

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

A linked blueprint whose Link step has **Independent Form** on has its own submission form. **Form Submit** is also available on that tab (Chapter 7). Its **Serial Number** field connects the response to a parent row. If that blueprint also has its own project, the main form for that project continues to assign serial numbers automatically.

# Chapter 7 — Starting a New Submission

Open the **Options** button (three dots) on the project card. What you see depends on your access and on the blueprint tab you are on.

- **Select Project** — always available. It switches to a different project (Chapter 2).
- **Form Submit** — starts a new timeline row.
    - You need write access to Chainlists, or you must be a doer on at least one step anywhere in the project's chain. Project access and the form’s response settings also apply.
    - It is available only on the project's main blueprint tab. The exception is a linked blueprint's tab whose Link step has **Independent Form** on. That blueprint then has its own form.
    - **Accept Internal Responses** controls whether the dialog displays the form and accepts a submission. When responses are off, the dialog shows “Form is not accepting responses.” The same rule applies from Timeline, Forms, Feedbacks and step links.
- **Close Project** — closes the project on this Timeline tab. If you have several tabs open, the tab is removed. Otherwise it returns to the empty state, where the **+** button picks another project. Always available.

The whole **Options** button is greyed out while a Pipelines change to this project, its blueprint or its form settings is still in its undo window (4.1).

**Filling in the form**

1. Choose **Form Submit**. The **Form submit** dialog opens.
2. If the form is password protected, enter the **Form password** and tap **Open**. A wrong password shows "Password is incorrect."
3. Fill in the fields and tap **Save**. **Save** stays unavailable until every field is valid.

The same fields appear in **Form Submit**, on the public link and in the Pipelines preview. In-app attachments upload after Undo ends. Undo reopens the draft with the selected files. If your organization has set up **Feedbacks**, open it from the main menu below **Guidebooks**. It uses the same form dialog. An open form updates when its fields, password or access settings change.

- Number fields accept whole numbers by default. A Blueprint number field with **Decimal** on also accepts decimal values.
- Text answers can be up to 100 characters, and number answers up to 25 characters. The Blueprint sets each field's minimum and maximum, and its **Required** and pattern rules still apply.
- Photo and document fields can also have a maximum number of files set in the Blueprint.

Photos and documents stay on your device until you submit.

After you confirm **Form Submit**:

- The new row appears in the timeline at once, while the undo toast "Form will be submitted" counts down (4.1).
- If the server refuses the submission, the row disappears again. A toast gives the reason, and the form reopens with your answers still filled in.
- Reasons include **Accept Internal Responses** being switched off in the meantime, or the entry limit below.

If a step has **Form Submit** enabled, select a link beside its remarks to open the named form. The dialog takes the link's name as its title. Hover over the link to see **Submit a new form response**. The links are greyed out while a change to that step is in its undo window. The destination form checks its own access and password settings. Submitting from a step link or **Feedbacks** also shows **Form will be submitted**. Choose **Undo** to reopen the same form with its answers and attachments ready to submit again.

### Prefilling a form

Use the exact field label as the query parameter name. For example, `?Item%20Name=Wood%20%26%20Steel` fills **Item Name** with “Wood & Steel”. You can edit the answer before submitting. File fields use the form’s upload controls.

In a Blueprint step link, use `HEAD("Item Name")` to copy a value from the Timeline row’s Start card or `STEP(2, "Quantity")` to copy from the linked form at step 2. A reference like `STEP("Quantity")` uses the most recent previous linked step with a response. If a reference has no value, the destination field uses its usual default.

The form submission API accepts query parameters by label alongside the existing request body. When both supply a value for a label, the body value wins.

## 7.1 Entry Limit

A project can hold at most **100,000 entries per blueprint**.

- The count is kept separately for each blueprint in the chain. A project with two linked blueprints can hold 100,000 entries of each.
- Once a blueprint is full, every way of adding to it is refused. These are:
    - **Form Submit**;
    - the public form page and its endpoint;
    - repeating schedules;
    - a Link step creating its linked entry;
    - a **Restart (Duplicate)** step.

What you see depends on where it happens:

| Where                                                            | What you see                                                                                                                                                                                                                                                           |
| ---------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Form Submit**                                                  | The new row disappears again. A toast shows "Blueprint entry limit reached." The form reopens with your answers kept.                                                                                                                                                  |
| **Public form page**                                             | The form is replaced by an error with that same message. The form comes back on its own if entries are removed. Anything posting to the endpoint gets the same message back.                                                                                           |
| **Resolving a step** that would add an entry to a full blueprint | This covers a Link step's linked entry and a Restart (Duplicate). The step is not resolved. It keeps its previous state, and a toast gives the reason. In Workspace, the card returns with the same toast. Remove entries from the full blueprint (3.4) and try again. |
| **Repeating schedules**                                          | A schedule cannot add entries to a full blueprint. Its daily check skips it until there is room.                                                                                                                                                                       |

# Chapter 8 — Public Forms

To manage response access, limits, passwords or integration details, open **Pipelines/Projects → Forms** and select a blueprint. Use **Chainlists/Forms** to submit from the app on any screen.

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
- Submitting creates a new timeline entry for that project, exactly as if you had used **Form Submit** yourself.
- When done, it shows a confirmation: "Submitted", then "Thank you, your request #N has been recorded."

What visitors see when the form is not available:

| Situation                                               | Message                                                                         |
| ------------------------------------------------------- | ------------------------------------------------------------------------------- |
| The link is invalid, or the project no longer exists    | "Form was not found in our system."                                             |
| The project exists but Accept External Responses is off | "Form is not accepting responses."                                              |
| The form's serial number limit has been reached         | "Form has reached its serial number limit."                                     |
| The form's date limit has passed                        | "Form date limit has passed."                                                   |
| The blueprint reached its entry limit (7.1)             | "Blueprint entry limit reached." It clears on its own once entries are removed. |

Also:

- The same "not found" message replaces an open form the moment it is taken down. For example, when the project is deleted or the blueprint is left without steps. The form returns on its own if it becomes available again.
- In each case the message replaces the form. It is not shown beside it.
- A submission the server rejects also shows its reason in place of the form.

**Password protected forms**

- The page asks for the password before it shows the form. Its header shows the project and blueprint names (or **Password required** when they are not known), above a **Password** box with an eye icon (**Show** / **Hide**) to show or hide what you type.
- Tap **Unlock**, or press Enter. The right password opens the form. A wrong one shows "Password is incorrect." under the box.
- The page keeps using the password while it stays open, for file uploads and for submitting.
- If the password is set or changed while the page is open, the page asks for it again. Anything already typed is kept.
- If the password is removed, the form opens again on its own.
- Both the in-app form dialog and the public page check whether responses are enabled before they ask for a configured password.

**File fields on the public form**

| Field         | Accepts                                            |
| ------------- | -------------------------------------------------- |
| **Photos**    | JPEG, PNG, WebP or HEIC/HEIF only, up to 10MB each |
| **Documents** | PDF only, up to 100MB each                         |

This is different from the doer upload in Chapter 4. The public page keeps the two kinds of attachment separate. It does not accept both in one field.

Chosen files stay on the visitor's device until **Submit** is tapped. They are uploaded first, then the response is sent. If an upload fails, the field shows the reason and nothing is submitted.

Doer tooltips dim employees outside their duty hours, on full leave, or affected by a full office closure, holiday, or weekly day off.
