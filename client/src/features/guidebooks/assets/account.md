Learn how to sign in, preview your profile, lock the app and open your note.

---

# Chapter 1 — Signing In

Each time you sign in, the app sends a one-time code, also called an OTP, to your phone.

## 1.1 Step One — Enter Your Phone Number

When you are not signed in, the **Welcome back** screen asks for your registered mobile number.

1. Type your number in the **Phone Number** field. Write it exactly as it was registered.
2. Tap the arrow button (**Continue**) at the end of the field, or press Enter.

Rules for the field:

- Only digits are accepted, from 4 to 15 of them.
- Anything else you type or paste is removed automatically.
- Do not add the country code. The country code selector on the left is not used to find your account.
- **Continue** stays disabled until you type at least 4 digits.
- If you press Enter too early, you see **Enter a valid phone number.**

Good to know:

- The app remembers your number on this device, so you do not have to type it every time. Signing out clears it.
- If the number is not in the system, you see an error under the field. Ask your organization's IT support which number is on record.
- Other problems, such as **Please check your connection.**, show at the top of the box. They replace the line **Enter your registered number.**

## 1.2 Step Two — Receive Your Code

Once your number is accepted, the app sends a **4-digit code**.

- It arrives on **WhatsApp**.
- It also arrives by **email**, if your account has one.
- The message shows your code and reminds you not to share it.

The screen changes to **Verify your identity**. It shows:

- your number, locked;
- four empty boxes for the code;
- a countdown, such as **Expires in 4:59**.

About the code:

- It works for **5 minutes** after it is sent.
- After that it expires. Request a new one (see 4.3).
- A new code cancels the old one. Always use the latest message.

## 1.3 Step Three — Enter the Code

Type the 4-digit code into the four boxes. Use one digit per box. The cursor moves on by itself. You can also paste the whole code into the first box or accept the code suggested by your device.

- The code is sent automatically after the fourth digit. Pressing Enter also works.
- You are signed in as soon as the code is accepted.

If the code is wrong:

- The boxes turn red and are cleared.
- The app shows **Incorrect OTP, try again.**
- You have **3 attempts**.
- After 3 wrong codes, the code is cancelled. You must wait **5 minutes** before you can ask for a new one (see 4.4).

To go back to the phone number screen, for example to fix a typo:

- press Esc, or
- press Backspace while the first box is empty.

---

# Chapter 2 — Your Session

After you sign in, the server sets how long your session lasts.

- You do not need to sign in again in that time unless you sign out. After **Signout**, reopening or reloading the app stays on the sign-in screen.
- This depends on your browser keeping its cookies. If you clear them, the session ends.

## 2.1 Automatic Sign-Out

When the server says your session has ended, the sign-in screen appears.

- While your session is valid, the app renews short-lived access automatically.
- Temporary request limits or server outages can delay renewal. Your existing session stays in place.
- If the app is open but idle, the sign-in screen appears the next time you do something that needs the server.
- App updates keep your current session. If you see a message that the app is updating, give it a moment and reload if the message stays.

If the sign-in screen appears unexpectedly, the cause is one of these:

- Your session expired.
- Your browser cleared its cookies.
- You signed out in another tab of the same browser (see 2.2).

Just sign in again. Your data is safe. If sign-in says your account is deactivated, see 4.2.

## 2.2 Session Across Devices

Your session belongs to the device and browser where you signed in.

| What you do                 | What happens                                   |
| --------------------------- | ---------------------------------------------- |
| Sign in on another device   | Your current session is not affected           |
| Sign out on one device      | You stay signed in on other devices            |
| Sign out in one browser tab | You are signed out of all tabs in that browser |

Tabs of the same browser share one session.

## 2.3 Your Access

Signing in also loads the access your organization gave you.

- The main menu shows only the modules you can use.
- Guidebooks is always shown.
- For each module, your access is **read** (you can view) or **write** (you can also create and change things).

If an administrator changes your modules while you are signed in, the app updates automatically. You do not need to sign out and in again. The module you have open reloads to match your new access.

## 2.4 Staying Up to Date

- Changes made by others, or by you on another device, appear by themselves. You do not need to refresh the page.
- If your connection drops, for example while your laptop sleeps, the app reconnects on its own. Each section then catches up on anything it missed.
- When you open a module, it loads the latest data.
- Opening another module closes any dialog you have open in the one you leave, except in Employees and Timetables. Save first if you want to keep what you typed.
- Changes still counting down in an undo toast are not affected. They finish as normal, and **Undo** still brings back the form.

---

# Chapter 3 — Signing Out

To sign out:

1. Open the main menu and find your name and photo at the bottom.
2. If you have a PIN, select your name or photo and choose **Signout**. If you have no PIN, use the red **Signout** button beside your name.

The same menu shows the build number and has **Preview** for your own employee record. You can use it even without access to Employees. On the lock screen, **Signout** also ends your session on this device.

After you sign out:

- You return to the sign-in screen.
- Your session is cleared from this device. This includes the phone number the app remembered.
- Other tabs of the same browser that have the app open are signed out too.

**Signout** is disabled while the app is still busy. That means either:

- a message is showing at the bottom of the screen, such as an **Undo** prompt; or
- your changes are still waiting to be sent to the server.

It works again when that finishes. If you close or refresh the tab during that time, your browser asks you to confirm.

---

# Chapter 4 — If You Cannot Sign In

Sign-in can fail for several reasons. This table helps you find the right section.

| What you see                                              | Section |
| --------------------------------------------------------- | ------- |
| **This number is not registered.**                        | 4.1     |
| **Your account has been deactivated.**                    | 4.2     |
| **Your OTP was expired.**                                 | 4.3     |
| **Too many incorrect OTPs.**                              | 4.4     |
| **Too many OTP requests.**                                | 4.5     |
| No code arrives                                           | 4.6     |
| **The app cannot reach the server right now.**            | 4.7     |
| **Your device clock is 3 minutes behind.** (or **ahead**) | 4.8     |
| **You have made too many requests recently.**             | 4.9     |

Some of these problems show a **Just a moment** window with a message and a countdown, such as **Trying again in 4:32.**

- You cannot close this window.
- It closes when the countdown ends. Reloading keeps the same end time.

## 4.1 Your Number Is Not Registered

The message **This number is not registered.** appears under the field. It means your number is not in the system.

1. Check that you typed the digits correctly, without the country code.
2. If the message stays, ask your organization's IT support to create an account with your number.

## 4.2 Your Account Has Been Deactivated

If your account is inactive, you cannot sign in, even with the right number. The message **Your account has been deactivated.** appears under the phone number field. Ask your organization's IT support to reactivate it.

If your account is deactivated while you are signed in:

- The app signs you out on every device.
- This happens straight away if the app is open and connected. Otherwise it happens on your next action.
- You do not have to wait for your session to expire.

## 4.3 The Code Expired Before You Used It

The code works for 5 minutes. The **Expires in** countdown shows how much time is left.

If you wait too long:

- The app takes you back to the phone number screen.
- It shows a message such as **Your OTP was expired.** You may also see **Your OTP code has expired.**
- Your number is already filled in. Press **Continue** to get a fresh code.

## 4.4 Too Many Incorrect Attempts

After three wrong codes:

- Your current code is cancelled.
- A 5-minute cooldown starts. You cannot request a new code until it ends.
- A **Just a moment** window shows **Too many incorrect OTPs.** and the time left.
- At zero, the window closes. You are back at the phone number screen and can start again.

How the limit works:

- The cooldown belongs to your phone number. Trying another device does not help.
- The countdown still shows if you reload the page.
- Wrong codes are counted per phone number.
- Wrong attempts expire five minutes after the first wrong code. A successful verification clears the count.
- Asking for a fresh code in between does not reset the count.

## 4.5 Too Many Code Requests

You can request up to **3 codes** per phone number in a five-minute window.

- The fourth request is refused. **Too many OTP requests.** appears in a **Just a moment** window with the time left.
- Only the newest code works. Once the countdown ends, you can request another.

## 4.6 Code Not Received

The code is sent by WhatsApp, and by email if your account has one. If it does not arrive:

- Check your internet connection.
- For WhatsApp: make sure it is installed, active, and not blocked on your registered number.
- For email: check your spam or junk folder.
- Wait a minute, then request the code again.

Remember:

- Every request counts towards the limit in 4.5.
- Only the newest code works. An earlier one stops working when you ask for a new one.

If the problem continues, contact your organization's IT support.

## 4.7 Network or Server Issues

The **Just a moment** window tells you what interrupted the connection. If a queued request cannot reach the server, the app keeps it and retries after reconnecting.

| Message                                        | What to do                                                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| **Please check your internet connection.**     | Reconnect your device to the internet.                                                                             |
| **The server is currently unavailable.**       | Wait for the app to retry. Contact your organization's IT support if it continues.                                 |
| **The app is updating and may need a reload.** | Give the update time to finish. Reload if the message stays. The restriction clears as soon as a request succeeds. |

## 4.8 Your Device's Clock Is Wrong

The app checks that your device's date and time are close to the server's.

- If they differ by more than a minute, a **Just a moment** window appears.
- It shows a message such as **Your device clock is 3 minutes behind.** (or **ahead**) and a 5:00 countdown.
- This can happen while you sign in, or at any time while you use the app.

To fix it:

1. Set your phone's or computer's date and time to update automatically.
2. Wait for the countdown to finish. Reloading keeps the remaining wait.

## 4.9 Too Many Requests

Apart from the sign-in limits above, each device can make only a limited number of requests to the server in five minutes.

- You usually reach this limit only after unusually heavy use.
- A **Just a moment** window appears with **You have made too many requests recently.** and a countdown.
- The countdown shows the time left in that five-minute window.

---

# Chapter 5 — Your Note

Your account includes a personal note. Use it for anything you want to keep close while you work.

- Only you can see it.
- It belongs to your account, not to one device. The same note appears wherever you sign in.

## 5.1 Opening the Note

| Where you are           | How to open it                                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Computer or wide window | Use the button at the far right of the top bar, beside your profile avatar. Its tooltip reads **Open note** (or **Close note** while the note is open). |
| Phone or narrow window  | Tap the **Open note** button at the far right of the top bar.                                                                                           |

- On a computer, the note sits in a panel on the right. The app remembers whether you left it open or closed.
- On a phone, the panel slides in over the page. Tap outside it to close it.

## 5.2 Writing in the Note

Tap into the text area and type. It shows **Take a note...** while it is empty.

- The app keeps a draft on this device while you type. Click or tap outside the note to sync it to your account.
- There is no save button.
- If you change the note on another device or tab, the new text appears here automatically.
- If that change arrives while you are typing, your draft stays in the editor.
- Files can't be dropped into the note. Dragging one over it shows a blocked cursor, and dropped text still goes in.

Formatting is explained in the Note guide.

---

# Chapter 6 — Locking the App

A PIN lets you lock the app without signing out. Your PIN is four digits. It belongs to your account, so it is the same on every device.

All PIN options are in the account menu. Select your name or photo at the bottom of the main menu, then open **Locking**.

- **Locking** opens beside the account menu. On a narrow screen, its options overlap part of the account menu so they fit on screen.
- Without a PIN, **Locking** shows only **Setup PIN**.
- With a PIN, it shows **Auto Lock**, **Change PIN** and **Remove PIN**.

## 6.1 Setting Up a PIN

1. Open **Locking** and choose **Setup PIN**.
2. The app shows **Sending your code…** and sends a 4-digit code to your phone, as when you sign in.
3. On **Verify your identity**, enter the code. The **Expires in** countdown shows how long it works.
4. On **Set your PIN**, type four digits in the first row.
5. Type the same four digits again under **Re-enter your PIN.**

Good to know:

- Your PIN boxes show dots instead of digits.
- If the two rows differ, you see **PINs do not match.** The second row is cleared so you can try again.
- After the code is accepted, you have five minutes to finish. Otherwise you see **Your OTP code has expired.** Start again.
- Press Esc to cancel at any step.
- The app stays unlocked on this device once your PIN is set.

After you set a PIN:

- The red **Signout** button beside your name becomes a **Lock** button.
- **Signout** moves into the account menu.
- Other devices where you are signed in lock. They need your new PIN.

## 6.2 Locking and Unlocking

To lock straight away, select the **Lock** button beside your name. The app can also lock by itself (see 6.5).

While the app is locked:

- The lock screen shows **Welcome back** and **Enter your PIN.**
- The app bar and workspace are hidden.
- Every tab of this browser is locked.

To unlock, type your PIN. It is checked as soon as you enter the fourth digit. Pressing Enter also works.

If the PIN is wrong:

- You see **Incorrect PIN, try again.** and the boxes are cleared.
- After three wrong PINs, a **Just a moment** window shows **Too many incorrect PINs.** and a countdown.
- The wait ends five minutes after your first wrong PIN. Wrong PINs count for your account on every device.
- You cannot close the wait window. Reloading keeps the same end time.

The lock screen also has two links:

| Link        | What it does                                                          |
| ----------- | --------------------------------------------------------------------- |
| **Forgot**  | Resets your PIN with a code sent to your phone (see 6.3).             |
| **Signout** | Signs you out on this device. You then sign in again with your phone. |

## 6.3 Changing, Resetting or Removing Your PIN

Each of these asks for a fresh code sent to your phone.

| What you want         | What to do                                                                                                                           |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Change your PIN       | Open **Locking** and choose **Change PIN**. Enter the code, then set and re-enter the new PIN. You see **PIN changed successfully.** |
| Reset a forgotten PIN | On the lock screen, select **Forgot**. Enter the code, then set and re-enter a new PIN. Press Esc to go back to the lock screen.     |
| Stop using a PIN      | Open **Locking** and choose **Remove PIN**. Enter the code. The PIN is removed and **Locking** shows **Setup PIN** again.            |

- A new or changed PIN locks your other devices until you enter it there.
- Removing your PIN unlocks the app on all your devices.
- While you are signed in and unlocked, the workspace stays visible behind these screens.

## 6.4 Codes for PIN Actions

PIN codes follow their own limits, separate from sign-in codes.

- You can request up to **3 codes** in five minutes for your account. This covers all PIN actions on all devices.
- The fourth request shows **Too many OTP requests.** in a **Just a moment** window.
- Only the latest code for that action on this device works.
- After three wrong codes, **Too many incorrect OTPs.** starts a five-minute wait.

## 6.5 Choose When Auto Lock Starts

1. Open your account menu after setting a PIN.
2. Open **Locking**, then **Auto Lock**.
3. Select a setting. A dot marks your choice. The app remembers it on this device, even after you sign out.

| Setting       | When the lock warning starts                                                                  |
| ------------- | --------------------------------------------------------------------------------------------- |
| Disabled      | Never. Auto Lock is off. You can still lock manually.                                         |
| When Idle     | After 5 minutes without activity on this device.                                              |
| When Offline  | After 15 minutes without activity on this device.                                             |
| Offline + 15m | 15 minutes after this device goes offline (30 minutes without activity). This is the default. |
| Offline + 45m | 45 minutes after this device goes offline (60 minutes without activity).                      |

How activity is counted:

- Typing, clicking, tapping, scrolling or moving the mouse resets the timer.
- Activity in any tab of this browser counts.
- Activity on another device does not count for this one.

When the time is up, a message reads **Lock screen will be enabled**.

- Keep working in the app to dismiss it.
- Choose **Undo** to start the timer again. If the app cannot record this, you see **Failed to record lock undo**.
- Select **×** to lock straight away.
- If you do nothing, the app locks when the message ends.

If you return to the app after the warning would have ended, the app is already locked. Enter your PIN. This can happen even while you are active on another device.

## 6.6 Your Online Status

The app shows you as **Online**, **Idle** or **Offline**.

- A successful request made while using the app shows you as **Online** for five minutes.
- After that, typing, scrolling or moving the pointer keeps you **Idle**.
- After 15 minutes without activity, you appear **Offline**.
