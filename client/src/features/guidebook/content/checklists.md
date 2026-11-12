This guide explains how tasks are created, assigned, completed and managed in the Checklists section. There are three types of task.

---

# Chapter 1 — Overview

The Checklists section has three tabs: **Unplanned**, **Repeating** and **Delegated**.

- The **Delegated** tab appears only for users with write access. Without it, you can manage tasks only for yourself, in the **Unplanned** and **Repeating** tabs.
- The page remembers the tab you used last and opens on it.

| Tab | What it shows |
| --- | --- |
| **Unplanned** | Tasks assigned to you that must be completed on a specific date. They are one-off tasks. You created them for yourself, or someone else assigned them to you. |
| **Repeating** | The occurrences of your repeating tasks. Each occurrence is its own card. It appears on its due date, and you complete them one at a time. An occurrence you have not completed stays in the list and shows **Overdue** once its date has passed. |
| **Delegated** | Tasks you assigned to other employees that are not verified yet. You can track their progress. When they finish, you verify the work or send it back for revision. |

What happens when you complete a task in **Unplanned**:

- If someone else assigned it to you, it stays in the list, marked as waiting for verification. It stays until the assigner verifies it.
- If you assigned it to yourself, it disappears as soon as you complete it.

How the three types compare:

**Unplanned**

| Item | Detail |
| --- | --- |
| Doer | You |
| Who can create it | You, for yourself — or someone with write access, assigning it to you |
| Frequency | Once |
| Verification | None if you assigned it to yourself; otherwise the assigner verifies it |
| Card options | Postpone and Withdraw (self-assigned tasks only) |

**Repeating**

| Item | Detail |
| --- | --- |
| Doer | You |
| Who can create it | You, for yourself |
| Frequency | Daily, Weekly, Fortnightly, Monthly, Quarterly, Half-yearly, or Annually |
| Verification | None — completing it finishes it |
| Card options | Discontinue |

**Delegated**

| Item | Detail |
| --- | --- |
| Doer | Employees you choose |
| Who can create it | Users with write access |
| Frequency | Once |
| Verification | You verify it, or send it back for revision |
| Card options | Postpone and Withdraw, or Revision once the doer has completed it |

**Badges**

Each tab shows a badge with the number of open tasks in that list.

| Tab | What the badge counts |
| --- | --- |
| **Unplanned** | Tasks you still have to complete. Tasks already waiting for verification are not counted. |
| **Repeating** | Your open occurrences |
| **Delegated** | Everything you assigned that is not verified yet |

- A badge is hidden when its count is zero.
- The counts update live and cover the tasks loaded so far.

**Lists**

- Lists are ordered by planned date, earliest first.
- They load 100 tasks at a time. Keep scrolling to load more.
- A task you just created is shown at the top until the list reloads.
- When a tab has nothing to show, it reads **Nothing here yet** with the hint "Tap + to create a task".

**Search**

Type in the search bar at the top and press **Enter**.

- The search runs on the server across all your matching tasks, not only the ones already loaded.
- It covers all three tabs at once. Switch tabs to see the matches in each. While a search is active, the badges count the open matches.
- Search terms can be up to 50 characters.
- To go back to your normal lists, clear the bar with the **×** button or **Esc**.

A term can match:

- the task name;
- its priority (High, Medium or Low);
- its planned date, written as weekday, month and day (for example "friday october 9"; any part of that text works);
- the name, designation or department of the person assigning or doing the task.

Search also finds finished tasks, meaning ones already completed or verified, that the normal lists no longer show. They appear with a ticked, disabled checkbox and the full date on the date chip.

**Filters**

Use the **Filter results** button in the search bar. It appears when you click into the bar. In the dialog, set **Order** and **Year**, then tap **Save**.

| Filter | What it does |
| --- | --- |
| **Order** | **Newest** lists the latest planned dates first. **Oldest** lists the earliest first. |
| **Year** | Starts on the current year (the list begins at 2026). It limits results to tasks planned in that year. |

Your choices are remembered.

**Create button**

The **+** button in the bottom-right corner opens the task creation form for the active tab.

- It hides while you scroll down a long list, and returns when you scroll back up.
- Its tooltip shows the active tab: "Create unplanned task", "Create repeating task" or "Create delegated task".
- Without write access, only the Unplanned and Repeating tabs (and their create forms) are available.

**Long press**

Hold down on the **Repeating** tab for a little over half a second. This switches to that tab and opens the **Repeating blueprint** dialog. See Chapter 6.

---

# Chapter 2 — Task Cards

Each task is shown as a card. The layout is the same for all types, but the content differs.

**Top row**

- A **checkbox** on the left marks the task as complete (or verifies it, depending on context). Hover over it to see what it will do:
  - **Complete**
  - **Verify** (on a Delegated task waiting for you)
  - **Verifying** (on your own Unplanned task that is waiting for its assigner)
  - **Completed**
- The **task name** is in the center.
- An **options button** (three dots) is on the right. The options depend on the task type and state. The button is greyed out when no options are available. Examples: a task someone else assigned to you, or a finished task shown in search results.

**Subtitle**

Below the task name, the card shows who the task involves.

| Task | Subtitle |
| --- | --- |
| Unplanned task assigned to you by someone else | The assigner's name |
| A task you assigned to yourself, including every Repeating task | "Self assigned" |
| Delegated task | The doer's name |

Hover over a name to see their designation.

**Bottom row**

Two chips appear at the bottom of the card.

| Chip | What it shows |
| --- | --- |
| **Date chip** | How close the planned date is: "Due today", "1 day left", "3 days left" and so on, or "Overdue" once the date has passed. Hover over it to see the full date. Finished tasks (which appear only in search results) show the full date directly. |
| **Frequency chip** | "Once" for Unplanned and Delegated tasks. For Repeating tasks, the recurrence label (Daily, Weekly, Fortnightly, Monthly, Quarterly, Half-yearly or Annually). Hover over it to see the task's priority, for example "High priority task". |

Both chips take their colour from the task's priority (see 3.4):

| Priority | Colour |
| --- | --- |
| **High** | Red |
| **Medium** | Orange |
| **Low** | The standard colour |

---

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
- the date is today and the current time is outside their duty hours (the **Start Time** and **Working Hours** on their employee profile).

Half Day and On Duty entries never make an employee unavailable.

If you select a department with its checkbox, only the available employees in it are selected. Anyone disabled is skipped.

## 3.2 Frequency

For **Repeating** tasks, select how often the task repeats.

| Option | Meaning |
| --- | --- |
| Daily | Once every day |
| Weekly | Once every week |
| Fortnightly | Once every two weeks |
| Monthly | Once every month |
| Quarterly | Once every three months |
| Half-yearly | Once every six months |
| Annually | Once every year |

For Unplanned and Delegated tasks, the frequency is fixed to **Once**. It cannot be changed.

More about repeating tasks:

- The picker starts on **Daily**.
- You can have up to **100** active repeating tasks for each frequency. After that, saving another one of the same frequency fails with "Repeating task limit reached."
- Occurrences are created on their due dates.
- If a due date falls on a day the office is closed or you are on leave, the occurrence moves. It moves to the next day you are available (see Chapter 7).

## 3.3 Date

Select the date by which the task should be completed. The date starts as today.

You cannot select:

- dates in the past;
- dates beyond the end of the current year;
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

| Problem | Message |
| --- | --- |
| The office is closed | "Office is closed that day." |
| A doer is on leave | "Some doers are on leave that day." ("You are on leave that day." on your own forms) |
| Today is outside a doer's duty hours | "Some doers are not available." ("You are not available.") |

On the Delegated form, the **Doers** field is also outlined in red.

**Repeating tasks and the start date**

For **Repeating** tasks, the date you pick is the **start date**. It is the first occurrence the rule will create.

- A repeating task cannot start on the 29th, 30th or 31st of a month. Those days are greyed out in the picker. If today is one of them, the date starts empty until you pick another.
- If the start date is today, today's occurrence is created as soon as the rule is saved. It appears in your Repeating tab.
- If the start date is later, no occurrence exists yet. The placeholder card shown during the undo window clears once the rule is saved. A scheduled job creates the first occurrence when the date arrives (see Chapter 7).
- Either way, once the rule is saved, it is listed in the **Repeating blueprint** (see Chapter 6).

## 3.4 Task Names and Priority

Enter one or more tasks in the list at the bottom of the form. Each row has a **Task** field and its own **Priority** picker. A form can have up to 100 rows.

About task names:

- Each name must be **10 to 50 characters**. Typing stops at 50.
- **Save** stays disabled until every row is valid.
- Press Enter on a row that is empty or too short, and you see an error. It reads "Please enter a task." or "Must be at least 10 characters."

About priority:

- The **Priority** picker offers **High**, **Medium** and **Low**. It starts on Low.
- It sets the colour of the task's chips on its card (see Chapter 2).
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

---

# Chapter 4 — Completing Tasks

## 4.1 Repeating

Tap the **checkbox** on a Repeating task card to complete it.

- The task disappears from the list at once.
- A **30-second undo window** opens. If you tap **Undo**, the task comes back.
- Repeating tasks are always self-assigned, so completing one finishes it. There is no verification step.

## 4.2 Unplanned

Tap the **checkbox** on an Unplanned task card to complete it. A **30-second undo window** opens in every case.

| Task type | What happens |
| --- | --- |
| **Self-assigned** (you are both assigner and doer) | It is verified automatically at the same time. It disappears from the list right away. No separate verification is needed. It never appears in the Delegated tab. |
| **Assigned to you by someone else** | It stays in your list. The checkbox becomes disabled and half-filled (indeterminate), with the tooltip "Verifying". The task stays visible until the assigner verifies it from their Delegated tab (see 4.4). Then it disappears from your Unplanned tab automatically. |

If you tap **Undo** within the window, the checkbox reverts. The task returns to its previous, actionable state in either case.

## 4.3 Delegated (Awaiting Completion)

A delegated task that the doer has not completed yet shows an empty checkbox.

- The doer completes it from their own Unplanned tab (see 4.2).
- As the assigner, you can also tick the checkbox yourself. The task is completed and verified in one step ("Task will be completed", with a **30-second undo window**).
- It then disappears from your Delegated tab and from the doer's Unplanned tab.
- If you tap **Undo**, the task comes back unchanged.
- Otherwise, use the options menu to postpone or withdraw the task.

## 4.4 Delegated (Awaiting Verification)

When the doer completes the task, their tick sends it to you for review.

In your Delegated tab, the task card shows a **half-filled (indeterminate) checkbox** with the tooltip **Verify**. This means it is waiting for you.

To **verify** the task:

1. Tap the checkbox.
2. The task is removed from your list at once.
3. A **30-second undo window** opens ("Task will be verified").
4. If you tap **Undo**, the task goes back to awaiting verification.

To send the task back instead:

1. Open the **options menu** and select **Revision**.
2. The task becomes an open task again in the doer's Unplanned tab.
3. It returns to awaiting completion in yours (see 5.3).

---

# Chapter 5 — Options Menu

Tap the three-dot button on a task card to open its options menu. The options depend on the task type and its current state.

## 5.1 Repeating Tasks

| Option | Effect |
| --- | --- |
| Discontinue | Stops the repeating rule and removes all pending occurrences |

## 5.2 Delegated Tasks — Awaiting Completion

| Option | Effect |
| --- | --- |
| Postpone | Change the planned date |
| Withdraw | Permanently delete the task |

## 5.3 Delegated Tasks — Awaiting Verification

| Option | Effect |
| --- | --- |
| Revision | Send the task back to the doer. It becomes an open task again in their Unplanned tab. It returns to awaiting completion in yours. |

**Withdraw** and **Postpone** are not offered here. Once the doer has completed a task, it can no longer be withdrawn or postponed.

## 5.4 Unplanned Tasks (Self-Assigned)

| Option | Effect |
| --- | --- |
| Postpone | Change the planned date |
| Withdraw | Permanently delete the task |

## 5.5 Unplanned Tasks (Assigned by Others)

No options are available. The three-dot button is greyed out.

## 5.6 Confirm Dialogs

**Withdraw**, **Discontinue** and **Revision** each open a **Confirm action** dialog with **No** and **Yes** buttons. You must tap **Yes** before the change takes effect.

| Option | Question |
| --- | --- |
| Withdraw | "Do you really want to withdraw this task?" |
| Discontinue | "Do you really want to discontinue this rule?" |
| Revision | "Do you really want to request a revision?" |

**Postpone** opens a date picker instead.

- It offers dates from tomorrow up to 7 days from today.
- It opens on tomorrow.
- It disables days the office is closed.
- Tap **Save** to confirm.
- Unlike the creation form, it does not grey out days the doer is on leave. If you pick one, the server refuses the change ("Doer is on leave.") and the task keeps its old date.

After you confirm any of the four, a **30-second undo window** opens.

- If you tap **Undo**, the task goes back to its previous state.
- If the server refuses the change when the window closes, the task also goes back to its previous state. A message explains why.

---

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
- **Frequency** — a picker that filters which rules you see. It starts on Daily. You can switch between Daily, Weekly, Fortnightly, Monthly, Quarterly, Half-yearly and Annually. Only rules matching the selected frequency are shown.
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

| You | Result |
| --- | --- |
| Do nothing | The rule is removed for good. All its pending (not yet completed or verified) occurrences are deleted. Occurrences you already completed are kept. |
| Tap **Undo** | The rule and its occurrences reappear. No change is sent to the server. |

## 6.4 Frequency Cache

When you switch between frequencies, the dialog reuses lists it has already fetched. It does not make a new request.

- The lists are kept in memory while you stay in Checklists.
- Closing and reopening the dialog reuses them.
- They are kept up to date automatically, on every device you are signed in on.
- If your connection drops and comes back, they are fetched again. Nothing that changed in between is missed.

Updates that happen automatically:

- **A new repeating task is created.** The new rule is added to the top of the list for its frequency, including in the open dialog if it shows that frequency.
- **A repeating task is discontinued.** The rule is removed from whichever list holds it.

Refreshing the page, or opening another module, clears all cached blueprint data.

---

# Chapter 7 — Background Scheduling

Two scheduled jobs support the Checklists section.

## 7.1 Generating Repeating Tasks

A scheduled job runs every night at **midnight**, in the app's configured timezone. It creates new task occurrences for all active repeating rules.

- It also runs once whenever the server starts. So occurrences missed while the server was off are created then.

How it works for each active rule:

1. The job finds which dates have passed since it last created tasks for that rule.
2. For each due date, it finds the next available day for the doer. This is the first day on or after the due date. On that day, the office is open and the doer is not on a full-day leave.
3. It creates the task on that day. So an occurrence due on a closed day or a leave day moves forward to the next available day.

What this means for you:

- An occurrence can appear in your **Repeating** tab shortly before the date on its card.
- If a task for that date already exists (a duplicate), it is skipped. So several due dates that all move to the same working day produce a single task on that day. A Daily rule across a weekend is an example.
- Rules that belong to a deactivated employee are skipped.

When all due dates for a rule are processed, the rule's last-created timestamp is updated. The next midnight run then knows where to continue.

So new occurrences of a repeating task appear in your **Repeating** tab automatically at the start of each day.

## 7.2 Pending-Task Reminders

A second job runs every hour, on the hour. It reminds you about open tasks in **Checklists** and steps waiting for you in **Chainlists**.

You get a reminder only when **all** of these are true:

- the office is open today;
- you are not on a full-day leave today;
- the current time is within your duty hours (the **Start Time** and **Working Hours** on your employee profile);
- **Task Reminders** is on in your employee settings (it is on by default);
- your profile has a phone number.

How often a task is counted:

| Task | Counted |
| --- | --- |
| Due today or overdue | Every hour |
| Due on a later day | Every 3 hours, starting with your first reminder of the day |

So in the hours between, the reminder counts only what is due today or overdue. If nothing is due, no reminder is sent that hour.

On a half day, reminders go out only in the first half of your duty hours. This applies to an office half day and to your own half-day leave. For example, with a 10:00 start and 8 working hours, they stop after 14:00.

Where it goes:

- To your WhatsApp number.
- To your email address too, if your profile has one.

What it says:

- **Checklists** and **Chainlists** come as two separate messages.
- The Checklists message also says how many tasks you completed are still waiting for their assigner to verify.
- If you assigned tasks, it says how many are waiting for **your** verification.
- For example: "Reminder: you have 2 pending tasks in Checklists, don't forget to complete them before time."
- And: "Reminder: you have 3 pending tasks in Chainlists, don't forget to complete them before time."

Also:

- Counts above 99 show as 99+.
- A reminder that could not be sent before the next hourly one is dropped, so you never get an old count late.
- Deactivated employees are not sent reminders.

---

# Chapter 8 — Real-Time Updates

The Checklists section updates in real time. You do not need to refresh the page.

| When this happens | What you see |
| --- | --- |
| Someone assigns a task to you | It appears in your Unplanned tab at once |
| You assign a task | It appears in your Delegated tab on every device you are signed in on |
| A doer completes a task you delegated | Your Delegated tab updates at once. The checkbox changes to its half-filled (awaiting verification) state. |
| You complete a task on one device | Your other devices update too |
| You verify a task | It leaves your Delegated tab at once. It disappears from the doer's Unplanned tab automatically. |
| You postpone a task | Its date changes on your card at once. The doer's date chip updates automatically on every device where they are signed in. |
| You withdraw a task | It disappears from your list at once, and from the doer's list automatically |
| You request a revision | The task goes back to awaiting completion in your Delegated tab. It becomes an open task again in the doer's Unplanned tab at once. |
| A repeating task is discontinued | All its occurrences are removed from the Repeating tab on every device you are signed in on. Its rule is removed from the Repeating blueprint. |
| A new repeating task is created | Its rule is added to the Repeating blueprint. The dialog shows the latest rules the next time you open it. |
| The nightly job creates new occurrences | They appear in your Repeating tab as soon as they are created |
| Your connection drops and comes back | The lists refresh themselves |
