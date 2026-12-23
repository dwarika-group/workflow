Write access to Attendance is required to open the **Devices** tab. Use it to add the devices employees check in on.

# Chapter 4 — Devices

The **Devices** tab lists every attendance device in the office. An attendance device is an Android phone running the Attendance app. Employees check in and out on it.

- It is visible only if you have write access to Attendance.
- There is a limit on how many devices you can add. Once you reach it, saving a new device fails with _Device limit reached._
- The **System** entry from the **Records** guide is not listed here. It cannot be removed or paired.
- When no device has been added yet, the tab reads _Nothing here yet_.

Each device card shows:

- the device's name;
- its time zone;
- the date it was added;
- a chip with the name of its country. A name longer than 10 characters is shortened; hover over it to see the full name.

Other things to know:

- Devices are listed in alphabetical order by name. Use the sort arrow to switch between A to Z and Z to A.
- Press **Enter** in the search bar to find a device by name, time zone, country or the date it was added. The sort arrow applies to search results too.
- More devices load as you scroll down.
- The options menu on each card lists **Preview**, **Modify** and **Remove**.
- While a change to a device can still be undone, its options menu is unavailable.
- Changes made on another phone or computer appear here on their own. An open dialog follows them, and it closes if the device is removed.

## 4.1 Adding a Device

1. Tap the **+** button. The **Create device** form opens.
2. Fill in the form. **Time zone** stays unavailable until you pick a **Country**. Then it selects the country's main time zone, which you can change.
3. Tap **Save**.

| Field           | Rules                                                                                 |
| --------------- | ------------------------------------------------------------------------------------- |
| **Name**        | 1 to 100 characters, for example _Front Gate Scanner_                                 |
| **Country**     | The country where the device is                                                       |
| **Time zone**   | Sets the device's clock. Opens once a country is picked and lists only its time zones |
| **Screensaver** | Optional. A name and an MP4 file per row, up to 10 rows (see 4.5)                     |

After you tap **Save**:

- The new card appears at once, and a **{{UNDO_SECONDS}}-second undo window** opens.
- Tap **Undo** to cancel. The card goes away and the form reopens with what you entered.
- When the window ends, the device is saved on the server.
- If saving fails, the card goes away and the form reopens with what you entered. A message tells you why, for example _Device limit reached._

Adding a device only creates its record. To start using it, pair a phone with it (4.2).

## 4.2 Previewing and Pairing a Device

1. Open the device's options menu and select **Preview**.
2. The **Preview device** dialog opens. Its **Name**, **Country**, **Time zone** and **Screensaver** rows are read-only. Tap the eye icon in a row to play its screensaver.
3. Below them is the device's QR code, with the setup steps beside it:
    1. Download the **Android app** on the device. Click the link to download the app file.
    2. Install the app and open it once done.
    3. Allow camera, location and storage access.
    4. Point the back camera at this QR code.
    5. Wait until all employees finish loading.

Good to know:

- The phone pairs with this device when it scans the QR code.
- The QR code renews itself every 5 minutes. Only the newest one works, and each code can be used once.
- While the QR code is loading, a spinner shows in its place. If it cannot be created, an error message shows instead and the app tries again on its own.
- A device can be paired with one phone at a time. The dialog warns: _Note: Pairing again disconnects the old device._ Scanning the QR code with another phone disconnects the phone that was paired before.
- Clicking **Android app** shows _Device app will be downloaded_. The link stays greyed out until the file is saved.
- If the app file cannot be downloaded, you see _Failed to download the device app_.

## 4.3 Modifying a Device

1. Open the device's options menu and select **Modify**.
2. Change the **Name**, **Country**, **Time zone** or **Screensaver** rows. Picking another country selects its main time zone.
3. Tap **Save**. The card shows the new values at once, and a **{{UNDO_SECONDS}}-second undo window** opens.
4. Tap **Undo** to put the old values back. The form reopens with your changes.

If saving fails, the old values come back and the form reopens with your changes.

## 4.4 Removing a Device

1. Open the device's options menu and select **Remove**.
2. Confirm.
3. The card goes away, and a **{{UNDO_SECONDS}}-second undo window** opens. Tap **Undo** to bring it back.

When the window ends, the device is removed together with its screensavers, and any phone paired with it is disconnected.

A device that already has attendance records cannot be removed. The card comes back and you see _Device has attendance records._

## 4.5 Screensavers

Screensavers are MP4 clips the paired phone plays while nobody is checking in. Each device has its own list.

1. In **Create device** or **Modify device**, type a name in a **Screensaver** row, for example _Welcome loop_.
2. Tap the upload button in the row and pick the file.
3. Press **Enter** to add another row. You can add up to 10 rows.
4. Tap **Save**. The rows and files are saved after the device.

| Rule     | Value                        |
| -------- | ---------------------------- |
| **Name** | 1 to 50 characters           |
| **File** | MP4 only, up to 300 MB       |
| **Size** | Exactly 1080 wide, 1920 high |

Good to know:

- A wrong file is refused at once with a message, for example _Screensaver must be 1080x1920_.
- While the rows load, the list reads _Loading screensavers..._ and **Save** waits until they are in.
- A row with a file shows an eye icon. Tap it to open the screensaver.
- The screensaver opens paused, with one **Play** button in the middle. Tap the button or the clip to play or pause. The button fades out while the clip plays.
- The options menu in that view lists **Download**, and **Remove** when the form can be changed. **Remove** takes the row out of the form until you tap **Save**.
- A file cannot be replaced. To change it, remove the row and add a new one.
- Every row needs both a name and a file. A row missing either shows a red star and blocks **Save**.
- Only one empty first row is allowed. It is left out when you save.
- Tap the red bin to remove a row. It is removed when you tap **Save**, with the usual undo window.
- The paired phone gets every change on its own: new rows, renames and removed rows.
- If a file fails to upload, the form reopens with that file waiting, so you can try again.
- A device created while offline is saved without its screensavers. Add them once you are back online.
