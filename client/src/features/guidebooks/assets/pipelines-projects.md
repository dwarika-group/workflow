Use **Projects** to start a workflow from a Blueprint and set who can access it. After creating a project, open it in Chainlists **Timeline**.

# Chapter 6 — Projects

Tap the **+** button on the Projects tab to open **Create project**. You can make one or more projects at once.

The **Blueprint** picker only offers blueprints that are not a Link step's target. A linked blueprint is reached automatically as part of its parent's chain instead.

Each row asks for:

| Field | Details |
| --- | --- |
| **Start No.** | The row number the project's first timeline entry will use. From 1 to 999,999. It defaults to 1. Later entries number up from there automatically. |
| **Name** | 1 to 100 characters. |

Adding rows:

- Press **Enter** in the Name field to add another row.
- You can add up to 100 in one submission.
- The trash button on a row removes it.

Managing projects:

- Each project card shows the project's name with its blueprint's name beneath it.
- Use the card's options menu to **Modify** or **Remove** the project.
- The blueprint and start number cannot be changed afterward.
- Removing a project asks for confirmation.
- It then permanently deletes all of its timeline entries and their uploaded files.
- It also removes any repeating chaintask schedules that were producing entries for it (the **Repeating** guide).

**Modify** opens **Modify project**. There you can rename the project and set **Doer Access**.

| Doer Access | Meaning |
| --- | --- |
| **Everyone** (the default) | Every doer on the blueprint's chain is treated as a doer of this project. |
| **Whitelist** | Limits that to the doers you pick. |
| **Blacklist** | Leaves out the doers you pick. |

The **Doers** list:

- It is only enabled for Whitelist and Blacklist. At least one doer is then required.
- It offers the doers of the blueprint's own steps.

People that Doer Access leaves out:

- no longer see the project in Chainlists, unless they have write access to Chainlists;
- lose its tasks from their Workspace;
- no longer have it counted toward their Performance figures.

**Entry limit**

A project can hold up to **100,000 entries per blueprint**. Each blueprint in the project's chain gets its own allowance.

Once a project is full, nothing more can be added for that blueprint. These are refused:

- a **Form submit**;
- a public-form or API submission;
- a repeating rule;
- a Link step that would spawn an entry;
- a Restart (Duplicate).

The message reads: "Blueprint entry limit reached."

**Accepting submissions**

A new project does not accept submissions yet. Switch these on from the project's **Form settings** in Chainlists (see the Chainlists guide):

| Switch | What it allows |
| --- | --- |
| **Accept Internal Responses** | The in-app form dialog, including from Timeline, step links or Feedbacks |
| **Accept External Responses** | The public form link and the API endpoint |

Repeating rules and Link steps do not need either switch.

## Find an entry

Search by project or blueprint name, starting number, doer name, designation, department, or date. Press **Enter** to run the search. Every term must match. Use quotes for a phrase or type a year such as `2026`.

Use the arrow in the search bar to switch between **Newest** and **Oldest** by creation date in the list and search. Scroll down to load more cards.

Write access is required to make changes. If you choose **Undo** after modifying a project, the dialog reopens with your submitted name, access mode, and doer selection. You can save those choices again or edit them first.
