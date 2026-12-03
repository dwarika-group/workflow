Use Timetables to set working days, holidays, office closures and employee time off.

---

# Chapter 1 — Overview

The Timetables section has four tabs. The app remembers the tab you used last and opens it next time.

| Tab | What it holds |
| --- | --- |
| **Leaves** | Time off for individual employees on specific dates |
| **Closures** | Office-wide exceptions on specific dates |
| **Holidays** | Public holidays for the current year |
| **Weeks** | The standard weekly schedule |

Together, the four tabs define the working calendar for your organisation.

- Weeks sets the usual schedule.
- Holidays and Closures change that schedule on specific days.
- Leaves records when someone is off.
- With the **On Duty** status, a leave entry records the opposite. It shows that an employee worked on a day the office was closed.

**Search and sort**

- The Leaves, Closures and Holidays tabs show entries for the current calendar year.
- The Weeks tab always shows all seven days.
- Type in the search bar and press **Enter** to filter the open tab.
- Search by status, date, weekday, month or year, or by a name or note shown on the card. Weeks also supports searches such as **Day 1 Closed**.
- Every tab except Weeks can also be sorted. Click into the search bar, tap the **Filter results** button, and choose **Newest** or **Oldest** in the **Order** field.
- The **Year** field is disabled on this page.

**How the rest of the app uses the calendar**

The rest of the app uses all four tabs to decide whether a given day is available.

| Where | How it uses the calendar |
| --- | --- |
| Checklists and Chainlists | They use it when planning work. A **Closed** day is unavailable. So is a day on which the doer has a full-day **Leave**. **Half Day** statuses and **On Duty** entries never block a day. |
| Attendance | It shows the leave, closure, holiday or weekly day off that applies to each day. |

**What you can do**

What you can do depends on your access to Timetables.

| Access | What you can do |
| --- | --- |
| Read access | Open all four tabs. Browse, search and sort them, including every employee's leaves. The **+** button and the options menu on each card are unavailable. |
| Write access | Everything above, plus: create, modify and withdraw leaves and closures, and change the status of weeks and holidays. |

---

# Chapter 2 — Weeks

The Weeks tab defines the standard weekly schedule.

- It shows one card for each day of the week, from Sunday (Day 1) to Saturday (Day 7).
- Each day is assigned one of three statuses.
- The seven days are fixed. You can change their status but not add or remove them.
- A standard setup starts with Saturday and Sunday **Closed** and the other five days **Open**.

| Status | Meaning |
| --- | --- |
| Open | A normal working day |
| Half Day | Work takes place but only for part of the day |
| Closed | A non-working day |

To change a day's status:

1. Open the options menu on that day's card.
2. Select **Modify**. The **Modify weeks** dialog opens.
3. Choose the new value in the **Status** field.
4. Tap **Save**. The button stays disabled until you pick a different status.

What happens next:

- The card updates straight away.
- A **30-second undo window** opens. You can tap **Undo** to reverse the change before it is saved.
- The change only reaches the server, and everyone else's screen, when the countdown ends or you dismiss the notification.
- While a change is waiting, that card's options menu is disabled.

Also good to know:

- Days set to **Closed** in the weekly schedule cannot be selected when creating leave or closure entries.
- Setting a day to **Closed** or **Half Day** also cleans up existing leaves and closures that fall on that weekday, from today onwards.
- Leaves and closures on past dates are always kept.
- See 6.2 for exactly what is removed or converted.
- Use the search bar to find a day by name, number or status.
- The **Order** filter is not available on this tab.

---

# Chapter 3 — Holidays

The Holidays tab lists public holidays for the current year. Each card shows the holiday's name, its date and its status.

- Holidays are loaded into the system in advance.
- Every one starts out **Closed**.
- A holiday's name and date are fixed. Holidays cannot be added or removed.
- But you can set the status for each one.

| Status | Meaning |
| --- | --- |
| Open | Treated as a normal working day |
| Half Day | Work takes place for part of the day |
| Closed | A non-working day |

This allows your organisation to decide which public holidays are observed and which are treated as regular working days.

To change a holiday's status:

1. Open the options menu on that holiday's card. This works for today's and upcoming holidays (see below).
2. Select **Modify**. The **Modify holiday** dialog opens.
3. Choose the new value in the **Status** field.
4. Tap **Save**.

A **30-second undo window** opens, exactly as on the Weeks tab.

**A change reaches further than one card**

- Changing a holiday's status applies to every future occurrence of that same named holiday already in the system. It is not only the card you changed.
- Example: marking this year's Christmas as **Open** also reopens every future year's Christmas that has already been generated. You do not need to update each year individually.
- Past dates are never affected.

**Changing a holiday late**

- A holiday can still be changed on the day itself.
- Once its date has passed, it cannot be changed. Its card's options menu is disabled.
- The Holidays tab lists only the current year. Next year's dates can be changed once that year begins.

**Other effects**

- Setting a holiday to **Closed** or **Half Day** also cleans up existing leaves and closures. This covers the date of every occurrence that was changed.
- See 6.2 for exactly what is removed or converted.
- Holidays set to **Closed** cannot be selected when creating leave or closure entries.

## 3.1 Sorting

Use the **Order** filter to sort holidays by date.

| Choice | Result |
| --- | --- |
| **Newest** | Shows the latest holidays first |
| **Oldest** | Shows the earliest holidays first |

You can also search by holiday name, status, weekday or date.

---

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

Working with date rows:

- You can add up to 100 date rows in a single submission.
- As soon as you pick a date in the last row, a new empty row appears below it.
- Pressing **Enter** after selecting a date moves you to the next row.
- Use the delete (**Remove**) button on a row to remove it. The last remaining row cannot be removed.
- **Save** stays disabled until the note is long enough and every row has a date. So delete the spare empty row if you do not need it.

The first row selects today, or the next available date if today is blocked. You can choose a date in the previous, current or next calendar month. These dates cannot be selected:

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

Use the **Order** filter to sort closures by date.

| Choice | Result |
| --- | --- |
| **Newest** | Shows the latest dates first |
| **Oldest** | Shows the earliest dates first |

Closure cards show the employee who declared the closure. The upgrade assigns older closures with no recorded creator to one randomly selected employee. Search by creator, note, status or date. To copy a note, select text in it and press **Ctrl+A** or **Cmd+A** to select the whole note.

---

# Chapter 5 — Leaves

The Leaves tab records individual employee absences on specific dates.

- The same entries also appear on the **Leaves** tab of Attendance, where they can be managed too.
- Here, everyone with access to Timetables sees every employee's leaves.
- Creating, modifying and withdrawing them needs write access.

## 5.1 Creating a Leave Entry

Tap the **+** button to open the leave form (**Create leave**). It asks for:

| Field | Details |
| --- | --- |
| **Employee** | The employee the leave applies to. Deactivated employees are not listed. |
| **Note** | A short description of the reason. 10 to 100 characters. |
| **Dates** | One or more date rows, each with a status (**Leave** by default). |

| Status | Meaning |
| --- | --- |
| Leave | The employee is fully absent |
| Half Day | The employee is present for part of the day only |
| On Duty | The employee is working on a day the office is closed. It is recorded, but it is not an absence. It never makes the employee unavailable. |

Working with date rows:

- You can add up to 100 date rows in a single submission.
- As soon as you pick a date in the last row, a new empty row appears below it.
- Pressing **Enter** after selecting a date moves you to the next row.
- Use the delete (**Remove**) button on a row to remove it. The last remaining row cannot be removed.
- **Save** stays disabled until an employee is chosen, the note is long enough and every row has a date. So delete the spare empty row if you do not need it.

The first row selects today, or the next available date for the selected employee. You can choose a date in the previous, current or next calendar month. When editing an existing leave, you can choose today through the end of next month.

These dates cannot be selected for a given employee:

- Days closed by the weekly schedule
- Days closed by a closure or public holiday
- Dates already covered by an existing leave entry for that employee, whatever its status
- Dates already entered in the current form

When the leave is saved, the server checks the dates again and prevents duplicate leave for the same employee and date.

- A **Leave** or **Half Day** entry is refused for a date on which the office is fully closed. The closure can come from the weekly schedule, a public holiday or a closure. For example, someone changed the schedule while you were filling in the form.
- None of the entries are created.
- A message says the office is closed on the selected date.
- The form reopens with your entries.
- Days that are only **Half Day** never block an entry.
- **On Duty** entries are exempt from this check, because they record someone working through a closure.

After submitting:

- A **30-second undo window** opens.
- If you tap **Undo**, the entries are removed. The form reopens with your data pre-filled.

## 5.2 Modifying a Leave Entry

You can change or withdraw today’s and future leaves if you have Write access. The options menu is disabled for past leaves.

1. Tap the options menu on a leave entry.
2. Select **Modify**. The edit form (**Modify leave**) opens.

The form opens in single-row mode.

- You can change only that entry's date, status and note.
- You can also reassign the entry to a different employee.
- **Save** is enabled once something has changed.

After saving an edit:

- A **30-second undo window** opens.
- Tapping **Undo** puts the entry back as it was. It reopens the edit form with the changes you had just made, so you can adjust them.

## 5.3 Withdrawing a Leave Entry

1. Tap the options menu on a leave entry.
2. Select **Withdraw**.
3. A confirmation dialog appears (*Do you really want to remove this leave?*). Tap **Yes** to continue.

Then:

- The leave disappears from the list.
- A **30-second undo window** opens. Tap **Undo** to bring it back.
- Once the window closes, the withdrawal is final.

## 5.4 Sorting

Use the **Order** filter to sort leaves by date.

You can also search by:

- employee name;
- designation;
- department;
- reason;
- status, weekday or date.

---

# Chapter 6 — How It All Fits Together

The four layers work together. They define when work happens. They also decide which records are cleaned up automatically when office status changes.

## 6.1 Date Availability

When creating leave or closure entries, these rules decide which dates can be selected.

| Layer | Blocks a leave entry if | Blocks a closure entry if |
| --- | --- | --- |
| Weeks | That weekday is set to Closed | That weekday is set to Closed |
| Holidays | That date is a public holiday set to Closed | That date is a public holiday set to Closed |
| Closures | There is a Closed closure on that date | There is a Closed closure on that date |
| Leaves | The employee already has a leave entry on that date | Does not apply |

Days with a **Half Day** status in any layer remain selectable. Only **Closed** statuses block date selection.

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
| A holiday change | The dates of every occurrence that was changed: today and later (see Chapter 3) |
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
