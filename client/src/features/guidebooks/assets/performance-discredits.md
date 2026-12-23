# Chapter 6 — Discredits

A discredit is a formal penalty entry raised against an employee. It records what happened. The point value records the penalty. Discredits do not change Analyze or Leaderboard grades. Those use task and attendance scores only.

Discredits lists all recorded entries for the employee selected in Analyze.

- A badge on the tab shows how many entries have loaded so far.
- When there are none, the tab shows **No discredits**. With write access the hint reads "Tap + to add a discredit". Without it, the hint reads "Discredits will appear here".
- Each card shows who issued the discredit (name, photo and designation), the note, the date it was created and the penalty, for example **-5 points**.
- Scroll down to load more entries.
- If the list cannot be loaded, the message **Failed to load discredits** appears.

Who can change discredits:

- Only employees with write access can add, modify or withdraw discredits.
- Any of them can change any discredit, not only the ones they raised.
- Without write access, you can see your own discredits. The **+** button and the options menu on each entry are not available.

## 6.1 Creating a Discredit

1. Load the employee's report (Chapter 1).
2. Open the Discredits tab.
3. Tap the **+** button. Its tooltip reads **Create discredit**. The **Create discredit** dialog opens with one entry.
4. Fill in the entry.
5. Tap **Save**.

Each entry has two fields:

| Field      | Details                                                       |
| ---------- | ------------------------------------------------------------- |
| **Points** | A dropdown from **−1 to −10**. The default is **−5**.         |
| **Note**   | Describes what happened. It must be **10 to 100 characters**. |

The fields are numbered, such as **Points 1** and **Note 1**. Typing stops at 100 characters.

**Save** stays disabled until every note has at least 10 characters.

Adding several entries at once:

- You can add many entries in one submission, up to 100.
- Press **Enter** in the last note to add another entry.
- Pressing **Enter** on a note that is empty or too short shows an error instead: **Please enter a note.** or **Must be at least 10 characters.**
- The trash icon (**Remove**) at the end of a note removes that entry, unless it is the only one left.
- Each entry has its own note and point value. So you can record several incidents at once.

After you tap **Save**:

- The new discredits appear in the list straight away.
- A **{{UNDO_SECONDS}}-second undo window** opens with the notice _Discredit will be created_ (or _Discredits will be created_ for several).
- During that window they have not been saved yet. Their options menu is greyed out.
- If you tap **Undo**, they are taken out of the list. The form reopens with what you typed. You can correct it and save again.
- If the server rejects the entries, an error message appears. They are removed from the list, and the form reopens in the same way.
- If you have moved to another module by then, the app brings you back to Performance first.

## 6.2 Editing a Discredit

1. Open the options menu on a discredit entry.
2. Select **Modify**. The **Edit discredit** dialog opens.
3. Update the note, the point value, or both. The limits are the same as when creating.
4. Tap **Save**.

Good to know:

- The dialog shows only that one entry. You cannot add more entries while editing.
- **Save** stays disabled until something has changed.
- A discredit that is still inside its creation undo window cannot be modified yet.
- While an edit is inside its undo window, the options menu on that entry is greyed out.
- The date on the card stays the date the discredit was originally created.

After saving, the change shows straight away and a **{{UNDO_SECONDS}}-second undo window** opens with the notice _Discredit will be updated_. If you tap **Undo**, the discredit goes back to its previous note and points. The form reopens with your edits.

## 6.3 Withdrawing a Discredit

Use this when a discredit was raised in error, or the matter has been resolved.

1. Tap the options menu on a discredit entry.
2. Select **Withdraw**.
3. Tap **Yes** when asked _Do you really want to withdraw this discredit?_ Tap **No** to keep it.

Then:

- The entry leaves the list immediately.
- A **{{UNDO_SECONDS}}-second undo window** opens with the notice _Discredit will be withdrawn_. If you tap **Undo**, the discredit comes back.
- When the window closes, the discredit is permanently removed.

## 6.4 Penalty Values

Discredits keep a record of the penalty only. They are not subtracted from any score. Analyze and Leaderboard grades use the task and attendance scores described in the **Analyze** guide.

## 6.5 Searching and Sorting

Type in the search bar (**Search discredits…**), up to 50 characters, and press **Enter**. Search covers the employee loaded in Analyze. It can match the note, the name, designation or department of the employee who issued it or the reported employee, the point value (such as **-5 points**) or the date, including the weekday, month and year. Put words in double quotes to search for a phrase, such as **"night shift" 2026**. A record appears if any word or quoted phrase matches.

The sort control switches between newest and oldest, in the regular list and in search. Scroll to load more entries. Clear the search to return to the full list.
