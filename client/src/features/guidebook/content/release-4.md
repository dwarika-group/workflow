# Chapter 1 — About This Release

Release 4 is the fourth release of the app. It includes every change made after Release 3, up to **19 November 2026**.

**Highlights**

- A colored dot on employee photos shows who is **Online**, **Idle** or **Offline**.
- You can preview your own employee record from the main menu.
- You can protect the app on this device with a four-digit PIN.
- Notes now have a visual editor with formatting buttons and checkboxes you can tick.
- The main menu and Note drawer move out of the way while you work on a Chainlists timeline.
- Leaves and office closures whose dates have passed can no longer be edited or withdrawn.

As with every update, you need to sign in again after updating.

---

# Chapter 2 — Account and Employee Status

**Your account**

- At the bottom of the main menu, select your name or photo to see the app's build number, preview your employee record, manage locking or sign out.
- **Preview** opens your own record even if you do not have access to the Employees module.
- On a phone, tap the app logo to open the menu or tap your profile photo to open Note.
- The menu and Note drawer remember their positions after you sign out and sign back in.

**Employee status**

Employee photos now show a status dot that updates as people use the app. Hover over the photo to see the status. If the employee is offline, the tooltip also shows how long they have been offline when that time is available.

| Dot            | What it means                                                          |
| -------------- | ---------------------------------------------------------------------- |
| Green — Online | Active in the app within the last 5 minutes                            |
| Yellow — Idle  | Last active more than 5 minutes ago, within the last 15 minutes        |
| Grey — Offline | Last active more than 15 minutes ago, or no activity has been recorded |

---

# Chapter 3 — Locking and Verification Codes

- Select **Set up PIN** in the account menu or use the lock icon beside your name. Enter the code sent to your phone, then enter your new four-digit PIN twice. The second row turns on after you fill the first.
- Once set up, use the lock icon to lock the app. The app also locks when your status turns **Offline**. Enter your PIN to open it again.
- Use **Forgot** on the lock screen to reset your PIN. Use **Change PIN** or **Remove PIN** under **Locking** to manage it while signed in. Each action requires its own code.
- Sign-in and PIN verification use the same code screen and expiry countdown. Verification starts as soon as you enter all four digits.
- If you request another code, use the newest one. Each PIN action allows up to three code requests per signed-in session. Sign-in allows up to three requests per phone number in a five-minute window.
- Three incorrect PIN or code entries trigger a wait before you can try again. Refreshing keeps the original countdown, including when you have reached a request limit, your device clock is out of sync or the server cannot be reached.

---

# Chapter 4 — Notes

- Open Note and click or tap the writing area to start editing. The toolbar becomes available when you do.
- Use the toolbar to add headings, emphasis, lists, checklists, quotes, links, tables and code. Formatting appears as you type. Select text to format it, or use alignment on the paragraph you are editing.
- Click a checklist box to tick or untick it. To add or change a link, select **Link** and enter the address.
- Existing Markdown notes open in the visual editor. They save in the new format when you edit them.
- Notes save automatically and sync across devices. If your connection drops, your draft stays on the device and syncs when you reconnect.

---

# Chapter 5 — Chainlists and Pipelines

- In Chainlists and in blueprint steps, hover over the doer's name to see each person's full name, designation, photo and status.
- Opening a timeline with a project selected closes the main menu and Note drawer to give the timeline more room. When you return to Workspace or an empty timeline, the drawers go back to their previous positions if you have left them alone.
- Chainlist remarks are now plain text. You can still enter multiple lines.
- Photos and documents from form submissions now use the `forms` folder in storage. Removing several attachments together now removes all the files you selected.

---

# Chapter 6 — Timetables and Other Fixes

- The options menu on a past leave or office closure is now disabled. The server also refuses edits and withdrawals on past dates. Today's records and future records can still be changed with the usual permissions.
- The search bar stays visible when a page has no search. The disabled bar shows **Search is unavailable…**.
- The lock button fits inside the account row. On phones, the drawers meet the top bar, and the space below the bottom tabs and drawers is back to its earlier size.
- The installed web app uses the light or dark theme colors that match the app.
- The web, API and Redis deployment jobs can run in parallel. The web build also installs its dependencies cleanly on the deployment runner.
