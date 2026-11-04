# Chapter 1 — About This Release

Release 1 is the first release of the app. It includes every change made up to **31 October 2026**.

The app brings your daily work into one place:

| Area | Modules |
| --- | --- |
| **Getting started** | Account, Note, Guidebook |
| **Tasks and workflows** | Checklists, Pipelines, Chainlists |
| **People and time** | Employees, Attendance, Timetables, Performance |
| **Messages** | Broadcasts |

- You see only the modules you have access to. Your administrator sets this in **Employees**.
- Every module has its own guide in the **Basics** and **Others** tabs.
- Chapters 2 to 5 sum up what each module does.
- Chapter 6 lists the last changes made before the release.

---

# Chapter 2 — Account, Note and Guidebook

**Account**

- Sign in with your phone number and a 4-digit code.
- The code arrives on **WhatsApp**, and by **email** if your account has one.
- Each device stays signed in on its own, for up to 30 days.

**Note**

- A private space for quick reminders.
- Format it with headings, lists, tables and more, from the toolbar or as you type.

**Guidebook**

- A guide for every module, split into chapters.
- Open one with **Preview** in its card's options menu.

---

# Chapter 3 — Tasks and Workflows

**Checklists**

| Tab | What it is for |
| --- | --- |
| **Unplanned** | One-off tasks with a date, for yourself or from someone else. |
| **Repeating** | Tasks that come back on a set frequency. New ones are created every night. |
| **Delegated** | Tasks you gave to others. Verify the work or send it back. Needs Write access. |

- While you have open tasks, you get a reminder every hour during your duty hours.

**Pipelines**

- Design blueprints: ordered steps, each with its own doers, duration and settings.
- Give each blueprint a submission form.
- Link blueprints into larger workflows, with computed columns.
- Export and import blueprints and forms as files.
- Start projects from a blueprint. Repeating rules add new entries by themselves.

**Chainlists**

- Follow a project on its **Timeline**: one row per submission, one column per step.
- Resolve steps as they come due. A short undo window lets you take it back.
- **Choose Doer** steps let the previous step's doer pick who does the next one.
- Keep up to three projects open at once on a desktop screen.
- **Workspace** gathers every step assigned to you, across all blueprints.
- Take submissions through a public form link, or from other tools.

---

# Chapter 4 — People and Time

| Module | What it is for |
| --- | --- |
| **Employees** | Profiles, documents, family members and permissions. Deactivate and reactivate people. Birthday wishes are sent by themselves. |
| **Attendance** | Check-in records from paired devices, with live updates and downloads. Leaves are managed here too. |
| **Timetables** | The working calendar: weeks, holidays, closures and leaves. |
| **Performance** | Reports with a score and a grade for each employee, and discredits where needed. |

---

# Chapter 5 — Broadcasts

- Send announcements to employees on **WhatsApp** and by **email**.
- Send now, schedule for later, or repeat on a schedule.
- Family members can be included. They are reached on WhatsApp only.

---

# Chapter 6 — Last Changes Before the Release

These changes were made between 28 and 31 October 2026.

**Chainlists**

- **Choose Doer** steps gained **Distribute**. It gives the step to all of its doers, and any of them can resolve it.
- The **Doer** box on a Choose Doer card is narrower, so the card takes less room.
- A long remark scrolls inside its box with the mouse wheel. A short one leaves the wheel to the timeline.

**Pipelines**

- **Schema** is now called **Form** everywhere. For example, **Independent Schema** is now **Independent Form**.
- Exported form files now end in `.form.json`.
- Importing a blueprint now skips doers whose phone number matches no active employee.
- The import fails only if a step is left with no doer. The message names that step.
- A step whose **Yes**, **No** and **Skip** all go to the same step can now be imported.

**Employees**

- **Department** is now typed in, 2 to 100 characters. It used to be a fixed list.

**Everywhere**

- Long names in the app bar are cut short with "…". The main line keeps up to 14 characters, the line below it up to 18.
- On phones, pages without a search bar now show the app name and your name in the app bar.
- Fixed unexpected sign-outs caused by sign-in data left by an earlier version, or by another copy of the app in the same browser.
