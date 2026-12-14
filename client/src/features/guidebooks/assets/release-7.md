### Added

- **Chainlists/Forms** lets you find and submit project forms on phones.
- Previously loaded Forms pages are available offline.

### Changed

- Manage each form from the **Forms** submenu in **Pipelines/Projects** with Pipelines Write access.
- Form Settings separates response controls from integration details in **General** and **Web hook** tabs.
- Form Settings copy buttons show a check mark for three seconds after copying.
- Blueprint, Project, and Forms lists sort by name.
- Submenu commands use the same half-second delay as other menu commands.
- Workspace search includes completed assignments.
- Workspace search matches project and blueprint names.
- Doer tooltips in Timeline and Workspace dim employees who are off duty, on full leave, or affected by a full office closure, holiday, or weekly day off.
- Required photo and document fields show an asterisk.
- Notes use the same two-tone checkbox icons as Checklists for checked, unchecked, and mixed items.
- A parent Note checkbox toggles all its nested items.
- Form attachments upload when submission commits after Undo.
- Internal form submission routes identify the project and blueprint in the URL.
- Attachment removal routes identify the file by name.

### Fixed

- Open form views update when the blueprint schema changes.
- Form availability updates when Link steps change.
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
