Use **Repeating** to create regular tasks for yourself, complete individual occurrences and manage their schedules.

# Chapter 1 — Overview

Each occurrence of a repeating task has its own card and can become overdue. Complete each occurrence separately. Use **Discontinue** to stop the rule. The tab badge counts your open occurrences.

**Lists**

- Lists are ordered by planned date. The default is **Oldest first**.
- Keep scrolling to load more tasks. The page size is set by your organization.
- New, restored and temporary cards follow the active list or search order. A matching assignment can appear in an open search as soon as it arrives.
- When a tab has nothing to show, it reads **Nothing here yet** with the hint "Tap + to create a task".

**Search**

Type in the search bar at the top and press **Enter**.

- The search runs on the server across all your matching tasks, not only the ones already loaded.
- It covers all tabs you have access to. Switch tabs to see the matches in each. While a search is active, the badges count the open matches.
- Search terms can be up to 50 characters.
- To go back to your normal lists, clear the bar with the **×** button or **Esc**.

Every word must match, and words can match different fields. Put words in double quotes to search for them together, as in `"night shift" john`.

- the task name;
- its priority (High, Medium or Low);
- its planned, completed or verified date by weekday, day number, month or year;
- the name, designation or department of the person assigning or doing the task.

Search also finds finished tasks, meaning ones already completed or verified, that the normal lists no longer show. They appear with a ticked, disabled checkbox and the full date on the date chip.

**Sort order**

Tap the arrow in the search bar to switch between **Oldest first** and **Newest first**. Your choice is remembered across the three tabs and applies to both the normal list and search results.

**Create button**

The **+** button in the bottom-right corner opens the task creation form for the active tab.

- It hides while you scroll down a long list, and returns when you scroll back up.
- Its tooltip reads **Create repeating task**.
- Without write access, only the Unplanned and Repeating tabs (and their create forms) are available.

**Long press**

Hold down on the **Repeating** tab for a little over half a second. This switches to that tab and opens the **Repeating blueprint** dialog. See Chapter 6.

# Chapter 2 — Task Cards

Each card shows an employee, the task, and two labels for the due date and frequency.

| Task                            | Employee shown             |
| ------------------------------- | -------------------------- |
| Unplanned task assigned to you  | The person who assigned it |
| Self-assigned or repeating task | You                        |
| Delegated task                  | The person doing it        |

The top row shows the employee's photo, activity dot, name and designation. The checkbox sits beside the task name. Hover over it to see **Complete**, **Verify**, **Verifying** or **Completed**, depending on the task. The three-dot menu in the top row is greyed out when the task has no available actions.

**Bottom row**

Two chips appear at the bottom of the card.

| Chip               | What it shows                                                                                                                                                                                                                                   |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Date chip**      | How close the planned date is: "Due today", "1 day left", "3 days left" and so on, or "Overdue" once the date has passed. Hover over it to see the full date. Finished tasks (which appear only in search results) show the full date directly. |
| **Frequency chip** | "Once" for Unplanned and Delegated tasks. For Repeating tasks, the recurrence label (Daily, Weekly, Fortnightly, Monthly, Quarterly, Semiannually or Annually).                                                                                 |

The frequency chip shows a badge in its top-right corner for higher-priority tasks.

| Priority   | Badge       |
| ---------- | ----------- |
| **High**   | Red **!**   |
| **Medium** | Amber **!** |
| **Low**    | None        |

# Chapter 3 — Creating a Task

Tap the **+** button to open the task creation form. The form changes depending on which tab you are on.

## 3.1 Doers

**Unplanned** and **Repeating** tasks: the doer is always you. The **Doer** field is pre-filled and cannot be changed.

**Delegated** tasks: the **Doers** field lets you select one or more employees. Deactivated employees are not listed.

- If you select several doers and several task names, one task is created for each combination. Two doers and three task names make six tasks.
- A single submission can create at most 100 tasks, counting every combination.
- If you include yourself among the doers, your own copy is created as a self-assigned Unplanned task. It does not appear in your Delegated tab.

**Unavailable employees**

When a date is selected, an employee who is unavailable that day is **disabled** in the doer picker. You cannot choose them.

An employee is unavailable if:

- they are on a full-day **Leave** on that date; or
- you are assigning someone else a task due today and they are outside their duty hours. You can assign yourself tasks outside your own duty hours.

Half Day and On Duty entries never make an employee unavailable.

If you select a department with its checkbox, only the available employees in it are selected. Anyone disabled is skipped.

## 3.2 Frequency

For **Repeating** tasks, select how often the task repeats.

| Option       | Meaning                 |
| ------------ | ----------------------- |
| Daily        | Once every day          |
| Weekly       | Once every week         |
| Fortnightly  | Once every two weeks    |
| Monthly      | Once every month        |
| Quarterly    | Once every three months |
| Semiannually | Once every six months   |
| Annually     | Once every year         |

For Unplanned and Delegated tasks, the frequency is fixed to **Once**. It cannot be changed.

More about repeating tasks:

- The picker starts on **Daily**.
- You can have up to **100** active repeating tasks for each frequency. After that, saving another one of the same frequency fails with "Repeating task limit reached."
- Occurrences are created on their due dates.
- If a due date falls on a day the office is closed or you are on leave, the occurrence moves. It moves to the next day you are available (see Chapter 7).

## 3.3 Date

Select the date by which the task should be completed. The picker starts with today or the next available date. You can choose a date in the previous, current, or next calendar month. For example, in December you can choose a date from November 1 through January 31.

When you add a task for a past date, it is saved as completed and verified, including delegated tasks. Its completion uses the planned date, so the task does not count as late. The pending card is visible during Undo and leaves the open list after saving. Find the saved task in Search.

Different tasks can share a date. The same task name can only be assigned once to each doer on that date.

You cannot select:

- days the office is closed:
    - a weekday closed in the weekly schedule;
    - a holiday set to Closed;
    - a closure set to Closed;
    - days marked Half Day stay selectable;
- days on which any selected doer is on a full-day **Leave** (Half Day and On Duty entries never block a date).

The rule works in both directions:

- Pick a date first, then try to add a doer who is unavailable that day. That doer appears disabled in the picker.
- If you pick doers first and then open the date picker, any date on which a selected doer is on leave shows as unavailable.

While a conflict exists, the **Save** button stays disabled. The date field explains why:

| Problem                                                          | Message                                                                              |
| ---------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| The office is closed                                             | "Office is closed that day."                                                         |
| A doer is on leave                                               | "Some doers are on leave that day." ("You are on leave that day." on your own forms) |
| A task due today is assigned to someone outside their duty hours | "Some doers are not available."                                                      |

On the Delegated form, the **Doers** field is also outlined in red.

**Repeating tasks and the start date**

For **Repeating** tasks, the date you pick is the **start date**. It is the first occurrence the rule will create.

- You can start a repeating task on any available date. If a month is too short for the chosen day, the task is due on that month's last day. For example, a monthly task starting on January 31 is due on February 28 or 29, then on March 31.
- If the start date is today, today's occurrence is created as soon as the rule is saved. It appears in your Repeating tab.
- If the start date is later, no occurrence exists yet. The placeholder card shown during the undo window clears once the rule is saved. A scheduled job creates the first occurrence when the date arrives (see Chapter 7).
- Either way, once the rule is saved, it is listed in the **Repeating blueprint** (see Chapter 6).

## 3.4 Task Names and Priority

Enter one or more tasks in the list at the bottom of the form. Each row has a **Task** field and its own **Priority** picker. A form can have up to 100 rows.

About task names:

- Each name must be **10 to 100 characters**. Typing stops at 100.
- **Save** stays disabled until every row is valid.
- Press Enter on a row that is empty or too short, and you see an error. It reads "Please enter a task." or "Must be at least 10 characters."

About priority:

- The **Priority** picker offers **High**, **Medium** and **Low**. It starts on Low.
- It sets the badge on the task’s frequency chip (see Chapter 2).
- You can search by priority.
- A Repeating task passes its priority on to every occurrence it creates.

Working with rows:

- Press **Enter** after typing a name to move to the next row. This works once the name has at least 10 characters.
- If you are on the last row, pressing Enter adds a new row.
- Use the delete button on a row to remove it.
- The last remaining row cannot be removed.

## 3.5 Submitting

Tap **Save**.

1. The task appears in your list at once in a **pending state**. Its checkbox and options button are disabled.
2. A **30-second undo window** opens, with a countdown and an **Undo** button.
3. If you tap **Undo**, the pending task is removed from the list. The form reopens with your data filled in, so you can change it or discard it. If you have moved to another module by then, the app brings you back to Checklists first.
4. If you dismiss the notification with its **×** button, the task is sent straight away.

When the window closes, the task is sent to the server.

- A submission is all-or-nothing. If the server rejects any one task, none of the tasks are created.
- Reasons include the date no longer being available, a doer being on leave that day, or reaching the repeating task limit.
- If this happens, the pending tasks are removed from the list. A message explains what went wrong. The form reopens with your data so you can try again.

## 4.1 Repeating

Tap the **checkbox** on a Repeating task card to complete it.

- The task disappears from the list at once.
- A **30-second undo window** opens. If you tap **Undo**, the task comes back.
- Repeating tasks are always self-assigned, so completing one finishes it. There is no verification step.

## 5.1 Repeating Tasks

| Option      | Effect                                                                             |
| ----------- | ---------------------------------------------------------------------------------- |
| Remarks     | View or update the task's remark, up to 300 characters                             |
| Postpone    | Move this unfinished occurrence to an available date and optionally update remarks |
| Withdraw    | Remove this unfinished occurrence                                                  |
| Discontinue | Stop the repeating rule and remove its upcoming open occurrences                   |

Overdue occurrences can be withdrawn or postponed. You can postpone an overdue occurrence to another available past date, today or a date within six days from today. After saving remarks or a postponement, **Undo** reopens your draft.

# Chapter 6 — Repeating Blueprint

The **Repeating blueprint** dialog shows all your active repeating task rules. You can discontinue any of them from here, without going to a specific occurrence.

## 6.1 Opening the Dialog

**Long press** the **Repeating** tab in the bottom navigation bar. Hold for a little over half a second.

- The Repeating tab becomes active and the blueprint dialog opens.
- On a desktop browser, hold the mouse button down. On mobile, hold your finger on the tab.
- If you move the pointer or your finger off the tab, the press is cancelled.

## 6.2 Contents

The dialog shows:

- **Doer** — your own account, locked and pre-filled. Repeating tasks can belong only to you.
- **Frequency** — a picker that filters which rules you see. It starts on Daily. You can switch between Daily, Weekly, Fortnightly, Monthly, Quarterly, Semiannually and Annually. Only rules matching the selected frequency are shown.
- **Task list** — all your active rules for the selected frequency, as read-only fields, ordered by start date, earliest first.
    - The whole list loads at once. The limit is 100 active rules per frequency, so there is nothing more to load.
    - Scroll inside the box if there are many.
    - When there are none, the list reads "No repeating tasks".

Tap **Close** to leave the dialog.

## 6.3 Discontinuing from the Blueprint

Each task row has a **Discontinue** button on the right.

1. Tap **Discontinue**. A **Confirm action** dialog opens ("Do you really want to discontinue this rule?").
2. Tap **Yes** to continue.
3. The rule disappears from the list, and its open occurrences disappear from the Repeating tab.
4. A **30-second undo window** opens.

What happens next:

| You          | Result                                                                                                                                                                 |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Do nothing   | The rule is removed for good. Pending occurrences due today or later are removed. Overdue incomplete occurrences move to Unplanned. Completed tasks remain searchable. |
| Tap **Undo** | The rule and its occurrences reappear. No change is sent to the server.                                                                                                |

## 6.4 Frequency Cache

When you switch frequencies, the dialog reuses lists it has already fetched. Changes from your other devices update the lists. Reconnecting refreshes the current frequency.

- The lists are kept in memory while you stay in Checklists.
- Closing and reopening the dialog reuses them.
- They are kept up to date automatically, on every device you are signed in on.
- If your connection drops and comes back, they are fetched again. Nothing that changed in between is missed.

Updates that happen automatically:

- **A new repeating task is created.** The new rule is added to the top of the list for its frequency, including in the open dialog if it shows that frequency.
- **A repeating task is discontinued.** The rule is removed from whichever list holds it.

Refreshing the page, or opening another module, clears all cached blueprint data.

# Chapter 7 — Background Scheduling

Two scheduled jobs support the Checklists section.

## 7.1 Generating Repeating Tasks

A scheduled job runs every night at **midnight**, in the app's configured timezone. It creates new task occurrences for all active repeating rules.

- Job-created occurrences send a **Task Assigned** alert with the full task name when **Task Reminders** is on. The occurrences added immediately when you first create a rule stay silent.

How it works for each active rule:

1. The job finds which dates have passed since it last created tasks for that rule.
2. For each due date, it finds the next available day for the doer. This is the first day on or after the due date. On that day, the office is open and the doer is not on a full-day leave.
3. It creates the task on that day. So an occurrence due on a closed day or a leave day moves forward to the next available day.

What this means for you:

- An occurrence can appear in your **Repeating** tab shortly before the date on its card.
- If the doer already has a task with that name on the next available day, the missed occurrence is skipped.
- If the same rule is already scheduled to repeat on the next available day, only that day’s regular occurrence is created. For example, a daily task missed over a weekend appears once on the next workday.
- Rules that belong to a deactivated employee are skipped.

When you save a repeating rule with a past start date, the app previews and saves all eligible past occurrences together. They are already completed and verified. Full-day leave, closures and dates already covered by that rule follow the same carry-forward rules. The nightly job continues with later occurrences.

So new occurrences of a repeating task appear in your **Repeating** tab automatically at the start of each day.

## 7.2 Assignment alerts and pending-task reminders

With **Task Reminders** on, you receive alerts for tasks delegated to you, revisions to those tasks and repeating occurrences created by the scheduler. One-time tasks you assign yourself, completed backdated tasks and occurrences created immediately when you set up a repeating rule stay silent.

The app checks for reminders at 00:00, 03:00, 06:00, 09:00, 12:00, 15:00, 18:00 and 21:00 in the app’s time zone. You receive reminders only during your shift. An unsent reminder expires at the end of its scheduled hour. Each reminder adds up your open **Checklists** tasks and active **Chainlists** steps, including work due later. Completed work stays out of the count, including tasks waiting for verification. If nothing is pending, there is no reminder.

You receive reminders when **Task Reminders** is on in your employee settings, the office is open and you are on duty. On half days, reminders stop at the end of your shortened shift. You receive no reminders on full-day leave or after your account is deactivated.

Reminders arrive on WhatsApp and by email if your profile has an email address. Look for **Task Reminder** in the email subject. A message might read “Reminder: you have 5 pending tasks, don’t forget to complete them before time.”

If someone assigns you a Checklist task, you receive a separate **Task Assigned** message with the full task name, such as “Assigned: Review the delivery schedule with the site team”. The **Task Reminders** setting controls assignment alerts too.

# Chapter 8 — Real-Time Updates

The Checklists section updates in real time. An incoming assignment appears in the open search if it matches the submitted term. New and restored cards follow the selected order.

| When this happens                       | What you see                                                                                                                        |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Someone assigns a task to you           | It appears in your Unplanned tab at once                                                                                            |
| You assign a task                       | It appears in your Delegated tab on every device you are signed in on                                                               |
| A doer completes a task you delegated   | Your Delegated tab updates at once. The checkbox changes to its half-filled (awaiting verification) state.                          |
| You complete a task on one device       | Your other devices update too. A task you assigned yourself shows a full tick in Search.                                            |
| You verify a task                       | It leaves your Delegated tab at once. It disappears from the doer's Unplanned tab automatically.                                    |
| You postpone a task                     | Its date changes on your card at once. The doer's date chip updates automatically on every device where they are signed in.         |
| You withdraw a task                     | It disappears from your list at once, and from the doer's list automatically                                                        |
| You request a revision                  | The task goes back to awaiting completion in your Delegated tab. It becomes an open task again in the doer's Unplanned tab at once. |
| A repeating task is discontinued        | The rule and its upcoming open occurrences are removed. Overdue incomplete occurrences move to Unplanned.                           |
| A new repeating task is created         | Its rule is added to the Repeating blueprint. The dialog shows the latest rules the next time you open it.                          |
| The nightly job creates new occurrences | They appear in your Repeating tab as soon as they are created                                                                       |
| Your connection drops and comes back    | The lists refresh themselves                                                                                                        |
