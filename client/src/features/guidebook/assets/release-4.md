# Chapter 1 — About This Release

- **Account and employees** — Preview your own profile, lock the app with a PIN and see live activity dots on employee photos.
- **Note** — Format notes as you type on phones and computers. Edit links and tables from the toolbar.
- **Chainlists and Pipelines** — Copy form answers from a timeline, forward uploaded files to linked entries and preview blueprint step changes during Undo.
- **Checklists** — See who assigned a task, which tasks have higher priority and how long you have to finish them.
- **Performance and Attendance** — See pending and late work for both Received and Delegated. Attendance dates have status badges, and downloads put Remark next to Date.
- **Notifications and time off** — Scheduled broadcasts send on their own, birthday greetings vary, and past time-off records are protected.
- **Faster loading** — Timeline searches, project lists, shared forms and attendance screens reuse recently loaded data.
- **Browser storage** — This release starts with fresh browser settings and caches. Server-saved data and valid sign-in sessions carry over.

---

# Chapter 2 — Account and Employee Status

- At the bottom of the main menu, select your name or photo to see the build number, open **Preview**, manage your PIN or choose **Signout** if a PIN is set. Without a PIN, use the red **Signout** button beside your name. You can preview your own employee record even if you do not have access to Employees.
- Employee photos show a live status dot wherever they appear. Green means **Online** (active in the last 5 minutes), amber means **Idle** (last active 5 to 15 minutes ago), and grey means **Offline**. Hover over a photo to see the status and, when available, how long the person has been offline.
- The app sends status updates as soon as it records an employee’s activity. Open screens use that activity time to move the dot from **Online** to **Idle** to **Offline** without waiting for a scheduled check.
- On a phone, use the left app bar button for the menu and the right one for Note. Both drawers remember your settings after you sign out. The search bar stays in place on pages without search and displays **Search is unavailable…**. **Select All** works on your typed search text and skips the hint. Search no longer takes focus when you open the app or sign in.
- Mobile drawers sit directly below the top bar. Your account row stays at the bottom of the menu as the module list scrolls.
- The organization name stays in the app bar and on the sign-in screen. The titles beside both app bar photos now show up to 15 characters before an ellipsis. The app name appears in the browser tab, on the installed app and in email. The installed app uses colors from your light or dark theme.
- On phones, the status bar matches the app bar while the app is unlocked. On the lock and sign-in screens it matches the page background. Both colors follow your light or dark theme. On Android, the bottom navigation color extends into the system gesture area when Chrome allows it.
- If the installed Android app’s bottom bar keeps its old color, open `chrome://flags` and look for **Web App Short Edges Cutout Mode**. If **Enabled (Standalone also enabled)** is available, select it, restart Chrome twice and reopen the app. See **Android Navigation Bar Colors** in the General guidebook. The same guide explains how to clear Chrome’s cached files if the app looks out of date.
- An app update keeps you signed in while your session is still valid. If the app is still updating, wait for it to finish and reload if prompted.
- Release 4 starts with fresh browser storage. You may need to choose your tabs and drawer settings again or unlock with your PIN. Server-saved notes carry over. Drafts and changes still waiting to sync stay in the browser storage used by the older release.

---

# Chapter 3 — Locking and Verification Codes

- Open the account menu and choose **Locking**, then **Setup PIN**, to set a four-digit PIN. Verify a code sent to your registered number, then enter the PIN twice. Your PIN works across devices.
- After setup, the lock button locks the app right away. The app also locks when your status goes offline. Enter your PIN to open it again, including after signing in on a device that has no valid unlock on record.
- Choose **Forgot** on the lock screen to reset your PIN. Use **Locking** in the account menu to change or remove it. Each of these actions needs a new code.
- PIN settings load with your session. When you set up, change or remove your PIN, the app sends the update to your other connected devices.
- Sign-in and PIN actions use the same code screen. If your device suggests a code, selecting it fills all four boxes. Codes last five minutes. Sign-in, PIN setup, reset, change and removal each have their own limit of three requests in five minutes. Each message names the action, and only the latest code for that action works.
- Three incorrect entries trigger a five-minute wait. Reloading keeps the same end time. App content stays hidden while locked, signing in or waiting out a restriction. When you manage your PIN from inside the app, the workspace stays visible behind the dialogs.

---

# Chapter 4 — Notes

- The same visual editor works on phones and computers. Click or tap anywhere in the writing area to edit. The toolbar includes headings, lists, checkboxes, links, code and tables. Your changes save as you type and sync across devices.
- **Take a note...** lines up with the first paragraph and disappears when you type or start a formatted block. Alignment changes affect the paragraph under the cursor. Links start underlined, and you can turn underline off for a selected link.
- **Table** inserts three blank rows and three columns using your chosen text alignment. Select cells to align or indent them together, or apply a list to all of them. The column order stays fixed.
- Inside a cell, **Table settings** lets you add or remove rows and columns repeatedly without reopening the menu. A table keeps its header and at least one body row. It can have up to 10 body rows and five columns.
- Press **Enter** in the last cell to add a row when there is room. Table, divider, quote, heading and code-block commands are disabled inside cells.
- Note edits save to your device as you type, so your latest edits are there when you unlock the app. Unsent edits stay on your device if you lose your connection. The database now stores formatted notes as JSON and preserves older notes.

---

# Chapter 5 — Chainlists and Pipelines

- On a timeline with a project selected, the menu and Note close to make room. When you return to Workspace or an empty timeline, the drawers return to their previous positions if you left the drawer controls alone.
- Scroll vertically over a start card or a Link step to move through the timeline. If the form answers under the pointer are wider than their card, the same wheel gesture scrolls those answers sideways. Timeline remarks are plain text and can still have multiple lines.
- To copy a form answer or the start card’s serial number, double-click text in that cell, then press **Cmd+A** on Mac or **Ctrl+A** elsewhere to select the whole cell. Column headings are unselectable.
- On Chainlists and blueprint steps, hover over the doers to see full names, designations, photos and live status.
- Files chosen in a form upload when you submit. Form files now use the `forms` folder in storage. Removing several files at once removes all the files you selected.
- With **Independent Form** off, turn on **Forward Uploads** to copy earlier step files into the linked Start card’s preview. The copies stay there if the original files change or the parent row is deleted. Blueprint backups keep the setting, and older backups import with it off.
- Link step formulas can use `TINT.E`, `TINT.W` and `TINT.S` for the theme’s error, warning and success colors. Formula edits appear in your timeline during the Undo countdown.
- Adding or removing a blueprint step updates your timeline during the Undo countdown. Undo restores the previous view. Turning on **Utility Mode** on an existing step enables **Save**.
- Timeline lists and searches load from a cache. Live updates honor the active search, so a new or changed row only appears if it matches.
- Pipelines reuses cached blueprint, project and repeating schedule data. Read-only project views still show only projects the employee can access. Renaming a blueprint also updates its name in open repeating lists.
- Shared forms reuse saved field definitions and display names. The app still checks the current password, whether submissions are open and whether the form has reached its entry limit. It also shows the next serial number.

---

# Chapter 6 — Checklists, Timetables and Other Fixes

## Checklists and Performance

- Checklist cards show the relevant employee's photo, name and designation above the task. The completion checkbox sits beside the task text. Task names can be up to 100 characters. A red **!** marks high priority and an amber **!** marks medium priority on the frequency chip.
- **Postpone** starts on the first date later than both today and the task's current due date. It is unavailable when the task already has seven days or more left.
- Performance has separate cards for work received and work delegated to others. Each shows the total, on-time completions, late completions and pending tasks. Both on-time and late completions count toward the score. Saving a Note keeps the report visible.
- Performance **Disputes** lists pending tasks and tasks completed late. **Unplanned**, **Repeating** and eligible Chainlist steps count as Received. Checklist tasks the employee gave to someone else appear as **Delegated**.
- If you have any pending work due today or earlier, reminders go out hourly during duty hours. Otherwise, they go out every three hours. Each reminder still includes all your pending work.

## Attendance and Timetables

- Performance and Attendance report titles are centered. Attendance shows two punch slots for days with up to two punches and four slots for days with more.
- Attendance date badges match the Overview colors. Full closures are red, full leaves are amber, half closures are blue, and half leaves are green. Hover over or press and hold the **i** badge to see details.
- Attendance CSV downloads put **Remark** second for every date, followed by the four check-in and check-out columns. Weekly closures and half-days include the weekday in the remark and date tooltip.
- You can no longer change or withdraw past leaves or office closures. The same date rule applies to changing a holiday. Today's and future entries keep their usual options.
- Attendance reuses saved device details, including when a date range has no punches for that device. The device clock uses the saved time zone to calculate the current time on every request.

## Notifications

- Scheduled and repeating broadcasts run at their saved times in the app’s time zone. If a check fails, the server tries again one minute later.
- Verification codes are sent first. Blueprint doer notifications start delivery promptly through the regular queue.
- Birthday greetings run at local midnight and retry if the check fails. The app chooses from 100 messages with emojis, using the employee’s first name and the organization name. People sharing a birthday get different messages while unused templates are available.

## Interface and Deployment

- The **Locking** and **Table settings** submenus open beside their menus and can overlap them on narrow screens so the options stay visible.
- Dialogs that load lists say what they are loading, using the same text color as the empty list. Text selection uses the app’s primary color, and amber warnings are easier to tell apart from green success states.
- The opening animation no longer plays twice when saved and fresh results arrive in Performance, Pipelines, Checklists or the Chainlists Workspace.
- Web, API and Redis builds run in parallel. The app starts with fresh `v5` browser storage and versioned Redis caches.
