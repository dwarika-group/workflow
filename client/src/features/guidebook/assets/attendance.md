See when employees checked in, manage time off and set up the devices that record attendance.

---

# Chapter 1 — Overview

Attendance has three tabs.

| Tab | What it does |
| --- | --- |
| **Records** (everyone) | Shows the daily check-in and check-out history of an employee for one month. It also shows how each date is classed: worked, on leave, closed or absent. |
| **Leaves** (everyone) | Shows the leave entries of the employee whose report is open in Records. The data is shared with Timetables, so leaves created here also appear there. |
| **Devices** (only employees with write access to Attendance) | Manage the Bluetooth fingerprint devices that record check-ins. See Chapter 4. |

The app remembers the tab you used last and opens it next time.

What you can do depends on your access:

| With write access | Without write access |
| --- | --- |
| View records of any employee | View only your own records |
| Manage leaves for any employee | View only your own leaves |
| Manage devices | Cannot see the Devices tab |
| | Can add leaves for yourself |
| | Cannot change or withdraw a leave afterwards (Chapter 3) |

---

# Chapter 2 — Records

## 2.1 Loading a Report

1. Tap the **+** button to open the **Create report** dialog.
2. Select a **Device**, an **Employee**, a **Month** and a **Year**.
3. Tap **Save**.

Deactivated employees are not listed.

The device list also has a **System** entry.

- It covers attendance that the app creates by itself from in-app activity. No physical device is involved.
- Pick it to see those records.
- System records are created after the workday ends. Your work schedule helps the app identify breaks and overnight shifts. Early starts and overtime can count, and a day without a clear break has only a check-in and checkout.
- They are created only for employees who have the **Generate Attendance** setting turned on and enough in-app activity that day.

What the dialog remembers:

- It opens pre-filled with the report you are viewing now.
- It remembers the last **device** you chose and selects it again on your next visit.
- It does **not** remember the employee, month or year. A new visit starts on your own profile and the current month.
- Without write access, the employee field shows your own profile and cannot be changed.

Shortcut: in the Employees section, choose **Records** in an employee's options menu. This opens the tab on that employee for the current month.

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

| Color | Meaning | Hover text |
| --- | --- | --- |
| Red | Full closure — a closure, holiday or weekly day off set to **Closed** | *Closed: Diwali* or *Closed: Sunday* |
| Blue | Half closure — a closure, holiday or weekly day set to **Half Day** | *Half Day: Office party* or *Half Day: Saturday* |
| Amber | The employee's full-day leave, or an unexplained absence (2.4) | *Leave: Family emergency*, or *Leave: Absent* |
| Green | The employee's half-day leave | *Half Day: Dentist appointment* |
| Teal | The employee is on duty | *On Duty: Client visit* |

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

- *attended* is the number of dates with at least one punch.
- *office days* is every date of the month except full closures.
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

| Figure | What it shows |
| --- | --- |
| Arrival Hours | The average time of the day's first punch, on a 24-hour clock |
| Checkout Hours | The average time of the day's last punch |
| Work Hours | The average time between the first and last punch, minus breaks — for example *7h 30m* |
| Break Hours | The average time spent away between the punches in the middle of the day — for example *45m* |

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

| The day has | What the row shows |
| --- | --- |
| Punches only | The times appear in the check-in and check-out columns. **Remark** is blank. |
| Leave, closure, holiday or week-off with no punches | The status appears in **Remark** and the time columns are blank. Examples include *Leave: Absent* (an unexplained absence), *Closed: Diwali*, *Closed: Sunday* and *Half Day: Saturday*. |
| Punches and a status | The row shows both the times and the **Remark**. |

---

# Chapter 3 — Leaves

The Leaves tab in Attendance uses the same leave entries and the same leave form as the Leaves tab in Timetables. A leave created, changed or withdrawn in one place shows up in both. New entries follow the same date range and duplicate checks as Timetables.

## 3.1 What You Can See

The tab lists the leaves of the employee whose report is open in the Records tab. The list shows recent leave records. Use **Filter results** to choose newest or oldest first.

| With write access | Without write access |
| --- | --- |
| Load another employee's report in Records to see their leaves | You see only your own leaves |
| Can modify or withdraw leaves | Can add leaves for yourself |
| | You can view leave details but cannot change or withdraw an existing leave |

The options menu is disabled for past leaves. With Write access, you can still change or withdraw today’s and future leaves.

Each card shows the employee, the note, the date and the status: **Leave**, **Half Day** or **On Duty**.

- Use the search bar to narrow the list by reason, or by month and year.
- When there is nothing to show, the tab reads *Nothing here yet*.

## 3.2 Creating a Leave

Tap the **+** button to open the **Create leave** form.

The form has:

- **Employee** — pre-filled with the person you are viewing in Records (yourself, if you do not have write access). You cannot change it here.
- **Note** — 10 to 100 characters.
- **Dates** — pick one or more dates. Each row has its own status.

How rows work:

- There is no add-row button.
- A new empty row appears each time you pick a date in the last row.
- You can have up to 100 rows.
- **Save** stays unavailable until the note is long enough and every row has a date.
- To delete an empty row you do not need, use its **Remove** button.

| Status | Meaning |
| --- | --- |
| Leave | The employee is fully absent |
| Half Day | The employee is present for part of the day only |
| On Duty | The employee is working on a day the office is closed. Unlike Leave and Half Day, it is not removed when that date is later marked as closed |

The date picker does not offer:

- past dates;
- dates after the end of this year;
- days the office is closed (weekly days off, closed holidays and closures);
- dates on which the employee already has a leave.

After you submit:

- The leave appears in the list at once. It also colors its date in Records.
- A **30-second undo window** opens. Tap **Undo** to take it back. The form reopens with what you entered.
- If saving fails, a message gives the reason, for example when the office is closed on the date you selected. The entries disappear from the list and the form reopens the same way.
- If you have moved to another module by then, the app brings you back to Attendance first.

## 3.3 Editing a Leave

1. Tap the options menu on a leave entry.
2. Select **Modify**.

The **Modify leave** form opens with a single row. You can change only that entry's date, status and note.

After you save:

- The change shows at once.
- A **30-second undo window** opens. Tap **Undo** to revert it. The form reopens with what you entered.
- If saving fails, a message gives the reason. The old values come back and the form reopens the same way.

## 3.4 Withdrawing a Leave

1. Tap the options menu.
2. Select **Withdraw**.
3. Confirm in the dialog that appears.

Then:

- The leave disappears from the list.
- A **30-second undo window** opens. Tap **Undo** to bring it back.
- When the window closes, the leave is removed permanently.
- If the removal fails, the leave returns to the list and an error message appears.

---

# Chapter 4 — Devices

The **Devices** tab manages the physical BLE fingerprint hardware that records check-ins and check-outs.

- It is visible only if you have write access to Attendance.
- You can register up to 100 devices. The **+** button disappears when you reach the limit.

Each device card shows:

- the device's name;
- its MAC address (hover to see the serial number);
- the date it was added;
- a chip with the name of its country. A name longer than 10 characters is shortened; hover over it to see the full name.

Other things to know:

- Use the search bar to find a device by name, MAC address, serial number, Wi-Fi network name or country.
- The options menu on each card lists **Employees**, **Preview**, **Modify**, **Restore**, **Repair**, **Debug** and **Remove**.
- The **System** entry from Chapter 2 is not listed here. It cannot be removed.
- When no device has been added yet, the tab reads *Nothing here yet*.

## 4.1 Pairing a New Device

Before you start:

- Use a browser that supports Web Bluetooth.
- Switch the device on and keep it in range.

Steps:

1. Tap the **+** button. Your browser opens its Bluetooth device picker. It lists the attendance devices it can see.
2. Select the device. The **Create device** form opens and the app connects to the device.
3. Wait while the app reads the **Serial Number** and **MAC Address** from the hardware. These fields are read-only. They show a spinner until the connection works. **Save** stays unavailable until then.
4. Fill in the form.
5. Tap **Save**.

| Field | Rules |
| --- | --- |
| **Name** | 1 to 100 characters |
| **Country** | The country where the device is. Its time zone sets the device's clock. Pre-selected to match the app's own time zone (India if there is no match). |
| **Wi-Fi SSID** | Up to 100 characters. Pre-filled with the strongest Wi-Fi network the device can see. |
| **Wi-Fi Password** | 5 to 300 characters. Has a show/hide toggle. |

After you tap **Save**:

- The form closes and a **30-second undo window** opens. Keep the device on and in range during this time.
- When the window ends, the app registers the device on the server.
- It sends the Wi-Fi details and connection details to the device over Bluetooth.
- The device restarts to apply them.
- Tap **Undo** to cancel. The form reopens with what you entered.

If anything fails, the registration is rolled back. You see *Failed to connect to device*. If the device is already registered, you see *Device already exists.*

## 4.2 Viewing and Modifying a Device

**Preview**

- Open the device's options menu and select **Preview**.
- The **Preview device** dialog opens, read-only.
- No Bluetooth connection is made.

**Modify**

1. Open the device's options menu and select **Modify**.
2. Choose the device in your browser's Bluetooth picker.
3. The app connects and checks the device's identity before it lets you edit. If it does not match, you see *Device ID did not match*. The device must be on and in range.
4. In the **Modify device** dialog, change the **Name**, **Country**, **Wi-Fi SSID** or **Wi-Fi Password**.
5. Save. A **30-second undo window** opens.
6. When the window ends, the new name and Wi-Fi details are sent to the device over Bluetooth. The record is updated on the server.

## 4.3 Managing Employees on a Device

1. Open the device's options menu and select **Employees**.
2. Complete the same Bluetooth connection and identity check.
3. An **Employees** dialog opens. It shows everyone currently enrolled on that device, live.

To enroll someone:

1. Pick them in the **Employee** picker. Employees who are already enrolled are not listed.
2. Tap the forward-arrow button.
3. Confirm.
4. Fingerprint enrollment starts on the physical device. The app waits up to a minute for it to finish.

To remove someone:

1. Tap the remove button on their row.
2. Confirm.
3. Their fingerprint record is deleted from the device over Bluetooth.

Rules:

- Enrollment is one employee at a time.
- You cannot close the dialog while an enrollment or removal is in progress.

## 4.4 Repair, Restore, and Remove

All three actions need your browser to connect to the physical device over Bluetooth. They do not run only on the server. So the device must be on and in range.

How they work:

1. You pick the device in the browser's Bluetooth picker.
2. The app checks that it is the right device.
3. Each action asks you to confirm first. None of them can be undone.
4. A live, terminal-style log of the Bluetooth exchange opens. You cannot close it until the action finishes.

| Action | What it does |
| --- | --- |
| Repair | Reformats the device's SD card, sends the device's on-screen images again, and tries to recover employee records from the device's own backup |
| Restore | Replaces the device's current employee list with data from the device's backup |
| Remove | Resets the device to factory settings, then removes it from the system. This clears its Wi-Fi settings, employee list, stored punch data and fingerprints. |

When an action finishes, the device restarts.

- A successful run ends with a line such as *$ repair complete ✓*.
- If something goes wrong, the log ends with *! error: …* instead. The device keeps its place in the list.

## 4.5 Debug

**Debug** shows the device's own log, live, in the same terminal-style view.

1. Open the device's options menu and select **Debug**.
2. Choose the device in your browser's Bluetooth picker.
3. The app connects and checks the device's identity before it opens the log. If it does not match, you see *Device ID did not match*. The device must be on and in range.
4. The **Debug device** dialog opens. It first shows the device's most recent log lines, then each new line as it happens. Long lines wrap to fit the dialog.
5. Close the dialog to stop. The app disconnects from the device.

- Nothing on the device changes. It keeps recording attendance as usual.
- The list shows the messages the device writes to its serial port, with a timestamp and log level.
- If the device's firmware is older than this feature, the log says *! device firmware has no live logs, update it first*.
- If the device switches off or goes out of range, the log ends with *! device disconnected*.
