Write access to Attendance is required to open the **Devices** tab or use its management API. Use it to set up or maintain the fingerprint devices used for check-in.

# Chapter 4 — Devices

The **Devices** tab manages the physical BLE fingerprint hardware that records check-ins and check-outs.

- It is visible only if you have write access to Attendance.
- You can register up to 100 devices. The **+** button disappears when you reach the limit.

Each device card shows:

- the device's name;
- its MAC address (hover to see the serial number);
- the date it was added;
- a chip with the name of its country. A name longer than 10 characters is shortened; hover over it to see the full name.

Other things to know:

- Use the search bar to find a device by name, MAC address, serial number, Wi-Fi network name or country.
- The options menu on each card lists **Employees**, **Preview**, **Modify**, **Restore**, **Repair**, **Debug** and **Remove**.
- The **System** entry from the **Records** guide is not listed here. It cannot be removed.
- When no device has been added yet, the tab reads _Nothing here yet_.

## 4.1 Pairing a New Device

Before you start:

- Use a browser that supports Web Bluetooth.
- Switch the device on and keep it in range.

Steps:

1. Tap the **+** button. Your browser opens its Bluetooth device picker. It lists the attendance devices it can see.
2. Select the device. The **Create device** form opens and the app connects to the device.
3. Wait while the app reads the **Serial Number** and **MAC Address** from the hardware. These fields are read-only. They show a spinner until the connection works. **Save** stays unavailable until then.
4. Fill in the form.
5. Tap **Save**.

| Field              | Rules                                                                                                                                               |
| ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Name**           | 1 to 100 characters                                                                                                                                 |
| **Country**        | The country where the device is. Its time zone sets the device's clock. Pre-selected to match the app's own time zone (India if there is no match). |
| **Wi-Fi SSID**     | Up to 100 characters. Pre-filled with the strongest Wi-Fi network the device can see.                                                               |
| **Wi-Fi Password** | 5 to 300 characters. Has a show/hide toggle.                                                                                                        |

After you tap **Save**:

- The form closes and a **{{UNDO_SECONDS}}-second undo window** opens. Keep the device on and in range during this time.
- When the window ends, the app registers the device on the server.
- It sends the Wi-Fi details and connection details to the device over Bluetooth.
- The device restarts to apply them.
- Tap **Undo** to cancel. The form reopens with what you entered.

If anything fails, the registration is rolled back. You see _Failed to connect to device_. If the device is already registered, you see _Device already exists._

## 4.2 Viewing and Modifying a Device

**Preview**

- Open the device's options menu and select **Preview**.
- The **Preview device** dialog opens, read-only.
- No Bluetooth connection is made.

**Modify**

1. Open the device's options menu and select **Modify**.
2. Choose the device in your browser's Bluetooth picker.
3. The app connects and checks the device's identity before it lets you edit. If it does not match, you see _Device ID did not match_. The device must be on and in range.
4. In the **Modify device** dialog, change the **Name**, **Country**, **Wi-Fi SSID** or **Wi-Fi Password**.
5. Save. A **{{UNDO_SECONDS}}-second undo window** opens.
6. When the window ends, the new name and Wi-Fi details are sent to the device over Bluetooth. The record is updated on the server.

## 4.3 Managing Employees on a Device

1. Open the device's options menu and select **Employees**.
2. Complete the same Bluetooth connection and identity check.
3. An **Employees** dialog opens. It shows everyone currently enrolled on that device, live.

To enroll someone:

1. Pick them in the **Employee** picker. Employees who are already enrolled are not listed.
2. Tap the forward-arrow button.
3. Confirm.
4. Fingerprint enrollment starts on the physical device. The app waits up to a minute for it to finish.

To remove someone:

1. Tap the remove button on their row.
2. Confirm.
3. Their fingerprint record is deleted from the device over Bluetooth.

Rules:

- Enrollment is one employee at a time.
- You cannot close the dialog while an enrollment or removal is in progress.

## 4.4 Repair, Restore, and Remove

All three actions need your browser to connect to the physical device over Bluetooth. They do not run only on the server. So the device must be on and in range.

How they work:

1. You pick the device in the browser's Bluetooth picker.
2. The app checks that it is the right device.
3. Each action asks you to confirm first. None of them can be undone.
4. A live, terminal-style log of the Bluetooth exchange opens. You cannot close it until the action finishes.

| Action  | What it does                                                                                                                                               |
| ------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Repair  | Reformats the device's SD card, sends the device's on-screen images again, and tries to recover employee records from the device's own backup              |
| Restore | Replaces the device's current employee list with data from the device's backup                                                                             |
| Remove  | Resets the device to factory settings, then removes it from the system. This clears its Wi-Fi settings, employee list, stored punch data and fingerprints. |

When an action finishes, the device restarts.

- A successful run ends with a line such as _$ repair complete ✓_.
- If something goes wrong, the log ends with _! error: …_ instead. The device keeps its place in the list.

## 4.5 Debug

**Debug** shows the device's own log, live, in the same terminal-style view.

1. Open the device's options menu and select **Debug**.
2. Choose the device in your browser's Bluetooth picker.
3. The app connects and checks the device's identity before it opens the log. If it does not match, you see _Device ID did not match_. The device must be on and in range.
4. The **Debug device** dialog opens. It first shows the device's most recent log lines, then each new line as it happens. Long lines wrap to fit the dialog.
5. Close the dialog to stop. The app disconnects from the device.

- Nothing on the device changes. It keeps recording attendance as usual.
- The list shows the messages the device writes to its serial port, with a timestamp and log level.
- If the device's firmware is older than this feature, the log says _! device firmware has no live logs, update it first_.
- If the device switches off or goes out of range, the log ends with _! device disconnected_.
