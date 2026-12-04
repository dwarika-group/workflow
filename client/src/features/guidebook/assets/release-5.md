# Chapter 1 — About This Release

- Get a message with the full task name when someone assigns you a Checklist task.
- Get one reminder every three hours with your total pending tasks from Checklists and Chainlists.
- Recognize task reminders, assignments, broadcasts and birthday greetings from their email subjects.
- See cards in a single full-width column on phones, including wider phone models.
- Record yesterday’s work, keep cards in the selected order and find new Checklist assignments in an open search.
- Copy form answers in Workspace, drag the Timeline header and see row numbers in Performance.
- See the top active employees on the Performance Leaderboard and review pending or late tasks in Disputes. Both views use the same card layout.
- Open **Feedbacks** from the main menu when your organization provides a form. It follows the same access rules as Timeline and updates while open.
- Open forms from named Timeline step links and prefill answers from the Start card or linked steps.
- Sync your note when you finish editing, and cancel the offline lock if you need more time.

---

# Chapter 2 — Task Notifications

Checklist assignments now notify the person who will do the task. Chainlist step alerts show the step name and row number, such as **Assigned: Purchasing of Depot: Check receipt: #31.** Turn off **Task Reminders** in an employee’s settings to stop both assignment alerts and pending task reminders for that employee.

Pending task reminders now follow fixed times in the app’s time zone, from midnight and every three hours after that. They go out only during duty hours, even when some work is overdue. The single total leaves out completed tasks, including tasks waiting for verification. Unsent reminders expire at the end of their scheduled hour. The app reuses recent reminder counts and broadcast schedules until changes make them stale.

---

# Chapter 3 — Email Subjects

Look for **Task Reminder**, **Task Assigned** or **Happy Birthday** at the start of the subject. Broadcast emails show the broadcast number, such as **Broadcast #12**. Sign-in emails use **Signin OTP**. PIN verification emails use **Setup PIN**, **Forgot PIN**, **Change PIN** or **Remove PIN**. The organization name follows each subject.

---

# Chapter 4 — Phone Layout

Cards stack in a single column on phone-sized screens across the app, including Attendance and Performance. Each card uses the available width, so names and details have more room. On wider screens, cards still arrange into multiple columns when there’s space.


---

# Chapter 5 — Tasks, Dates and Search

- The six-month frequency is now called Semiannually.
- Repeating Checklist tasks can start on the 29th, 30th or 31st. Shorter months use their last day, and later months return to the chosen day when it exists.
- In Checklists, add a task in the previous, current, or next calendar month. A past task is already checked and verified when saved, including delegated tasks. Full-day leave and closures still block task entry.
- You can assign yourself a task outside your shift. Assignments to others for today still follow their duty hours.
- New and restored cards respect the current filters and order. Matching Checklist assignments appear in the open search, and checking a self-assigned task in Search shows a full tick.
- Add Timetable leaves and closures in the previous, current, or next calendar month. Each employee can have only one leave record per day, and each date can have only one closure. Existing past records stay protected from editing.
- Checklists and Timetables select today or the next available date. Closure cards show who declared the closure, and Timetables search includes statuses and full dates.
- Press **Enter** to search in Employees and Timetables. Employee pickers sort departments and names alphabetically. Broadcast lists wait for current data before first display.

---

# Chapter 6 — Chainlists and Performance

- Drag a Timeline step header with your mouse to scroll sideways. The question mark and its ring are blue for unplanned steps in Timeline and Workspace.
- Copy a single Timeline or Workspace answer with **Ctrl+A** or **Cmd+A** after selecting text within it. Timeline serial numbers, Checklist task names and Timetable notes can also be selected this way.
- For a single doer, the chip shows up to ten characters of their first name. Performance **Disputes** lists each Chainlist step with its row number, for example **#31: Check receipt**.
- The Performance **Leaderboard** adds up active employees’ daily points for the selected year. First place gets a gold medal beside their points, and returning employees keep the points they earned before deactivation.

---

# Chapter 7 — Note and Account

- Your note keeps a draft as you type and syncs when you leave editing. The cursor and selection disappear when you click away.
- A new line inherits the previous line’s alignment. Deleting an item in the middle of a numbered list keeps the remaining items numbered in order. Dividers and other blocks stay outside lists.
- Auto Lock follows activity on this device and checks the deadline when you reopen the app. Choose **Undo** to restart the timer or close the message to lock. Typing, scrolling or moving the mouse keeps you **Idle**. API activity shows you as **Online** for five minutes.
- Signing out stays in effect when you reload or reopen the app. The selected menu item shows a spinner for at least half a second, or until its request finishes. The other items remain available, and previews and edits have no extra wait.

---

# Chapter 8 — Behind the Scenes

- Cached records now use consistent fields for when they were created and updated.
- Signout checks that both the access and refresh tokens belong to the same session before revoking them.
- PIN OTP requests use the action names `SETUP`, `CHANGE`, `RESET` and `REMOVE`. OTP verification returns a single-use `verification` value for the matching action. PIN setup, change and reset take two matching numeric entries under `pin`.
- PIN messages now follow the sign-in wording. Account responses use `locked_at` when a PIN is configured and omit it otherwise. Unlock returns `locked_at`, and PIN removal returns a success message.
