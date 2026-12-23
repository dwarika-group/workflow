# Chapter 1 — Overview

The Broadcasts section has two tabs: **Scheduled** and **Sent**.

| Tab           | What it shows                                                                                                                                  |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| **Scheduled** | Messages waiting for their scheduled time or for the Undo countdown to end. Repeating messages wait here until they go out for the first time. |
| **Sent**      | Messages that have gone out. A repeating message stays here after its first send until you stop it (3.4).                                      |

The list waits for current data on first load, so old or duplicate cards do not appear briefly. The list includes broadcasts from any year. More cards load as you scroll down. Use search to find a particular year (Chapter 4). The **Scheduled** tab shows a badge with the number of broadcasts waiting to go out.

Each card shows:

- who wrote the broadcast (name and designation);
- the first line of the message
- the date and time
- who will receive it

**The date chip** shows the day, date and time.

- It shows when the broadcast was sent, or when it is scheduled to send.
- For a repeating broadcast, it shows the most recent send.
- It reads **Sending soon** while a send-right-away broadcast is still in its undo window.
- Hover over it to see which timezone the time is in.

**The recipients chip** reads **Everyone** or a count such as _3 recipients_. A repeating broadcast also shows its frequency, such as **Weekly**.

Use **Preview** (3.1) to read the full message.

The lists update live. When anyone writes, sends, withdraws or discontinues a broadcast, your screen changes without a refresh. An empty tab reads **Nothing here yet**. With write access, it also says _Tap + to create a broadcast_. With read access only, it says _Broadcasts will appear here_.

Each card has an options menu:

| Option          | When it appears                                    | Access needed |
| --------------- | -------------------------------------------------- | ------------- |
| **Preview**     | Always                                             | Read access   |
| **Resend**      | Always                                             | Write access  |
| **Withdraw**    | Scheduled tab, on a broadcast that does not repeat | Write access  |
| **Discontinue** | On a repeating broadcast, in either tab            | Write access  |

Who can do what:

| Action                                             | Access needed |
| -------------------------------------------------- | ------------- |
| View both tabs, search, preview any message        | Read access   |
| Write, resend, withdraw or discontinue a broadcast | Write access  |

Everyone with access to Broadcasts sees every broadcast in the list, not only the ones they wrote or received. Anyone with write access can withdraw or discontinue any of them.

# Chapter 2 — Composing a Broadcast

Tap the **+** button (_Create broadcast_) to open the **Create broadcast** form. It has:

- a **Recipients** field;
- a **Message** field;
- a **Settings** section with four switches: **Send to Everyone**, **Schedule for Later**, **Repeat Schedule** and **Send to family members**.

The **Save** button stays disabled until the form is complete. Tap **Cancel** to close the form without sending.

## 2.1 Recipients

Pick one or more employees in the **Recipients** field.

- Active employees are grouped by department. Departments and employees within them appear alphabetically.
- Type in the field to narrow the list by name, designation or department.
- Tick a department's checkbox to select or clear everyone in it at once.
- You need at least one recipient, unless you turn on **Send to Everyone**.

**Send to Everyone** does three things:

- It clears any recipients you picked.
- It hides the picker.
- It delivers the broadcast to every active employee.

Recipients are looked up each time the broadcast goes out:

- Employees who were deactivated by then are skipped.
- With **Send to Everyone**, employees who joined after you wrote the broadcast are included.

## 2.2 Message

Type the broadcast text in the **Message** field.

- It must be at least **50 characters**. Spaces at the start or end do not count.
- It can be at most **1000 characters**. Typing stops once you reach the limit.
- **Save** stays disabled until the message is within both limits.

## 2.3 Schedule for Later

By default, a broadcast is sent as soon as the undo window closes. To send it at a set time in the future, turn on **Schedule for Later**. Three more fields appear.

| Field     | Notes                                                                   |
| --------- | ----------------------------------------------------------------------- |
| Frequency | Shows **Once** and stays locked unless **Repeat Schedule** is on (2.4). |
| Date      | Today or later. It cannot be more than 11 months ahead.                 |
| Time      | One slot per hour (00:00 to 23:00), labeled with the app's timezone.    |

Default values:

- The date is today.
- The time is 09:00. If that has passed, it is the next hour still available.

If you pick today:

- Only hours later than the current time are offered.
- The list updates live. An hour that passes while the form is open drops off the list.
- If your chosen time is the one that just passed, a new default is picked for you.
- If no hours are left today, **Time** stays empty and **Save** stays disabled until you pick a later date.

Picking a future date shows all the hours again.

When it is sent:

- Your broadcast goes out at the beginning of the hour you chose.
- The server checks the schedule again when the broadcast is submitted, after the undo window closes (2.6). It rejects a date and time that has passed by then, even if the form allowed it.
- If that happens, the broadcast drops out of the list and an error message appears. The form reopens with your entries and **Schedule cannot be in past.** under the **Date** field.

## 2.4 Repeat Schedule

Turn on **Repeat Schedule** to send the same broadcast again and again at a fixed frequency.

Turning it on also:

- switches **Schedule for Later** on and locks it, because a repeating broadcast always needs a first send date and time;
- unlocks the **Frequency** field next to **Date** and **Time**. The default is **Daily**.

| Option       | Meaning                 |
| ------------ | ----------------------- |
| Daily        | Once every day          |
| Weekly       | Once every week         |
| Fortnightly  | Once every two weeks    |
| Monthly      | Once every month        |
| Quarterly    | Once every three months |
| Semiannually | Once every six months   |
| Annually     | Once every year         |

How repeats work:

- The first send goes out at the date and time you chose. Repeats are counted from that date.
- A repeating broadcast cannot start on the 29th, 30th or 31st of a month. Those days are greyed out in the **Date** picker once **Repeat Schedule** is on. Turning it on also clears a date that falls on one of them. If such a date still reaches the server, the form reopens with **Repeats cannot start on 29th–31st.** under the **Date** field.
- The message goes out again each time a repeat is due, until you discontinue it (3.4).
- Scheduled sends and repeats use the time you picked in the app’s time zone. If the server cannot check the schedule at that time, it tries again one minute later.

Where it appears:

- It waits in the **Scheduled** tab until its first send.
- Then it moves to **Sent** and stays there, with its frequency on the card.
- Its date chip always shows the most recent send.
- Each repeat goes to the recipients as they are at that moment (2.1).
- It cannot be withdrawn. Use **Discontinue** instead (3.4).

## 2.5 Send to Family Members

Turn on **Send to family members** to also message each recipient's family members. These are the Father, Mother, Spouse and Child rows on the employee's **Members** tab (see the Employees guide).

- Only members who have a phone number are messaged.
- They get the broadcast on WhatsApp only (2.7).
- Family members are included whether you picked recipients by hand or used **Send to Everyone**.
- They are not included for employees who have been deactivated.

## 2.6 Submitting

After you tap **Save**, a **{{UNDO_SECONDS}}-second undo window** opens with the notice _Broadcast will be scheduled_.

During the window:

- The broadcast appears in the Scheduled tab. It shows **Sending soon** as the date if it is a send-right-away broadcast. Otherwise it shows its scheduled date and time.
- Nobody else sees it yet.
- Only **Preview** works on its card. The other options are greyed out.
- Tap **Undo** to cancel it. The form reopens with your data filled in.
- If you have moved to another module by then, the app brings you back to Broadcasts first.
- If you dismiss the notice with its close button, the wait ends early and the broadcast is submitted straight away.

When the window closes, the broadcast is submitted:

| Type            | What happens                                        |
| --------------- | --------------------------------------------------- |
| Send right away | It goes out at once and moves to the Sent tab.      |
| Scheduled       | It waits in the Scheduled tab until its hour (2.3). |

If the server turns it down at that point, for example because the scheduled time has passed, the card disappears and an error message appears. The form reopens with your entries so you can fix them.

## 2.7 Delivery

When a broadcast goes out, each recipient gets the message text:

- on **WhatsApp**, at their registered phone number;
- by **email**, at their registered email address. The email subject shows the broadcast number, such as _Broadcast #12_.

Family members (2.5) are reached on WhatsApp only.

Also:

- Each phone number is messaged at most once per send.
- Deactivated employees are skipped.
- The app does not track delivery person by person. **Sent** means the broadcast has gone out for delivery.
- The app retries a failed delivery while the message is still queued. If it expires before delivery, it is skipped. The app does not show individual delivery results.

## 3.1 Preview

Select **Preview** from the options menu. The **Preview broadcast** form opens. It is read-only and shows:

- the recipients (or **Send to Everyone**);
- the full message;
- the schedule, if it was set up with one: date and time, plus the frequency for a repeating broadcast;
- whether **Send to family members** was on.

Tap **Close** to leave it. Preview works on both tabs with read access. If someone changes the broadcast while you are looking, the preview updates. If it is withdrawn, the preview closes.

## 3.2 Resend

Select **Resend** to open the compose form with these already filled in:

- the same recipients (or **Send to Everyone**);
- the message;
- the **Send to family members** setting.

The schedule and repeat settings are not copied. The form starts as a send-right-away broadcast, so set them again if you need them. You can change anything before you save.

Resend works on both tabs and needs write access.

## 3.3 Withdraw

Use **Withdraw** to cancel a scheduled broadcast before it is sent.

1. Open the options menu on the scheduled broadcast and select **Withdraw**.
2. Confirm with **Yes** in the _Confirm action_ dialog.
3. A **{{UNDO_SECONDS}}-second undo window** opens with the notice _Broadcast will be withdrawn_. Tap **Undo** to bring the card back.
4. When the window closes, the broadcast is removed for everyone, for good.

If it went out during the undo window, it can no longer be withdrawn. The card returns and the message _Broadcast has already been sent._ appears. If someone else withdrew it first, the card simply stays gone.

What cannot be withdrawn:

- A broadcast that has already been sent.
- A repeating broadcast. Use **Discontinue** (3.4).

Broadcasts cannot be edited. To change a scheduled broadcast, withdraw it and write a new one. **Resend** fills in the recipients and message for you.

## 3.4 Discontinue

A repeating broadcast shows **Discontinue** in its options menu instead of Withdraw. Confirm with **Yes** in the dialog (_Do you really want to discontinue this rule?_).

| If the broadcast                             | What happens                                                                                                                                                                                                                                                              |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Was already sent at least once               | A **{{UNDO_SECONDS}}-second undo window** opens with the notice _Broadcast will be discontinued_. When it closes, no more repeats are sent. The broadcast stays in the Sent tab as a normal sent message. Only its frequency label disappears. Everyone's screen updates. |
| Is still in the Scheduled tab (not sent yet) | **Discontinue** cancels it completely, exactly like **Withdraw** (3.3). This includes the _Broadcast will be withdrawn_ notice.                                                                                                                                           |

# Chapter 4 — Searching and Sorting

Type up to 50 characters in **Search broadcasts…** and press **Enter**. The results follow the Scheduled or Sent tab you’re viewing and can include broadcasts from any year. Clear the search box to return to the regular list.

A record appears if any word or quoted phrase matches one of its searchable fields. Use double quotes to keep a phrase together, as in **"night shift" operations**. An unclosed quote groups the rest of the query, and empty quotes are ignored.

Search by message, sender, named recipient or date. Sender and recipient searches match names, designations and departments. The sender’s phone number and email address also match. Date terms include weekday, day of the month, month name, month number and year. The creation, scheduled and sent dates are all searchable.

Use the arrow in the search bar to switch between **Newest** and **Oldest** for the list and search results. The app remembers your choice. Broadcasts are ordered by the sent date, the scheduled date or, when neither applies, the creation date.
