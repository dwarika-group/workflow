# Chapter 1 — About This Release

Release 2 is the next release. It is **not live yet**. It includes every change made after Release 1, up to **6 November 2026**.

Highlights:

- Live updates no longer stop after a while.
- Changing your own permissions shows the result straight away.
- Chainlists Write users can submit a project's form from the timeline.
- A project's form link can be protected with a password.
- Clearer rules for who picks the doer on **Choose Doer** steps.
- Timeline entries that share a serial number keep the newest on top.
- A new **Changelog** tab in the Guidebook lists what changed in each release.

As with every update, you will need to sign in again once it is released.

---

# Chapter 2 — Live Updates

- Live updates no longer stop after you have been signed in for a while. Before, a page left open could stop updating until you refreshed it.
- If your connection drops, for example while your laptop sleeps, the app reconnects on its own. Each module then catches up on anything it missed.
- New and removed projects show up straight away in the Timeline's project list, for everyone who can see them.
- **System** attendance records appear by themselves when they are created after the day ends.
- If an administrator changes your access, the module you have open reloads to match.

**Opening modules**

- A module loads its latest data each time you open it.
- Employees and Timetables stay ready in the background.
- Opening another module closes any dialog you have open in the one you leave, except in Employees and Timetables. Save first if you want to keep what you typed.
- An undo countdown keeps running after you leave its module. Tapping **Undo** brings you back to that module first.

---

# Chapter 3 — Chainlists

**Form submit**

- Write users can now use **Form submit**, even if they are not a doer on any step.
- **Accept Internal Responses** must still be on for that form.

**Password protected form links**

- **Form settings** has a new toggle, **Password Protect Responses**, under **Accept External Responses**. The two work independently.
- Turning it on fills in a random 10-character password above the **Form Link**, with small letters, capital letters and numbers.
- You can type your own instead: up to 25 letters, numbers or symbols, with no spaces. An empty password shows "Password is required.".
- The eye icon shows or hides the password, and the copy icon copies it.
- Each form has its own password. A linked blueprint with its own form gets a separate one.
- The public form page shows the project and blueprint names, then asks for the password. A wrong one shows "Incorrect password.".
- If the password changes while the page is open, it asks for the new one and keeps what was typed.
- Tools that use the API send it in the `X-Form-Password` header, shown in **Form settings** as **Header**. The eye icon hides the password there too, and copying always copies the real one.
- **Form submit** inside the app never asks for it.

**Choose Doer**

Only whoever did the step before can pick the doer. Write access does not grant it.

| The step before | Who picks |
| --- | --- |
| Had a doer picked for it | Only that person |
| Was distributed, or has fixed doers | Any of its doers |
| Was skipped | Whoever did the step before that one |

- If the chain jumped here, it is whoever did the step that jumped.
- Being one of this step's doers does not stop you picking. You can even pick yourself.
- A pending pick shows in the Workspace of whoever can make it.

**Timeline**

- With **Newest**, entries that share a serial number now show the newest on top. Linked entries for the same parent row are one example.
- The order holds during the undo window, after saving, when someone else adds an entry, and after a refresh.
- A Timeline tab whose project was deleted, or that you can no longer open, now closes the next time it loads. It no longer comes back after every refresh.
- Read users no longer see an empty gap where the **Remove** button would be on an entry's start card.
- A step added to a blueprint after an entry had already moved past it, or finished, now shows as skipped instead of an empty card.

**Workspace**

- If you are no longer a doer on the blueprint you last picked, or it was deleted, the Workspace now forgets it. Before, it showed "Failed to load tasks" every time you opened it.

---

# Chapter 4 — Employees and Permissions

- Turning **System Owner** off and changing permissions in the same save now saves both. Before, only System Owner was saved.
- Turning System Owner off unlocks the **Permissions** section, with every module at Write.
- If you change your own permissions, every module shows its new mode straight away, while the undo countdown runs.
  - Losing Write hides delete buttons at once.
  - Gaining Write shows the new buttons at once, greyed out until the change is saved.
  - Tapping **Undo** puts everything back.

---

# Chapter 5 — Guidebook and Toasts

**Guidebook**

- A new **Changelog** tab lists what changed in each release, newest first.
- Open a release with **Preview** in its card's options menu, the same way as a guide.
- The **Basics** and **Others** tabs have new icons.

**Toasts**

- Toasts are the messages at the bottom of the screen, such as an **Undo** countdown.
- They now have the same color as the list of past searches under the search bar. Before, they were near-black in both modes.
- In light mode they are light, with dark text. In dark mode they are dark, with white text.

---

# Chapter 6 — Fixes

- Fixed a rare problem that could briefly take the app offline when an entry was removed just as it was created.
- Tapping **Continue** twice on the sign-in screen no longer sends two codes. Only one code is sent, and it stays valid.
- The attachment preview was rebuilt. It always shows the current files, even while someone else adds or removes them. After a **Form submit**, **Remove** turns on as soon as the entry is saved.
- You can remove several files one after another. Each removed file stays gone, **Undo** brings back only that file, and the "File could not be found." error no longer appears.
- In the preview, **Download** and **Remove** moved into each file's **Options** button. **Print** was removed. A PDF's page arrows now sit on its left and right edges, halfway down.
