### Added

- Undo actions and messages each have their own toast stack. One toast shows at a time, with a badge for the number waiting.
- An Undo countdown starts only when its toast comes into view, so every action gets the full undo window.
- Pictures across the app, such as profile photos, the logo, file previews and pictures in notes, can no longer be dragged, selected or saved with a right-click or long-press.

- **Auto Lock** offers **When Offline** again, next to **Disabled**, **When Idle**, **Offline + 15m** and **Offline + 45m**.

- Pasting plain text written in Markdown turns it into note formatting, including headings, lists, checklists, tables, links and alignment. Hold **Shift** while pasting to keep the text as written.
- A parent note checkbox ticks or clears all its nested items, and shows a mixed icon when only some are ticked.
- Ticking a note checklist item strikes through its text, and striking through the text ticks the item.

- **Chainlists/Forms** lists the project forms you can submit, on every screen size.
- Search **Forms** by project, blueprint, doer, designation, department or date, and scroll to load more.
- **Copy Link** on a form card copies the form's public link.
- Previously loaded Forms pages are available offline and refresh when you reconnect.
- A form you just submitted shows as a pending entry in Timeline, and in Workspace when its first step is yours, until it saves.

- Hover over a blueprint's **N parents** chip to see the blueprints that link to it.
- An open Pipelines search refreshes when you reconnect.

- **Disputes** search also shows tasks done on time, marked with a **Completed** chip.

- The **Active** and **Inactive** employee lists, Timetables lists, the **Leaderboard** and Guidebooks load in pages and add more as you scroll.

- An Android phone can now be an attendance device. A saved device's **Preview** shows a QR code to pair the phone and short setup steps.
- The setup steps include an **Android app** link that downloads the Attendance app.
- Paired phones load the employee list with photos and send check-ins and check-outs, which appear in attendance records straight away.
- The **Devices** tab sorts devices by name, A to Z or Z to A.
- Each device can have up to 10 screensavers, MP4 clips its paired phone plays while nobody is checking in.
- File previews play video clips, with one **Play** button in the middle that fades out while the clip plays.

- A new **License** guidebook lists the software, services, fonts and icons the app uses, with their licences.

### Changed

- Dialogs center within the usable screen area and stay clear of the notch, status bar, home bar and on-screen keyboard.
- Dialogs, prompts, date pickers and file previews close when the item they belong to is removed.
- Submenu commands use the same half-second delay as other menu commands.
- On desktop, toasts line up with the side menu, long messages wrap onto up to five lines, and the profile button moves up to stay visible.
- On desktop, the side menu and the note panel are slightly wider.
- On phones, the add button and list ends move up just enough to clear the toasts.
- Number badges across the app share one size and bold numbers.
- Toast messages are shorter and use the same wording across modules.
- Employee and blueprint tooltips shorten names and job titles to 25 characters.
- Search across modules matches any word or quoted phrase, so **online idle** finds either status in Employees.
- Acting on something another person has already deleted says it **no longer exists**.
- A save that gets no answer stops with **Request timed out.**
- File uploads can run for up to five minutes before they time out.
- Photos, documents and other stored files are removed in the background and retried if removal fails.
- After an update, pages load the latest version of the app.

- **Auto Lock** offers **Offline + 15m** and **Offline + 45m** instead of **Offline + 10m** and **Offline + 40m**. **Offline + 15m** is the default.
- Your **Auto Lock** choice stays on the device after you sign out, and resets when a different person signs in.
- Each sign-in is its own session, so signing in again on the same browser no longer ends your earlier session there.
- PIN code limits apply across your whole account, and the code to change or recover a PIN is labelled **Reset PIN**.
- Sign-in and PIN error messages are shorter, such as **Too many OTP requests.** and **Too many incorrect PINs.**
- Setting up or removing a PIN no longer shows a confirmation message.

- Note changes save when you click away, with a **Note will be updated** toast and **Undo**. Further edits update the same toast.
- Note toolbar buttons are greyed out where they can't be used, such as headings inside a list.
- New and empty lines follow the alignment chosen in the toolbar, and Enter keeps the alignment of the line above.
- Note checkboxes use compact two-tone icons centered on the first line of each item.
- Ctrl+A or Cmd+A inside a table cell selects only that cell's text.
- After you insert a table, the cursor moves into it.
- To remove a link, clear its address in the **Link** dialog and choose **Save**.
- The note panel opens straight away, including notes saved in the old format.

- Checklist search also matches remarks, priority, frequency, **Self assigned** and card words such as **Overdue** and **Completed**.
- Checklist search matches more date formats, such as a month number or day/month.
- The **Repeating blueprint** dialog shows frequency tabs, only for frequencies that have rules, and shows up to five rules before it scrolls.
- The **Repeating blueprint** dialog opens with the last list straight away while it refreshes.
- The employee and date pickers use the same availability rules for closures, leave and duty hours.
- Checklist error messages are shorter, such as **Task already exists on this date**.

- With Chainlists write access you see only the projects whose **Doer Access** allows you.
- Each **Forms** card has an **Options** menu with **Form Submit** and **Copy Link**.
- The **Forms** list sorts by project name.
- Form attachments upload after the Undo window, so the form closes straight away.
- Submitting a form more than an hour after attaching its files asks you to upload them again.
- Form passwords need at least 5 characters, so forms with shorter passwords need a new one.
- A public form that is switched off says **Form is not accepting responses.**
- Open forms update live when their fields or settings change.
- Workspace search includes completed assignments, which open in read-only mode.
- Workspace search also matches form answers, durations, times, project names and blueprint names.
- Doer tooltips in Timeline and Workspace dim employees who are off duty, on full leave, or off for an office closure, holiday or weekly day off.
- Required photo and document fields show an asterisk.
- Editing remarks again before the toast ends updates the same toast, and **Undo** restores the original remarks.

- Manage each form from the **Forms** submenu in **Pipelines/Projects** with Pipelines write access.
- **Form Settings** separates response controls and integration details into **General** and **Web hook** tabs.
- A saved form password is never shown again. Type a new one to replace it.
- Form settings need a serial number limit or a date limit. **Serial Number Limit** starts at 1000.
- Form Settings copy buttons show a check mark for three seconds after copying.
- Blueprint and Project lists sort by name.
- A Link step can point to a blueprint that already has projects.
- The project **Doers** picker appears only when **Doer Access** is Whitelist or Blacklist.
- A project can have up to 100 repeating chaintasks at each frequency.
- Blueprint search also matches project names and step details, and repeating search matches doers and frequencies.
- Read-only users see only the repeating schedules they are a doer on.

- **Leaderboard** scores run from 1,00,000 to 10,00,000. An employee with no ranked days scores 5,00,000.
- Low daily grades take points away, and lower grades cost more, so steady top performers rank highest.
- The **Leaderboard** counts only the last 100 days. Older points are kept but left out.
- The **Leaderboard** appears once at least three employees are ranked, and shows **No rankings yet** before that.
- The **Leaderboard** podium appears whenever the screen is wide enough, with the other cards in a grid.
- Performance counts days and nightly grading in your office's time zone.
- **Leaderboard**, **Disputes** and **Discredits** open straight away from your device, and discredits added offline are sent when you reconnect.
- The **Disputes** tab hides its count badge during search.

- The employee dialog tabs sit in a fixed bar under the dialog title.
- The employee list opens straight away from your device.
- An incomplete employee form names the section that needs attention, such as **Bank fields are incomplete**.
- **Records** changes show up right away for everyone who can see that employee.

- The **Broadcasts** list opens straight away from your device, including offline.

- Leave and closure warnings are shorter, such as "Leave already exists that day."

- Adding a device no longer needs a Bluetooth scan. Enter a **Name**, **Country** and **Time zone**.
- Countries are listed alphabetically, with **Other** at the end, and countries with several time zones get a **Time zone** picker.
- Device cards show the time zone under the name.
- The device limit is checked when you save. Over the limit, saving fails with **Device limit reached.**
- Device search matches names, countries, time zones and creation dates, and devices changed by others update right away.
- Removing a device signs its phone out at once.
- A device's **Preview** notes in red that pairing again disconnects the old device, and each setup line stays on one line.
- The QR code renews itself, and can't be dragged or saved.
- The downloaded Attendance app gets a new file name each time.
- Clicking **Android app** shows **Device app will be downloaded**, and the link stays greyed out until the file is saved.

- Every module guidebook has been reviewed against the app and updated.
- Guidebooks lists Engineering before Tips.
- Guidebooks give the real length of your office's undo window.

### Fixed

- After you change something someone else has just deleted or finished, the screen shows the current state instead of an error.
- While an **Undo** toast is counting down, your change stays on screen through refreshes, reloads and live updates.
- **Undo** or a failed save restores the item exactly as it was, including in search results.
- Saves retried on a weak connection no longer create duplicates, and changes are sent in order.
- Bringing back a form after a failed save no longer wipes another open form, and shows its field errors again.
- Lists saved for offline use stay the same across browser tabs.
- Leftover previews from an undo that never finished are cleared when the app opens.
- Employees already chosen in a picker show their latest name and photo.
- On iPhone and iPad, the app saved to the Home Screen fills the screen and stays clear of the status bar.
- On phones, toasts sit just above the bottom bar, and their badge stays on screen.
- The ripple effect on buttons no longer flickers.

- When the server refuses to renew your session, for example after your access is withdrawn, the app shows **Sign in**.
- The **Forgot** and **Signout** links on the PIN screen use the primary colour and turn grey while disabled.

- An old unsent note draft no longer overwrites a newer note saved on another device.
- Text typed after your note syncs stays on this device when you reload.
- Ticking a note checklist item puts the cursor at the end of that line, and no longer changes the text beside it.
- Pasting headings, quotes or code into a note list item turns them into plain lines inside the list.
- The cursor shows normally next to a note table or image.
- The **Link** dialog no longer changes while it closes.

- Checklist actions refresh from the server when another device has already changed the task.
- Withdrawing or discontinuing a task that is already gone removes it without an error.
- Offline checklist actions that clash with changes made elsewhere are cleared, and the lists refresh.
- Reopened checklist lists match the last list you loaded.
- Postponing to the current or an earlier date explains why it can't be done.
- Checklist search results update after a task is completed, postponed or given remarks.

- Chainlists reloads a step changed on another device, and a remark edit keeps a newer save from another device.
- Removing a row or file someone else already removed finishes quietly.
- When you lose access to a project, its cards leave **Workspace** and **Forms** and its Timeline closes.
- Timetable checks for **Previous**, **Restart** and new steps look only at the doers the project allows.
- **Undo** on a form submission reopens the draft with the files you selected.
- Attachments stay in place when a form fails to submit, and are not uploaded twice when you retry.
- Uploaded files that were never submitted are cleaned up after an hour.
- Linked form attachments stay available while another response uses them.
- Removing two attachments at once keeps both changes.
- Pending uploads, file removals, remarks and step actions keep their controls disabled until they save.
- The Forms list updates right away when Link steps or project blueprints change.
- Signed-in staff can attach files to a form entry without the form password.
- Timeline and Workspace search results show your pending edits.

- Pipelines reloads the latest version after a change made at the same time on another device.
- A second Pipelines removal keeps the item removed.
- A stale step reorder keeps the order another device already saved.
- Items you are still saving stay in the list when Pipelines refreshes, and expanded blueprints stay open after a reload.
- A project's forms list updates when Link steps change or blueprints are renamed.
- A blueprint's own project form no longer shows the parent **Serial Number** field.
- The **Create project** dialog no longer closes as soon as it opens.
- Submitting a project form works in browsers that had trouble with it before.
- Pipelines search results show changes still waiting on **Undo**.

- **Leaderboard** rank numbers continue after ties, such as **#3, #3, #4**.
- A discredit removed by someone else drops out of your list instead of showing an error.
- New discredits no longer appear twice after saving, and discredits added together with an update save together.
- **Disputes** and **Discredits** search results update after a change.

- An employee's dialog shows their latest **Records**, **Account**, family and address details.
- Removing an employee's photo also removes it from the **ID Card**, and **Undo** brings both back.
- Deactivating someone already deactivated, or removing a file that is already gone, finishes quietly.
- A failed **Reactivate** reloads the list to show the employee's real status.
- Deleting an employee's record file removes it from the list straight away, and **Undo** brings it back.

- Withdrawing a broadcast someone else already removed no longer shows an error.
- A broadcast that is about to be sent can no longer be withdrawn.
- Broadcast search works with the same date formats as other searches, and shows pending withdrawals.

- Withdrawing a leave or closure someone else already removed no longer shows an error.
- Timetable changes waiting on **Undo** are not overwritten when the timetable refreshes.
- The **Weeks** list keeps the chosen sort order.

- An employee's attendance month keeps its saved copy when a new punch arrives.
- The **Filter** dialog keeps the right device selected.
- Removing a device that already has attendance records says **Device has attendance records.**
- A check-in or check-out sent twice by a device is recorded once.

### Removed

- The device form no longer has **Serial Number**, **MAC Address**, **Wi-Fi SSID** or **Wi-Fi Password** fields.
- The device menu no longer has **Employees**, **Restore**, **Repair** or **Debug**.
- The **Form settings** option is gone from the Timeline project card menu.
- The **Preview** option is gone from a linked blueprint's menu. Its **N parents** chip shows the parent blueprints.
- Blueprint and form backup files exported from older versions can no longer be imported.
- The **Repeating blueprint** dialog no longer shows the locked **Doer** field.
- The note **Retry opening note** button is gone.

### Security

- Form settings report whether a password is required while keeping the saved password on the server.
- Live updates reach only the people allowed to see them, following task ownership, project access and module access.
- Employee sign-ins and attendance device logins are kept fully separate.
- After this update everyone signs in again once, and attendance devices are paired again.
