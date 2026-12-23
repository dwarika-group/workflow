Use **Repeating** to schedule entries for an existing project. The **Projects** guide covers creating the project first.

# Chapter 7 — Repeating Chaintasks

The Repeating tab schedules a project to produce a new timeline entry on its own, again and again. Nobody has to open the form each time.

Tap the **+** button to open **Create repeating chaintask** and fill in:

| Field                                | Details                                                                                                                                         |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| **Name**                             | 1 to 100 characters. Each entry the rule creates carries a **Name** field with this text, plus a **Frequency** field with the rule's frequency. |
| **Project**                          | Which project the recurring entries belong to. Its blueprint needs at least one step, or saving is refused with "Blueprint has no steps."       |
| **Frequency**, **Date** and **Time** | Shown side by side. See below.                                                                                                                  |

| Field         | Details                                                                                                                                                                                                              |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Frequency** | How often it recurs: Daily, Weekly, Fortnightly, Monthly, Quarterly, Semiannually or Annually. It is Daily by default.                                                                                               |
| **Date**      | The date of the first occurrence. Today or later. It cannot be the 29th, 30th or 31st of a month. Those days are greyed out. If today is one of them, the date starts out empty.                                     |
| **Time**      | The time of day each occurrence is scheduled for. You choose from fixed hourly slots (00:00 through 23:00). Each is labelled with the app's time zone. For today, only hours later than the current one are offered. |

Each project can have only a limited number of active rules for each frequency. Your organization sets that limit. If the project and frequency you picked are already at the limit, the **Frequency** field shows "Repeating chaintask limit reached for this frequency." and you cannot save. If another device creates that combination while your change is pending, the Repeating list refreshes to show the saved rule.

Each card in the Repeating tab shows:

- the rule's name;
- its project;
- its start date (left chip);
- its frequency (right chip).

When the tab has nothing to show, it reads **Nothing here yet**. With write access, the hint reads "Tap + to create a repeating chaintask".

Open its options menu to find these:

| Option          | What it does                                                                                                                                                     |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Preview**     | A read-only view of the rule. Everyone can use it.                                                                                                               |
| **Discontinue** | Stops the rule. You are asked "Do you really want to discontinue this rule?". A toast gives you {{UNDO_SECONDS}} seconds to undo the action. Needs write access. |

More facts:

- Entries the rule already created stay.
- A rule is also removed automatically if its project is removed.

**When entries are created**

- If you start a rule today, Chainlists previews the first entry during Undo. A future start appears in Repeating but creates no pending entry in Chainlists. The rule starts when the selected date arrives.
- After that, a background job creates entries. It runs just after midnight (in the app's time zone), and once whenever the system starts.
- It creates an entry for every occurrence whose date has arrived and has not been created yet. So a missed run is caught up on the next one.
- An entry's first step is timed from the date and time the rule specifies, not from when the job ran.
- A rule whose project has already reached the 100,000-entry limit (the **Projects** guide) is skipped that night. It is tried again the next night.

## Find an entry

Search by schedule name, project or blueprint name, repeat frequency, the name, designation or department of a doer on the blueprint, start date or creation date. Press **Enter** to run the search. A record appears if any word or quoted phrase matches. Use quotes for a phrase or type a year such as `2026`.

Use the arrow in the search bar to switch between **Newest** and **Oldest** by creation date in the list and search. Scroll down to load more cards.

Write access is required to make changes. With read-only access, the **+** button is hidden and the options menu offers only **Preview**. A pending rule’s options menu stays disabled until the change saves or you undo it. Undo after creating a rule reopens the schedule draft.
