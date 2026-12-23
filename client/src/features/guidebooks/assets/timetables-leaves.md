Use **Leaves** to record time off or On Duty for an employee. **Attendance** also shows these entries.

With Read access to Timetables, you can browse and search this tab. Write access lets you create, edit and withdraw leave entries.

# Chapter 5 — Leaves

The Leaves tab records individual employee absences on specific dates.

- The same entries also appear on the **Leaves** tab of Attendance, where they can be managed too.
- Here, everyone with access to Timetables sees every employee's leaves.
- Creating, modifying and withdrawing them needs write access.
- Each card shows the employee's name and designation, the note, the date and the status.

## 5.1 Creating a Leave Entry

Tap the **+** button to open the leave form (**Create leave**). The **+** button appears only with Write access. It asks for:

| Field        | Details                                                              |
| ------------ | -------------------------------------------------------------------- |
| **Employee** | You are selected by default. You can choose another active employee. |
| **Note**     | A short description of the reason. 10 to 100 characters.             |
| **Dates**    | One or more date rows, each with a status (**Leave** by default).    |

| Status   | Meaning                                                                                                                                   |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| Leave    | The employee is fully absent                                                                                                              |
| Half Day | The employee is present for part of the day only                                                                                          |
| On Duty  | The employee is working on a day the office is closed. It is recorded, but it is not an absence. It never makes the employee unavailable. |

1. Choose a status on the empty row and open its date picker.
2. Select one available date. The picker closes and adds that date to the form.
3. To add another date, repeat from the next empty row. Review each date and status before saving.

You can add up to 30 dates per submission. The spare empty row is ignored when you save.

- The form sorts the dates in order as you add them.
- To drop a date, tap the red **Remove** button beside it.
- When you reach 30 dates, the empty row disappears and the form reads _Maximum of 30 dates selected._
- **Save** stays disabled until an employee is chosen, the note has at least 10 characters and at least one date is added.

You can create leave for any available date in the previous, current or next calendar month. When editing an existing leave, you can choose today through the end of next month.

These dates cannot be selected for a given employee:

- For **Leave** or **Half Day**, days fully closed by the weekly schedule, a public holiday or an office closure
- For any status, dates already covered by **Leave**
- For **Leave** or **Half Day**, dates already covered by **Half Day**
- For **On Duty**, dates with an **On Duty** entry for the same employee and note
- Dates already added in the current form with a clashing status

When the leave is saved, the server checks the dates again and applies the same rules to existing entries and rows in the current submission.

- A **Leave** or **Half Day** entry is refused for a date on which the office is fully closed. The closure can come from the weekly schedule, a public holiday or a closure. For example, someone changed the schedule while you were filling in the form.
- None of the entries are created.
- A message says the office is closed on the selected date.
- The form reopens with your entries.
- Days that are only **Half Day** never block an entry.
- **On Duty** entries are exempt from this check, because they record someone working through a closure.

After submitting:

- The new leaves appear in the list straight away. A message reads _Leave will be created_ (or _Leaves will be created_).
- A **{{UNDO_SECONDS}}-second undo window** opens.
- If you tap **Undo**, the entries are removed. The form reopens with your data pre-filled.
- If saving fails, the entries disappear, a message gives the reason, and the form reopens the same way.
- If you have moved to another module by then, the app brings you back to Timetables first.

## 5.2 Modifying a Leave Entry

You can change or withdraw today’s and future leaves if you have Write access. The options menu is disabled for past leaves.

1. Tap the options menu on a leave entry.
2. Select **Modify**. The edit form (**Modify leave**) opens.

The form opens in single-row mode.

- You can change only that entry's date, status and note.
- You can also reassign the entry to a different employee.
- **Save** is enabled once something has changed.

After saving an edit:

- A **{{UNDO_SECONDS}}-second undo window** opens.
- Tapping **Undo** puts the entry back as it was. It reopens the edit form with the changes you had just made, so you can adjust them.
- If saving fails, the old values come back, a message gives the reason, and the edit form reopens the same way.

## 5.3 Withdrawing a Leave Entry

1. Tap the options menu on a leave entry.
2. Select **Withdraw**.
3. A confirmation dialog appears (_Do you really want to remove this leave?_). Tap **Yes** to continue.

Then:

- The leave disappears from the list.
- A **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to bring it back.
- Once the window closes, the withdrawal is final.
- If the removal fails, the leave returns to the list and an error message appears.

## 5.4 Searching and Sorting

Press **Enter** to search. A record appears if any word or quoted phrase matches one of its searchable fields. Use double quotes for a phrase such as **"night shift"**. The sort arrow applies to both the list and search results. Search by note, status, weekday, date, month name or number, year, or the employee’s name, designation or department.

| Choice     | Result                         |
| ---------- | ------------------------------ |
| **Newest** | Shows the latest dates first   |
| **Oldest** | Shows the earliest dates first |

To copy a note, select text in it and press **Ctrl+A** or **Cmd+A** to select the whole note.

When there is nothing to show, the tab reads _Nothing here yet_. With Write access it adds _Tap + to create a leave_.

# Chapter 6 — How It All Fits Together

The four layers work together. They define when work happens. They also decide which records are cleaned up automatically when office status changes.

## 6.1 Date Availability

When creating leave or closure entries, these rules decide which dates can be selected.

| Layer    | Blocks a leave entry if                                                                                                                     | Blocks a closure entry if                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| Weeks    | That weekday is Closed and the new status is Leave or Half Day                                                                              | That weekday is set to Closed               |
| Holidays | That date is Closed and the new status is Leave or Half Day                                                                                 | That date is a public holiday set to Closed |
| Closures | There is a Closed closure and the new status is Leave or Half Day                                                                           | There is already a closure for that date    |
| Leaves   | An existing Leave blocks all three statuses. Half Day blocks Leave and another Half Day. On Duty blocks another On Duty with the same note. | Does not apply                              |

Half-day schedules allow all three leave statuses. Choose **On Duty** to record work on a fully closed date.

Two checks protect the dates:

- The date picker greys out blocked dates as you choose them.
- The server also checks when you save.
    - A leave is refused on a date the office is fully closed (see 5.1).
    - A closure is refused on a date that a Closed weekly day off or Closed public holiday already covers (see 4.1).

## 6.2 Automatic Cascades

The system automatically removes or converts any records that conflict with a change. This applies when you:

- save a new status for a week or holiday;
- create a closure;
- edit a closure.

How it runs:

- It happens on the server as soon as the undo window ends.
- The results are reflected in real time across all connected devices (see 6.3).

**When a week or a holiday is set to Closed or Half Day**

- For a week, the affected records are the ones on that weekday.
- For a holiday, they are the ones on that date.

| Affected record            | Set to Closed | Set to Half Day       |
| -------------------------- | ------------- | --------------------- |
| Full-day leaves (Leave)    | Removed       | Converted to Half Day |
| Half-day leaves (Half Day) | Removed       | Removed               |
| Closed closures            | Removed       | Not affected          |
| Half-day closures          | Removed       | Removed               |

**When a closure is created or edited**

The affected records are the leaves on that date.

| Affected record            | Closure set to Closed | Closure set to Half Day |
| -------------------------- | --------------------- | ----------------------- |
| Full-day leaves (Leave)    | Removed               | Kept                    |
| Half-day leaves (Half Day) | Removed               | Kept                    |

Rules to remember:

- Closures do not cascade to other closures. Only weeks and holidays affect closure records.
- When a parent turns Open, no records are affected.
- Nothing that an earlier cascade removed or converted is brought back.
- **On Duty** entries are never removed or converted by any of these changes.

How far each cascade reaches:

| Change           | Which dates it reaches                                                                                                                           |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| A week change    | The dates on that weekday, from today onwards                                                                                                    |
| A holiday change | The dates of every occurrence that was changed: today and later (see the **Holidays** guide)                                                     |
| A closure change | The date the closure covers. Creating a full closure can remove conflicting leave on a backdated entry. Edits are available for today and later. |

You can modify or withdraw individual leave and closure entries from today onwards.

## 6.3 Live Updates

All four lists are kept up to date for everyone who is signed in, whichever page they are on.

A change appears on every open device as soon as it is saved. This covers:

- creating, modifying or withdrawing a leave or closure;
- changing the status of a week or holiday;
- the leaves and closures that a cascade removes or converts;
- every upcoming occurrence of a holiday that was changed in one go.

If your connection drops, the lists refresh by themselves when it returns.

Attendance, Checklists and Chainlists read this same shared calendar. So they reflect a change as soon as the Timetables tabs do.
