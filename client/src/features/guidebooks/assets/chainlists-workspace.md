Use **Workspace** to find your current Chainlist steps and any steps waiting for you to choose a doer. Choose **Forms** to find and submit a project form. For desktop project selection and public forms, open the **Timeline** guide.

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

Doer tooltips use the same timetable as the Checklist employee picker. They dim employees outside duty hours, on full leave, or affected by a full office closure, holiday, or weekly day off.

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

If the server refuses the change (for example because of the blueprint entry limit described in the **Timeline** guide):

- The change is rolled back and a toast explains why.
- This works the same way in Timeline and in Workspace.

Uploads and remark edits have an Undo window. The affected controls stay disabled while the change is pending. Undo cancels an upload before any files are sent or restores the previous remark.

In Workspace, resolving or skipping a step removes its card from your list, so both show "Step will be updated". **Undo** brings the card back.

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

Pending assignments also appear in the Workspace of whoever can choose (Chapter 9).

# Chapter 9 — Workspace

Workspace is a personal list of your own pending work, across a whole blueprint family, in one flat list of cards. It includes:

- every active, unresolved step assigned to you: directly, picked for you via Choose Doer, or distributed to all of the step's doers;
- any Choose Doer step that is waiting for you to pick a doer.

It is the fastest way to find what you need to act on, without opening each project's Timeline one by one.

## 9.1 What Shows Up

Workspace automatically loads pending work across all projects and linked blueprints you can work in. If there is nothing to do, it shows **Nothing here yet** with the hint "Pending tasks will appear here".

A task appears only if all of these are true:

- it is currently active;
- it is still unresolved;
- it is assigned to you;
- it is not a Link step or a utility step (neither ever appears as a workspace task);
- it is in a project whose **Doer Access** (the **Timeline** guide) lets you in.

Steps that wait for you to pick a doer (Chapter 5) are listed too.

- They come first, ahead of your active tasks.
- They appear only if you are the one who can choose (Chapter 5) and the chain has reached them.
- Such a card shows the **Doer** dropdown, **Everyone** and **Skip**. Its planned time reads **Unassigned** until a doer is assigned. Remarks, file controls and Status appear as the Blueprint allows and become available to the assigned doer when applicable.

**The cards**

Each card starts collapsed. It shows the project name, the blueprint name and a chip with the entry's serial number (`#N`). Tap it to expand.

Inside you find:

- the step: its number, name, duration and doers chip;
- the entry's own answers, with their **Timestamp**;
- the step's planned time, next to a blue question-mark dot;
- if the step allows it, the same tools as in Chapter 4: **Upload** / **Preview**, the **Status** field and the remarks box. This includes the 10-file limit, the location prompt on a **Record Location** step, and the write-access rule for deleting an attachment.
- on a narrow screen, when the step allows uploads, the **Status** choices are shortened to **Y** and **N**.

Also on the card:

- A **Preview** button next to the answers opens the entry's own photos and documents.
- With write access to Chainlists, a **Remove** button deletes the whole entry, after you confirm "Do you really want to remove this entry?" (see the **Timeline** guide). It is not shown on finished steps found by search.
- The app remembers which cards you expanded.

## 9.2 Resolving from Workspace

Resolving a task here works exactly like resolving it in the Timeline grid.

- You must be its doer.
- Once resolved, the card disappears from the list.
- The {{UNDO_SECONDS}}-second undo window applies (4.1). **Undo** brings the card back.
- The Workspace list shows pending work. Search also finds your completed steps. They show **Yes** in **Status** and the completion time in green, and cannot be changed.

Workspace has its own search and sort control. More tasks load as you scroll. Select text in a form answer and use **Ctrl+A** or **Cmd+A** to select that whole answer.

Workspace search (**Search workspaces…**) is available as soon as the tab opens. Press **Enter** to search, and clear it with the **×** button. An open search refreshes when you reconnect. A record appears if any word or quoted phrase matches. Use double quotes for an exact phrase within a field, such as `"night shift" john`.

- the entry's serial number or answers;
- the step name or its remarks;
- the project or blueprint name;
- a doer’s name, designation or department;
- the weekday, day, month or year of the planned, completed or entry date;
- the step's duration (for example "2 hours");
- **Yes** / **No**, for the answers still open to you.

Use the sort icon in the search bar to switch between **Oldest** and **Newest**. The setting applies to both the list and search. Steps without a planned time appear first.
