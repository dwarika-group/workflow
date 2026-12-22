Write access to Attendance is required to open the **Devices** tab. Use it to add the devices employees check in on.

# Chapter 4 — Devices

The **Devices** tab lists every attendance device in the office.

- It is visible only if you have write access to Attendance.
- You can add up to 100 devices. At the limit, the **Create device** form shows _Device limit reached._ and **Save** stays unavailable.
- The **System** entry from the **Records** guide is not listed here. It cannot be removed.
- When no device has been added yet, the tab reads _Nothing here yet_.

Each device card shows:

- the device's name;
- its time zone;
- the date it was added;
- a chip with the name of its country. A name longer than 10 characters is shortened; hover over it to see the full name.

Other things to know:

- Use the search bar to find a device by name, time zone, country or the date it was added.
- More devices load as you scroll down.
- The options menu on each card lists **Preview**, **Modify** and **Remove**.
- While a change to a device can still be undone, its options menu is unavailable.
- Changes made on another phone or computer appear here on their own. An open dialog follows them, and it closes if the device is removed.

## 4.1 Adding a Device

1. Tap the **+** button. The **Create device** form opens.
2. Fill in the form. **Time zone** stays unavailable until you pick a **Country**. Then it selects the country's main time zone, which you can change.
3. Tap **Save**.

| Field         | Rules                                                                                 |
| ------------- | ------------------------------------------------------------------------------------- |
| **Name**      | 1 to 100 characters                                                                   |
| **Country**   | The country where the device is                                                       |
| **Time zone** | Sets the device's clock. Opens once a country is picked and lists only its time zones |

After you tap **Save**:

- The new card appears at once, and a **{{UNDO_SECONDS}}-second undo window** opens.
- Tap **Undo** to cancel. The card goes away.
- When the window ends, the device is saved on the server.
- If saving fails, the card goes away and the form reopens with what you entered. A message tells you why, for example _Device limit reached_.

## 4.2 Viewing and Modifying a Device

**Preview**

- Open the device's options menu and select **Preview**.
- The **Preview device** dialog opens, read-only.
- It shows the device's QR code with the setup steps beside it:
    1. Download the **Android app** on the phone.
    2. Install the app and open it once done.
    3. Allow camera, location and storage access.
    4. Point the back camera at this QR code.
    5. Wait until all employees finish loading.
- The QR code changes every 5 minutes. Only the newest one works.

**Modify**

1. Open the device's options menu and select **Modify**.
2. Change the **Name**, **Country** or **Time zone**. Picking another country selects its main time zone.
3. Tap **Save**. The card shows the new values at once, and a **{{UNDO_SECONDS}}-second undo window** opens.
4. Tap **Undo** to put the old values back.

If saving fails, the old values come back and the form reopens with your changes.

## 4.3 Removing a Device

1. Open the device's options menu and select **Remove**.
2. Confirm.
3. The card goes away, and a **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to bring it back.

A device that already has attendance records cannot be removed. The card comes back and you see _Device has attendance records_.
