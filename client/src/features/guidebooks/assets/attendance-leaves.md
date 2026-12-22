Use **Leaves** to manage your time off and On Duty entries. The same leave entries also appear in Timetables.

# Chapter 3 — Leaves

The Leaves tab in Attendance uses the same leave entries and the same leave form as the Leaves tab in Timetables. A leave created, changed or withdrawn in one place shows up in both. New entries follow the same date range and duplicate checks as Timetables.

## 3.1 What You Can See

The tab lists your own leave records. Use the sort arrow to choose newest or oldest first.

With Read or Write access, you can add entries for yourself and edit or withdraw entries dated today or later. Past entries are available to view.

Each card shows the employee, the note, the date and the status: **Leave**, **Half Day** or **On Duty**.

- This tab shows your own entries. Press **Enter** to search. A record appears if any word or quoted phrase matches one of its searchable fields. Use double quotes for a phrase such as **"night shift"**. The sort arrow applies to both the list and search results. Search by note, status, date, month name or number, or year.
- When there is nothing to show, the tab reads _Nothing here yet_.

## 3.2 Creating a Leave

Tap the **+** button to open the **Create leave** form.

The form has:

- **Employee** — pre-filled with your own name and fixed.
- **Note** — 10 to 100 characters.
- **Dates** — pick one or more dates. Each row has its own status.

1. Choose a status on the empty row and open its date picker.
2. Select one available date. The picker closes and adds that date to the form.
3. To add another date, repeat from the next empty row. Review each date and status before saving.

You can add up to 30 dates per submission. The spare empty row is ignored when you save.

| Status   | Meaning                                                                                                                                      |
| -------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| Leave    | The employee is fully absent                                                                                                                 |
| Half Day | The employee is present for part of the day only                                                                                             |
| On Duty  | The employee is working on a day the office is closed. Unlike Leave and Half Day, it is not removed when that date is later marked as closed |

You can create leave in the previous, current or next calendar month. An existing **Leave** blocks all three statuses for that day. **Half Day** can be paired with **On Duty**, and there can be several **On Duty** entries on the same day if their notes differ. A fully closed day accepts **On Duty**.

After you submit:

- The leave appears in the list at once. It also colors its date in Records.
- A **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to take it back. The form reopens with what you entered.
- If saving fails, a message gives the reason, for example when the office is closed on the date you selected. The entries disappear from the list and the form reopens the same way.
- If you have moved to another module by then, the app brings you back to Attendance first.

## 3.3 Editing a Leave

1. Tap the options menu on a leave entry.
2. Select **Modify**.

The **Modify leave** form opens with a single row. You can change its status and note, or choose an available date from today through the end of next month.

After you save:

- The change shows at once.
- A **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to revert it. The form reopens with what you entered.
- If saving fails, a message gives the reason. The old values come back and the form reopens the same way.

## 3.4 Withdrawing a Leave

1. Tap the options menu.
2. Select **Withdraw**.
3. Confirm in the dialog that appears.

Then:

- The leave disappears from the list.
- A **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to bring it back.
- When the window closes, the leave is removed permanently.
- If the removal fails, the leave returns to the list and an error message appears.
