Use Performance to see how an employee is doing. This guide explains the score, the work behind it and how discredits affect it.

---

# Chapter 1 — Overview

The Performance section has four tabs. The app remembers the tab you used last and opens it next time.

| Tab | What it does |
| --- | --- |
| **Leaderboard** | See the top employees ranked by their combined daily points for the selected year. |
| **Analyze** | Build a report for an employee and a date range. Received tasks, delegated tasks and attendance all contribute to the grade. |
| **Disputes** | Lists received and delegated tasks that are **Pending** or **Delayed** in the same period. See Chapter 5. |
| **Discredits** | See discredits recorded for an employee. Each discredit takes points off their score. See Chapter 6. |

The report counts the employee’s own work under **Received** and the checklist tasks they give to other people under **Delegated**.

The **Leaderboard** starts with the current year. Use **Filter results** to view another year. Each night the app converts the previous day’s grades to points, from **A+ = 10** to **E− = 1**. Each active employee earns one score per day. Ranks use the total for the selected year, and first place gets a gold medal beside their points. Deactivated employees are hidden and earn no points while deactivated. Their previous points count again when they are reactivated.

The **Disputes** and **Discredits** tabs always show the employee whose report is currently loaded.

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
| Quarterly | Each three-month quarter of the calendar year | The first day of a quarter |
| Semiannually | The first or second half of the calendar year | The first day of either half |
| Annually | The full calendar year | The first day of the year |

The **From** calendar lets you pick only the first day of a period. So every report covers one whole period. Dates in the future are disabled.

The period decides what is counted:

- which tasks are included (checklist tasks and chainlist steps, by their planned date);
- which attendance records are included.

Defaults:

- The period type you last used is remembered on this device. It is pre-selected the next time you open Analyze. It is Weekly if you have never chosen one.
- The date defaults to the most recently completed period of that type. For example, last week for Weekly, or last month for Monthly.
- Changing the **Range** in the dialog resets the date to that default.

You can also pick the current period that is still running, or any earlier one. For a period that has not finished:

- Tasks due later in the period still count toward their card’s total.
- They count as Pending until they are done.

## 2.2 Reading the Report

The report is a stack of cards.

| Card | What it shows |
| --- | --- |
| **Grade card** | The employee's name and designation. Their grade for the period (Chapter 4). The range, for example Monthly. The first and last date of the period as DD/MM/YYYY. |
| **Received** and **Delegated** cards | Each card shows its total and its **Completed**, **Delayed** and **Pending** counts. The gauge shows that card’s score (Chapter 3). |
| **Attendance cards** | One card for each device that recorded attendance for the employee in the period. |

**The grade card**

- The grade already includes the attendance and discredit deductions.
- The final score itself is not shown.

**The gauge on the Received and Delegated cards**

- The ring is full at 0%.
- It empties as the score drops toward −100%.
- A score of 0% (after rounding) shows a green ring with a green trophy icon instead of a number.
- Any other score shows its percentage in red, rounded to a whole number.

Each card has four checkpoints.

| Checkpoint | Meaning |
| --- | --- |
| **Received** or **Delegated** | Total tasks on that card |
| **Completed** | Tasks finished on time, marked with a green tick |
| **Delayed** | Tasks finished late, marked with an amber tick |
| **Pending** | Tasks still unfinished |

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

A report shows the data as it was at the moment you generated it. Saving your private note keeps the report open. Generate the report again to pick up newer task or attendance activity.

The report grade refreshes after discredit changes are saved (Chapter 6).

---

# Chapter 3 — How the Score Is Calculated

The final score runs from **−100** to **0**. It combines the task scores with attendance and discredit deductions.

## 3.1 Received Tasks

This card counts checklist tasks the employee is responsible for, including self-assigned and repeating tasks, as well as chainlist steps that count as their work. A task belongs to the period containing its due date. Finishing it later still counts.

A chainlist step counts if the employee is assigned to it, or if it has no chosen doer and the employee is on the step’s doer list. The report skips utility steps, Link steps, steps that have not been reached, steps in projects the employee cannot work on, and steps resolved **No**.

## 3.2 Delegated Tasks

This card counts checklist tasks the employee assigned to other people. It uses the task’s due date to place it in the report period. Checklist tasks count as completed as soon as the doer finishes them, even while they are awaiting verification.

On both cards, a checklist task is on time if it is completed by the end of its due date. A chainlist step is on time if it is completed by its planned time.

## 3.3 Task Scores

Both cards use the same calculation.

```
score = ((completed + delayed − total) / total) × 100
```

The score stays between **−100** and **0**. For example, two tasks completed on time, two delayed and one pending give a score of **−20%**. An empty card shows **−100%**.

For the grade, the app adds the scores for the cards that contain tasks. A period with no tasks in either card starts at **−100**. Attendance and discredit deductions are then applied.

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
- The Received and Delegated cards show their own scores.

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
| **A+** | A perfect score of **0**. This needs at least one task planned for the period, all of them completed, and no attendance or discredit deductions. |
| **E−** | Near-zero completion, or heavy penalty deductions. |

---

# Chapter 5 — Disputes

The **Disputes** tab lists the tasks behind the **Pending** and **Delayed** counts on both the Received and Delegated cards.

- It always follows the report. Generate a new report and the list changes with it.
- The tab is read-only.
- Without write access, you see only your own tasks.

## 5.1 Reading an Entry

Each task is a card showing:

- the **source**, on the first line. It tells you where the task comes from;
- the **task name**, on the second line. A Chainlist entry shows the row number before the step name, such as **#31: Check receipt**;
- a chip with the date it is planned for;
- a status chip, **Pending** or **Delayed**.

| Source | Counted under | Meaning |
| --- | --- | --- |
| `Checklists/Unplanned` | Received | A one-time checklist task assigned to the employee, including tasks they assigned to themselves |
| `Checklists/Repeating` | Received | A checklist task generated by a repeating rule |
| `Checklists/Delegated` | Delegated | A checklist task the employee assigned to someone else |
| `Chainlists/…` | Received | A chainlist step. After `Chainlists/` come the blueprint name and the project name. |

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
- The grade updates after the withdrawal is saved.
- A **30-second undo window** opens. If you tap **Undo**, the discredit comes back.
- When the window closes, the discredit is permanently removed. Its points are no longer counted in the employee's score.

## 6.4 How Discredits Affect the Score

Discredit points add up.

- Example: an employee has three active discredits worth −5, −10 and −5 points.
- A total of **20 points** is deducted from their final score.

More facts:

- There is no cap on how many discredits can be active at one time. The final score still never goes below −100 (Chapter 3.6).
- Discredits count in every report, whenever they were raised (Chapter 3.5).
- Saved discredit changes refresh the grade for the open report. Daily leaderboard scores stay as recorded.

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
