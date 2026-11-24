# Chapter 1 — About This Release

Release 4 follows Release 3. Its release date is **19 November 2026**.

You can now lock the app with a PIN, see when coworkers are active, and format a note as you type. Chainlists timelines have more room, and Checklists make it easier to see who a task is for and when it is due.

---

# Chapter 2 — Account and Employee Status

- At the bottom of the main menu, select your name or photo to see the build number, open **Preview**, manage your PIN or choose **Signout**. You can preview your own employee record even if you do not have access to Employees.
- Employee photos show a live status dot wherever they appear. Green means **Online** (active in the last 5 minutes), yellow means **Idle** (last active 5 to 15 minutes ago), and grey means **Offline**. Hover over a photo to see the status and, when available, how long the person has been offline.
- On a phone, tap the logo to open the menu or your photo to open Note. Both drawers remember your settings after you sign out. The search bar stays in place on pages without search and displays **Search is unavailable…**.
- The organization name stays in the app bar and on the sign-in screen. The app name appears in the browser tab, on the installed app and in email. The installed app uses colors from your light or dark theme.
- An app update keeps you signed in while your session is still valid. If the app is still updating, wait for it to finish and reload if prompted.

---

# Chapter 3 — Locking and Verification Codes

- Tap the lock next to your account to set up a four-digit PIN. Verify a code sent to your registered number, then enter the PIN twice. Your PIN works across devices.
- After setup, the lock button locks the app right away. The app also locks when your status goes offline. Enter your PIN to open it again, including after signing in on a device that has no valid unlock on record.
- Choose **Forgot** on the lock screen to reset your PIN. Use **Locking** in the account menu to change or remove it. Each of these actions needs a new code.
- Sign-in and PIN actions use the same code screen. A new code replaces the previous one. You can make up to three code requests for each PIN action in a signed-in session. Sign-in allows up to three requests per phone number in five minutes. Codes last five minutes.
- Three incorrect entries trigger a wait. Reloading keeps the same end time for the wait. The app hides the workspace and app bar on the lock, verification, waiting and clock error screens.

---

# Chapter 4 — Notes

- The same visual editor works on phones and computers. Click or tap anywhere in the writing area to edit. The toolbar includes headings, lists, checkboxes, links, code and tables. Your changes save as you type and sync across devices.
- **Take a note...** appears when the note is empty. The app remembers your text alignment on that device. Bullets, numbers and checkboxes go on the right for right alignment and on the left for the other choices.
- **Table** inserts three blank rows and three columns. Inside a cell, the button becomes **Table settings**, where you can add or remove rows and columns, or remove the table. A table keeps its header and at least one body row. It can have up to 10 body rows and five columns.
- Existing notes keep their formatting and save in the new format after you edit them. An unsent draft stays on your device if you lose your connection.

---

# Chapter 5 — Chainlists and Pipelines

- On a timeline with a project selected, the menu and Note close to make room. When you return to Workspace or an empty timeline, the drawers return to their previous positions if you left the drawer controls alone.
- Scroll vertically over a start card or a Link step to move through the timeline. If the form answers under the pointer are wider than their card, the same wheel gesture scrolls those answers sideways. Timeline remarks are plain text and can still have multiple lines.
- On Chainlists and blueprint steps, hover over the doers to see full names, designations, photos and live status.
- Files chosen in a form upload when you submit. Form files now use the `forms` folder in storage. Removing several files at once removes all the files you selected.
- Adding or removing a blueprint step updates your timeline during the Undo countdown. Undo restores the previous view. Turning on **Utility Mode** on an existing step enables **Save**.

---

# Chapter 6 — Checklists, Timetables and Other Fixes

- Checklist cards show the relevant employee's photo, name and designation above the task. The completion checkbox sits beside the task text.
- **Postpone** starts on the first date later than both today and the task's current due date. It is unavailable when the task already has seven days or more left.
- If you have any pending work due today or earlier, reminders go out hourly during duty hours. Otherwise, they go out every three hours. Each reminder still includes all your pending work.
- You can no longer change or withdraw past leaves or office closures. The same date rule applies to changing a holiday. Today's and future entries keep their usual options.
- Birthday wishes greet employees by first name and use the organization name. They pick from 100 messages, with different messages for people sharing a birthday when there are enough templates.
- Dialogs that load lists now say what they are loading. The web, API and Redis builds can run in parallel.
