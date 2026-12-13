### Added

- Timeline forms can stop accepting internal and external responses at a serial number or after a date limit.
- Link-step progress counts skipped steps as completed.
- Blueprint forms can capture a Location field and show its coordinates, city or area in Timeline.

- The assigner and doer can add or edit a saved Checklist task’s **Remarks**.
- **Postpone** opens a dialog with a date picker and a remarks field.
- **Revision** opens the remarks dialog before sending the task back.
- Repeating occurrences share their blueprint’s remark.
- Checklist search matches every word or quoted phrase, such as `"night shift" john`, across task details, people and dates.
- Undo restores the draft after submitting an internal form from Feedbacks, Timeline or a step's form link.

- Workspace automatically shows all pending steps across your accessible blueprints and linked projects.
- Chainlists search matches quoted phrases, doer details, and dates, including a year such as `2026`.

- Pipelines search matches quoted phrases, doer details, and date keywords including years.
- Repeating schedules can also be searched by frequency.

### Changed

- Pipelines → Blueprints uses two rows for the Form Designer toolbar on phones.

- Notes select all within the current divider section.
- New pasted lines use the saved note alignment.
- The Note drawer opens with the main layout.
- Guidebooks show submodule titles in Module/Submodule format.
- The Timeline serial limit defaults to the highest loaded serial number plus one.
- Timetables lists public holidays from the current year and earlier.
- Option-menu toggles respond without a loading indicator.

- The sort arrow controls Broadcast list and search order.
- Broadcast search matches every word or quoted phrase across message, people and date fields.

- Employees, Timetables and Attendance Leaves search the local registries when you press Enter.
- The search bar provides a sort arrow for supported lists and search results.
- Timeline form limits appear together on desktop.

- Blueprint options fields support up to 100 choices.
- Leaderboard uses standard rows on phones.
- Leaderboard uses a centred, width-limited podium on desktop.

- Blueprint, Project and Repeating cards load as you scroll.
- Leaderboard scores use Indian digit grouping, for example **1,00,000**.

- Disputes and Discredits support quoted search.
- Disputes and Discredits support newest or oldest order in lists and searches.
- Scroll to load more in Disputes and Discredits.
- Discredit cards show who issued the penalty.
- Discredit cards display values such as **-5 points**.
- Leaderboard entries outside the podium use standard employee cards.

- All three Checklist tabs load more cards as you scroll.
- All three tab lists are available from IndexedDB.
- Checklist and Leaderboard cards use the shared employee directory for current names, photos and designations.
- Revision alerts use **Task Revision** and begin with **Revision**.
- Repeating tasks send assignment alerts when the scheduler creates an occurrence.
- Self-assigned one-time tasks, initial repeating occurrences and completed backdated assignments stay silent.
- Leave and closure calendars add one date per click.
- Create Leave selects you by default.
- People with Read access can edit or withdraw their own entries for today or later.
- The Leaderboard ranks employees by an all-time smoothed average of daily points.
- Equal scores share a rank before rounding.
- Employee Start Time shows the office time zone.
- Timeline and Workspace remarks, the note placeholder, unavailable search, empty form responses and skipped Timeline cards use the disabled action color.
- Disputes shows module icons.
- Disputes shows Checklist doer names.
- Disputes shows Chainlist titles such as `#31/Step 2: Check receipt`.

- Chainlist task uploads and remark edits now have an Undo window.

### Fixed

- Broadcasts shows its empty illustration immediately.
- Queued requests stay pending when the connection drops.
- The app shows the internet connection warning in the connection dialog only.
- Backdated Checklist previews use the Timetables registry during Undo.

- Form Designer validation errors clear as soon as the input is corrected.

- Timeline keeps one project picker tab when there is room for another project.
- Closing a Timeline tab preserves the relative order of the remaining projects.
- Blueprint backups can restore drafts with no steps.
- Blueprint backups retain form options.
- Blueprint backups retain step links.
- Blueprint and form backups preserve the Location field settings.
- Late Employees directory responses preserve newer socket updates.
- Timetables applies live updates even when the affected record has not loaded yet.

- Sign-in uses the same configured refresh lifetime for the token, cookies and Redis entry.
- Temporary server failures no longer end a sign-in session during token refresh.
- Rate-limited token refreshes retry after the limit clears.

- Broadcast socket events go to employees with Broadcasts access.
- Employee search combines multiple presence terms with AND, like other search terms.
- Live discontinue events update Broadcast cards even before their list page has loaded.
- Broadcast Preview and Resend work on search results.
- Broadcast lists load additional pages when the current tab has no cards in the pages already loaded.

- Pipelines repeating tasks only show a temporary preview when their start date is today.
- Past Checklist repeating occurrences are pre-checked during Undo.
- Future Checklist repeating tasks show no temporary preview.

- Blueprint and Workspace cards can be expanded during Undo.

- Analyze and Leaderboard use the same grade calculation.
- Empty task categories and missing attendance count as −100.
- Attendance is scored day by day.
- The nightly Leaderboard job updates existing scores for the same day.
- The nightly Leaderboard job refreshes open leaderboards automatically after saving.
- Analyze refreshes when tasks, attendance records or devices change.

- Assigners can withdraw incomplete overdue Checklist tasks.
- Assigners can postpone incomplete overdue Checklist tasks to an available date through six days after today.
- Use **Repeating Blueprint** to discontinue a rule and remove its unfinished occurrences.
- Use **Withdraw** to remove just one unfinished occurrence.
- A date can have several On Duty entries with different notes.
- A date can have only one Half Day entry per employee.
- Half-day office closures allow leave and On Duty.
- Timeline search is disabled until a project is selected.

### Removed

- Removed the app-wide search filter dialog.
- Removed the year filters from Checklist, Chainlist, Pipeline, Performance, and Broadcast lists.

- Internal form submission keeps the Undo toast and no longer shows a second success toast.

- Removed the Workspace blueprint chooser.
