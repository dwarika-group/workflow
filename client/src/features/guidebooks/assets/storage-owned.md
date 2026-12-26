# Chapter 1 — Overview

The Storage section has two tabs: **Owned** and **Received**.

| Tab          | Icon          | What it shows                                                      |
| ------------ | ------------- | ------------------------------------------------------------------ |
| **Owned**    | Folder        | The files you uploaded. Only you can rename, share or remove them. |
| **Received** | Shared folder | Files that colleagues have shared with you.                        |

The list waits for current data on first load, so old or duplicate cards do not appear briefly. More cards load as you scroll down.

Each card shows:

- an icon for the type of file, such as an image, a video, a PDF or a spreadsheet;
- the file name;
- the file size;
- the **date chip**, with the day the file was uploaded;
- the **status chip**, which reads _Private_ when nobody else can open the file, _Shared_ once you share it with a colleague, and _Public_ while its public link is on.

**Your storage limit** is set by an admin in Employees (3.10), and it can never be more than the organisation maximum. Every file you upload counts towards it. Files shared with you do not. The **Storage** item in the menu shows how much you've used out of it, such as _0.7/2 GB_.

The lists update live. When you upload, rename, share or remove a file, or when a colleague shares a file with you, your screen changes without a refresh. An empty **Owned** tab reads **Nothing here yet** and _Tap + or drop files to upload_.

Each card on **Owned** has an options menu:

| Option       | When it appears        | Access needed |
| ------------ | ---------------------- | ------------- |
| **Preview**  | Files the app can open | Storage on    |
| **Marker**   | Always                 | Storage on    |
| **Rename**   | Always                 | Storage on    |
| **Download** | Always                 | Storage on    |
| **Share**    | Always                 | Storage on    |
| **Remove**   | Always                 | Storage on    |

Who can do what:

| Action                            | Access needed              |
| --------------------------------- | -------------------------- |
| Upload, search and download files | Storage switched on        |
| Rename, share or remove a file    | Storage on, and you own it |
| Download a file shared with you   | Storage on for its owner   |

# Chapter 2 — Uploading Files

## 2.1 Choosing Files

Tap the **+** button (_Upload files_) to pick files from your device, or drag files onto the **Owned** tab. While you drag, the tab is covered by a **Ready to upload** screen with a picture and _Release to add your files_. Folders cannot be dropped.

- You can upload up to **10 files** at once.
- Each file can be up to **5 GB**.
- Any type of file can be uploaded. It is stored exactly as it is, with no compression.

## 2.2 Storage Limit

If the files need more space than you have left, nothing is uploaded and a notice explains why:

- for example, _Only 2.1 GB left._
- when no space is left at all, _Storage is full._

The server checks your space again when the files arrive. If it is full by then, the upload is refused with the same message and nothing is saved.

## 2.3 Undo

Each file appears at once in the **Owned** tab, with its options greyed out. A **{{UNDO_SECONDS}}-second undo window** opens with the notice _Files will be uploaded_. Tap **Undo** to cancel, and the cards disappear.

- When the window closes, the files upload. Uploads need an internet connection.
- If the upload fails, the cards disappear and an error message appears.
- Your space left updates as soon as the upload finishes.

# Chapter 3 — Managing a File

## 3.1 Rename

Select **Rename** to open the **Rename file** form.

- The **Name** field can be up to 100 characters.
- Only the name shown in the app changes. The stored file stays the same.
- Downloads always use the current name.

Tap **Save**. A **{{UNDO_SECONDS}}-second undo window** opens with the notice _File will be renamed_. Tap **Undo** to keep the old name.

## 3.2 Download

Select **Download** to save the file to your device. The notice _File will be downloaded_ appears while it downloads. The file is saved under its current name.

If the download fails, the message _Failed to download file_ appears.

## 3.3 Share

Select **Share** to open the **Share file** form.

- Pick colleagues in the **Recipients** field. Only active employees who have Storage switched on are listed.
- Remove a colleague from the field to stop sharing with them.
- People you share with can only view and download the file. They cannot rename, share or delete it, and they cannot see who else it is shared with or its public link.
- A colleague can remove themselves from the share. They leave the **Recipients** field at once, even while your **Share file** form is open, and the chip turns _Private_ when nobody is left and the public link is off.
- Files they receive do not count towards their storage.

Tap **Save**. A **{{UNDO_SECONDS}}-second undo window** opens with the notice _File sharing will be updated_.

## 3.4 Public Link

Turn on **Public Link** in the **Settings** section of the **Share file** form. The **File Link** field appears.

- Tap the copy button next to **File Link** to copy it.
- Anyone with the link can download the file, even without signing in.
- Turn **Public Link** off to stop the link working. Turning it on again brings the same link back.

## 3.5 Marker

Select **Marker**, under **Preview** in the menu, to open a list of colours, then pick one. The list scrolls when it doesn't fit. The circle behind the file's icon takes that colour, so you can spot and group files at a glance.

- The colours are the same as for blueprint steps, numbered **C-1** to **C-250**, with **Default** at the top. The current colour is highlighted in the list.
- Hover over a marked file's circle to see its code, such as **C-100**.
- Pick **Default** to take the marker off. The circle goes back to the app's own colour.
- A **{{UNDO_SECONDS}}-second undo window** opens with the notice _Marker will be changed_. Tap **Undo** to keep the old colour.
- The marker is yours only. People you share the file with don't see it.

## 3.6 Remove

Select **Remove** and confirm with **Yes** in the dialog (_Do you really want to remove this file?_).

A **{{UNDO_SECONDS}}-second undo window** opens with the notice _File will be removed_. Tap **Undo** to bring the card back. When the window closes, the file is removed for good, for you and for everyone it was shared with. Its space is freed at once.

## 3.7 Preview

Select **Preview** to open the file inside the app. It shows only for files the app can open, such as photos, videos, audio, PDFs, Office files, text, code and notebooks.

- The preview has no options menu. Use **Download** on the card to save the file.
- If the file cannot be loaded, the message _Failed to load file_ appears.

# Chapter 4 — When Storage Is Turned Off

Storage can be switched off for an employee in Employees (3.10), and an employee can be deactivated. Either way:

- Nothing is deleted. Files, their names and their sharing settings are all kept.
- The owner's Storage module is hidden.
- Colleagues still see the owner's files in their **Received** tab, but the cards are greyed out and marked **Unavailable**. They cannot be downloaded.
- Public links stop working.

When Storage is switched back on, everything works again exactly as before, including shares and public links.

# Chapter 5 — Searching and Sorting

Type up to 50 characters in **Search owned files…** and press **Enter**. The results follow the tab you’re viewing. Clear the search box to return to the regular list.

A record appears if any word or quoted phrase matches one of its searchable fields. Use double quotes to keep a phrase together, as in **"quarterly report" pdf**. An unclosed quote groups the rest of the query, and empty quotes are ignored.

Search by file name, file type, upload date or people. On **Owned**, people are the colleagues you shared the file with, matched by name, designation or department. Type **Private**, **Shared** or **Public** to find files by their status chip. To find files by marker, type its number, such as **20**, or its full code, such as **C-20**. Either way, files whose name or date also matches **20** show up too. Date terms include weekday, day of the month, month name, month number and year.

Use the arrow in the search bar to switch between **Newest** and **Oldest** for the list and search results. The app remembers your choice. Files are ordered by the date they were uploaded.
