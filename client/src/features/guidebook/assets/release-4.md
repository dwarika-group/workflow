# Chapter 1 — About This Release

- **Account and employees** — Preview your own profile, lock the app with a PIN and see live activity dots on employee photos.
- **Note** — Format notes as you type on phones and computers. Edit links and tables from the toolbar.
- **Chainlists and Pipelines** — Select and copy form answers in a timeline. Use theme colors in formulas and see step changes during the Undo countdown.
- **Checklists** — See who assigned a task, which tasks have higher priority and how long you have to finish them.
- **Performance and Attendance** — See received and delegated work separately. Attendance dates show status badges and two or four punch slots.
- **Other changes** — Scheduled broadcasts go out without needing another send, past time-off records are protected, and text selection uses the app's theme color.

---

# Chapter 2 — Account and Employee Status

- At the bottom of the main menu, select your name or photo to see the build number, open **Preview**, manage your PIN or choose **Signout** if a PIN is set. Without a PIN, use the red **Signout** button beside your name. You can preview your own employee record even if you do not have access to Employees.
- Employee photos show a live status dot wherever they appear. Green means **Online** (active in the last 5 minutes), amber means **Idle** (last active 5 to 15 minutes ago), and grey means **Offline**. Hover over a photo to see the status and, when available, how long the person has been offline.
- On a phone, tap the logo to open the menu or your photo to open Note. Both drawers remember your settings after you sign out. The search bar stays in place on pages without search and displays **Search is unavailable…**.
- The organization name stays in the app bar and on the sign-in screen. The app name appears in the browser tab, on the installed app and in email. The installed app uses colors from your light or dark theme.
- An app update keeps you signed in while your session is still valid. If the app is still updating, wait for it to finish and reload if prompted.

---

# Chapter 3 — Locking and Verification Codes

- Open the account menu and choose **Locking**, then **Setup PIN**, to set a four-digit PIN. Verify a code sent to your registered number, then enter the PIN twice. Your PIN works across devices.
- After setup, the lock button locks the app right away. The app also locks when your status goes offline. Enter your PIN to open it again, including after signing in on a device that has no valid unlock on record.
- Choose **Forgot** on the lock screen to reset your PIN. Use **Locking** in the account menu to change or remove it. Each of these actions needs a new code.
- Sign-in and PIN actions use the same code screen. If your device suggests a code, selecting it fills all four boxes. Codes last five minutes. Only the latest code works, and each action allows three requests in five minutes.
- Three incorrect entries trigger a five-minute wait. Reloading keeps the same end time. App content stays hidden while locked, signing in or waiting out a restriction. When you manage your PIN from inside the app, the workspace stays visible behind the dialogs.

---

# Chapter 4 — Notes

- The same visual editor works on phones and computers. Click or tap anywhere in the writing area to edit. The toolbar includes headings, lists, checkboxes, links, code and tables. Your changes save as you type and sync across devices.
- **Take a note...** lines up with the first paragraph and disappears when you type or start a formatted block. Alignment changes affect the paragraph under the cursor. Links start underlined, and you can turn underline off for a selected link.
- **Table** inserts three blank rows and three columns using your chosen text alignment. Select cells to align or indent them together, or apply a list to all of them. The column order stays fixed.
- Inside a cell, **Table settings** lets you add or remove rows and columns repeatedly without reopening the menu. A table keeps its header and at least one body row. It can have up to 10 body rows and five columns.
- Existing notes keep their formatting and save in the new format after you edit them. An unsent draft stays on your device if you lose your connection.

---

# Chapter 5 — Chainlists and Pipelines

- On a timeline with a project selected, the menu and Note close to make room. When you return to Workspace or an empty timeline, the drawers return to their previous positions if you left the drawer controls alone.
- Scroll vertically over a start card or a Link step to move through the timeline. If the form answers under the pointer are wider than their card, the same wheel gesture scrolls those answers sideways. You can select and copy the form text. Timeline remarks are plain text and can still have multiple lines.
- On Chainlists and blueprint steps, hover over the doers to see full names, designations, photos and live status.
- Files chosen in a form upload when you submit. Form files now use the `forms` folder in storage. Removing several files at once removes all the files you selected.
- With **Independent Form** off, turn on **Forward Uploads** to copy earlier step files into the linked Start card’s preview. The copies stay there if the original files change or the parent row is deleted.
- Link step formulas can use `TINT.E`, `TINT.W` and `TINT.S` for the theme’s error, warning and success colors.
- Adding or removing a blueprint step updates your timeline during the Undo countdown. Undo restores the previous view. Turning on **Utility Mode** on an existing step enables **Save**.

---

# Chapter 6 — Checklists, Timetables and Other Fixes

- Checklist cards show the relevant employee's photo, name and designation above the task. The completion checkbox sits beside the task text. Task names can be up to 100 characters. A red **!** marks high priority and an amber **!** marks medium priority on the frequency chip.
- **Postpone** starts on the first date later than both today and the task's current due date. It is unavailable when the task already has seven days or more left.
- Performance has separate cards for work received and work delegated to others. Each shows the total, on-time completions, late completions and pending tasks. Both on-time and late completions count toward the score. Saving a Note keeps the report visible.
- Performance Details shows pending tasks and tasks completed late for both received and delegated work.
- Performance and Attendance report titles are centered. Daily attendance shows two or four punch slots based on the number of punches.
- Attendance date badges match the Overview colors. Full closures are red, full leaves are amber, half closures are blue, and half leaves are green. Hover over or press and hold the **i** badge to see details.
- If you have any pending work due today or earlier, reminders go out hourly during duty hours. Otherwise, they go out every three hours. Each reminder still includes all your pending work.
- You can no longer change or withdraw past leaves or office closures. The same date rule applies to changing a holiday. Today's and future entries keep their usual options.
- Scheduled and repeating broadcasts now run at their saved times. If a check fails, the job tries again one minute later.
- Verification codes are sent first. Blueprint doer notifications also start delivery immediately and use the regular queue.
- Birthday greetings run at local midnight and retry if the check fails. They use the employee’s first name and the organization name. People sharing a birthday get different messages while unused templates are available.
- The **Locking** and **Table settings** submenus open beside their menus and can overlap them on narrow screens so the options stay visible.
- Dialogs that load lists say what they are loading, using the same text color as the empty list. Amber warnings are easier to tell apart from green success states. The web, API and Redis builds can run in parallel.
