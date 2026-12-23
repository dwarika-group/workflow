Use **Projects** to start a workflow from a Blueprint and set who can access it. After creating a project, open it in Chainlists **Timeline**.

# Chapter 6 — Projects

Tap the **+** button on the Projects tab to open **Create project**. You can make one or more projects at once.

First pick the **Blueprint**. The list offers only blueprints that no other blueprint links to. An existing project can keep using its blueprint after another blueprint links to it.

Then fill in one row per project. Each row asks for:

| Field         | Details                                                                                                                                            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Start No.** | The row number the project's first timeline entry will use. From 1 to 999,999. It defaults to 1. Later entries number up from there automatically. |
| **Name**      | 1 to 100 characters.                                                                                                                               |

Adding rows:

- Press **Enter** in the Name field to add another row.
- You can add up to 100 in one submission.
- The trash button on a row removes it.

Managing projects:

- Each project card shows the project's name with its blueprint's name beneath it.
- Use the card's options menu to open **Forms**, **Modify** or **Remove** the project.
- The blueprint and start number cannot be changed afterward.
- Removing a project asks "Do you really want to remove this project?".
- It then permanently deletes all of its timeline entries and their uploaded files.
- It also removes any repeating chaintask schedules that were producing entries for it (the **Repeating** guide).

**Modify** opens **Modify project**. There you can rename the project and set **Doer Access**.

| Doer Access                | Meaning                                                                   |
| -------------------------- | ------------------------------------------------------------------------- |
| **Everyone** (the default) | Every doer on the blueprint's chain is treated as a doer of this project. |
| **Whitelist**              | Limits that to the doers you pick.                                        |
| **Blacklist**              | Leaves out the doers you pick.                                            |

The **Doers** list:

- It appears when you choose Whitelist or Blacklist. Select at least one doer.
- It offers the doers of the blueprint's own steps.

People that Doer Access leaves out:

- no longer see the project in Chainlists, unless they have write access to Chainlists;
- lose its tasks from their Workspace;
- no longer have it counted toward their Performance figures.

**Entry limit**

A project can hold up to **100,000 entries per blueprint**. Each blueprint in the project's chain gets its own allowance.

Once a project is full, nothing more can be added for that blueprint. These are refused:

- a **Form submit**;
- a public-form or API submission;
- a repeating rule;
- a Link step that would spawn an entry;
- a Restart (Duplicate).

The message reads: "Blueprint entry limit reached."

## Form Settings

**Form settings** requires **Pipelines write** access, the same permission as **Modify project**. Open the project card’s **Forms** submenu and select a blueprint. Blueprint names longer than 15 characters are shortened with an ellipsis in this submenu. It controls how the project's blueprint form can be submitted, from inside the app or from outside it.

Select each independent form from the **Forms** submenu. Each form has its own settings and its own share link. Adding or removing a Link step, changing its **Independent Form** setting, or renaming a blueprint updates the **Forms** submenu while Undo is available. Connected users see the update after it saves.

| Toggle                         | What it does                                                                                                                                                             |
| ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Accept Internal Responses**  | Off by default. Allows signed-in users to open and submit the form in the app, including from **Feedbacks**.                                                             |
| **Accept External Responses**  | Off by default. Allows opening the public form in a browser and sending responses through the public link or its API.                                                    |
| **Password Protect Responses** | Off by default. Its text reads "Require users to enter a password to open and submit the form". When it is on, anyone opening or submitting the form needs its password. |

The response switches are independent. A form checks whether it accepts responses for the way you opened it, then checks its limits, then asks for its password if one is set.

Turn on **Limit Responses** to close the form at a serial number, after a future date, or whichever comes first. It shows a **Serial Number Limit** and a **Date Limit**. The defaults are the next serial number the project's Timeline would use, and tomorrow’s date. The serial number limit includes that submission. A **Date Limit** includes the selected day in the app’s time zone. Clear one field to use the other limit on its own. An open public form updates when another response arrives or when form settings change. Removing a limit reopens the form if it accepts responses and any password requirement is satisfied.

About **Password Protect Responses**:

- Turning it on fills in a random 10-character password with small letters, capital letters and numbers. Keep it or type your own.
- Clearing the password shows "Password is required." under the box, and **Save** stays off until you enter a valid password.
- Turning it off removes the password.
- Save or replace a password while connected. The app does not retrieve a saved password.
- Switching external responses off or on does not change it.

When you save a change:

- You see the undo toast "Form settings will be updated".
- **Undo** reopens the dialog with your draft. The project’s options menu stays disabled while its change is pending. After saving, open settings and internal and public forms update live.

**General** contains the switches, limits and password. Turning on password protection or response limits reveals the corresponding fields with an animation. **Web hook** contains the read-only link, API URLs, password header and JSON example.

On either tab, a successful copy shows a circular two-tone check mark and disables that copy button for three seconds.

| Item                                                                 | What it is                                                                                                                                                                                                                                                                                                                                                                               |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Password**                                                         | Shown while **Password Protect Responses** is on. It starts as a random 10-character password with small letters, capital letters and numbers. You can type your own: 5 to 300 letters, numbers or symbols, with no spaces. While setting a new password, use the eye icon to show or hide it, or copy it before saving. Reopen the settings to replace or disable an existing password. |
| **Form Link**                                                        | A read-only link to the public submission page, with a copy button. Anyone with the link can fill in and submit the form without signing in, unless it is password protected. It is ideal for sharing with people outside the app.                                                                                                                                                       |
| **Submission Endpoint POST**                                         | A read-only URL for the same submission, offered as a plain `POST` endpoint with no sign-in. Use it to connect the form to an external tool, script or app that should submit entries by itself.                                                                                                                                                                                         |
| **Photo Upload Endpoint POST** and **Document Upload Endpoint POST** | Read-only URLs for sending files to a `photos` or `documents` field.                                                                                                                                                                                                                                                                                                                     |
| **Header**                                                           | Shown while the form is password protected. The header every request must carry, in the form `X-Form-Password: <password>`, with a copy button. The header shows a placeholder for an existing password. Replace the placeholder with the password in your integration.                                                                                                                  |
| **Body JSON**                                                        | A read-only example of the data the endpoint expects. It is generated from the blueprint's current form. Copy it as a starting template for an integration.                                                                                                                                                                                                                              |

**Using the Submission Endpoint**

- Send the body as JSON. It is an array with one item per field.
- Each item's `label` must match the field's label exactly.
- The same **Required**, length and pattern rules apply.
- A rejected submission comes back with a message that lists what is wrong.
- If the form is password protected, send the password in the `X-Form-Password` header. The upload endpoints need it too.
- Without it, the request is refused with "Password is required.". With a wrong one, it is refused with "Password is incorrect.".

**Using the upload endpoints**

- Post the files as multipart form data, under the name `files`. You can send up to 10 per request.
- The response lists the URLs of the stored files.
- Put those URLs in that field's `data` when you submit.

**Body JSON** shows one item per field, each with its `label` and `data`.

## Find an entry

Search by project or blueprint name, starting number, doer name, designation, department, or date. Press **Enter** to run the search. A record appears if any word or quoted phrase matches. Use quotes for a phrase or type a year such as `2026`.

Use the arrow in the search bar to switch between **Ascending** and **Descending** by name in the list and search. Scroll down to load more cards. An open search refreshes when you reconnect.

When the tab has nothing to show, it reads **Nothing here yet**. With write access, the hint reads "Tap + to create a project".

Write access is required to make changes. With read-only access, the **+** button is hidden and project option menus are disabled. If you choose **Undo** after modifying a project, the dialog reopens with your submitted name, access mode, and doer selection. You can save those choices again or edit them first.

Whitelist and blacklist changes preview in Chainlists while Undo is available. Once saved, employees who lose access no longer see the project’s tasks, Timeline, or Forms.
