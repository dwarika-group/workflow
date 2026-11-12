# Chapter 1 — About This Release

Release 3 is the next release. It is **not live yet**. It includes every change made after Release 2, up to **12 November 2026**.

Highlights:

- Deleting a project, an entry or a step now removes the files attached to it, even if one file has a problem.
- Sign-in codes (OTP) are sent straight away, ahead of reminders and broadcasts.
- While Undo is showing, a change already shows everywhere it would after saving. Only the buttons stay off until it is saved.
- The hourly reminder now counts steps waiting for you in Chainlists too.

As with every update, you will need to sign in again once it is released.

---

# Chapter 2 — Fixes

- Deleting a project, an entry or a step now removes the files attached to it. Before, one file with a problem could stop the other files from being removed.
- Deleting a project no longer shows a failure message when one of its files cannot be removed. Before, the project came back on screen until you refreshed, even though it was already deleted.
- Sign-in codes (OTP) are now sent before any other message. Before, a code could wait behind the hourly reminders and arrive after it had expired.
- Old messages are no longer sent late. Before, a reminder that could not go out on time was sent later, often right after someone signed in, even when the tasks were already done.
- When WhatsApp refuses a message, the app now tries again. Before, the message was counted as sent and never arrived.
- Deleting one of two linked entries no longer deletes the photos and documents the other entry still shows.

---

# Chapter 3 — Undo and Reminders

While Undo is showing, you now see the full effect of a change straight away. Before, only the card you changed updated, and the rest caught up after saving.

- **Pipelines:** removing a blueprint, or changing a link step, updates the "parent" chip on the linked blueprints at once.
- **Chainlists:** a deleted entry disappears from the timeline and from Workspace together. A new entry and its first step show at once.
- **Checklists:** completing, verifying, postponing, withdrawing or revising a task updates every tab and search at once.
- **Timetables:** a closed day, half day, holiday or weekly change updates the leaves on those days at once. A full leave on a new half day shows as a half day.

Changed items cannot be edited until they are saved. Undo puts everything back exactly as it was.

The hourly reminder changed too:

| Who | What the reminder says |
| --- | --- |
| Doer | How many tasks are pending, and how many are in Checklists and in Chainlists |
| Doer | How many done tasks are awaiting verification from the assigner |
| Assigner | How many tasks are waiting for their verification |
