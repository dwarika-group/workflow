### Added

- Timeline forms can stop accepting internal and external responses at a serial number or after a date limit.
- Open forms and settings update after changes are saved.
- Public forms update the serial number when another response is submitted.
- Link-step progress counts skipped steps as completed.
- Blueprint forms can capture location.
- Location field settings control which location values appear in Timeline.

- Every Checklist task has a **Remarks** option. The assigner and doer can add or edit a remark of up to 300 characters after creation.
- The standalone dialog requires a remark.
- Saved remarks sync across devices.
- **Postpone** opens a dialog with a date picker and a remarks field.
- **Revision** opens the remarks dialog before sending the task back.
- Remarks are optional in both dialogs.
- Undo reopens either dialog with your draft.
- Repeating occurrences share their blueprint’s remark.
- Checklist search supports quoted phrases, such as `"night shift" john`.
- Checklist search matches every word or phrase across the searchable fields.
- Checklist search includes the assigner's and doer's names, designations and departments, plus weekdays, day numbers, months and years.
- Undo restores the draft after submitting an internal form from Feedbacks, Timeline or a step's form link.

- Workspace automatically shows all pending steps across your accessible blueprints and linked projects.
- Chainlists search matches quoted phrases, doer details, and dates, including a year such as `2026`.

- Pipelines search supports quoted phrases.
- Pipelines search supports doer names, designations and departments.
- Pipelines search supports date keywords including years.
- Repeating schedules can also be searched by frequency.

### Changed

- Pipelines → Blueprints uses two rows for the Form Designer toolbar on phones.
- Pipelines → Blueprints labels the location setting **Coordinates**.
- Each blueprint form allows one **Location** field.
- Form location values use the same disabled styling as employee preview inputs.
- The location capture tooltip reads **Geolocate**.
- The location reset tooltip reads **Clear**.

- Notes select all within the current divider section.
- New pasted lines use the saved note alignment.
- The Note drawer opens with the main layout.
- Guidebooks Basics lists Account, Note, Settings and Engineering in that order.
- Guidebooks show submodule titles in Module/Submodule format.
- The Timeline serial limit defaults to the highest loaded serial number plus one.
- The Timeline date limit defaults to tomorrow.
- Timetables lists public holidays from the current year and earlier.
- Option-menu toggles respond without a loading indicator.

- Broadcast lists include records across all years.
- The sort arrow controls Broadcast list and search order.
- Broadcast search uses the shared quoted phrase parser.
- Broadcast search matches every word or phrase across searchable fields.
- Broadcast search matches sender and recipient names, designations and departments.
- Broadcast search matches the weekday, day, month and year of creation, scheduled and sent dates.
- Broadcast search uses indexed PostgreSQL queries.
- Broadcast list and search caches refresh when broadcast data changes.
- Broadcast search caches refresh when searchable employee details change.
- Broadcast searches keep results out of IndexedDB.
- Updated the Scheduled and Sent guides to cover the new Broadcast search and sort controls.

- Employees, Timetables and Attendance Leaves search the local registries when you press Enter.
- The sort arrow applies to the list and search results.
- Search includes dates from all years.
- The Employees sort tooltip shows **Ascending** or **Descending**.
- Timeline form limits appear together on desktop.
- Turning on Limit Responses requires either a serial number or a **Date Limit**.

- Blueprint options fields support up to 100 choices.
- Leaderboard uses standard rows on phones.
- Leaderboard uses a centred, width-limited podium on desktop.

- Blueprint, Project and Repeating cards load as you scroll.
- The search bar arrows set the order for both lists and search results.
- Leaderboard scores use Indian digit grouping, for example **1,00,000**.

- Disputes and Discredits support quoted search.
- Disputes and Discredits support date keywords.
- Disputes and Discredits support newest or oldest order in lists and searches.
- Scroll to load more in Disputes and Discredits.
- Discredit cards show who issued the penalty.
- Discredit cards display values such as **-5 points**.
- Leaderboard puts the first three cards on a podium.
- Leaderboard uses the standard employee card width for the rest.
- The shared search bar uses two-tone arrows for order.
- Analyze and Leaderboard show a disabled Sort control.
- Leaderboard ranking stays fixed from highest to lowest.
- Guidebooks shows a disabled Sort control.

- Use the sort icon in the search bar to switch between **Oldest** and **Newest**.
- The app remembers your choice for lists and search in all three Checklist tabs.
- All three Checklist tabs load more cards as you scroll.
- List and search page sizes use the server's `PAGINATION_MAX` setting.
- Checklist lists use Redis.
- Checklist search uses Redis.
- The Repeating Blueprint list uses Redis.
- All three tab lists are available from IndexedDB.
- Search results stay in the current view.
- Checklist and Leaderboard cards use the shared employee directory for current names, photos and designations.
- Delegated assignments notify the doer with the full task name.
- Revision alerts use **Task Revision** and begin with **Revision**.
- Repeating tasks send assignment alerts when the scheduler creates an occurrence.
- Self-assigned one-time tasks, initial repeating occurrences and completed backdated assignments stay silent.
- Leave and closure calendars add one date per click.
- Create Leave selects you by default.
- People with Read access can edit or withdraw their own entries for today or later.
- The Leaderboard score chip shows an all-time score based on a smoothed average of daily points.
- Equal scores share a rank before rounding.
- Employee office timing fields have equal widths.
- The time zone has matching spacing on both sides.
- The time zone ends with an ellipsis when it runs out of space.
- Timeline and Workspace remarks, the note placeholder, unavailable search, empty form responses and skipped Timeline cards use the disabled action color.
- The search hint also uses that color on focus.
- Disputes shows module icons.
- Disputes shows Checklist doer names.
- Disputes shows Chainlist titles such as `#31/Step 2: Check receipt`.

- Workspace and Timeline use the search bar’s sort icon for lists and search.
- New entries follow that order as they arrive.
- Keep scrolling to load more results.
- Chainlist task uploads and remark edits now have an Undo window.

### Fixed

- Broadcasts shows its empty illustration immediately.
- Leaderboard shows its empty illustration immediately.
- The employee Start Time field gives the timezone more room.
- Queued requests stay pending when the connection drops.
- The app shows the internet connection warning in the connection dialog only.
- Backdated Checklist previews use the Timetables registry during Undo.

- Form Designer validation errors clear as soon as the input is corrected.
- Form Designer Save detects when field settings are restored to their original values.

- Timeline keeps one project picker tab when there is room for another project.
- Closing a Timeline tab preserves the relative order of the remaining projects.
- Blueprint backups can restore drafts with no steps.
- Blueprint backups retain form options.
- Blueprint backups retain step links.
- Blueprint and form backups preserve the Location field settings.
- Late Employees directory responses preserve newer socket updates.
- Timetables applies live updates even when the affected record has not loaded yet.

- The search bar always shows the sort arrow and disables it where sorting is unavailable.

- Sign-in uses the same configured refresh lifetime for the token, cookies and Redis entry.
- Temporary server failures no longer end a sign-in session during token refresh.
- Rate-limited token refreshes retry after the limit clears.
- A rejected session no longer triggers a separate sign-out request from the client.

- Live send events move Broadcast cards to Sent with the updated timestamp.
- Broadcast socket events go to employees with Broadcasts access.
- Employee search combines multiple presence terms with AND, like other search terms.
- Live discontinue events update Broadcast cards even before their list page has loaded.
- Late Broadcast list and search responses preserve newer socket updates.
- Broadcast Preview and Resend work on search results.
- Broadcast lists load additional pages when the current tab has no cards in the pages already loaded.

- Timetables refreshes all years before clearing withdrawn entries from browser storage.
- Pipelines repeating tasks only show a temporary preview when their start date is today.
- Past Checklist repeating occurrences are pre-checked during Undo.
- Future Checklist repeating tasks show no temporary preview.

- Blueprint and Workspace cards can be expanded during Undo.
- Pending actions stay disabled.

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
- Incoming Checklist cards follow the saved sort order, including when a list is loading or a matching search is open.
- A date can have several On Duty entries with different notes.
- A date can have only one Half Day entry per employee.
- Half-day office closures allow leave and On Duty.
- Full office closures block or remove full and half-day leave while keeping On Duty.
- Timeline search is disabled until a project is selected.

- Repeating tasks wait until the next available day after leave or an office closure. Month-end dates follow the same rule.
- Duplicate occurrences are skipped.

### Removed

- Removed the Attendance Devices time endpoint.
- Removed the Checklist backfill preview endpoint.

- Removed the app-wide search filter dialog.
- Removed the Broadcast year parameter from list and search APIs.

- Internal form submission keeps the Undo toast and no longer shows a second success toast.

- Removed the Pipelines year filter. Enter a year in search to find matching cards.

- Removed the Leaderboard year filter.

- Removed the Workspace blueprint chooser.
- Removed the Chainlists year filter.

- Checklist lists and searches no longer have a year filter. Type a year in the search bar to look up tasks by date.
