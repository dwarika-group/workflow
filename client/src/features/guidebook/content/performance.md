This guide explains how the Performance section works. It covers how scores are worked out, what each figure means, which tasks are still outstanding, and how discredits change an employee's result.

---

# Chapter 1 — Overview

The Performance section has three tabs. The app remembers the tab you used last and opens it next time.

| Tab | What it does |
| --- | --- |
| **Analyze** | Creates a performance report for an employee over a chosen period. The report breaks their work into assignments, deadlines and attendance. It combines all three into one score and one grade. |
| **Details** | Lists the tasks from the same period that the report counts as **Incomplete**. Tasks not done yet are marked **Pending**. Tasks done after their deadline are marked **Delayed**. See Chapter 5. |
| **Discredits** | A log of penalty entries raised against an employee. Each entry takes points off their score. See Chapter 6. |

Assignments and deadlines are counted for two kinds of work:

- **Checklists** tasks;
- **Chainlists** chaintask steps that the employee is a doer on.

The **Details** and **Discredits** tabs always show the employee whose report is currently loaded.

Which report is loaded:

- When you open Performance, your own report loads by itself.
- It covers the most recently completed period of the Range you last used.
- To look at someone else, do one of these:
  - Generate a report for them on the Analyze tab.
  - Open an employee's options menu on the Employees page and choose **Analyze**.

What you can see and do depends on your access level.

| With write access to Performance | Without write access |
| --- | --- |
| Open reports, pending tasks and discredits for any active employee | See only your own. The **Employee** field in the report dialog is fixed to you. |
| Add, modify and withdraw discredits | Cannot change discredits. The **+** button on the Discredits tab and the options menu on each entry are not available. |

---

# Chapter 2 — Generating a Report

1. Tap the **+** button on the Analyze tab. The **Create report** dialog opens.
2. Pick an **Employee**.
3. Pick a **Range**. This is the period type (Chapter 2.1).
4. Pick a **From** date.
5. Tap **Save**. The report loads below.

The dialog opens with the employee, range and date of the report you are viewing already filled in.

Without write access, the **Employee** field is filled with your own profile. You cannot change it.

## 2.1 Time Periods

A report can cover six types of period.

| Period | Covers | The **From** date can be |
| --- | --- | --- |
| Weekly | Monday to Sunday | A Monday |
| Fortnightly | The 1st to the 15th, or the 16th to the end of a calendar month | The 1st or the 16th |
| Monthly | The full calendar month | The 1st |
| Quarterly | January–March, April–June, July–September or October–December | 1 January, 1 April, 1 July or 1 October |
| Half-yearly | January–June or July–December | 1 January or 1 July |
| Annually | The full calendar year | 1 January |

The **From** calendar lets you pick only the first day of a period. So every report covers one whole period. Dates in the future are disabled.

The period decides what is counted:

- which tasks are included (checklist tasks and chainlist steps, by their planned date);
- which attendance records are included.

Defaults:

- The period type you last used is remembered on this device. It is pre-selected the next time you open Analyze. It is Weekly if you have never chosen one.
- The date defaults to the most recently completed period of that type. For example, last week for Weekly, or last month for Monthly.
- Changing the **Range** in the dialog resets the date to that default.

You can also pick the current period that is still running, or any earlier one. For a period that has not finished:

- tasks planned for the rest of the period still count as assigned;
- they count as incomplete until they are done.

## 2.2 Reading the Report

The report is a stack of cards.

| Card | What it shows |
| --- | --- |
| **Grade card** | The employee's name and designation. Their grade for the period (Chapter 4). The range, for example Monthly. The first and last date of the period as DD/MM/YYYY. |
| **Assignments** and **Deadlines** cards | The **Assigned**, **Complete** and **Incomplete** counts. Beside them, a circular gauge shows that card's own score as a percentage (Chapters 3.1 and 3.2). |
| **Attendance cards** | One card for each device that recorded attendance for the employee in the period. |

**The grade card**

- The grade already includes the attendance and discredit deductions.
- The final score itself is not shown.

**The gauge on the Assignments and Deadlines cards**

- The ring is full at 0%.
- It empties as the score drops toward −100%.
- A score of 0% (after rounding) shows a green ring with a green trophy icon instead of a number.
- Any other score shows its percentage in red, rounded to a whole number.

**The counts on the Deadlines card** mean something different:

| Label | Meaning on the Deadlines card |
| --- | --- |
| **Assigned** | The number of tasks that were completed |
| **Complete** | How many of those were on time |
| **Incomplete** | How many of those were late |

**The Attendance cards**

- Each card is headed by the device name.
- **System** is the entry for attendance captured automatically from in-app activity.
- If the employee has no attendance in the period, no attendance cards appear.

A *punch* is one attendance record, for example a fingerprint scan on a device. Each card shows four figures:

| Figure | Meaning |
| --- | --- |
| **Arrival Hours** | The typical first punch of the day. Shown as a 24-hour time. |
| **Checkout Hours** | The typical last punch of the day. Shown as a 24-hour time. |
| **Work Hours** | The typical time at work between the first and last punch, not counting breaks. Shown as hours and minutes, for example 8h 30m. |
| **Break Hours** | The typical total time out between the punches in between. Shown as hours and minutes. |

See Chapter 3.4 for how these figures are averaged and scored.

A report shows the data as it was at the moment you generated it. Generate it again to pick up newer task or attendance activity.

The discredit part of the grade is the exception. It updates immediately whenever discredits change (Chapter 6).

---

# Chapter 3 — How the Score Is Calculated

The final score is a number between **0** and **−100**. Three things contribute to it:

- assignments;
- deadlines;
- attendance.

Discredits are applied on top.

| Part | Effect on the score |
| --- | --- |
| Assignments score | 0 to −100 |
| Deadlines score | 0 to −100 |
| Attendance deduction | Up to 15 points off |
| Discredits | Each one takes off its own points, from −1 to −10 |

The total is then kept inside the range 0 to −100.

## 3.1 Assignments Score

This measures how many of the employee's checklist tasks and chainlist steps planned for the period were completed.

- A task belongs to the period its planned (due) date falls in.
- It counts as completed if it has been completed at any time. That includes after the period ended.
- A checklist task counts as completed as soon as the doer completes it. It does not matter whether the assigner has verified it yet.

The formula is:

```
score = ((completed − assigned) / assigned) × 100
```

How to read the score:

- A score of 0 means everything assigned was completed.
- A score of −100 means nothing was completed.
- The result is kept inside the range. It cannot go below −100 or above 0.
- If nothing was assigned in the period, the score is −100.

**A chainlist step counts for the employee if:**

- it is assigned to them; or
- no one has been assigned to it yet, and they are one of the step's doers.

**These steps are never counted:**

- Utility steps (steps with Utility Mode on).
- Link steps. The work happens in the blueprint they link to, not in the link step itself.
- Steps that have not been reached yet (no planned time).
- Steps in projects the employee is not allowed to work on. This is decided by the project's whitelist or blacklist.

A chainlist step resolved **No** is left out completely. It does not count toward `assigned` at all. So it can neither help nor hurt the score.

| Chainlist step | Counts as assigned? | Counts as completed? |
| --- | --- | --- |
| Still pending | Yes | No |
| Resolved **Yes** | Yes | Yes |
| Resolved **No** | No | No |

## 3.2 Deadlines Score

This measures how many completed checklists and chaintask steps were finished before their deadline.

| Task | Deadline | Counts as on time if |
| --- | --- | --- |
| Checklist | A due *date* only | It is completed any time on or before that date |
| Chaintask step | A due date **and** time (its planned time) | It is completed before that exact moment |

The same formula applies. Use the number of on-time completions in place of "completed". Use the total number of completions in place of "assigned".

How to read the score:

- A score of 0 means every completed task was finished on time.
- A score of −100 means none of them were, or that nothing was completed in the period.
- Tasks that were never completed are not counted here. They already lower the Assignments score.

## 3.3 Base Score

The assignments score and the deadlines score are added together. This is the base score. It can range from −200 to 0.

- Attendance and discredit deductions are then added on top of it as they are. Nothing is scaled down first.
- Only the final result is kept inside the −100 to 0 range (Chapter 3.6).

## 3.4 Attendance Deduction

Up to **15 additional points** can be deducted for attendance.

- If the employee has attendance records in the period, three checks are made.
- With no records, no attendance deduction applies.

Each check either passes or fails.

- The averages are the figures on the Attendance cards (Chapter 2.2).
- The limits come from the employee's **Office Timings**: **Start Time**, **Working Hours** and **Break Duration**.

| Check | Passes if |
| --- | --- |
| Check-in time | Average check-in (**Arrival Hours**) is at or before the employee's **Start Time** |
| Office hours | Average time in office (**Work Hours**) meets or exceeds the employee's **Working Hours** |
| Out-of-office time | Average out-of-office duration (**Break Hours**) is within the employee's **Break Duration** |

Each failed check deducts **5 points** from the score. **Checkout Hours** is shown for information only. It is not scored.

If the employee is tracked on more than one attendance device:

- The **System** entry counts as a device.
- Each device is scored separately against the same three checks.
- The final attendance deduction is the average of all the devices' penalties. It is not one combined check.

How each average is worked out:

- Each average is a *typical* value, not a plain mean.
- The employee's days are split into two groups of similar times. The centre of the larger group is used.
- So a few unusual days barely move the result. One very late arrival is an example.
- On each day, the first punch is the check-in and the last punch is the check-out.
- The punches in between are taken in pairs. Each pair is time out of the office.
- A day with only one punch is left out of Work Hours and Break Hours.

## 3.5 Discredit Deduction

Every discredit on the employee's list is added up and deducted from the score.

- Discredits are not tied to the report's period.
- One raised at any time counts in every report until it is withdrawn.
- Each entry has its own point value, from **−1 to −10**.
- The value is chosen when the entry is created. The default is **−5**.
- You can change it later by modifying the entry.

## 3.6 Final Score

The final adjusted score is:

```
final = base score + attendance deduction + discredit deduction
```

The result is kept inside the range −100 to 0.

The final score itself is not displayed anywhere:

- The grade card shows the grade it maps to (Chapter 4).
- The Assignments and Deadlines cards show their own scores.

---

# Chapter 4 — Grades

The final score maps to a letter grade as follows.

| Score | Grade |
| ---: | :---: |
| 0 | A+ |
| Below 0, down to −10 | A− |
| Below −10, down to −20 | B+ |
| Below −20, down to −30 | B− |
| Below −30, down to −40 | C+ |
| Below −40, down to −50 | C− |
| Below −50, down to −60 | D+ |
| Below −60, down to −70 | D− |
| Below −70, down to −80 | E+ |
| Below −80, down to −100 | E− |

Scores are not rounded before the grade is chosen. So the bands run without gaps. A score of −0.5 is an A−. A score of −10.5 is a B+.

| Grade | What it means |
| --- | --- |
| **A+** | A perfect score of **0**. This needs at least one task planned for the period, all of them completed on time, and no attendance or discredit deductions. |
| **E−** | Near-zero completion, or heavy penalty deductions. |

---

# Chapter 5 — Details

The **Details** tab lists every task the current report counts as **Incomplete**:

- tasks not done yet, marked **Pending**. These are the **Incomplete** count on the Assignments card;
- tasks done after their deadline, marked **Delayed**. These are the **Incomplete** count on the Deadlines card.

So the number of Pending entries matches the Assignments card, and the number of Delayed entries matches the Deadlines card.

- It always follows the report. Generate a new report and the list changes with it.
- The tab is read-only.
- Without write access, you see only your own tasks.

## 5.1 Reading an Entry

Each task is a card showing:

- the **source**, on the first line. It tells you where the task comes from;
- the **task name**, on the second line. For a chainlist step, this is the step's name;
- a chip with the date it is planned for;
- a status chip, **Pending** or **Delayed**.

| Source | Meaning |
| --- | --- |
| `Checklists/Unplanned` | A checklist task the employee assigned to themselves |
| `Checklists/Delegated` | A checklist task someone else assigned to the employee |
| `Checklists/Repeating` | A checklist task generated by a repeating rule |
| `Chainlists/…` | A chainlist step. After `Chainlists/` come the blueprint name and the project name. |

For example, a chainlist step in the Onboarding blueprint, for the project Acme Ltd, shows as:

`Chainlists/Onboarding/Acme Ltd`

| Status | Meaning |
| --- | --- |
| Pending | Not done yet. This includes tasks that are already overdue. |
| Delayed | Done, but after its deadline. A checklist task completed after its date, or a chainlist step completed after its planned time. |

The list:

- Entries are ordered by planned date, earliest first.
- More entries load as you scroll.
- A badge on the tab counts the entries loaded so far.
- When there is nothing pending or delayed, the tab shows **No pending tasks**.

---

# Chapter 6 — Discredits

A discredit is a formal penalty entry raised against an employee. It records what happened. It also deducts a set number of points from their performance score.

The Discredits tab lists the discredits of the employee whose report is currently loaded.

- A badge on the tab shows how many there are.
- When there are none, the tab shows **No discredits**.
- Each card shows the note, the date the discredit was created, and the points taken off. For example, **Deducted 5 points**.

Who can change discredits:

- Only employees with write access can add, modify or withdraw discredits.
- Any of them can change any discredit, not only the ones they raised.
- Without write access, you can see your own discredits. The **+** button and the options menu on each entry are not available.

## 6.1 Creating a Discredit

1. Load the employee's report (Chapter 1).
2. Open the Discredits tab.
3. Tap the **+** button. The **Create discredit** dialog opens with one entry.
4. Fill in the entry.
5. Tap **Save**.

Each entry has two fields:

| Field | Details |
| --- | --- |
| **Points** | A dropdown from **−1 to −10**. The default is **−5**. |
| **Note** | Describes what happened. It must be **10 to 100 characters**. |

**Save** stays disabled until every note has at least 10 characters.

Adding several entries at once:

- You can add many entries in one submission, up to 100.
- Press **Enter** in the last note to add another entry.
- Pressing **Enter** on a note that is empty or too short shows an error instead: **Please enter a note.** or **Must be at least 10 characters.**
- The trash icon at the end of a note removes that entry, unless it is the only one left.
- Each entry has its own note and point value. So you can record several incidents at once.

After you tap **Save**:

- The new discredits appear in the list straight away.
- A **30-second undo window** opens.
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
- The date on the card stays the date the discredit was originally created.

After saving, the change shows straight away and a **30-second undo window** opens. If you tap **Undo**, the discredit goes back to its previous note and points. The form reopens with your edits.

## 6.3 Withdrawing a Discredit

Use this when a discredit was raised in error, or the matter has been resolved.

1. Tap the options menu on a discredit entry.
2. Select **Withdraw**.
3. Tap **Yes** when asked *Do you really want to withdraw this discredit?*

Then:

- The entry leaves the list immediately.
- The grade is recalculated without it.
- A **30-second undo window** opens. If you tap **Undo**, the discredit comes back.
- When the window closes, the discredit is permanently removed. Its points are no longer counted in the employee's score.

## 6.4 How Discredits Affect the Score

Discredit points add up.

- Example: an employee has three active discredits worth −5, −10 and −5 points.
- A total of **20 points** is deducted from their final score.

More facts:

- There is no cap on how many discredits can be active at one time. The final score still never goes below −100 (Chapter 3.6).
- Discredits count in every report, whenever they were raised (Chapter 3.5).
- Discredits that other people add, modify or withdraw appear on your screen immediately. The grade updates with them.

## 6.5 Searching and Filtering

With the Discredits tab open, the search bar at the top searches that employee's discredits (**Search discredits…**).

- Type up to 50 characters and press **Enter**.
- The search runs on the server.
- It matches the note text.
- It also matches the day name, month name or day number of the date the discredit was created. Examples: *Monday*, *September* or *29*.
- Clear the search to return to the full list.
- More results load as you scroll.
- Search is available to everyone. Without write access, it covers your own discredits.

Tap the search bar to reveal the filter button. It opens **Filter results**.

| Filter | What it does |
| --- | --- |
| **Order** | Sorts the results by **Newest** or **Oldest** |
| **Year** | Limits the results to discredits created in that year. It starts as the current year. So a search covers only this year until you change it. |
