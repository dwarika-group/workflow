## 1.2 Report access

The **Disputes** and **Discredits** tabs always show the employee whose report is currently loaded.

Which report is loaded:

- Analyze loads the saved employee, range and From date on this device. On a first visit, it uses your profile and the most recently completed week.
- To look at someone else, do one of these:
  - Generate a report for them on the Analyze tab.
  - Open an employee's options menu on the Employees page and choose **Analyze**.

What you can see and do depends on your access level.

| With write access to Performance | Without write access |
| --- | --- |
| Open reports, pending tasks and discredits for any active employee | See only your own. The **Employee** field in the report dialog is fixed to you. |
| Add, modify and withdraw discredits | Cannot change discredits. The **+** button on the Discredits tab and the options menu on each entry are not available. |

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

- Saving the report remembers **Employee**, **Range** and **From** on this device.
- **Weekly** is the first-visit range. Changing **Range** proposes the start of the most recently completed period of that type. You can choose another start date before saving.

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
- An exact score of 0% shows a green ring with a green trophy icon instead of a number.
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

The report grade refreshes after discredit changes are saved (the **Discredits** guide).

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
score = (((completed + delayed) / total + completed / (completed + delayed)) / 2) × 100 − 100
```

The two rates count equally. With two tasks completed on time, two completed late and one pending, the completion rate is 80% and the on-time rate among finished tasks is 50%. Averaging them gives 65%, so the score is **−35%**. A card with no tasks or no finished tasks shows **−100%**.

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
