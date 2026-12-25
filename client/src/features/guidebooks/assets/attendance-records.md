# Chapter 1 — Overview

Attendance has three tabs.

| Tab                                                          | What it does                                                                                                                                             |
| ------------------------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Records** (everyone)                                       | Shows the daily check-in and check-out history of an employee for one month. It also shows how each date is classed: worked, on leave, closed or absent. |
| **Leaves** (everyone)                                        | Shows your own leave entries. The data is shared with Timetables, so leaves created here also appear there.                                              |
| **Devices** (only employees with write access to Attendance) | Manage the devices employees check in on. See the **Devices** guide.                                                                                     |

The app remembers the tab you used last and opens it next time.

What you can do depends on your access:

| With write access            | Without write access       |
| ---------------------------- | -------------------------- |
| View records of any employee | View only your own records |
| Manage your own leaves       | Manage your own leaves     |
| Manage devices               | Cannot see the Devices tab |

Both access levels can add their own leaves and change or withdraw their own entries dated today or later. See the **Leaves** guide.

# Chapter 2 — Records

## 2.1 Loading a Report

1. Tap the **+** button to open the **Create report** dialog.
2. Select a **Device**, an **Employee**, a **Month** and a **Year**.
3. Tap **Save**.

Deactivated employees are not listed. With Read access, you can select a device for your own report. Managing those devices requires Write access to Attendance.

Each device in the list is an Android phone running the **Device** app, set up in the **Devices** tab.

The device list also has a **System** entry.

- It covers attendance that the app creates by itself from in-app activity. No physical device is involved.
- Pick it to see those records.
- System records are created after the workday ends. Your work schedule helps the app identify breaks and overnight shifts. Early starts and overtime can count, and a day without a clear break has only a check-in and checkout.
- They are created only for employees who have the **Generate Attendance** setting turned on and enough in-app activity that day.

The report remembers the device, employee, month and year on this device. A first visit starts with **System**, your own profile and the current month and year. Saving a report uses the selections shown in the dialog. With Read access, the employee stays set to you.

Shortcut: in the Employees section, choose **Records** in an employee's options menu. This opens the tab on that employee for the current month.

The Records tab displays dates in calendar order. Its search and sort controls are disabled.

## 2.2 Reading the Records

At the top, a card shows the employee (avatar, name, designation and department) and the month you are viewing.

Below it you see:

- the **Overview** and **Activity** cards (2.5 and 2.6), side by side when there is room and stacked on narrow screens;
- one card for every date of the month, in order.

About the daily cards:

- A date with nothing recorded shows a blank card. The list never has gaps, even for a month with no punches.
- The date is on the left: short day name, day number and month.
- Next to it is a punch timeline. Days with up to two punches have two slots. Days with three or more punches have four slots. They alternate **IN** and **OUT**.
- Each slot shows an arrow icon and the time below it, on a 24-hour clock.
- An empty slot shows a dash.
- If a day has more than four punches, only the first four are shown.

A report covers one device at a time. You see only the punches made on the device you selected. Every date is judged by that device alone.

## 2.3 Date Status Badges

When a date has a status, an **i** badge appears at its top right. Hover over the date or badge to see the status and reason. On a touch screen, press and hold the date.

| Color | Meaning                                                               | Hover text                                       |
| ----- | --------------------------------------------------------------------- | ------------------------------------------------ |
| Red   | Full closure — a closure, holiday or weekly day off set to **Closed** | _Closed: Diwali_ or _Closed: Sunday_             |
| Blue  | Half closure — a closure, holiday or weekly day set to **Half Day**   | _Half Day: Office party_ or _Half Day: Saturday_ |
| Amber | The employee's full-day leave, or an unexplained absence (2.4)        | _Leave: Family emergency_, or _Leave: Absent_    |
| Green | The employee's half-day leave                                         | _Half Day: Dentist appointment_                  |
| Grey  | The employee is on duty                                               | _On Duty: Client visit_                          |

About the reason:

- It is the note written on the leave or closure, or the name of the holiday.
- A weekly closure or half-day uses the weekday name as its reason.
- The badge appears on dates with a status.

One status per date:

- A date shows only one status.
- If more than one applies, the most specific wins, in this order: the employee's own leave, a closure, a holiday, a weekly day off.
- Punches do not change this. A date can show punches and a status together, for example when someone worked on a day the office was closed. The badge shows either way.

## 2.4 Unexplained Absences

A past date is marked absent when all of these are true:

- It is any date up to yesterday.
- It has no punches.
- It has no leave, closure, holiday or weekly day off.

The date shows an amber badge with **Leave: Absent** on hover.

Good to know:

- This is only a marker on screen. No leave is created. Nothing appears in the Leaves tab or in Timetables.
- Today and later dates are never marked absent, because the day is not over.
- For a report from an earlier year, the app loads that year's leaves, closures and holidays when you open it. Absences appear a moment after the report, once they have arrived.
- Absence is judged only from the selected device's punches. If the employee punched on another device that day, the date still shows as absent in this report.

## 2.5 The Overview Card

The **Overview** card summarizes the whole month.

The ring reads **attended / office days**:

- _attended_ is the number of dates with at least one punch.
- _office days_ is every date of the month except full closures.
- The ring is green only at 100%, when every office day was attended. Otherwise it is red.
- Dates that have not happened yet still count as office days. So a month in progress stays red until its last office day is attended.

Beside the ring, a list counts the dates of each kind in the month:

- **Full Closures** (red)
- **Full Leaves** (amber)
- **Half Closures** (blue)
- **Half Leaves** (green)
- **On Duty**, shown only when the month has at least one

Each count matches the dates with that status in the list below. Unexplained absences count as Full Leaves.

## 2.6 The Activity Card

The **Activity** card shows the selected device's averages for the month.

| Figure         | What it shows                                                                                |
| -------------- | -------------------------------------------------------------------------------------------- |
| Arrival Hours  | The average time of the day's first punch, on a 24-hour clock                                |
| Checkout Hours | The average time of the day's last punch                                                     |
| Work Hours     | The average time between the first and last punch, minus breaks — for example _7h 30m_       |
| Break Hours    | The average time spent away between the punches in the middle of the day — for example _45m_ |

How the averages work:

- They are calculated on the server. They use the same method as the attendance checks in the Performance section.
- They follow the employee's typical days, so a few unusual days do not skew them.
- A day with only one punch counts towards Arrival and Checkout, but not towards Work or Break.
- When there is no data, the card shows 00:00 and 0m.

## 2.7 Live Updates

The report updates itself. You do not need to reload.

- A new punch appears on its date as soon as the device records it. The Activity averages update with it.
- **System** records (2.1) appear the same way when they are created after the day ends.
- Changes to leaves, closures, holidays and the weekly schedule recolor the affected dates straight away. This happens whether you made the change or someone else did.
- If your connection drops and comes back, the report reloads itself.

## 2.8 Downloading

To export the current report:

1. Open the options menu on the employee card.
2. Select **Download**.

You get a CSV file with a timestamp in its name. The options menu is disabled when the report has no punch records.

What is in the file:

- The first row lists **Date**, **Remark**, **Check IN 1**, **Check OUT 1**, **Check IN 2** and **Check OUT 2**, in that order.
- After that, there is one row for every date of the month.

How each day is written:

| The day has                                         | What the row shows                                                                                                                                                                       |
| --------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Punches only                                        | The times appear in the check-in and check-out columns. **Remark** is blank.                                                                                                             |
| Leave, closure, holiday or week-off with no punches | The status appears in **Remark** and the time columns are blank. Examples include _Leave: Absent_ (an unexplained absence), _Closed: Diwali_, _Closed: Sunday_ and _Half Day: Saturday_. |
| Punches and a status                                | The row shows both the times and the **Remark**.                                                                                                                                         |
