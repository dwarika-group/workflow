### Added

- **Chainlists/Forms** lets you find and submit project forms from the Chainlists navigation.
- Previously loaded Forms pages are available offline.
- Copy the public URL from a form card’s **Copy Link** command.

### Changed

- Manage each form from the **Forms** submenu in **Pipelines/Projects** with Pipelines Write access.
- Form Settings separates response controls from integration details in **General** and **Web hook** tabs.
- Form Settings copy buttons show a circular two-tone check mark for three seconds after copying.
- Blueprint, Project, and Forms lists sort by name.
- The project doer picker appears when Doer Access is set to Whitelist or Blacklist.
- Submenu commands use the same half-second delay as other menu commands.
- Dialogs center within the usable screen area, accounting for the status bar.
- Undo actions and messages each show one toast at a time with a badge for the number waiting.
- The Repeating blueprint dialog groups rules in frequency tabs.
- The Repeating blueprint list has room for seven rules before it scrolls.
- File deletions run in a background queue.
- Search across modules matches any word or quoted phrase, so **online idle** finds either status in Employees.
- Disputes search includes on-time completions.
- The Disputes tab hides its count badge during search.
- Guidebooks lists Engineering before Tips.
- Parent blueprint details appear in a tooltip on the parent-count chip.
- Employee and blueprint tooltips shorten names and secondary text to 25 characters.
- Link steps can target blueprints that already have projects.
- Workspace search includes completed assignments.
- Completed assignments in Workspace open in read-only mode.
- Workspace search matches project and blueprint names.
- Doer tooltips in Timeline and Workspace dim employees who are off duty, on full leave, or affected by a full office closure, holiday, or weekly day off.
- Required photo and document fields show an asterisk.
- Notes use compact two-tone checkbox icons centered on the first line of each item.
- A parent Note checkbox toggles all its nested items.
- Form attachments upload when submission commits after Undo.
- Internal form submission routes identify the project and blueprint in the URL.
- Attachment removal routes identify the file by name.

### Fixed

- Pipelines refreshes after a conflicting change from another device.
- A second Pipelines removal keeps the item removed.
- A stale step reorder preserves the order already saved by another device.
- Chainlists refreshes steps after a conflicting change from another device.
- A Chainlists remark edit keeps a newer save from another device.

- Checklist actions refresh from the server when another device has already changed the task.

- Leaderboard rank numbers continue consecutively after ties.
- Leaderboard scores run from 1,00,000 to 10,00,000, and low-grade days count more, so a single bad day lowers the score sharply.
- The leaderboard counts only the last 3 months, and older points are deleted each night.
- Dialogs close when their card is removed from the list.
- Open form views update when the blueprint schema changes.
- Project Forms menus and Chainlists update when Link steps change or blueprints are renamed.
- Previous and Restart purges check timetable availability when reassigning steps.
- Linked form attachments remain available while another response references them.
- Concurrent attachment removals preserve other changes to the same response.
- Timeline and Pipelines refresh active searches after reconnecting.
- Chainlists and Pipelines use indexed PostgreSQL search when Redis has no results cached.
- Checklist search uses indexes for completion and verification dates.
- Checklist mutations invalidate affected Redis entries directly.
- Chainlist task controls stay disabled while an Undo action is pending.

### Security

- Form settings report whether a password is required while keeping the saved password on the server.
- Checklist socket updates follow task ownership and module access.
- Chainlist socket updates follow project access.
- Pipelines socket updates follow module access and blueprint assignments.
