Use **Closures** for exceptions that affect the whole office. Use **Weeks** for regular days off and **Holidays** for public holidays.

With Read access to Timetables, you can browse and search this tab. Write access lets you create, edit and withdraw closures.

# Chapter 4 — Closures

The Closures tab records office-wide exceptions to the regular schedule. Examples:

- unplanned closures;
- special occasions;
- any date where the whole office operates differently.

## 4.1 Creating a Closure

Tap the **+** button to open the closure form (**Create closure**). The **+** button appears only with Write access. It asks for:

| Field     | Details                                                            |
| --------- | ------------------------------------------------------------------ |
| **Note**  | A short description of the reason. 10 to 100 characters.           |
| **Dates** | One or more date rows, each with a status (**Closed** by default). |

| Status   | Meaning                                     |
| -------- | ------------------------------------------- |
| Half Day | The office is open for part of the day only |
| Closed   | The office is fully closed                  |

1. Choose a status on the empty row and open its date picker.
2. Select one available date. The picker closes and adds that date to the form.
3. To add another date, repeat from the next empty row. Review each date and status before saving.

You can add up to 30 dates per submission. The spare empty row is ignored when you save.

- The form sorts the dates in order as you add them.
- To drop a date, tap the red **Remove** button beside it.
- When you reach 30 dates, the empty row disappears and the form reads _Maximum of 30 dates selected._
- **Save** stays disabled until the note has at least 10 characters and at least one date is added.

You can choose a date in the previous, current or next calendar month. These dates are unavailable.

- Days closed by the weekly schedule
- Dates with a Closed public holiday
- Dates already covered by a closure, including a Half Day closure
- Dates already entered in the current form

When the closure is saved, the server checks the dates again and prevents duplicate closures on a date.

- Suppose a Closed public holiday, a Closed weekly day off or another closure already covers one of the dates. For example, someone changed the schedule while you were filling in the form.
- Then none of the entries are created.
- A message gives the reason, for example that the office is already closed on that date or that a closure already exists that day.
- The form reopens with your entries.

After submitting:

- The new closures appear in the list straight away. A message reads _Closure will be created_ (or _Closures will be created_).
- A **{{UNDO_SECONDS}}-second undo window** opens.
- If you tap **Undo**, the entries are removed. The form reopens with your data pre-filled, so nothing is lost.
- If you have moved to another module by then, the app brings you back to Timetables first.
- Once the window closes, a full closure removes Leave and Half Day entries on that date. On Duty entries stay in place. See 6.2.

## 4.2 Modifying a Closure

You can change or withdraw today’s and future closures if you have Write access. The options menu is disabled for past closures. When changing the date, you can choose today through the end of next month.

1. Tap the options menu on a closure entry.
2. Select **Modify**. The edit form (**Modify closure**) opens.

The form opens in single-row mode.

- You can change only that entry's date and status, along with the note.
- **Save** is enabled once something has changed.

After saving an edit:

- A **{{UNDO_SECONDS}}-second undo window** opens.
- Tapping **Undo** puts the entry back as it was. It reopens the edit form with the changes you had just made, so you can adjust them.
- If saving fails, the old values come back, a message gives the reason, and the edit form reopens the same way.
- Once the window closes, a closure saved as **Closed** removes Leave and Half Day entries on its date. See 6.2.

## 4.3 Withdrawing a Closure

1. Tap the options menu on a closure entry.
2. Select **Withdraw**.
3. A confirmation dialog appears (_Do you really want to remove this closure?_). Tap **Yes** to continue.

Then:

- The closure disappears from the list.
- A **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to bring it back.
- Once the window closes, the withdrawal is final.
- If the removal fails, the closure returns to the list and an error message appears.
- Any leaves that were removed or converted earlier because of this closure are not restored.

## 4.4 Searching and Sorting

Press **Enter** to search. A record appears if any word or quoted phrase matches one of its searchable fields. Use double quotes for a phrase such as **"night shift"**. The sort arrow applies to both the list and search results. Search by note, status, weekday, date, month name or number, year, or the employee’s name, designation or department.

| Choice     | Result                         |
| ---------- | ------------------------------ |
| **Newest** | Shows the latest dates first   |
| **Oldest** | Shows the earliest dates first |

Closure cards show the employee who declared the closure, with their designation, plus the note, the date and the status. To copy a note, select text in it and press **Ctrl+A** or **Cmd+A** to select the whole note.

When there is nothing to show, the tab reads _Nothing here yet_. With Write access it adds _Tap + to create a closure_.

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
