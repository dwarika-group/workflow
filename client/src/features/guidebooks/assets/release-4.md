### Added

- Set up, change, reset or remove a four-digit PIN.
- PIN settings sync across devices.
- The app can lock when you go offline.
- Your profile preview is available from the account menu.
- Employee photos show live Online, Idle and Offline dots. Hover for details, including time spent offline when available.
- Format Notes on mobile and desktop with headings, lists, checkboxes, links, code and tables.
- Add or remove table rows and columns from **Table settings**.
- Apply formatting to several cells.
- Press Enter in the last cell to add a row.
- Copy an individual Timeline form answer or serial number with Cmd+A or Ctrl+A after selecting text in its cell.
- Use **Forward Uploads** on a Link step without Independent Form to copy files from earlier steps to the linked Start card. Forwarded files keep their own copies.
- Blueprint backups preserve the setting.
- Use theme colors in Link step formulas with `TINT.E`, `TINT.W` and `TINT.S`.
- Formula edits appear in Timeline during Undo.
- Step additions or removals appear in Timeline during Undo.
- Added a General guide covering Android navigation colors and Chrome cache troubleshooting.

### Changed

- Phone app bar buttons open the menu and Note.
- Drawers sit below the app bar.
- System bar colors follow the selected theme and lock state where the browser supports it.
- The organization name appears in the app bar and sign-in screen.
- The app name appears in the browser tab, installed app and email.
- App bar names are shortened to fit.
- Timeline opens with more space by closing the drawers.
- Form answer tables scroll sideways when their content overflows.
- Doer tooltips show photos, names, designations and live status.
- Checklist cards show employee details, the task text and priority badges.
- Postponing starts after the current due date.
- Postponing is unavailable when the task already has seven or more days left.
- Performance separates Received and Delegated work.
- Each report shows on-time completions, delayed completions and pending tasks.
- **Details** includes pending and delayed work for both groups.
- Attendance shows two or four punch slots to fit the day.
- Attendance uses colored status badges.
- Attendance puts **Remark** immediately after **Date** in downloads.
- Weekly closure remarks include the weekday.
- Pending work due today or earlier triggers hourly reminders during duty hours. Otherwise, reminders go out every three hours and include all pending work.
- Scheduled broadcasts and birthday greetings run automatically and retry failed checks.
- Birthday greetings use the employee's first name.
- Birthday greetings vary for people with the same birthday.
- Notes are stored as JSON.
- Browser and Redis caches use fresh `v5` keys.
- Valid sessions and server-saved notes carry over.
- Reused cached Timeline searches, Pipelines lists, form definitions and attendance details.
- Web, API and Redis builds run in parallel.

### Fixed

- Search no longer takes focus at startup.
- Search no longer selects its hint text.
- Tall phone screens keep drawer and navigation spacing consistent.
- Note drafts survive screen locking and temporary connection loss.
- The empty hint follows the first line's alignment.
- Changing alignment keeps table columns in place.
- PIN and sign-in codes fill all four boxes when autofilled.
- Each action has a separate limit.
- Reloading preserves restriction timers.
- The app keeps its content hidden while locked or signing in.
- PIN management dialogs inside the app keep the workspace visible.
- Past leave, closure and holiday records can no longer be changed.
- Performance reports also stay open when you edit a Note.
- Removed extra opening animations when fresh data replaces cached results.
- Loading dialogs use consistent hint colors.
- Narrow-screen submenus stay visible.

### Security

- PIN setup, change, reset and removal require verification.
- Verification codes expire after five minutes.
- Repeated incorrect entries trigger a five-minute restriction.
