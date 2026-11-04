This guide shows you how to write, schedule, repeat and manage broadcast messages.

---

# Chapter 1 — Overview

The Broadcasts section has two tabs: **Scheduled** and **Sent**.

| Tab | What it shows |
| --- | --- |
| **Scheduled** | Broadcasts that are not delivered yet. They are either set for a future date and time, or still in the undo window after you wrote them. A repeating broadcast (2.4) also waits here until its first send. |
| **Sent** | Broadcasts that have gone out. A send-right-away broadcast moves here when its undo window closes. A scheduled one moves here the moment it is delivered. A repeating broadcast stays here after its first send, until you discontinue it (3.4). |

The Scheduled tab has a badge with the number of scheduled broadcasts in the list you are viewing.

- It follows the **Year** filter (Chapter 4).
- It is hidden when there are none.

Each card shows:

- who wrote the broadcast (name and designation);
- a one-line excerpt of the message;
- a date chip;
- a recipients chip.

**The date chip** reads, for example, *Thu Oct 1, 2026 at 09:00*.

- It shows when the broadcast was sent, or when it is scheduled to send.
- For a repeating broadcast, it shows the most recent send.
- It reads **Sending soon** while a send-right-away broadcast is still in its undo window.
- Hover over it to see which timezone the time is in.

**The recipients chip** reads **Everyone** or a count such as *3 recipients*. A repeating broadcast also shows its frequency, such as **Weekly**.

Use **Preview** (3.1) to read the full message.

The lists update live. When anyone writes, sends, withdraws or discontinues a broadcast, your screen changes without a refresh. An empty tab reads **Nothing here yet**. With write access, it also says *Tap + to create a broadcast*.

Who can do what:

| Action | Access needed |
| --- | --- |
| View both tabs, search, preview any message | Read access |
| Write, resend, withdraw or discontinue a broadcast | Write access |

Everyone with access to Broadcasts sees every broadcast in the list, not only the ones they wrote or received. Anyone with write access can withdraw or discontinue any of them.

---

# Chapter 2 — Composing a Broadcast

Tap the **+** button to open the **Create broadcast** form. It has:

- a **Recipients** field;
- a **Message** field;
- a **Settings** section with four switches: **Send to Everyone**, **Schedule for Later**, **Repeat Schedule** and **Send to family members**.

The **Save** button stays disabled until the form is complete.

## 2.1 Recipients

Pick one or more employees in the **Recipients** field.

- Active employees are listed by department.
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
- It can be at most **1000 characters**.
- **Save** stays disabled until the message is within both limits.

## 2.3 Schedule for Later

By default, a broadcast is sent as soon as the undo window closes. To send it at a set time in the future, turn on **Schedule for Later**. Three more fields appear.

| Field | Notes |
| --- | --- |
| Frequency | Shows **Once** and stays locked unless **Repeat Schedule** is on (2.4). |
| Date | Today or later. It cannot be more than 11 months ahead. |
| Time | One slot per hour (00:00 to 23:00), labeled with the app's timezone. |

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

- A check runs at the start of every hour. Your broadcast goes out at the beginning of the hour you chose.
- The server checks the schedule again when the broadcast is submitted, after the undo window closes (2.6). It rejects a date and time that has passed by then, even if the form allowed it.
- If that happens, the broadcast drops out of the list and an error message appears. The form reopens with your entries and **Schedule cannot be in past.** under the **Date** field.

## 2.4 Repeat Schedule

Turn on **Repeat Schedule** to send the same broadcast again and again at a fixed frequency.

Turning it on also:

- switches **Schedule for Later** on and locks it, because a repeating broadcast always needs a first send date and time;
- unlocks the **Frequency** field next to **Date** and **Time**. The default is **Daily**.

| Option | Meaning |
| --- | --- |
| Daily | Once every day |
| Weekly | Once every week |
| Fortnightly | Once every two weeks |
| Monthly | Once every month |
| Quarterly | Once every three months |
| Half-yearly | Once every six months |
| Annually | Once every year |

How repeats work:

- The first send goes out at the date and time you chose. Repeats are counted from that date.
- A repeating broadcast cannot start on the 29th, 30th or 31st of a month. Those days are greyed out in the **Date** picker once **Repeat Schedule** is on. Turning it on also clears a date that falls on one of them.
- The message goes out again each time a repeat is due, until you discontinue it (3.4).
- Every send, repeats included, goes out at the hour you picked, in the app's timezone. On a repeat's due date, the first hourly check at or after that hour picks it up.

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

After you tap **Save**, a **30-second undo window** opens with the notice *Broadcast will be scheduled*.

During the window:

- The broadcast appears in the Scheduled tab. It shows **Sending soon** as the date if it is a send-right-away broadcast. Otherwise it shows its scheduled date and time.
- Nobody else sees it yet.
- Only **Preview** is available on its card.
- Tap **Undo** to cancel it. The form reopens with your data filled in.
- If you have moved to another module by then, the app brings you back to Broadcasts first.
- If you dismiss the notice with its close button, the wait ends early and the broadcast is submitted straight away.

When the window closes, the broadcast is submitted:

| Type | What happens |
| --- | --- |
| Send right away | It goes out at once and moves to the Sent tab. |
| Scheduled | It waits in the Scheduled tab until its hour (2.3). |

If the server turns it down at that point, for example because the scheduled time has passed, the card disappears and an error message appears. The form reopens with your entries so you can fix them.

## 2.7 Delivery

When a broadcast goes out, each recipient gets the message text:

- on **WhatsApp**, at their registered phone number;
- by **email**, at their registered email address.

Family members (2.5) are reached on WhatsApp only.

Also:

- Each phone number is messaged at most once per send.
- Deactivated employees are skipped.
- The app does not track delivery person by person. **Sent** means the broadcast has gone out for delivery.
- A message that cannot be delivered is retried a few times, then dropped. The app shows no notice.

---

# Chapter 3 — Actions on Broadcasts

Open the options menu on a broadcast card to see its actions.

## 3.1 Preview

Select **Preview** from the options menu. After a short load, the **Preview broadcast** form opens. It is read-only and shows:

- the recipients (or **Send to Everyone**);
- the full message;
- the schedule it was set up with: date and time, plus the frequency for a repeating broadcast;
- whether **Send to family members** was on.

Tap **Close** to leave it. Preview works on both tabs with read access.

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
2. Confirm with **Yes** in the *Confirm action* dialog.
3. A **30-second undo window** opens with the notice *Broadcast will be withdrawn*. Tap **Undo** to bring the card back.
4. When the window closes, the broadcast is removed for everyone, for good.

If it cannot be withdrawn, the card returns and the reason is shown. For example, it may have gone out during the undo window, or someone else may have withdrawn it already.

What cannot be withdrawn:

- A broadcast that has already been sent.
- A repeating broadcast. Use **Discontinue** (3.4).

Broadcasts cannot be edited. To change a scheduled broadcast, withdraw it and write a new one. **Resend** fills in the recipients and message for you.

## 3.4 Discontinue

A repeating broadcast shows **Discontinue** in its options menu instead of Withdraw. Confirm with **Yes** in the dialog (*Do you really want to discontinue this rule?*).

| If the broadcast | What happens |
| --- | --- |
| Was already sent at least once | A **30-second undo window** opens with the notice *Broadcast repeat will be discontinued*. When it closes, no more repeats are sent. The broadcast stays in the Sent tab as a normal sent message. Only its frequency label disappears. Everyone's screen updates. |
| Is still in the Scheduled tab (not sent yet) | **Discontinue** cancels it completely, exactly like **Withdraw** (3.3). This includes the *Broadcast will be withdrawn* notice. |

---

# Chapter 4 — Searching and Filtering

Type in the search bar at the top (*Search broadcasts…*, up to 50 characters) and press **Enter**.

- The search runs on the server across all matching broadcasts, not only the ones already loaded.
- It covers only the tab you are on when you press **Enter**, with the **Order** and **Year** you have selected.
- If you switch tabs or change a filter, press **Enter** again to refresh the results.
- Clear the search box to go back to the normal list.

What it looks for:

- It ignores upper and lower case.
- It looks for your text anywhere in these:
  - the message;
  - the recipients' names;
  - the sender's name, designation, department, phone number and email address;
  - the date the broadcast was sent or is scheduled for.
- The date is searched as weekday, month and day, for example *thursday october 1*. So searching *october* or *thursday* works.
- A year such as *2026* does not match a date. Use the **Year** filter for that.
- A broadcast sent to **Everyone** has no named recipients to match.

To set filters, tap the **Filter results** button at the right end of the search bar. It is always available on this page. Then tap **Save**.

- Filters apply to the lists as well as to search.
- Your choices are remembered on this device.

| Filter | What it does |
| --- | --- |
| **Order** | **Newest** or **Oldest**. Broadcasts are ordered by the date on their card: when they were sent, or else when they are scheduled to send. |
| **Year** | From 2026 up to the current year. It means the year a broadcast was *written*, not the year it is sent. A broadcast written in December and scheduled for January appears under the earlier year. A repeating broadcast stays under the year it was created in. |
