### Added

- Added the **Changelog** tab to Guidebooks, with the newest release first.
- Added password protection for public form links. Each form can have its own password, including a linked blueprint's independent form.
- The settings offer a generated 10-character password.
- The settings offer controls to show or copy the password.
- A replacement can be up to 25 characters with no spaces.
- In-app submissions do not prompt for the public form password in this release.
- Public API callers use the `X-Form-Password` header.
- Chainlists Write users can submit a form from Timeline even if they have no step assignment, as long as the form accepts internal responses.

### Changed

- **Choose Doer** follows whoever could act on the last completed step, including after skips and jumps. The same rule applies to Write users.
- Eligible employees see the picker in Workspace.
- Eligible employees can choose themselves.
- When Timeline entries share a serial number, **Newest** puts the newest first in saved lists, live updates and during Undo.
- Modules load fresh data on open.
- Employees and Timetables keep their dialogs open when you switch sections.
- Undo continues after leaving a module and takes you back when selected.
- Permission changes update your current view during Undo.
- Newly available controls stay disabled until the change saves.
- Toasts use the current theme.
- Attachment previews group **Download** and **Remove** under each file's options.
- PDF arrows sit at the side edges.

### Fixed

- Long-running sessions keep receiving live updates.
- Reconnecting catches up on missed changes.
- Authorized users see projects appear or disappear without refreshing.
- System attendance records appear when generated.
- A Timeline tab closes if its project is deleted or becomes inaccessible.
- Workspace forgets a blueprint you can no longer use.
- Read-only start cards no longer leave a gap for **Remove**.
- New steps show as skipped on entries that had already passed them.
- Changing permissions while turning off **System Owner** saves both changes.
- Permission changes reload the open module.
- Tapping **Continue** twice sends one sign-in code.
- Removing an entry while it is being added no longer interrupts the app.
- File previews stay current during live edits.
- Removing several files keeps each removal in place.
- Undo restores only the selected file.
- Open public forms ask again if their password changes.
- Open public forms retain answers when their password changes.

### Removed

- Removed **Print** from attachment previews.
