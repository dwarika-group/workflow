# Chapter 1 — Overview

The Employees section has two tabs: **Active** and **Inactive**.

| Tab          | What it shows                       |
| ------------ | ----------------------------------- |
| **Active**   | All current employees               |
| **Inactive** | Employees who have been deactivated |

A deactivated employee:

- cannot sign in;
- is left out of task assignment;
- gets none of the app's notifications (birthday wishes, reminders, broadcasts and so on);
- keeps all their past data. Chapter 5 lists everything that changes.

Each employee appears as a card. It shows their photo, name, designation, department, and a chip such as **3 permissions**.

- Cards are ordered by department, then by employee name within each department. Use the sort arrow to switch between **Ascending** and **Descending**.
- Both tabs update live when anyone creates, edits, deactivates or reactivates an employee.
- The dot on an employee photo shows **Online**, **Idle** or **Offline**. Hover over the photo to see the status and, when available, how long the person has been offline.

**Search**

- Search both tabs by name, job details, contact information, or the fields in the **General** tab. You can also search by **Online**, **Idle**, or **Offline**, by enabled permission name, or by a phrase such as **3 permissions**. The search also matches the duration shown on the presence tooltip, such as **"5 days"**.
- Press **Enter** to search. An employee appears if any word or quoted phrase matches. Use double quotes for a phrase such as **"night shift"**. The sort arrow applies to both the list and search results. Employees stay grouped by department name.
- **online idle** finds employees with either status. Capital letters do not matter.
- You can also search by date of birth (for example the month name), start time, working hours, break duration, or the year the employee was added.
- Phone numbers match with or without the country code.
- If nothing matches, or a tab is empty, the page reads _Nothing here yet_.

**What you can do** depends on your Employees permission (3.10):

| Permission | What you can do                                                                                                                                               |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Read**   | Browse both tabs, search, and open **Preview** on any active employee. Preview shows the whole profile: records, bank accounts, family members and addresses. |
| **Write**  | Everything Read allows, plus the **+** button, **Modify**, **Deactivate** and **Reactivate**.                                                                 |
| None       | The section is not available to you.                                                                                                                          |

On the Inactive tab, the only action is **Reactivate** (needs Write access). Inactive profiles cannot be previewed or modified.

# Chapter 2 — Viewing a Profile

To see your own record, open your account menu at the bottom of the main menu and choose **Preview**. This works without access to Employees.

To open another employee’s full profile:

1. Tap the options menu on an **active** employee card.
2. Select **Preview**.

The window is called _Preview employee_. Choose **Close** when you finish viewing it.

- A small spinner shows on the menu option while the full profile loads.
- If the profile cannot be loaded, you see _Failed to load employee details_.
- Every field is read-only in Preview.

The profile uses the same tabs as the create form (Chapter 3):

- **General** always appears.
- **Settings** and **Permissions** are available when creating or modifying an employee.
- **Records**, **Account**, **Members** and **Address** each appear only if the employee has data in them.
- If someone else changes the profile while you have it open, it refreshes by itself.

**Photo and ID card**

- Any activity in the app shows the person as **Online** for five minutes. After that they show as **Idle** while the app is open on any of their devices. Once it is closed everywhere, they show as **Offline**. Hover over the photo for the status and, when available, how long since their last activity.
- **ID Card** appears after **General** in Preview once the employee has a photo, name, designation, phone number, email address and blood group. Select the tab to generate the card. It stays available until you close Preview. Scroll the tab to view the whole card.
- The card shows the photo, name, designation, phone number, email address and blood group. If it cannot be built, the tab reads _Could not load the ID card._
- If the employee has **Storage** switched on, a ring next to the profile photo in Preview and Modify shows the space used out of their size, such as _0.7/2 GB_. It turns red when no space is left.
- A new Storage size shows on the ring straight away, even while the change can still be undone.
- On the **Records** tab, the eye icon on a row opens that row's PDF in a preview window. Its **Options** button offers **Download**.

**Shortcuts**

The same options menu has two shortcuts:

| Shortcut    | What it does                                                                                                 |
| ----------- | ------------------------------------------------------------------------------------------------------------ |
| **Analyze** | Opens that employee's report on the Performance page                                                         |
| **Records** | Opens their attendance records on the Attendance page (not the same as the **Records** tab inside a profile) |

| Your access to Performance (or Attendance) | Where the shortcut appears |
| ------------------------------------------ | -------------------------- |
| Write                                      | On every card              |
| Read only                                  | Only on your own card      |
| None                                       | Hidden                     |

# Chapter 3 — Creating an Employee

Tap the **+** button to open the _Create employee_ form. It appears on the Active tab when you have Write access.

The form has five tabs. Use **General** for the employee’s details, office timing, settings and permissions. Use **Records**, **Account**, **Members** and **Address** for additional information.

- Required fields are marked with an asterisk.
- **Save** stays disabled until every required field on the General tab is valid.

On the Records, Account, Members and Address tabs:

- The first row appears as soon as you open the tab.
- Press **Enter** in the last row, once it is complete, to add another.
- Use the red **Remove** icon to delete a row.
- Removing the only row leaves a fresh blank row in its place.
- Rows you leave completely blank are dropped when you switch tabs or save.
- If a row is only partly filled when you tap **Save**, the form switches to that tab and shows a message such as _Record fields are incomplete_.

## 3.1 General — Profile Photo

Click the avatar to upload a photo. It is optional.

- Allowed types: JPEG or PNG, up to 10 MB. A larger photo is refused straight away with _Photo must be 10 MB or smaller_.
- A _Profile photo_ window opens. Drag the photo to position it, or use the arrow keys. Zoom with the mouse wheel or a two-finger pinch (up to four times). Use the circle and grid as guides, then select **Save** to return to the employee form. **Cancel** discards the photo.
- If the photo cannot be opened, the window reads _Could not open this photo._
- It is uploaded after the employee is saved, which is after the undo window described in 3.11.
- If the upload fails, you see an error. The employee is still saved. The form reopens with your photo still attached, so you can retry or choose another.

When you modify an employee who already has a photo, a red **Remove** button appears beside the avatar. It is hidden once you choose a new photo.

- Confirm with **Yes** (_Do you really want to remove this photo?_).
- After you confirm, a **Photo will be removed** notice appears. It has its own {{UNDO_SECONDS}}-second **Undo**.
- The removal is applied separately from **Save**.

## 3.2 General — Basic Information

| Field         | Notes                                                                                                                                                                       |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Full Name     | Required. 1 to 100 characters                                                                                                                                               |
| Designation   | Required. Job title, e.g. Software Engineer. 1 to 100 characters                                                                                                            |
| Gender        | Required. Male, Female, or Other                                                                                                                                            |
| Blood Group   | Required. A+, A-, B+, B-, AB+, AB-, O+, or O-                                                                                                                               |
| Qualification | Required. Highest level of education: Secondary, Intermediate, Diploma, Bachelors, Masters, or Doctorate                                                                    |
| Department    | Required. The team they work in, e.g. Engineering. 1 to 100 characters                                                                                                      |
| Phone Number  | Required. Pick a country code (one is pre-selected) and enter 4 to 15 digits. Only digits are accepted. It must be unique across all employees, including deactivated ones. |
| Email Address | Required. Must be a valid email address (up to 100 characters). It must be unique across all employees, including deactivated ones.                                         |

The phone number is also the number the employee signs in with. Their one-time code is sent to it by WhatsApp, and to their email address.

When you tap **Save**, the phone number and email address are checked against existing employees. If one is already taken, the form stays open. The field reads _This phone number cannot be used._ or _This email address cannot be used._

## 3.3 General — Office Timings

These values define the employee's working day.

- They are used to calculate performance scores. Each day’s check-in time, working hours and break time are compared with Start Time, Working Hours and Break Duration.
- They set the employee's **duty hours**: from Start Time, for the number of Working Hours.
- Task reminders and project-step reminders are sent only during duty hours.
- Delegating a task for today is restricted outside the doer’s duty hours. Employees can assign themselves tasks at any time.
- Working Hours and Break Duration also guide **Generate Attendance** (Chapter 7).
- New employees start with 10:00, 9 hours and a 60-minute break.

| Field          | Notes                                                                                                                                                                                                       |
| -------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Start Time     | Required. The time the employee is expected to arrive, in 24-hour format. The field shows the app's timezone beside the time as a reminder. This is a display hint only. It is not part of the saved value. |
| Working Hours  | Required. 1 to 24 hours                                                                                                                                                                                     |
| Break Duration | Required. In 15-minute steps from 15 minutes up to 3 hours. Or **None** for employees who do not get a scheduled break.                                                                                     |

## 3.4 General — Personal Information

| Field          | Notes                                                                                 |
| -------------- | ------------------------------------------------------------------------------------- |
| Date of Birth  | Optional. Cannot be in the future. Used for the birthday wish setting — see Chapter 6 |
| Marital Status | Optional. Single, Married, Divorced, or Widowed                                       |
| Nationality    | Optional. Choose from the list of nationalities                                       |
| Religion       | Optional. Choose from the list (the last entry is Other)                              |

Family details are not entered here. This covers a spouse, parents and children. Add each of them as their own row on the **Members** tab (3.6).

## 3.5 Records

A free-form list for anything that needs a name, a reference number, and optionally a scanned copy. Examples:

- educational certificates;
- ID documents (PAN, Aadhaar, passport and so on);
- social security numbers;
- anything else specific to your company.

Add up to **100** rows. Each row has:

| Field  | Notes                                                                                                                                                                              |
| ------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name   | Required, up to 50 characters, e.g. "PAN Card" or "B.Tech Certificate"                                                                                                             |
| Number | Required, up to 50 characters. No format is enforced. Enter it as it is written on the document                                                                                    |
| File   | Optional PDF (up to 100 MB) for a scanned copy. Tap the upload icon at the end of the Number field to attach it. Once a file is attached, the icon becomes an eye that previews it |

Blank and partly filled rows:

- A completely blank row is not saved.
- Once you start filling a row in, its Name and Number both become required. Attaching a PDF counts as starting.

Files:

- Only PDF files can be attached.
- A PDF you attach is uploaded after the employee is saved, which is after the undo window. This applies when creating and when modifying. The retry behaviour is the same as for the photo (3.1).
- Opening a file's preview offers **Download** and **Remove** in its **Options** button. For a saved file, after you confirm, a **Record will be removed** notice appears with a {{UNDO_SECONDS}}-second **Undo**. For a file you have not saved yet, **Remove** simply detaches it.
- The row's red **Remove** icon takes the whole row off the form. The row is deleted when you save. If the row was already saved, its attached file is removed straight away, with the same **Record will be removed** notice and **Undo**.

## 3.6 Members

A list of the employee's immediate family. Add up to **10** rows. Each row has:

| Field         | Notes                                                                                                                    |
| ------------- | ------------------------------------------------------------------------------------------------------------------------ |
| Relation      | Required. Father, Mother, Spouse, or Child                                                                               |
| Name          | Required. Up to 100 characters                                                                                           |
| Gender        | Required. Pre-selected as Male for a Father and Female for a Mother (if you have not chosen one yet). You can change it. |
| Blood Group   | Required                                                                                                                 |
| Qualification | Required                                                                                                                 |
| Nationality   | Required                                                                                                                 |
| Religion      | Required                                                                                                                 |
| Date of Birth | Required. Cannot be in the future                                                                                        |
| Anniversary   | Shown only for a Spouse, and required for one. Cannot be in the future                                                   |
| Phone Number  | Required. A country code (one is pre-selected) plus 4 to 15 digits                                                       |
| Email Address | Required. Must be a valid email address, up to 100 characters                                                            |

Blank and partly filled rows:

- A completely blank row is not saved.
- Once you start filling a row in, every field on it becomes required.
- If a row is still incomplete when you tap **Save**, the form switches to the Members tab and shows _Family fields are incomplete_.

A member's phone number is what a broadcast sent with **Send to family members** uses to message the family. Their email address is not used for that.

## 3.7 Account

A list of the employee's bank accounts. Add up to **10** rows. Each row has:

| Field          | Notes                                                                                          |
| -------------- | ---------------------------------------------------------------------------------------------- |
| Account Type   | Required. Salary Account, Savings Account, Current Account, NRI Account, or Joint Account      |
| Bank Name      | Required. Up to 100 characters                                                                 |
| Account Number | Required. Up to 50 characters. Each account number can be saved only once across all employees |
| Account Name   | Required. Up to 100 characters                                                                 |
| Branch Name    | Required. Up to 100 characters                                                                 |
| IFSC Code      | Required. Up to 50 characters. Letters are capitalised automatically                           |
| Branch City    | Required. Up to 100 characters                                                                 |

Blank and partly filled rows:

- A completely blank row is not saved.
- Once you start filling a row in, every field on it becomes required.
- If a row is still incomplete when you tap **Save**, the form switches to the Account tab and shows _Bank fields are incomplete_.

Duplicate account numbers:

- Unlike the phone number and email address, a duplicate Account Number is not caught when you tap **Save**.
- The save is rejected when the undo window closes, with the message _Values already in use._
- The form reopens with your data so you can correct it.

## 3.8 Address

A list of the employee's addresses. Add up to **10** rows. Each row has:

| Field   | Notes                                                                 |
| ------- | --------------------------------------------------------------------- |
| Type    | Current, Permanent, Office, or Mailing. A new row starts as Permanent |
| Address | Up to 300 characters                                                  |

A row with an empty Address is not saved.

## 3.9 Settings

| Setting             | Notes                                                                                                                                       |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| System Owner        | Gives the employee full Write access to every module. Off by default. See the rules below.                                                  |
| Generate Attendance | Builds the employee's daily attendance automatically from their activity in the app — see Chapter 7. Off by default.                        |
| Birthday Wish       | Sends the employee a birthday message on their birthday — see Chapter 6. On by default.                                                     |
| Task Reminders      | Controls pending task reminders, Checklist assignment alerts and Chainlist Notify Doers messages. On by default. See Checklists, Chapter 7. |

Anyone with Write access to Employees can change Generate Attendance, Birthday Wish and Task Reminders.

**System Owner rules**

- While it is on, the Permissions section below is locked. You cannot change individual modules.
- Only a current System Owner can turn it on or off for anyone. If you are not one, the toggle is disabled.
- A System Owner cannot be deactivated (Chapter 5).
- There must always be at least one active System Owner. Turning off the last one shows _At least one system owner must remain in the app_ under the toggle straight away, and **Save** stays disabled until you turn it back on.
- Turning System Owner off unlocks the Permissions section. Every module starts at Write.
- Change any of them before you tap **Save**. The new permissions are saved together with System Owner being turned off.

## 3.10 Permissions

An employee's access to modules is controlled through permissions. For each module you can grant **Read** or **Write** access.

If **System Owner** (3.9) is on, every module is locked to Write. You cannot change them one by one. Turning System Owner on keeps the **Storage** size already chosen.

How to set permissions:

1. Find the module in the **Permissions** section. Each module has a switch.
2. Switch the module on to give the employee access to it.
3. Choose **Read** or **Write** in its **Type** menu. Read is selected when you first switch a module on.

For **Storage**, the **Size** menu replaces **Type**.

New employees start with Checklists and Chainlists switched on at Read.

| Module      | What it controls                                                                                                                                                             |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checklists  | Create and manage checklist tasks. Write access also allows delegating tasks to other employees                                                                              |
| Chainlists  | Track project timelines, resolve steps, and work your own tasks from Workspace                                                                                               |
| Pipelines   | Build blueprints, run projects, and manage repeating chaintasks                                                                                                              |
| Performance | View and generate performance reports                                                                                                                                        |
| Attendance  | View attendance records and manage leaves                                                                                                                                    |
| Employees   | Manage employee profiles and personal records. Read allows browsing and previewing profiles. Write also allows creating, modifying, deactivating, and reactivating employees |
| Broadcasts  | Compose and send announcements                                                                                                                                               |
| Timetables  | Manage the working calendar                                                                                                                                                  |
| Storage     | Upload and share files. Instead of Read or Write, choose a size from 1 GB up to the organisation maximum                                                                     |

| Access              | What it allows                  |
| ------------------- | ------------------------------- |
| **Read**            | View data in that module        |
| **Write**           | Create, edit and delete         |
| No permission entry | No access to that module at all |

Also:

- No module permission is needed to sign in. Every employee can access their own account, whatever they have been granted.
- Read access to Checklists lets an employee manage tasks for themselves only (Unplanned and Repeating). Write access also allows delegating tasks to other employees.
- If you change your own permissions, every module shows its new mode straight away, while the undo countdown runs. For example, losing Write hides delete buttons at once.
- Things that need the new Write access appear straight away but stay greyed out until the change is saved. Tap **Undo** and everything goes back.

## 3.11 Submitting

Tap **Save**.

1. Rows on the Records, Account, Members and Address tabs are checked. A partly filled row stops the save (see 3.5 to 3.8).
2. Next, the phone number and email address are checked (3.2). If either is taken, the form stays open with that field highlighted.
3. Otherwise the form closes and the new employee's card appears on the Active tab at once.
4. A **{{UNDO_SECONDS}}-second undo window** opens (_Employee will be created_).
5. The employee is saved only when the window closes. Dismiss the notice to save immediately.
6. While the window is open, **Modify** and **Deactivate** are disabled on the new card.

If you tap **Undo**, the employee is removed. The form reopens with your data filled in, including any photo or PDFs you chose. If you have moved to another module by then, the app brings you back to Employees first.

If the server rejects the save when it is finally sent, you see an error message. The form reopens with your data so you can correct it. Reasons include:

- someone just took the phone number or email address;
- a bank Account Number is already in use (3.7).

When the server rejects a particular field, the form reopens on the right tab with that field highlighted.

# Chapter 4 — Editing an Employee

To modify a profile (this needs Write access to Employees):

1. Tap the options menu on an **active** employee card.
2. Select **Modify**.

The _Modify employee_ form opens with all existing data filled in.

- **Save** stays disabled until you change something. Choosing a new photo counts as a change.
- The same checks apply as when creating. The only difference is that the employee's own phone number and email address are never flagged as taken.
- Photos and PDFs follow the rules in 3.1 and 3.5.

Who can edit:

- Anyone with Write access can modify any active employee, including a System Owner.
- Only a System Owner can change the **System Owner** setting itself (3.9).

After you save:

- The card updates at once.
- A **{{UNDO_SECONDS}}-second undo window** opens (_Employee will be updated_). The change is sent only when the window closes.
- While the window is open, **Modify** and **Deactivate** are disabled on that card.
- Tapping **Undo** puts the card back as it was. The form reopens with the changes you made, so you can adjust or discard them.
- If the server rejects the save when it is finally sent, you see an error. The form reopens the same way.

When a profile is saved:

- Everyone who has the app open sees the updated name, photo, designation and department, without refreshing.
- This applies on the Employees list and wherever else the app shows that employee, such as a doer chip on a Pipelines step.
- If you edit your own profile, your top bar and profile menu update at once.
- Permission changes reach a signed-in employee the same way. Their menu updates by itself, without signing out.
- The module they have open reloads to match their new access. For example, gaining Write access to Chainlists shows every project straight away.

# Chapter 5 — Deactivating an Employee

## 5.1 Deactivating

1. Tap the options menu on an active employee card and select **Deactivate**.
2. Confirm with **Yes** (_Do you really want to deactivate this employee?_).
3. The employee moves to the Inactive tab at once.
4. A **{{UNDO_SECONDS}}-second undo window** opens (_Employee will be deactivated_).

The change is sent only when the window closes. **Undo** moves the employee back.

Once the deactivation goes through:

- **Sign-in:** They cannot sign in. Asking for a code is refused with _Your account has been deactivated._ If they are signed in at the time, they are signed out at once. If their app cannot be reached, they are signed out on their next action.
- **Choosers and pages:** They no longer appear in the employee choosers used to assign tasks or pick recipients. They no longer appear on the Attendance and Performance pages. Nothing new can be recorded for them (attendance records, leaves, performance discredits).
- **Notifications:** They get none. Birthday wishes (Chapter 6), task and project-step reminders, and broadcasts all skip them.
- **Repeating tasks:** Their repeating checklist tasks stop creating new tasks until they are reactivated.
- **Contact details:** Their phone number and email address stay reserved. Another employee cannot reuse them.
- **History:** Their profile, permissions and history are kept exactly as they were.

The **Deactivate** option is not offered for a **System Owner** (3.9). To deactivate one, first turn off their System Owner setting. That works only while another active System Owner exists.

# Chapter 6 — Birthday Wish

**Birthday Wish** is one of the four toggles in an employee's **Settings** section (3.9). It is on by default.

When it is on and the employee has a **Date of Birth** on file:

- They get a "Happy Birthday" message by email and WhatsApp on that date each year.
- No one needs to send it by hand.
- The app queues it at midnight in the app’s time zone. If the check fails, the app tries again one minute later.
- It uses the employee’s first name, the organization’s name and emojis. The app picks from 100 messages and uses a different one for each person with the same birthday while unused messages are available.

Rules:

- The message is sent once per employee per birthday.
- Leave, office closures and working hours do not block it, unlike task reminders.
- It is never sent to a deactivated employee, even if the toggle is still on.

# Chapter 7 — Generate Attendance

**Generate Attendance** is the second of the four toggles in an employee's **Settings** section (3.9). It is off by default.

Turn it on for employees who do not punch in on a physical attendance device. The app then builds their attendance from how they use the app.

The app records activity for signed-in employees. The nightly attendance job reviews finished workdays for employees with **Generate Attendance** on. A workday needs enough recorded activity to produce punches. The minimum is set by your organization.

The first and last activity become check-in and checkout. The employee’s start time and working hours help group overnight activity into the correct workday. Early activity and overtime can count.

When a workday has a gap that fits the configured break length and normal activity pattern, the app adds a checkout and check-in for the break. A shorter day, a day without a clear break, or a profile with no configured break keeps just the first and last punches.

Where the records go:

- They are saved on the built-in **System** device, which cannot be removed.
- On the Attendance page's Records tab, choose **System** as the device to see them (the Attendance guide covers that page).
- Because activity is logged for everyone, switching the toggle on also converts earlier days that were logged while it was off. This happens at the next nightly run.
- Switching it off stops anything new from being created. Records that already exist stay.
