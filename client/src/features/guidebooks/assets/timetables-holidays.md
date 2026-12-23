Use **Holidays** to review public holidays and set the office status for each date. Use **Closures** for other office-wide exceptions.

With Read access to Timetables, you can browse and search this tab. Write access lets you change the status of a future or current holiday.

# Chapter 3 — Holidays

The Holidays tab lists public holidays from the current year and earlier. Holidays in later years are not listed yet. Each card shows the holiday's name, its date and its status.

- Holidays are loaded into the system in advance.
- Every one starts out **Closed**.
- A holiday's name and date are fixed. Holidays cannot be added or removed.
- But you can set the status for each one.

| Status   | Meaning                              |
| -------- | ------------------------------------ |
| Open     | Treated as a normal working day      |
| Half Day | Work takes place for part of the day |
| Closed   | A non-working day                    |

This allows your organisation to decide which public holidays are observed and which are treated as regular working days.

To change a holiday's status:

1. Open the options menu on that holiday's card. This works for today's and upcoming holidays (see below). With Read access, the menu is disabled.
2. Select **Modify**. The **Modify holiday** dialog opens.
3. Choose the new value in the **Status** field.
4. Tap **Save**. The button stays disabled until you pick a different status.

What happens next:

- The card updates straight away. A message reads _Holiday will be updated_.
- A **{{UNDO_SECONDS}}-second undo window** opens, exactly as on the Weeks tab. Tap **Undo** to reverse the change. The **Modify holiday** dialog reopens with the status you picked.
- While a change is waiting, that card's options menu is disabled.
- If saving fails, the old status comes back, a message gives the reason, and the dialog reopens with your choice.

**A change reaches further than one card**

- Changing a holiday's status applies to every future occurrence of that same named holiday already in the system. It is not only the card you changed.
- Example: marking this year's Christmas as **Open** also reopens every future year's Christmas that has already been generated. You do not need to update each year individually.
- Past dates are never affected.

**Changing a holiday late**

- A holiday can still be changed on the day itself.
- Once its date has passed, it cannot be changed. Its card's options menu is disabled.

**Other effects**

- Setting a holiday to **Closed** or **Half Day** also cleans up existing leaves and closures. This covers the date of every occurrence that was changed.
- See 6.2 for exactly what is removed or converted.
- A public holiday set to **Closed** is available for **On Duty**. Other leave statuses and closures require an available date.

## 3.1 Searching and Sorting

Press **Enter** to search. A record appears if any word or quoted phrase matches one of its searchable fields. Use double quotes for a phrase such as **"night shift"**. The sort arrow applies to both the list and search results. Holidays can be found by their name, status, weekday or date, including month name, month number and year.

| Choice     | Result                            |
| ---------- | --------------------------------- |
| **Newest** | Shows the latest holidays first   |
| **Oldest** | Shows the earliest holidays first |

When there is nothing to show, the tab reads _Nothing here yet_.
