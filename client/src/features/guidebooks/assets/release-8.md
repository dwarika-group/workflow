### Added

- A new **Storage** module gives each employee their own space for files, with an **Owned** tab for your own files and a **Received** tab for files colleagues shared with you.
- Tap **+** to pick files, or drag them onto **Owned** where a **Drop files to upload** frame shows. Folders can't be dropped. Upload up to 10 files at once, each up to 1 GB, of any type and without compression.
- An upload that is too big or needs more space than you have left is refused with a message, and nothing is uploaded.
- Uploaded files appear on **Owned** straight away, with their options greyed out until the upload finishes.
- Each file card shows a file-type icon, the name, the size, the upload date and a **Private**, **Shared** or **Public** chip.
- On **Owned**, each card's menu has **Preview**, **Rename**, **Download**, **Share** and **Remove**. Uploads, **Rename**, **Share** and **Remove** can be undone for a few seconds.
- In **Share file**, pick active colleagues with Storage switched on in **Recipients**. They can preview and download the file, and it doesn't count against their space.
- Turn on **Public Link** in **Share file** to get a **File Link** anyone can download from without logging in. Turning it off stops the link, and turning it back on brings back the same link.
- Cards on **Received** show the owner's name and a **Received** chip, and offer **Preview** and **Download**.
- If the owner's Storage is switched off or the owner is deactivated, their shared files turn grey, show **Unavailable** and their public links stop working. Nothing is deleted, and it all works again when Storage is switched back on.
- Search Storage by file name, file type, upload date or people, or type **Private**, **Shared**, **Public** or **Received**. One search covers both tabs.
- **Newest** and **Oldest** sorting works on both tabs, and lists update live on all your devices.
- In Employees, a new **Storage** permission has a **Size** menu with every whole GB from 1 GB up to the organisation maximum. Turning on **System Owner** keeps the size already chosen.
- An employee with Storage switched on shows a ring next to the profile photo in Preview and Modify, with the space used out of their size, such as _0.7/2 GB_. It turns red when no space is left. Your own ring updates as soon as an upload or removal finishes, on every device, and a new Storage size shows on the ring straight away, even while it can still be undone.
- New **Storage** guidebook chapters cover the **Owned** and **Received** tabs.

- File previews open Word documents page by page and PowerPoint presentations slide by slide.
- File previews open Excel and OpenDocument spreadsheets one sheet at a time, with merged cells and row and column headings. Large sheets show the first 500 rows and 50 columns.
- File previews open text, log, CSV, TSV, Markdown and RTF files, showing the first 2 MB. Markdown shows as formatted text.
- File previews open code and config files, such as scripts, web pages, JSON, YAML, SQL and files named **Dockerfile** or **Makefile**, with coloured highlighting.
- File previews open Jupyter notebooks, showing text cells, code cells and their outputs, including pictures and error messages.
- File previews play audio such as MP3, WAV, M4A, OGG and FLAC, and accept more photo (PNG, JPG, GIF, SVG, AVIF, BMP, ICO) and video (WebM, MOV, M4V) formats.
- With one file open, the arrow keys and **Page Up** / **Page Down** move between its pages, sheets or slides.

- Each attendance device has an **Enabled** or **Disabled** **Status**, next to **Name** in the device dialog, and the device list can be searched by status.
- A disabled device's preview shows **Device is disabled.** in place of the pairing QR code.

- Attendance devices suggest a likely match, with photo, name and designation, for employees who have not set up their face. **Confirm** starts a 5-second face setup that asks you to **Turn your head slowly in a circle**.
- A progress line fills around the camera frame during face setup, and finishing it records attendance with the usual greeting.
- Face setup starts again if the face leaves the frame or too few good shots are taken, and is cancelled when no face is seen for 10 seconds.
- Devices check the light on every scan and show one tip at a time, such as **Too much light behind you**, **There is glare on your face** or **Your face is too dark to scan**.
- Attendance devices play a success sound on check-in or check-out, a warning sound when a scan is already recorded, and an error sound when a face is not recognised.
- The device app icon has a themed version that follows the phone's wallpaper colours.

### Changed

- The **License** guide now lists the file preview libraries, every library of the attendance Device app, its face recognition models, and its font and sounds.
- In Broadcasts, **Scheduled** and **Sent** load, search and scroll their own pages separately.
- **Modify** menu items in Employees, Devices, Performance, Blueprints, Projects and Timetables have a new icon.
- Checklists **Assigned** and **Revision** messages are sent only during your duty hours, never on your leave days or when the office is closed, the same as Chainlists and task reminders.
- Checklists no longer send a message for tasks you assign to yourself, including repeating tasks.

- Previews of documents, text, audio and maps fill the full width. Photos and videos keep their own shape.
- Downloading from a preview keeps the file's own name, and links inside previewed documents and slides open in a new tab.

- In the **Employees** dialog, **Start Time**, **Working Hours** and **Break Duration** under **Office Timings** sit side by side on tablets and computers.
- Paired fields in dialogs line up in equal columns and stack one above the other on phones, including the small picker in front of a row, such as task priority in Checklists.
- Turning off **System Owner** for the last owner shows **At least one system owner must remain in the app** under the toggle straight away, and **Save** stays disabled.
- The Employees guidebook explains the **Storage** permission and its **Size** menu.

- Device cards in Attendance **Devices** are as wide as Employees cards. Their chip shows the status, and the country moves next to the time zone, for example "India · Asia/Kolkata".
- A disabled device is logged out at once and can't pair, send check-ins or load employees, photos or screensavers. Enabled again, it must be paired again.

- The Android attendance app is now called **Device**, with a new icon of a white attendance device on black. It installs as a separate app, so each tablet pairs again and the old **Attendance** app is uninstalled by hand.
- Devices mark attendance automatically only for employees who have finished face setup.
- Face matching is stricter: most scan frames must agree on one employee, with a clear lead over the next closest.
- Devices learn a new photo only after a very confident scan. Each employee keeps 1 profile photo, 30 setup photos and up to 69 learned photos, oldest learned first out.
- Devices speak more slowly in a slightly lower, better-quality voice, starting after the sound ends.
- Device messages and pairing refusal reasons no longer end with a full stop.
- The device screen is brighter during the screensaver than on the idle clock, and goes to full brightness when a face is in view.
- The coloured border around the device camera frame is thicker and scales with the screen size.

### Fixed

- The **Sent** tab in Broadcasts no longer looks empty when the first page holds only scheduled broadcasts.
- When saving a device fails and its dialog reopens, **Save** is available straight away.
- Screensaver videos on attendance devices fill the whole screen with no black bars.
- In the employee Preview, the **Start Time**, its time zone and dates such as **Date of Birth** can be selected and copied, like the phone number.

### Removed

- Attendance devices no longer show **Happy Women's Day** and **Happy Men's Day** greetings. The birthday greeting stays.

### Security

- Storage downloads are never cached by the browser and work only for the owner, people the file is shared with, or anyone with the public link.
- Previewed Word, RTF and slide files have scripts, embedded frames and unsafe links removed.
- Disabling a device ends its login straight away, so a lost or stolen scanner can be locked out without deleting it.
