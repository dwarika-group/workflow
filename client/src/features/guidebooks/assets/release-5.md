### Added

- **Performance Leaderboard** ranks active employees by the sum of their daily grade points for the selected year. Grades convert to 1–10 points at midnight for the previous day. First place gets a gold medal. Deactivated employees stop earning points and disappear from the list. Their previous points count again if they return.
- **Feedbacks** opens the organization's configured form from the main menu when a link is set.
- **Form Submit** adds named form links to Blueprint steps, including utility steps. Labels allow up to 25 characters and URLs up to 300. Timeline shows the links in a scrollable box, with a tooltip explaining each action, and opens each form under its label. Form submissions from Timeline, step links, and Feedbacks offer Undo and restore your draft.
- Form links accept prefilled answers by field label. Timeline can fill values from the row with `HEAD()` and `STEP()`. Form submission APIs accept query values alongside the request body, with body values taking priority.
- **Decimal** lets a Blueprint number field accept decimals and decimal limits in both the designer and submitted forms.
- Delegated Checklist assignments notify the doer with the full task name. Chainlist step assignments include the blueprint, step and row number. Both use the employee's **Task Reminders** setting.
- **Auto Lock** lets you choose When Idle, When Offline, a 10- or 40-minute delay after going offline, or Disabled. The default is 10 minutes after going offline. The lock warning offers **Undo**.
- Employee photos can be cropped with a circular guide using the mouse or touch. The read-only **ID Card** tab appears once all required profile details are present.
- Note highlights syntax in code blocks and inline code using theme colors and automatic language detection.
- Timetables can add up to 30 leave or closure dates at once. Pick the start and end dates in the usual calendar. Unavailable dates are excluded.

### Changed

- **Guidebooks** updates as your permissions change. Basics and Changelog are open to everyone. Other guides match the tabs you can use, including tabs that require Write access. An open guide closes if you lose access to it.
- Pending-task reminders combine Checklists and Chainlists into one total. They run at midnight and every three hours after that in the app's time zone, during duty hours. Completed work, including tasks awaiting verification, stays out of the count. Unsent reminders expire one hour after the scheduled check.
- Notification email subjects identify assignments, reminders, broadcasts, birthdays, sign-in codes or the specific PIN action. Broadcast subjects include their number. Queued messages expire, and Redis reuses reminder counts and broadcast schedules until the underlying data changes.
- Phone-sized screens use one card column across modules. Leaderboard and Disputes cards use the same widths.
- Performance calculates grades on the server for both reports and the Leaderboard. Received and Delegated scores give equal weight to how many tasks were finished and how many finished tasks were on time. **Details** is now **Disputes** in the app and API, and Chainlist disputes show the row number before the step name.
- Attendance remembers the employee, device, month and year. Performance remembers the employee, range and start date. Reports use the saved selections when loading. System attendance uses shift start, work hours and break duration as guidance while allowing early arrivals, overtime, missed breaks and overnight shifts. Day-based jobs run at local midnight.
- Create Checklist tasks, leaves and closures in the previous, current or next calendar month. Checklist creation defaults to today or the next available date. Leave and closure date pickers let you choose the dates yourself.
- Backdated Checklist tasks are saved completed and verified, including delegated tasks. A backdated repeating rule creates all eligible past occurrences together. Monthly repeats on the 29th, 30th or 31st use the last day of shorter months. A repeat blocked by leave or closure moves to the next available day unless that occurrence is already covered by the rule.
- Renamed the six-month frequency to **Semiannually** in schedules and saved data.
- Search matches individual words across searchable fields. Workspace includes doer names and designations. Employees sort by department and then name, with expanded search across profile fields, presence and permissions. Timetables search includes status, weekdays, months and dates. In Employees and Timetables, press Enter to search.
- In Timeline and Workspace, a previous step's doer can change the assignee or choose Everyone until a Yes or No decision. Assigning a person or Everyone shows Undo immediately. Skip still asks for confirmation.
- Drag the Timeline header or body to scroll. Form answers scroll sideways when they overflow. Copy a single form answer or serial number with Cmd+A or Ctrl+A after selecting within it. Checklist task names can also be selected.
- Notes keep drafts on the device while you type and sync when you leave editing. Inline code can switch directly to another text style.
- The selected menu action shows a circular spinner for at least half a second or until its request finishes. Other items stay available. Note table row and column actions use the same delay.
- In-app interaction keeps the device Idle. Successful API activity shows you Online. Auto Lock checks time away when you reopen the app, even when another device is active.
- Menus, calendar controls and form controls use consistent two-tone icons. Dialogs use matching hint colors, and phone toasts sit behind dialogs. Empty-list text follows a consistent pattern. Step question marks, attendance indicators and report colors use the same theme colors.
- Redis records use consistent IDs and timestamps. Leaderboard results use Redis and browser storage. Added the `LEADERBOARD_MAX` deployment setting and the `FEEDBACK_FORM` configuration.

### Fixed

- Chainlists shows the search hint for the active tab. An empty Timeline tab shows **Search is unavailable…**.
- Undo reopens the Form Designer draft with Save available. In Modify Project, it also restores the doer selection you just submitted.
- Disputes can show the last loaded first page while it refreshes. Attendance and Performance reports load more efficiently. The next report uses the latest device details after an attendance device changes.
- New, restored and temporary cards follow the active sort and filters. A socket update can add a matching Checklist task to an open search. Completing a self-assigned task in Search shows a full tick, and broadcasts no longer flash old or duplicate cards while loading.
- Users can assign themselves Checklist tasks outside duty hours. Full-day leave and office closures block new tasks in both the app and API. Completed backdated tasks leave the pending list after saving and do not send assignment alerts.
- Timetables reject duplicate dates and edits to past entries. Full weekly closures and holidays remove conflicting closure and leave entries. Full office closures remove conflicting leaves. The changes appear immediately on connected devices, and closure cards identify who declared them.
- Pipeline changes preview together in Timeline and Workspace during Undo, including project changes and step settings. Purging clears step status, timestamps, doer choices, remarks, location and uploaded files.
- Workspace disables remarks when another employee is the assigned doer. Choose Doer layouts stay predictable before and after assignment, and Everyone appears during Undo.
- Clicking outside a code block moves the cursor out of it. Note lines inherit the previous line's alignment. Deleting a numbered item keeps the list numbered in order. Dividers stay outside lists, and clicking away clears the cursor or selection.
- A late return from the background can trigger Auto Lock before activity is sent. Returning online dismisses an open lock warning.
- System attendance preserves early and late activity and marks processed activity so it is not picked up again. Attendance reports use the selected device instead of falling back to System.
- Employee read-only profiles and self-preview hide Settings and Permissions. The profile photo no longer opens a separate preview. The digital ID card keeps its space while loading, scrolls with its tab and stays fixed when dragged or selected.
- Blueprint form text answers and hints support up to 100 characters. The app and API also enforce any shorter limits set by the Blueprint.
- Form dialogs use the same status wording as public forms and update when availability or passwords change. The loading spinner shows for at least one second, and closing the dialog discards late responses.
- Bluetooth operations use one availability message. Connection screens distinguish an offline device, an unreachable server and an app update.
- Included OpenSSL in the API container so the database client can run during deployment.

### Removed

- Removed separate hourly Checklist and Chainlist reminders.
- Removed the fixed one-second delay from menu actions, including previews and edits.

### Security

- Attendance device management and Delegated Checklist APIs require Write access. The Attendance Records picker remains available to readers. Live device notifications and saved picker data exclude Wi-Fi credentials.
- **Accept Internal Responses** controls the in-app form dialog for every signed-in user. **Accept External Responses** controls the public browser link. Each path checks whether responses are enabled before asking for a configured password.
- Signout validates that the access and refresh tokens belong to the same session before revoking them. Refreshing or reopening after signout keeps you signed out.
- PIN setup, change, reset and removal keep separate verification limits. The API uses the actions `SETUP`, `CHANGE`, `RESET` and `REMOVE`. Verification returns a single-use value for the matching action. PIN setup, change and reset require two matching entries, and account responses include `locked_at` when a PIN is set.
