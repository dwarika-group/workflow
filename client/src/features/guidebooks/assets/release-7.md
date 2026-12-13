### Added

- Added a phone-only **Forms** tab in Chainlists.
- Added searchable, paginated lists of project forms.
- Added offline access to previously loaded Forms lists.
- Added the **Chainlists/Forms** guidebook.

### Changed

- Moved **Form settings** to **Pipelines/Projects**.
- **Form settings** requires Pipelines write access.
- Added a **General** tab for form access, passwords and response limits.
- Added a **Web hook** tab for the public link and integration details.
- Set the Form Settings JSON body field to 12 visible lines.
- Form APIs identify the blueprint in the URL.
- Form attachment removal uses the project, blueprint and filename.
- Internal forms, public forms and the Form Designer preview share the same renderer.
- Open form views receive schema changes through a shared socket event.
- Response settings update open submission forms without changing the Form Designer.
- Workspace search includes completed assignments.
- Timeline step tooltips dim doers who are on leave or whose office is closed.
- Required photo and document fields show an asterisk.

- Project access changes preview in Chainlists before saving.
- New repeating chaintasks starting today preview in Chainlists before saving.

### Fixed

- Previous and Restart purges check timetable availability when reassigning steps.
- Linked form attachments remain in storage while another response still references them.
- Concurrent form attachment removals preserve other updates to the same response.
- Workspace search recognizes completion dates.
- Timeline form submissions can replay from the offline queue with the blueprint in the route.

- Losing project access removes its cards from Workspace and Forms.
- Losing project access closes its Timeline.
- Project access changes invalidate the related Redis responses.

### Removed

- Removed the form-settings action from the Chainlists Timeline menu.
- Removed fallback form targets from request headers and bodies.
- Removed compatibility handling for outdated Checklist recurrence values.
- Checklist assignment dates now accept calendar dates only.
- Cached Checklist records require a doer ID.
- Removed compatibility handling for outdated Chainlists form and attachment field formats.
- Removed compatibility handling for older Pipelines blueprint and form imports.
