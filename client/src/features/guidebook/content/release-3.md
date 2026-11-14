# Chapter 1 — About This Release

Release 3 is the third release of the app. It includes every change made after Release 2.

Highlights:

- Deleting a project, an entry or a step now removes the files attached to it, even if one file has a problem.
- Sign-in codes (OTP) are sent straight away, ahead of reminders and broadcasts.
- While Undo is showing, a change already shows everywhere it would after saving. Only the buttons stay off until it is saved.
- The hourly reminder now counts steps waiting for you in Chainlists too.
- Tasks due today or overdue are reminded every hour, tasks due later every 3 hours.
- A new **Task Reminders** setting turns an employee's task reminders on or off.
- When something fails, the message now says why in a few words.
- The sign-in screen now fades through photos of the office, a new one every 3 seconds.
- A new **Debug** option shows an attendance device's live log over Bluetooth. The device needs the latest firmware for it.

As with every update, you need to sign in again after updating.

---

# Chapter 2 — Fixes

- Deleting a project, an entry or a step now removes the files attached to it. Before, one file with a problem could stop the other files from being removed.
- Deleting a project no longer shows a failure message when one of its files cannot be removed. Before, the project came back on screen until you refreshed, even though it was already deleted.
- Sign-in codes (OTP) are now sent before any other message. Before, a code could wait behind the hourly reminders and arrive after it had expired.
- Old messages are no longer sent late. Before, a reminder that could not go out on time was sent later, often right after someone signed in, even when the tasks were already done.
- When WhatsApp refuses a message, the app now tries again. Before, the message was counted as sent and never arrived.
- Deleting one of two linked entries no longer deletes the photos and documents the other entry still shows.
- When you edit your own name, designation or photo, the top bar now shows it straight away. Before, it changed only after saving.
- A new employee no longer stays greyed out when the live update is late.
- New discredits now show at the top of the list, where they stay after saving. Before, they showed at the bottom first.
- Performance **Details** now lists the same pending steps you see in Workspace. Before, it could also list link steps, which nobody can act on.
- Performance **Details** now matches the report. Tasks not done yet show as **Pending**, and tasks done after their deadline show as **Delayed**. Before, late tasks were missing, so the list could be shorter than the **Incomplete** counts on the Assignments and Deadlines cards.
- Link steps no longer count in a performance report. Before, a link step with doers counted as their task, although nobody can act on a link step.
- A failed change now shows the reason it was refused, for example *Office closed on 2026-12-25.* Before, most failures only said *Failed to …*.
- Error messages are now short and to the point.
- The options menu on a holiday whose date has passed is now disabled. Before, you could pick a new status, and it was refused only when Undo ended.
- A device card in Attendance now shows its country's name. Before, it showed the dialling code, such as +91. Long names are shortened on the card. The **Country** list shows names only.

---

# Chapter 3 — Undo and Reminders

While Undo is showing, you now see the full effect of a change straight away. Before, only the card you changed updated, and the rest caught up after saving.

- **Pipelines:** removing a blueprint, or changing a link step, updates the "parent" chip on the linked blueprints at once.
- **Chainlists:** a deleted entry disappears from the timeline and from Workspace together. A new entry and its first step show at once.
- **Checklists:** completing, verifying, postponing, withdrawing or revising a task updates every tab and search at once.
- **Timetables:** a closed day, half day, holiday or weekly change updates the leaves on those days at once. A full leave on a new half day shows as a half day.
- **Performance:** editing or withdrawing a discredit also updates the search results at once.
- **Broadcasts:** withdrawing a broadcast or stopping its repeat also updates the search results at once. Undo puts it back in the same place.
- **Attendance:** a new or edited device shows in the device list at once.

Changed items cannot be edited until they are saved. Undo puts everything back exactly as it was.

The hourly reminder changed too:

| Who | What the reminder says |
| --- | --- |
| Doer | One message for pending tasks in Checklists, and a separate one for pending tasks in Chainlists |
| Doer | How many done tasks are awaiting verification from the assigner |
| Assigner | How many tasks are waiting for their verification |

How often a task is counted:

| Task | Counted |
| --- | --- |
| Due today or overdue | Every hour |
| Due on a later day | Every 3 hours |

Reminders still go out only during duty hours, on days the office is open, and never while someone is on leave. On a half day, they go out only in the first half of duty hours. To stop an employee's reminders, turn off **Task Reminders** in their settings.
