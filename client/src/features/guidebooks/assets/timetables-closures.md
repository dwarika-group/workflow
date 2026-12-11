Use **Closures** for exceptions that affect the whole office. Use **Weeks** for regular days off and **Holidays** for public holidays.

With Read access to Timetables, you can browse and search this tab. Write access lets you create, edit and withdraw closures.

# Chapter 4 — Closures

The Closures tab records office-wide exceptions to the regular schedule. Examples:

- unplanned closures;
- special occasions;
- any date where the whole office operates differently.

## 4.1 Creating a Closure

Tap the **+** button to open the closure form (**Create closure**). It asks for:

| Field | Details |
| --- | --- |
| **Note** | A short description of the reason. 10 to 100 characters. |
| **Dates** | One or more date rows, each with a status (**Closed** by default). |

| Status | Meaning |
| --- | --- |
| Half Day | The office is open for part of the day only |
| Closed | The office is fully closed |

1. Choose a status on the last empty row, then open its date picker.
2. Select the first date. The calendar closes and reopens to ask for the end date.
3. Choose the end date, or choose **Add one date** to keep just the first date.
4. Review the dates. The app adds available dates in order and skips unavailable or already selected dates. Adjust any status before saving.

Only the final empty row offers a date range. A row with a date opens a single-date picker. You can add up to 30 dates per submission. The spare empty row is ignored when you save.

You can choose a date in the previous, current or next calendar month. These dates are unavailable.

- Days closed by the weekly schedule
- Dates with a Closed public holiday
- Dates already covered by a closure, including a Half Day closure
- Dates already entered in the current form

When the closure is saved, the server checks the dates again and prevents duplicate closures on a date.

- Suppose a Closed public holiday or a Closed weekly day off already covers one of the dates. For example, someone changed the schedule while you were filling in the form.
- Then none of the entries are created.
- A message says the office is already closed on the selected date.
- The form reopens with your entries.

After submitting:

- A **30-second undo window** opens.
- If you tap **Undo**, the entries are removed. The form reopens with your data pre-filled, so nothing is lost.
- If you have moved to another module by then, the app brings you back to Timetables first.
- Once the window closes, any leaves already recorded on those dates are removed or converted. See 6.2.

## 4.2 Modifying a Closure

You can change or withdraw today’s and future closures if you have Write access. The options menu is disabled for past closures. When changing the date, you can choose today through the end of next month.

1. Tap the options menu on a closure entry.
2. Select **Modify**. The edit form (**Modify closure**) opens.

The form opens in single-row mode.

- You can change only that entry's date and status, along with the note.
- **Save** is enabled once something has changed.

After saving an edit:

- A **30-second undo window** opens.
- Tapping **Undo** puts the entry back as it was. It reopens the edit form with the changes you had just made, so you can adjust them.
- Once the window closes, a closure saved as **Closed** or **Half Day** removes or converts any leaves already recorded on its date. This is just as when creating one. See 6.2.

## 4.3 Withdrawing a Closure

1. Tap the options menu on a closure entry.
2. Select **Withdraw**.
3. A confirmation dialog appears (*Do you really want to remove this closure?*). Tap **Yes** to continue.

Then:

- The closure disappears from the list.
- A **30-second undo window** opens. Tap **Undo** to bring it back.
- Once the window closes, the withdrawal is final.
- Any leaves that were removed or converted earlier because of this closure are not restored.

## 4.4 Sorting

Press **Enter** to search. Every word must match, and words can match different fields. Use double quotes for a phrase such as **"night shift"**. Choose **Throughout** to browse every year, or select a year. The sort arrow applies to both the list and search results. Search by note, status, weekday, date, month name or number, year, or the employee’s name, designation or department.

| Choice | Result |
| --- | --- |
| **Newest** | Shows the latest dates first |
| **Oldest** | Shows the earliest dates first |

Closure cards show the employee who declared the closure. The upgrade assigns older closures with no recorded creator to one randomly selected employee. Search by creator, note, status or date. To copy a note, select text in it and press **Ctrl+A** or **Cmd+A** to select the whole note.

# Chapter 6 — How It All Fits Together

The four layers work together. They define when work happens. They also decide which records are cleaned up automatically when office status changes.

## 6.1 Date Availability

When creating leave or closure entries, these rules decide which dates can be selected.

| Layer | Blocks a leave entry if | Blocks a closure entry if |
| --- | --- | --- |
| Weeks | That weekday is Closed and the new status is Leave or Half Day | That weekday is set to Closed |
| Holidays | That date is Closed and the new status is Leave or Half Day | That date is a public holiday set to Closed |
| Closures | There is a Closed closure and the new status is Leave or Half Day | There is already a closure for that date |
| Leaves | The employee already has a leave entry on that date | Does not apply |

Half-day schedules leave the date available. An existing closure or leave still reserves its own date. Choose **On Duty** to enter work on a fully closed date if the employee has no other leave entry for that day.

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

| Affected record | Set to Closed | Set to Half Day |
| --- | --- | --- |
| Full-day leaves (Leave) | Removed | Converted to Half Day |
| Half-day leaves (Half Day) | Removed | Removed |
| Closed closures | Removed | Not affected |
| Half-day closures | Removed | Removed |

**When a closure is created or edited**

The affected records are the leaves on that date.

| Affected record | Closure set to Closed | Closure set to Half Day |
| --- | --- | --- |
| Full-day leaves (Leave) | Removed | Converted to Half Day |
| Half-day leaves (Half Day) | Removed | Removed |

Rules to remember:

- Closures do not cascade to other closures. Only weeks and holidays affect closure records.
- When a parent turns Open, no records are affected.
- Nothing that an earlier cascade removed or converted is brought back.
- **On Duty** entries are never removed or converted by any of these changes.

How far each cascade reaches:

| Change | Which dates it reaches |
| --- | --- |
| A week change | The dates on that weekday, from today onwards |
| A holiday change | The dates of every occurrence that was changed: today and later (see the **Holidays** guide) |
| A closure change | The date the closure covers (for an edit, its new date). This applies only if that date is today or later. A closure on a past date leaves the leaves on that date alone. |

The app keeps all leave and closure records dated before today as they are.

## 6.3 Live Updates

All four lists are kept up to date for everyone who is signed in, whichever page they are on.

A change appears on every open device as soon as it is saved. This covers:

- creating, modifying or withdrawing a leave or closure;
- changing the status of a week or holiday;
- the leaves and closures that a cascade removes or converts;
- every upcoming occurrence of a holiday that was changed in one go.

If your connection drops, the lists refresh by themselves when it returns.

Attendance, Checklists and Chainlists read this same shared calendar. So they reflect a change as soon as the Timetables tabs do.
