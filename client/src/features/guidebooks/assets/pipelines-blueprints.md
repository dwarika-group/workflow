# Chapter 1 — Overview

The Pipelines section has three tabs. The app remembers the tab you used last.

| Tab            | What it is for                                                                                                              |
| -------------- | --------------------------------------------------------------------------------------------------------------------------- |
| **Blueprints** | Design a reusable, ordered chain of steps. Attach a submission form to it.                                                  |
| **Projects**   | Create one or more live copies (instances) of a blueprint. Each project gets its own timeline of submissions in Chainlists. |
| **Repeating**  | Schedule a project to produce a new timeline entry by itself, again and again, at a chosen time of day.                     |

**Search and order**

Type a search and press **Enter**. A record appears if any word or quoted phrase matches. Use double quotes to keep a phrase together. For example, `"night shift" 2026` finds records that contain the phrase or the year.

Use the arrow in the search bar to change the order. It works in the normal list and in search results. Scroll down to load more cards.

- On **Blueprints** and **Projects**, it switches between **Ascending** and **Descending** by name.
- On **Repeating**, it switches between **Newest** and **Oldest** by creation date.

| Tab        | What search matches                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Blueprints | Blueprint name, description, its project names, parent names, step names and numbers, linked blueprint names, doer details and dates |
| Projects   | Project name, blueprint name, the names of its forms, starting number, doer details and dates                                        |
| Repeating  | Schedule name, project name, blueprint name, frequency, doer details and dates                                                       |

Search for a doer by name, designation or department. Search dates by weekday, day of the month, month name or year.

When a tab has nothing to show, it reads **Nothing here yet**. With write access, the hint tells you to tap **+** to create one.

**Undo**

Every change you make here is announced in a toast, a small pop-up message with an **Undo** option. This covers creating, editing, reordering and removing.

- Tap **Undo** before its countdown ends. For a creation or an edit, the dialog reopens with what you entered. In Form Designer, you can save the restored draft again without making another edit.
- If a step was reordered on another device while your change was pending, the app loads the saved order. A removal already performed on another device stays removed.
- A validation error is shown in a toast. For creations and edits, the dialog reopens with your entries so you can fix them.
- If you have moved to another module by then, the app brings you back to Pipelines first.

**Read-only access**

With read-only access to Pipelines, you can look but not change anything.

- The **+** button is hidden.
- Blueprint and project option menus are disabled.
- **Add step** is disabled.
- A step's menu offers only **Preview**.
- A repeating chaintask's menu offers only **Preview**.

You only see the blueprints, and the projects built on them, where you are a doer on at least one step.

# Chapter 2 — Building a Blueprint

Tap the **+** button on the Blueprints tab to create one. You are asked for:

| Field           | Rule                                                                |
| --------------- | ------------------------------------------------------------------- |
| **Name**        | 1 to 100 characters                                                 |
| **Description** | 10 to 300 characters. A short summary of what the blueprint is for. |

Limits and starting state:

- Up to **100 blueprints** can exist at a time. The **+** button disappears once you reach the limit.
- A new blueprint starts with no steps.
- It also starts with a default submission form already attached. This is a single required **Name** text field. You can reshape it in the Form designer (Chapter 5).

Tap a blueprint's card to expand it. You see the chain, laid out in a zigzag grid. The app remembers whether each card is expanded.

Open a blueprint's options menu to find these:

| Option      | What it does                             |
| ----------- | ---------------------------------------- |
| **Modify**  | Change the name and description          |
| **Form**    | Edit the submission form (Chapter 5)     |
| **Reorder** | Turn on reorder mode for its steps (3.1) |
| **Export**  | Download it (2.1)                        |
| **Remove**  | Delete it. You are asked to confirm.     |

A blueprint cannot be removed while:

- it has projects;
- another blueprint links to it (Chapter 4). Unlink or remove those first;
- one of its projects is being created or removed, and the undo toast for that action is still showing.

For the last case, the options menu stays disabled while the project change can still be undone. You can still expand or collapse the blueprint card.

If another blueprint links to this one:

- Hover over or focus the **N parents** chip to see the icon, name and available description of each parent. Names and descriptions longer than 25 characters end with an ellipsis.
- **Remove** stays unavailable until it is unlinked.
- **Form** stays available if the blueprint has existing projects or its Link step has **Independent Form** turned on (Chapter 4).

## 2.1 Exporting and Importing

**Export**

- Use **Export** on a blueprint's options menu to download it as a single `.blueprint.json` file.
- The option shows a spinner for a moment, then the download starts.
- The file also holds every blueprint it reaches through Link steps.
- A blueprint that is itself a Link step's target does not offer **Export**. Export its parent instead. That brings the whole family along in one file.

**Import**

1. Long-press the **+** button on the Blueprints tab. The file chooser opens.
2. Pick the `.blueprint.json` file.

The whole family in the file is created together. It goes through the same undo-toast flow as any other creation.

Blueprint backups can include drafts with no steps. They preserve form settings, including the location values and option choices, as well as **Form Submit** links and **Forward Uploads**.

The import is rejected outright, with a message explaining why, if:

- any blueprint in the file breaks a normal limit:
    - name or description length;
    - step count;
    - step name length;
- the total would pass **100 blueprints**;
- a Link step's target cannot be found inside the same file;
- a Link step would create a cycle;
- none of a step's doers matches an active employee.

Doers travel in the file by phone number. Each number is matched to an active employee in the company the file is imported into.

- A number with no active employee is skipped. The step keeps the doers that do match.
- Each step needs at least one matching doer. If none of its numbers match, the import is rejected and the message names the step.

# Chapter 3 — Adding Steps

Tap **Add step** at the end of the chain to add one. Up to **100 steps** per blueprint are allowed. The tile is disabled once you reach the limit.

Each step has:

| Field                          | Details                                                                                                                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Color**                      | An optional color from a numbered palette (**C-1** to **C-250**), or **Default**. It tints the step's number badge. Its only job is to help you tell steps apart at a glance. The numbers in a Link step's `TINT(N)` formulas (Chapter 4) use this same palette. |
| **Doers**                      | One to **10** employees responsible for the step. At least one is required.                                                                                                                                                                                      |
| **Step Name**                  | 10 to 100 characters.                                                                                                                                                                                                                                            |
| **Unit** and **Duration**      | Set the step's deadline once it becomes active. See below.                                                                                                                                                                                                       |
| **Yes Action** / **No Action** | What happens once the step is resolved Yes or No. See below.                                                                                                                                                                                                     |

**Unit and Duration**

The deadline is worked out like this: deadline = start time + duration.

| Unit    | Duration goes up to                   |
| ------- | ------------------------------------- |
| Minutes | 59 minutes                            |
| Hours   | 23 hours                              |
| Days    | 29 days                               |
| Months  | 12 months (a month counts as 30 days) |

A new step starts at 1 hour.

**Yes Action and No Action**

These decide what happens once the step is resolved Yes or No.

- The defaults are **Continue (Next)** for Yes and **Stop** for No.
- They are hidden when **Async Mode** is on. Async steps do not wait on a resolution.

**Skip Action** works the same way, for a **Choose Doer** step that was skipped instead of assigned.

- It shows up only while **Choose Doer** is on. The default is **Continue (Next)**.
- Like Yes and No, it is hidden when **Async Mode** is on. A skipped async step always carries on to the next step.
- With **Continue (Next)** or **Continue (Jump)**, the next step counts its time from when the skipped step was reached. The other actions plan from the moment of the skip.
- Switching **Choose Doer** off, or moving the step to the first position, resets it to **Continue (Next)**.

| Action              | Effect                                                                                                                                                                                                                                          |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Continue (Next)     | Advances the chain to the very next step.                                                                                                                                                                                                       |
| Continue (Jump)     | Advances the chain to a specific later step instead of the next one. See below.                                                                                                                                                                 |
| Previous (Purge)    | Sends the entry back to the previous actionable step and resets the steps in between. See below.                                                                                                                                                |
| Restart (Purge)     | Restarts this submission at step 1 with the same serial number. It clears the progress, files, remarks and recorded location from every step in the submission.                                                                                 |
| Restart (Duplicate) | Leaves this submission stopped. Starts a brand-new one from step 1 with the same form answers and the next serial number. It is refused if the project already holds the maximum number of entries for this blueprint (the **Projects** guide). |
| Stop                | The chain stops here.                                                                                                                                                                                                                           |

**Previous (Purge)** goes one step back.

- The previous step, this step and any utility steps between them are reset. Their progress, files, remarks and recorded locations are cleared.
- The previous step gets a fresh planned time, as if it had just been reached. Its doers are notified if **Notify Doers** is on.
- If the previous step uses **Choose Doer**, its doer is cleared too, so a doer has to be picked again (or the step skipped). Planned times then count from the moment the entry was sent back.
- What happens to this step depends on the previous step:
    - previous step in **Async Mode**: this step gets a fresh planned time straight away;
    - otherwise: this step waits until the previous step is resolved again.
- Utility steps are skipped when looking back. They run again on the way forward.
- If the previous step is a Link step that waits for its linked entry, that entry is kept. If it has already finished, the link passes again at once and this step gets a fresh planned time.
- It is greyed out on the first step. If a reorder moves this step to the first position, the action resets to the default (**Continue (Next)** for Yes, **Stop** for No).
- If there is no earlier step to go back to, it behaves like **Stop**.

**Continue (Jump)** reveals a **Yes Step** / **No Step** / **Skip Step** picker.

- The picker lists the steps after this one. Each shows the step's number badge and name.
- The very next step is not offered. Use Continue (Next) for that.
- A step that another step already jumps to is not offered either.
- The option stays greyed out while no step qualifies.
- The action quietly resets to Continue (Next), and the picker clears, if:
    - a later reorder moves the chosen step to before this one;
    - a later reorder makes it the very next step; or
    - the chosen step is removed.

**Settings:**

| Setting             | What it does                                                                                                                                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Utility Mode        | Makes the step a **utility step**. It can collect remarks, open forms or accept files. It never blocks the chain. See below.                                                                                                                                       |
| Async Mode          | Starts the next step immediately. It does not wait for this one to be resolved.                                                                                                                                                                                    |
| Additional Duration | Adds the form's own duration field on top of this step's duration.                                                                                                                                                                                                 |
| Inherit Time        | Starts counting from the previous step's planned time (its deadline). Normally it counts from when the previous step was actually resolved. Not available on the first step.                                                                                       |
| Examine Timetable   | Moves the deadline to the next time the doers are available, at their usual start time.                                                                                                                                                                            |
| Notify Doers        | Sends a reminder message to every doer once the step becomes active.                                                                                                                                                                                               |
| Choose Doer         | Lets whoever did the previous step pick which of this step's doers does it, give it to all of them with **Everyone**, or skip the step. Without it, the step goes to all of them. Not available on the first step. What a skip does is set by the **Skip Action**. |
| Record Location     | Records the doer's GPS coordinates when they resolve the step.                                                                                                                                                                                                     |
| Doer Remarks        | Lets doers leave a remark of up to 300 characters on the step. Other doers can read it.                                                                                                                                                                            |
| Form Submit         | Adds one or more named form links to the Timeline step.                                                                                                                                                                                                            |
| File Upload         | Lets doers attach files when completing the step.                                                                                                                                                                                                                  |

**Additional Duration**

- Turning this on for any step in the blueprint makes the **Additional Duration** field appear on the blueprint's form (Chapter 5).
- You do not add or remove that field by hand.

**Inherit Time**

- Skipped steps are ignored when finding "the previous step."
- A skipped step is one that was jumped over, or a skipped Choose Doer.

**Examine Timetable**

- It moves the deadline if the deadline would land on a day the office is closed.
- It also moves the deadline when every doer is on leave.
- In both cases the raw duration is not used.

**Notify Doers**

- A chip for one doer shows up to ten characters of their first name. Hover to see the full details.
- The app starts sending the message as soon as the step becomes active. It includes the step name and row number, such as **Assigned: Purchasing of Depot: Check receipt: #31.** The email subject starts with **Task Assigned**.
- On a Choose Doer step, it goes only to the chosen doer. Choosing **Everyone** notifies all of its doers who have **Task Reminders** enabled. Changing the assignment sends a fresh notification to the new assignee or assignees.
- A doer is reminded only if all of these are true:
    - **Task Reminders** is on in their employee settings;
    - they are within their working hours;
    - they are not on leave;
    - the office is not closed that day.
- Doers with no working hours on record are not reminded.
- Doers with no phone number on record are not reminded.

**Record Location**

- Resolving the step needs location access.
- If the browser denies it, or it cannot be read, the step stays unresolved.

**File Upload**

Turning this on enables a **Type** picker.

| Type           | Effect                                                                       |
| -------------- | ---------------------------------------------------------------------------- |
| **Optional**   | Nothing is blocked.                                                          |
| **Block Yes**  | Keeps the Yes Status option unavailable until at least one file is attached. |
| **Block No**   | Keeps the No Status option unavailable until at least one file is attached.  |
| **Block Both** | Keeps both Status options unavailable until at least one file is attached.   |

The blocked option unblocks automatically once a file is attached.

**Adding form links.** Turn on **Form Submit**, enter a label of up to 25 characters and paste a form link from this app. The full link can be up to 300 characters. Press **Enter** on a valid row to add another link. A step can hold up to **10** form links, and each label must be different. The label appears on the step and becomes the title of the dialog that opens. Append query parameters by exact field label to prefill answers. Use `HEAD("Item Name")` to read the Start card or `STEP(2, "Quantity")` to read a linked form. The Timeline encodes the values before opening the form.

**Utility steps.**

A utility step can collect remarks, open forms or accept files. It never blocks the chain.

When **Utility Mode** is on:

- Only these stay available: Async Mode (locked on), Doer Remarks, Form Submit and File Upload.
- Doer Remarks is switched on for you, unless File Upload is already on.
- File Upload's **Type** stays at **Optional**.
- Unit, Duration, Yes/No Action and the other settings are hidden.
- Turn on at least one of Doer Remarks, Form Submit or File Upload.
- The step has no Yes/No and no deadline.

How a utility step behaves:

- When the chain reaches it, it is completed on the spot.
- The next step starts straight away, as if the utility step were not there. The planned times of the steps after it do not shift.
- Its doers can add remarks, open forms or upload files from then on, depending on the enabled settings.
- It never appears in Workspace.
- It does not count toward Performance.
- Its card header shows **Async** instead of a duration.
- A step that uses **Choose Doer** may come after a utility step. Then whoever did the last regular step before it picks the doer.

You can turn on Utility Mode for an existing step and save the change. Check whether any entry is waiting for that step first.

- Entries waiting on that step (for a Yes/No or a Choose Doer pick) get stuck.
- Past Performance numbers change, because utility steps are excluded from them.
- So only do it when you know no entry depends on the step.

To add a **Link step** instead of a normal step, long-press **Add step**. See Chapter 4.

## 3.1 Reordering Steps

By default, dragging one step onto another **swaps** their positions.

Each blueprint's options menu has its own **Reorder** switch. It is available while the blueprint's card is expanded.

| Reorder switch | Dragging a step onto another step                                                                                                         |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Off (default)  | **Swaps** the two steps.                                                                                                                  |
| On             | Switches to **insert/move** behavior. You can drop a step between two others. The dragged step lands just before the step you drop it on. |

- Each blueprint has its own **Reorder** switch. It turns off again when you leave the Blueprints tab or reload the app.
- Only people with write access can drag steps.
- A step that is still being saved cannot be dragged.
- A step that ends up in the first position has its **Inherit Time** and **Choose Doer** settings switched off. Neither applies there.

## 3.2 Previewing, Editing and Removing Steps

Hover over the doers chip on a step to see each person’s name, designation, photo and activity status. Names and designations longer than 25 characters end with an ellipsis.

Each step card shows:

- its number badge;
- its name;
- its duration (or **Sync** / **Async** on a Link step);
- its doers (**System** on a Link step).

Open the card's **Options** menu to find these:

| Option      | What it does                                                      |
| ----------- | ----------------------------------------------------------------- |
| **Preview** | A read-only view of all the step's settings. Everyone can use it. |
| **Modify**  | Change the step. Needs write access.                              |
| **Remove**  | Remove the step. You are asked to confirm. Needs write access.    |

You can add, edit, move and remove steps after starting projects from a blueprint. When you add or remove a step, your timeline updates during the Undo countdown. Choose **Undo** to restore the previous steps and their data.

- A step you add is appended to the end of every existing entry's chain.
- A step you remove disappears from every existing entry. Anything already recorded on it goes too, such as uploaded files.
- Removing a Link step (Chapter 4) also permanently removes the entries it has already spawned in the linked blueprint. It removes any further down the chain as well, together with their files.

# Chapter 4 — Linking Blueprints

A Link step chains one blueprint into another. It does this instead of running its own steps inline.

To add one, long-press **Add step**. The **Add link step** dialog opens. It has:

| Field                | Details                                                                                                                 |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| **Color**            | Same as any other step (Chapter 3).                                                                                     |
| **Step Name**        | 10 to 100 characters.                                                                                                   |
| **Blueprint**        | The blueprint to spawn when the chain reaches this step. See below for which blueprints are offered.                    |
| **Async Mode**       | Off by default. Locked on while Independent Form is on. See below.                                                      |
| **Independent Form** | Off by default. See below.                                                                                              |
| **Forward Uploads**  | Off by default. Copies files from earlier steps to the linked Start card. Only available while Independent Form is off. |
| **Computed Columns** | Off by default. Only available while Independent Form is on. See 4.1.                                                   |

**Which blueprints the Blueprint picker offers**

- It leaves out this blueprint itself.
- It leaves out a blueprint this one already links to. No two Link steps can point at the same target.
- It leaves out any blueprint already connected to this one through other links. That would create a loop.
- The one exception: a blueprint that already links into a family can also link to another blueprint at the same level of that family.

**Async Mode on a Link step**

| Setting       | What happens                                                                             |
| ------------- | ---------------------------------------------------------------------------------------- |
| Off (default) | The parent chain waits for every step of the spawned chain to resolve before continuing. |
| On            | The linked chain is fired, and the parent advances immediately.                          |

With Independent Form on, nothing is spawned, so the parent always moves on at once.

- Turning Independent Form on switches Async Mode on and locks it.
- Turning Independent Form off keeps Async Mode on and unlocks it, so you can switch it off yourself.

**Independent Form**

| Setting       | What happens                                                            |
| ------------- | ----------------------------------------------------------------------- |
| Off (default) | The parent's Link card shows no field data from the spawned row at all. |
| On            | The target blueprint uses its own start form instead of the parent's.   |

When it is on:

- Nothing is spawned automatically.
- The target blueprint's rows come from its own form.
- That form automatically gains a required **Serial Number** field (5.5). It ties each row to the parent row with that serial number.
- The target's field values now appear on the parent's Link card.
- Every `number` field is summed across every row that shares that serial number.
- See the Chainlists guide's chapter on Link cards.

**Forward Uploads**

When the chain reaches the Link step, the new linked entry gets its usual copy of the parent’s Start form. With **Forward Uploads** on, the linked Start card’s file preview also gets copies of the photos and documents already uploaded to earlier steps of that parent entry. Turning on **Independent Form** switches **Forward Uploads** off and disables it.

The linked entry keeps its copies if someone adds, replaces or removes step files later, or deletes the parent entry.

**Link targets**

A blueprint that is the target of a Link step is shown with a **N parent(s)** chip on its card.

- It can be run on its own timeline once reached through the link.
- See the Chainlists guide's chapter on linked blueprints.
- Its Workspace tab gives a flat view of your own tasks across the whole family.

You can link to an existing blueprint that already has projects. Its existing projects keep their timelines and forms. To create a new project from a linked blueprint, first remove the links targeting it.

## 4.1 Computed Columns

Turn on the **Computed Columns** setting on a Link step to add formula fields.

- They show up as extra columns on the Link card in Chainlists.
- They are calculated live from the linked rows' data.
- When you save a formula edit, its result appears in your timeline during the Undo countdown. Choosing **Undo** restores the previous formula.
- You can add up to **10**.
- The setting is only available while **Independent Form** is on. Switching Independent Form off switches it off too.
- Turning it off clears the list.
- Press **Enter** in a row to add the next one.

Each row has a Label and a Formula.

**Label**

- Up to 25 characters.
- It becomes the computed column's heading.
- If the formula is a `HIDE(...)` directive (below), the label is never shown.
- Labels must be unique within the step.
- A label cannot match a field label on the linked blueprint's form.
- The linked blueprint's Form designer likewise refuses a field label that a computed column already uses.

**Formula**

- Up to 300 characters.
- Typed on a single line.
- Written in a small calculator language.
- It can store values in **variables** and run several statements joined with `&`. See _Variables and multiple statements_ below.
- Section 4.2 has examples you can copy.

These functions are available:

| Function                                         | Result                                                                                                                                                                                                                                                       |
| ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `HEAD("Field")`                                  | The named field's value from this row's own Start Card form.                                                                                                                                                                                                 |
| `STEP("Field")`                                  | The named field's value as it appears on this same Link step's card. That is the linked rows' data, with `number` fields summed across rows that share the serial number. It can also be another computed column on this same step, referenced by its Label. |
| `STEP(N, "Field")`                               | The named field's value as it appears on a _different_ Link step's card. That is the step at chain position `N` (the number on its step card). That step must itself be a Link step. It needs **Independent Form** on to have any field data to read.        |
| `HIDE("Field 1", "Field 2", ...)`                | Not a value. It removes the named columns (raw or computed) from the Link card entirely. It must be the whole formula. A row using `HIDE` still needs some Label typed in to save, but the Label is discarded.                                               |
| `TINT(N)`                                        | A colored bullet (●) in palette color `N`. `N` is one of the **C-N** numbers from the Color picker, 1 to 250 (Chapter 3).                                                                                                                                    |
| `TINT(N, expr)`                                  | `expr`'s result in the chosen color.                                                                                                                                                                                                                         |
| `TINT(TINT.E)`, `TINT(TINT.W)`, `TINT(TINT.S)`   | A bullet in the current theme's error, warning or success color.                                                                                                                                                                                             |
| `TINT(TINT.W, "Pending")` or `TINT.W("Pending")` | The word “Pending” in the current theme's warning color.                                                                                                                                                                                                     |

**Field names in formulas**

- `HEAD` and `STEP` field names must match the Label of a field that actually exists on the relevant form.
- `number` fields count as numbers. Every other kind of field is treated as text.
- `HEAD` reads this blueprint's own form. `STEP` reads the linked blueprint's.
- Validation checks this live as you type. It shows the problem under the row.
- Examples of problems: _Unknown field "Qty"._, _Step 3 is not a link step._ or _Unknown color 300._
- The step cannot be saved while any row has a problem.

**Expressions as arguments**

Any argument above can itself be a full expression, not only a literal. This covers:

- a field name;
- a step number;
- a palette number or theme color;
- `TINT`'s optional second argument.

An expression can use concatenation, a ternary, arithmetic, or another `HEAD`/`STEP`/`TINT` call nested inside it. These are valid:

- `STEP(HEAD("Step Number"), "Qty")`
- `TINT(HEAD("Qty") > 0 ? 22 : 97)`
- `TINT(HEAD("Qty") > 0 ? TINT.W : TINT.S)`

Validation still checks what it can against the real forms. But it cannot always prove a genuinely data-dependent field name or step number correct ahead of time. Those get their final check at evaluation time on each row.

**Operators**

| Kind         | What you can use                           |
| ------------ | ------------------------------------------ |
| Arithmetic   | `+ - * /` with `()` for grouping           |
| Joining text | `+` also joins text                        |
| Text         | Goes in double or single quotes            |
| Comparisons  | `> < >= <= == !=`                          |
| Statements   | `&` ends one statement and starts the next |

Rules for numbers and text:

- There is no negative-number shorthand. Write `0 - HEAD("Qty")` rather than `-HEAD("Qty")`.
- A number joined to text is written out as plain digits.

Rules for comparisons:

- A comparison can only be used as the condition of a ternary. For example: `HEAD("Qty") - STEP("Qty") > 0 ? "Pending" : "Completed"`
- `>`, `<`, `>=` and `<=` need numbers.
- `==` and `!=` also compare text.
- A number never equals text. So `5` is not equal to `"5"`.

Other rules:

- A computed column that references another one on the same step by Label cannot do so circularly.
- If a formula cannot be evaluated for a given row, the column shows an em dash (—) for that row instead of a value.
- Examples: one of its source fields is still blank, or it divides by zero.

**Variables and multiple statements**

A formula can run several statements, one after another. Join them with `&`.

- Each statement before the last one stores a value in a **variable**: `Name = expression`.
- The last statement is the column's value. Nothing comes after it.
- A variable lets you work something out once and use it again.

Example. Type it on one line:

```
X = HEAD("Total Qty") - STEP("Received Qty") & TINT(X > 0 ? 22 : 96) + " " + X
```

What each part does:

1. `X = HEAD("Total Qty") - STEP("Received Qty")` stores the quantity still to arrive in `X`.
2. `&` ends that statement.
3. `TINT(X > 0 ? 22 : 96)` draws a bullet. It is red (**C-22**) while some quantity is still to arrive, and green (**C-96**) once nothing is left.
4. `+ " " + X` adds a space and the value of `X`.

| Total Qty | Received Qty | The column shows                  |
| --------- | ------------ | --------------------------------- |
| 100       | 40           | A red **C-22** bullet and **60**  |
| 100       | 100          | A green **C-96** bullet and **0** |

You can chain as many variables as you need:

```
Got = STEP("Received Qty") & Left = HEAD("Total Qty") - Got & Left > 0 ? Left + " left" : "Done"
```

With a Total Qty of 100 and a Received Qty of 30, this shows **70 left**. Once everything has arrived, it shows **Done**.

Rules for variables:

- A variable can be used in any statement after the one that sets it.
- Setting the same name again updates it. Each `=` sees the value from just before it.
- A name is made of letters, digits and underscores. It cannot start with a digit.
- A name cannot be `HEAD`, `STEP`, `TINT`, or `HIDE`.
- The formula must end with a statement, not with `&`. A trailing `&` shows _Unexpected end token._
- A variable only exists inside its own formula. Using it in another computed column shows _Unknown variable "X"._

## 4.2 Formula Examples

These examples use made-up fields. Swap in the Labels from your own forms.

| Field        | Where it is                      | Kind      |
| ------------ | -------------------------------- | --------- |
| Total Qty    | This blueprint's Start Card form | `number`  |
| Priority     | This blueprint's Start Card form | `options` |
| Received Qty | The linked blueprint's form      | `number`  |
| Packed Qty   | The Link step at position 4      | `number`  |

Unless stated otherwise, the results are for 100 ordered and 30 received. Type each formula on one line.

**Quantity still to come**

```
HEAD("Total Qty") - STEP("Received Qty")
```

Shows **70**.

**Status word**

```
HEAD("Total Qty") - STEP("Received Qty") > 0 ? "Pending" : "Completed"
```

Shows **Pending**. Once everything has arrived, it shows **Completed**.

**Received out of total**

```
STEP("Received Qty") + " / " + HEAD("Total Qty")
```

Shows **30 / 100**.

**Percentage received**

```
STEP("Received Qty") * 100 / HEAD("Total Qty") + "%"
```

- Shows **30%**.
- `*` and `/` are worked out before `+`, so no brackets are needed.
- Results are not rounded. 1 received out of 3 shows **33.333333333333336%**.
- A Total Qty of 0 shows an em dash (—), because it divides by zero.

**Colored status**

```
Left = HEAD("Total Qty") - STEP("Received Qty") & Left > 0 ? TINT(22, Left + " pending") : TINT(96, "Completed")
```

Shows **70 pending** in red (C-22). Once nothing is left, it shows **Completed** in green (C-96).

**Comparing text**

```
HEAD("Priority") == "High" ? TINT(22, "Urgent") : "Normal"
```

- Shows **Urgent** in red when Priority is High.
- Any other value shows **Normal**.
- The text must match exactly, capitals included.

**Reading another Link step**

```
STEP("Received Qty") - STEP(4, "Packed Qty")
```

- Shows what was received here but not yet packed at step 4.
- With 12 packed, it shows **18**.
- Step 4 must be a Link step with **Independent Form** on.

**Building on another computed column**

Give the first column the Label **Left**:

```
HEAD("Total Qty") - STEP("Received Qty")
```

A second column can then use it by that Label:

```
STEP("Left") > 0 ? "Pending" : "Completed"
```

It shows **Pending** while Left is above 0.

**Hiding a raw column**

```
HIDE("Received Qty")
```

- Removes the Received Qty column from the Link card.
- Your other computed columns can still read it.

# Chapter 5 — Designing the Submission Form

Each blueprint has a submission form attached to it. It is used for both:

- the internal **Form submit** action;
- the public link in Chainlists.

To design it:

1. Open a blueprint's options menu.
2. Select **Form**. The **Form designer** opens.

Saving previews the changed form in open views during Undo. Pending controls unlock after the change saves or you undo it. Text answers can be up to 100 characters in preview and on submission. Each text field uses the minimum and maximum set in the designer.

The designer has two modes. You switch between them with the button at the top right.

| Mode        | What it does                                                                                              |
| ----------- | --------------------------------------------------------------------------------------------------------- |
| **Edit**    | Lays the fields out as cards you add, drag and configure.                                                 |
| **Preview** | Shows the form exactly as a doer or the public page would see it. Use it to check the form before saving. |

The designer opens in **Preview**. The add, **Reorder** and **Import** buttons only work in **Edit**.

## 5.1 Field Types

Use the six icon buttons at the left of the toolbar to append a new field.

- It always lands in its own new row at the end.
- Hover a button to see its name.
- Each new field starts with a default label. You can change it in the field's settings.

| Button    | Field type  | New field's label             |
| --------- | ----------- | ----------------------------- |
| Text      | `text`      | Text Input 1 (then 2, 3, …)   |
| Number    | `number`    | Number Input 1 (then 2, 3, …) |
| Options   | `options`   | Option Input 1 (then 2, 3, …) |
| Location  | `location`  | Location 1                    |
| Photos    | `photos`    | Upload Photos 1               |
| Documents | `documents` | Upload Docs 1                 |

A new `options` field starts with Apple, Banana and Cherry and can hold up to **100 choices**.

A **Location** field takes one slot in a designer row. Select **Geolocate** to fill it with your device’s current location. Select **Clear** to remove the captured location. It records the area by default. In field settings, turn **Coordinates**, **City** and **Area** on or off. Each enabled value appears in its own Timeline response column. The browser sends coordinates to the location lookup provider when it needs a city or area name.

Limits:

- A form can have up to **10** text, number, options or location fields combined. Their buttons are disabled once you reach it.
- Each form can have one **Location**, one **Photos** and one **Documents** field. Adding any of these disables its add button.

Two more field types are never added by hand: `duration` (5.4) and `serial` (5.5). Both appear or disappear automatically, based on other settings.

## 5.2 Field Settings

To open a field's settings:

1. Open the field's options menu (the **Options** button on its card).
2. Select **Settings**. The **Form designer settings** open for that field.

Every field has:

- **Label** — up to 25 characters. Required. Must be unique within the form. It also cannot match the label of a computed column on a Link step that points at this blueprint (Chapter 4).
- **Required** — whether the field must be filled in before submitting. This is hidden on `duration` and `serial` fields, which are always required.

More settings appear depending on the type:

| Type                   | Extra settings                                                                                            |
| ---------------------- | --------------------------------------------------------------------------------------------------------- |
| `text`                 | Hint Message, Min Length and Max Length (both required), Regular Expression, Error Message, Default Value |
| `number`               | Hint Message, Min Length and Max Length (both required), Min Value / Max Value, Default Value, Decimal    |
| `options`              | The list of choices, Default Option                                                                       |
| `location`             | **Coordinates**, **City** and **Area** switches (5.1)                                                     |
| `photos` / `documents` | Min Files / Max Files                                                                                     |
| `duration`             | Default Unit (Minutes, Hours, Days or Months) and Default Value only. See 5.4.                            |

Limits on some of these settings:

| Setting             | Limit or meaning                                                                                                                                                                                         |
| ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Hint Message        | Placeholder text. Up to 100 characters.                                                                                                                                                                  |
| Regular Expression  | Optional. 1 to 300 characters when supplied.                                                                                                                                                             |
| Error Message       | Up to 200 characters. It is shown instead of the standard message whenever the field fails a check. A check fails when the field is left blank, is too short or too long, or does not match the pattern. |
| The list of choices | Up to 100 choices, each 1 to 25 characters. Press **Enter** to add another.                                                                                                                              |

**Number fields**

- A `number` field only accepts digits as you type it in. Anything else is blocked outright. It is not flagged after the fact.
- Min/Max Value bound the number itself. For example, a value of 5 fails a Min Value of 10.
- Turn on **Decimal** to accept values such as 2.5. The minimum, maximum, and default can also include decimal places.
- Min/Max Length counts characters, including the decimal point and minus sign. For example, 5 fails a Min Length of 2.
- The two checks are independent. Both apply if set.

## 5.3 Arranging Fields

| Field types                             | Row rule                                             |
| --------------------------------------- | ---------------------------------------------------- |
| `text`, `number`, `options`, `location` | Can be dragged into rows of up to **3** side by side |
| `photos`, `documents`, `duration`       | Always occupy a row by themselves                    |
| `serial`                                | Starts out in a row of its own                       |

None of these last four can be dragged into another row.

- They move only together with their own row.
- Use the drag handle on the row's first card.
- That swaps the two rows. With **Reorder** on, it moves the row in front of the one you drop it on.

Swap or insert:

- By default, dragging one field onto another **swaps** their positions. This is the same as steps.
- Tap the **Reorder** button in the form designer's toolbar to switch to insert behavior instead.
- With insert behavior, a drop onto a row that is already full is not rejected. Instead, the row's last occupant is pushed out into a brand-new row of its own.
- The button relabels itself **Swap** while armed. Tap it again to go back.
- While you drag a field that shares a row, a dashed **Drop here** area appears below the grid. Drop the field there to detach it into its own new row.

## 5.4 The Additional Duration Field

Turn on **Additional Duration** for any step in the blueprint (Chapter 3). The form then automatically gains a field named **Additional Duration** (`duration` type).

- You never add or remove it yourself. Its options menu never offers **Remove**.
- Turning Additional Duration off on every step removes the field just as automatically.
- It starts with a default of 1 hour.
- You can still open its **Settings** to change the default unit and value that doers see when the form opens.

## 5.5 The Serial Number Field

A blueprint automatically gains a required field named **Serial Number** (`serial` type). This happens once it becomes the target of a Link step that has **Independent Form** turned on (Chapter 4).

- You never add it yourself. Its options menu never offers **Remove**.
- Turning Independent Form off on every link that targets this blueprint removes the field just as automatically.
- Whatever whole number is entered there becomes the new row's serial number. This is the number of the parent row it belongs to. It is used instead of the next automatic number.
- The value itself is not stored as part of the row's own answers.
- The field exists to tie the row to the parent's Link card. It does not collect an answer.

## 5.6 Removing Fields

- A field's options menu offers **Remove**. It is not shown for the `duration` or `serial` fields.
- The last remaining removable field cannot be removed. A form always needs at least one real input.

## 5.7 Exporting and Importing a Form

The designer's toolbar has **Export** and **Import** buttons for reusing a form. On phones, the field tools sit on the first row and these controls sit on the second.

| Button     | What it does                                                                                                                                   |
| ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Export** | Downloads the current fields as a `.form.json` file.                                                                                           |
| **Import** | Available in **Edit** mode. Reads such a file and replaces the fields in the editor with its fields. Nothing is saved until you save the form. |

The file must be a `.form.json` file with at least one field. It preserves the Location field’s label, row, required setting and selected location values.

Both buttons show a spinner for a moment. Then the file downloads, or the imported fields appear.

To keep the result valid, an import:

- keeps only the first field of each of these types: `location`, `photos` and `documents`;
- keeps only the first 10 text, number, options or location fields;
- renames a repeated label by adding a number (for example _Qty 1_);
- spreads any row of more than 3 fields over new rows;
- leaves this blueprint's automatic **Additional Duration** and **Serial Number** fields in place. It takes only a label or default from the file for them.

Imports must use the current export format and field settings. If the result breaks a rule, the designer explains why and keeps the existing draft. An example is using a label a computed column already owns.
