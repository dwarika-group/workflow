## 1.2 Report access

The **Disputes** and **Discredits** tabs always show the employee whose report is currently loaded.

Which report is loaded:

- Analyze loads the saved employee, range and From date on this device. On a first visit, it uses your profile and the most recently completed week.
- To look at someone else, do one of these:
    - Generate a report for them on the Analyze tab.
    - Open an employee's options menu on the Employees page and choose **Analyze**. Without write access, this option appears only on your own card.

What you can see and do depends on your access level.

| With write access to Performance                                   | Without write access                                                                                                   |
| ------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| Open reports, pending tasks and discredits for any active employee | See only your own. The **Employee** field in the report dialog is fixed to you.                                        |
| Add, modify and withdraw discredits                                | Cannot change discredits. The **+** button on the Discredits tab and the options menu on each entry are not available. |

# Chapter 2 — Generating a Report

1. Tap the **+** button on the Analyze tab. Its tooltip reads **Create report**. The **Create report** dialog opens.
2. Pick an **Employee**.
3. Pick a **Range**. This is the period type (Chapter 2.1).
4. Pick a **From** date.
5. Tap **Save**. The report loads below.

**Save** stays disabled until an employee is picked. Tap **Cancel** to close the dialog without changes.

The dialog opens with the employee, range and date of the report you are viewing already filled in.

Without write access, the **Employee** field is filled with your own profile. You cannot change it.

## 2.1 Time Periods

A report can cover six types of period.

| Period       | Covers                                                          | The **From** date can be     |
| ------------ | --------------------------------------------------------------- | ---------------------------- |
| Weekly       | Monday to Sunday                                                | A Monday                     |
| Fortnightly  | The 1st to the 15th, or the 16th to the end of a calendar month | The 1st or the 16th          |
| Monthly      | The full calendar month                                         | The 1st                      |
| Quarterly    | Each three-month quarter of the calendar year                   | The first day of a quarter   |
| Semiannually | The first or second half of the calendar year                   | The first day of either half |
| Annually     | The full calendar year                                          | The first day of the year    |

The **From** calendar lets you pick only the first day of a period. So every report covers one whole period. Dates in the future are disabled.

The period decides what is counted:

- which tasks are included (checklist tasks and chainlist steps, by their planned date);
- which attendance records are included.

Defaults:

- Saving the report remembers **Employee**, **Range** and **From** on this device.
- **Weekly** is the first-visit range. Changing **Range** proposes the start of the most recently completed period of that type. You can choose another start date before saving.

You can also pick the current period that is still running, or any earlier one. For a period that has not finished:

- Tasks due later in the period still count toward their card’s total.
- They count as Pending until they are done.

## 2.2 Reading the Report

The report is a stack of cards.

- Before any report is loaded, the tab shows **Nothing here yet** with the hint "Tap + to create a report".
- If the report cannot be loaded, the message **Failed to load performance data** appears.

| Card                                 | What it shows                                                                                                                                                     |
| ------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Grade card**                       | The employee's name and designation. Their grade for the period (Chapter 4). The range, for example Monthly. The first and last date of the period as DD/MM/YYYY. |
| **Received** and **Delegated** cards | Each card shows its total and its **Completed**, **Delayed** and **Pending** counts. The gauge shows that card’s score (Chapter 3).                               |
| **Attendance cards**                 | One card for each device that recorded attendance for the employee in the period.                                                                                 |

**The grade card**

- The grade combines Received, Delegated and attendance scores.
- The final score itself is not shown.

**The gauge on the Received and Delegated cards**

- The ring is full at 0%.
- It empties as the score drops toward −100%.
- An exact score of 0% shows a green ring with a green trophy icon instead of a number.
- Any other score shows its percentage in red, rounded to a whole number.

Each card has four checkpoints.

| Checkpoint                    | Meaning                                          |
| ----------------------------- | ------------------------------------------------ |
| **Received** or **Delegated** | Total tasks on that card                         |
| **Completed**                 | Tasks finished on time, marked with a green tick |
| **Delayed**                   | Tasks finished late, marked with an amber tick   |
| **Pending**                   | Tasks still unfinished, marked with a red cross  |

**The Attendance cards**

- Each card is headed by the device name.
- **System** is the entry for attendance captured automatically from in-app activity.
- If the employee has no attendance in the period, no attendance cards appear.

A _punch_ is one attendance record, for example a fingerprint scan on a device. Each card shows four figures:

| Figure             | Meaning                                                                                                                         |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| **Arrival Hours**  | The typical first punch of the day. Shown as a 24-hour time.                                                                    |
| **Checkout Hours** | The typical last punch of the day. Shown as a 24-hour time.                                                                     |
| **Work Hours**     | The typical time at work between the first and last punch, not counting breaks. Shown as hours and minutes, for example 8h 30m. |
| **Break Hours**    | The typical total time out between the punches in between. Shown as hours and minutes.                                          |

See Chapter 3.4 for how these figures are averaged and scored.

The report refreshes when relevant task or attendance records change, including when an attendance device is renamed or removed. Saving your private note keeps the report open.

# Chapter 3 — How the Score Is Calculated

The final score runs from **−100** to **0**. It averages the two task scores and the attendance scores.

## 3.1 Received Tasks

This card counts checklist tasks the employee is responsible for, including self-assigned and repeating tasks, as well as chainlist steps that count as their work. A task belongs to the period containing its due date. Finishing it later still counts.

A chainlist step counts if the employee is assigned to it, or if it has no chosen doer and the employee is on the step’s doer list. The report skips utility steps, Link steps, steps that have not been reached, steps in projects the employee cannot work on, and steps resolved **No**.

## 3.2 Delegated Tasks

This card counts checklist tasks the employee assigned to other people. It uses the task’s due date to place it in the report period. Checklist tasks count as completed as soon as the doer finishes them, even while they are awaiting verification.

On both cards, a checklist task is on time if it is completed by the end of its due date. A chainlist step is on time if it is completed by its planned time.

## 3.3 Task Scores

Both cards use the same calculation.

```
score = (((completed + delayed) / total + completed / (completed + delayed)) / 2) × 100 − 100
```

The two rates count equally. With two tasks completed on time, two completed late and one pending, the completion rate is 80% and the on-time rate among finished tasks is 50%. Averaging them gives 65%, so the score is **−35%**. A card with no tasks or no finished tasks shows **−100%**.

Task counts are added up across the whole report period, then each card is scored once.

## 3.4 Attendance Scores

Every device with a record in the period gets its own score. For each calendar day in the report, the app checks the employee's actual punches against their **Office Timings**.

| Check         | Passes if                                                                                       |
| ------------- | ----------------------------------------------------------------------------------------------- |
| Check-in time | The first punch is at or before **Start Time**. Arriving even one second late fails this check. |
| Working hours | Time at work, excluding breaks, meets or exceeds **Working Hours**.                             |
| Break hours   | Total break time is within **Break Duration**.                                                  |

Each check counts equally. Passing all three gives **0** and passing none gives **−100**. The device score is the average of its daily scores, including **−100** for a day without punches on that device. With only one punch, the app can check arrival. Work and break hours need a check-out.

If there are no attendance cards in the report, attendance contributes one score of **−100**. The four typical values shown on the Attendance cards are for reference. The app scores each day using its actual times.

## 3.5 Final Score

The app adds the Received score, the Delegated score and each device score, then divides by the number of scores. Both task cards count, including empty cards. Analyze and the nightly Leaderboard job use this same calculation. Read about recorded penalties in the **Discredits** guide.

# Chapter 4 — Grades

The app chooses a grade before rounding the final score.

|            Score | Grade |
| ---------------: | :---: |
|   0 to above −10 |  A+   |
| −10 to above −20 |  A−   |
| −20 to above −30 |  B+   |
| −30 to above −40 |  B−   |
| −40 to above −50 |  C+   |
| −50 to above −60 |  C−   |
| −60 to above −70 |  D+   |
| −70 to above −80 |  D−   |
| −80 to above −90 |  E+   |
| −90 through −100 |  E−   |
