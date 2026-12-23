Use **Weeks** to set regular working days, half days and days off. Use **Holidays** or **Closures** for exceptions to the weekly schedule.

With Read access to Timetables, you can browse and search this tab. Write access lets you update the status of a weekday.

# Chapter 2 — Weeks

The Weeks tab defines the standard weekly schedule.

- It shows one card for each day of the week, from Sunday (Day 1) to Saturday (Day 7).
- Each day is assigned one of three statuses.
- The seven days are fixed. You can change their status but not add or remove them.
- A standard setup starts with Saturday and Sunday **Closed** and the other five days **Open**.
- Each card shows the day's name, its number (for example **Day 2** for Monday) and its current status.

| Status   | Meaning                                       |
| -------- | --------------------------------------------- |
| Open     | A normal working day                          |
| Half Day | Work takes place but only for part of the day |
| Closed   | A non-working day                             |

To change a day's status:

1. Open the options menu on that day's card. With Read access, the menu is disabled.
2. Select **Modify**. The **Modify weeks** dialog opens.
3. Choose the new value in the **Status** field.
4. Tap **Save**. The button stays disabled until you pick a different status. Tap **Cancel** to close without changes.

What happens next:

- The card updates straight away. A message reads _Week day will be updated_.
- A **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to reverse the change before it is saved. The **Modify weeks** dialog reopens with the status you picked, so you can adjust it.
- The change only reaches the server, and everyone else's screen, when the countdown ends or you dismiss the notification.
- While a change is waiting, that card's options menu is disabled.
- If saving fails, the card goes back to its old status, a message gives the reason, and the dialog reopens with your choice.
- If you have moved to another module by then, the app brings you back to Timetables first.

Also good to know:

- A weekly **Closed** day is available for **On Duty**. Other leave statuses and closures require an available date.
- Setting a day to **Closed** or **Half Day** also cleans up existing leaves and closures that fall on that weekday, from today onwards.
- Leaves and closures on past dates are always kept.
- See 6.2 for exactly what is removed or converted.
- Use the search bar to find a day by name, number (such as **Day 3**) or status. Press **Enter** to search.
- Use the sort arrow to reverse the weekday order.
- If no day matches your search, the tab reads _Nothing here yet_.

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
