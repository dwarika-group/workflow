The note supports rich formatting through a system called Markdown. You do not need any technical skill to use it.

- You type plain text with a few special characters.
- The app turns it into clean, organised content for you.
- If you would rather not type the characters, the toolbar at the top of the note adds most of them for you (see Chapter 10).

This guide goes through every feature with simple business examples. The last two chapters explain how the toolbar and typing shortcuts work, and how your note is saved and who can see it.

---

# Chapter 1 — Headings

Headings split your note into clear sections. They make it easy to find your way around.

To make a heading, start a line with one or more `#` symbols, then a space. Without the space (for example `#Title`), the line is shown as ordinary text.

| You type | You get |
| --- | --- |
| One `#` | The largest heading |
| Six `######` | The smallest heading |
| Level 4 | Looks like bold body text |
| Levels 5 and 6 | Slightly smaller than body text |

The more `#` symbols you use, the smaller the heading.

## 1.1 How to Write Them

```
# Meeting Title
## Agenda Item
### Sub-point
```

## 1.2 In Practice

# Q3 Business Review
## Financial Performance
### Revenue by Region

A good habit:

- Use a single `#` for the main title of your note.
- Use `##` for major sections.
- Use `###` for sub-sections inside those.

---

# Chapter 2 — Text Emphasis

Emphasis draws attention to words or phrases. This chapter covers:

- bold, italic, underline, strikethrough and highlight;
- superscript and subscript, for small raised or lowered text.

Keep the symbols tight against the text.

- `**deadline**` becomes bold.
- `** deadline **`, with spaces just inside the symbols, is shown exactly as typed.
- The same rule applies to italic and strikethrough.

## 2.1 Bold

Use bold for key terms, deadlines, or anything that must not be missed. Put two asterisks on each side of the text.

```
The deadline is **Friday 5pm**.
```

The deadline is **Friday 5pm**.

## 2.2 Italic

Use italic for titles of documents, names of projects, or a softer emphasis. Put a single underscore on each side of the text.

```
Please review the _Annual Strategy Report_ before the meeting.
```

Please review the _Annual Strategy Report_ before the meeting.

## 2.3 Underline

Use underline to highlight a name or label. Type the HTML underline tag around the text.

```
Escalate to <u>Sarah Connell</u> if unresolved.
```

Escalate to <u>Sarah Connell</u> if unresolved.

## 2.4 Strikethrough

Use strikethrough to show something that was changed or cancelled. The old text stays in the note.

```
Budget approved: ~~£40,000~~ £52,000 (revised).
```

Budget approved: ~~£40,000~~ £52,000 (revised).

## 2.5 Highlight

Use highlight to make a word or phrase stand out on a coloured background. For example, an item that is still waiting on someone. Type the HTML mark tag around the text.

```
Waiting for <mark>legal sign-off</mark> before we proceed.
```

Waiting for <mark>legal sign-off</mark> before we proceed.

## 2.6 Superscript and Subscript

- Use superscript for small raised text, such as ordinal endings or squared units.
- Use subscript for small lowered text, such as chemical formulas.
- Type the HTML sup or sub tag around the text.

```
Review due on the 1<sup>st</sup> of the month.

Water is H<sub>2</sub>O.
```

Review due on the 1<sup>st</sup> of the month.

Water is H<sub>2</sub>O.

## 2.7 Combining Styles

You can layer styles. For example, bold and italic together:

```
**_Do not share this document externally._**
```

**_Do not share this document externally._**

---

# Chapter 3 — Lists

Lists are the most useful tool in a work note. They turn a wall of text into something you can act on.

## 3.1 Bullet List

Use a bullet list for items where the order does not matter. Start each line with a `-` or `*`, then a space.

```
- Review contract terms
- Confirm budget sign-off
- Schedule kickoff meeting
- Notify stakeholders
```

- Review contract terms
- Confirm budget sign-off
- Schedule kickoff meeting
- Notify stakeholders

## 3.2 Numbered List

Use a numbered list when the order matters, such as steps in a process or a ranked list.

```
1. Submit the request form
2. Await approval from the line manager
3. Receive confirmation email
4. Proceed with onboarding
```

1. Submit the request form
2. Await approval from the line manager
3. Receive confirmation email
4. Proceed with onboarding

## 3.3 Task List

A task list turns each item into a checkbox.

- Use `- [ ]` for an open task.
- Use `- [x]` for a completed task.
- It is ideal for action items from a meeting.

The checkboxes are for display only. Clicking one does not tick it. To mark an item as done, click into the note and change `[ ]` to `[x]`.

```
- [x] Send agenda to all attendees
- [x] Book conference room B
- [ ] Prepare slide deck
- [ ] Collect feedback from department heads
- [ ] Share final report with leadership
```

- [x] Send agenda to all attendees
- [x] Book conference room B
- [ ] Prepare slide deck
- [ ] Collect feedback from department heads
- [ ] Share final report with leadership

## 3.4 Nested Lists

You can indent any list to show sub-items.

| Under a | Indent by |
| --- | --- |
| Bullet or task-list item | Two spaces |
| Numbered item | Three spaces. The number and its dot take up that much room. |

With only two spaces under a numbered item, the new item stays on the same level as the one above.

The **Indent** button in the toolbar adds two spaces to each selected line. Press it twice for a numbered item.

```
- Prepare for the annual review
  - Gather performance data
  - Draft the summary slide
  - Get sign-off from HR
- Communicate results
  - Schedule town hall
  - Prepare Q&A document
```

- Prepare for the annual review
  - Gather performance data
  - Draft the summary slide
  - Get sign-off from HR
- Communicate results
  - Schedule town hall
  - Prepare Q&A document

Numbered lists work the same way, with three spaces:

```
1. Prepare the report
   1. Collect figures
   2. Draft summary
2. Send for review
```

1. Prepare the report
   1. Collect figures
   2. Draft summary
2. Send for review

---

# Chapter 4 — Callouts

A callout sets a line of text apart from the rest of the note. Use it for important notices, decisions, or direct quotes.

Start the line with `>` and a space. In the toolbar, this is the **Blockquote** button.

## 4.1 A Decision or Resolution

```
> Decision: The project will proceed under the revised timeline agreed on 14 June.
```

> Decision: The project will proceed under the revised timeline agreed on 14 June.

## 4.2 A Warning or Notice

```
> This document contains confidential information. Do not distribute outside the organisation.
```

> This document contains confidential information. Do not distribute outside the organisation.

## 4.3 A Direct Quote

```
> "We need to move faster on this — the client is not happy." — M. Brennan, 18 June
```

> "We need to move faster on this — the client is not happy." — M. Brennan, 18 June

---

# Chapter 5 — Tables

Tables are good for comparing options, tracking statuses, or showing structured data clearly.

## 5.1 Basic Table

How a table is built:

- The first row is the header row.
- The second row is always a row of dashes. It tells the app that the first row is a header.
- Every row after that is data.

```
| Name          | Department  | Status    |
| ---           | ---         | ---       |
| Claire Hassan | Finance     | Active    |
| Marcus Webb   | Operations  | On leave  |
| Priya Nair    | HR          | Active    |
| Tom Gallagher | Legal       | Probation |
```

| Name | Department | Status |
| --- | --- | --- |
| Claire Hassan | Finance | Active |
| Marcus Webb | Operations | On leave |
| Priya Nair | HR | Active |
| Tom Gallagher | Legal | Probation |

Tips:

- Keep the same number of cells in every row.
- A row with fewer cells leaves blank cells.
- Any cell beyond the number in the header row is not shown.
- The columns share the width of the note equally. Long text wraps inside its cell. So a table works best with a few short columns.
- The **Table** button in the toolbar can start one for you (see Chapter 10).

## 5.2 Column Alignment

You can control how the text sits in each column. Add `:` characters to the separator row.

| Separator | Effect |
| --- | --- |
| `---` | Follows the note's alignment setting (see Chapter 10) |
| `:---` | Left-aligned |
| `:---:` | Centred |
| `---:` | Right-aligned |

This helps with number columns, which read better right-aligned.

```
| Item           | Units | Unit Cost | Total     |
| :---           | :---: | ---:      | ---:      |
| Office chairs  | 12    | £120.00   | £1,440.00 |
| Standing desks | 4     | £340.00   | £1,360.00 |
| Monitor stands | 16    | £45.00    | £720.00   |
```

| Item | Units | Unit Cost | Total |
| :--- | :---: | ---: | ---: |
| Office chairs | 12 | £120.00 | £1,440.00 |
| Standing desks | 4 | £340.00 | £1,360.00 |
| Monitor stands | 16 | £45.00 | £720.00 |

---

# Chapter 6 — Preformatted Text

Sometimes you need to write something exactly as it is, with no formatting. Examples are a reference number, an address, or a system code. Wrap the text in backticks to keep it exactly as typed.

## 6.1 Inline Reference

Use one backtick on each side for a short value inside a sentence.

```
The purchase order reference is `PO-2024-00871`.
```

The purchase order reference is `PO-2024-00871`.

## 6.2 Block Reference

Use triple backticks, each on its own line, for a longer block. Examples are an address or a word-for-word extract.

- Every line stays on its own line.
- Nothing inside the block is formatted.

````
```
Registered address:
14 Aldgate House
London
EC3N 1AL
```
````

It appears like this:

```
Registered address:
14 Aldgate House
London
EC3N 1AL
```

The **Code block** button in the toolbar adds the two backtick lines for you. Click on an empty line first, so the opening backticks start a line of their own.

---

# Chapter 7 — Dividers

A divider draws a horizontal line across the note. It separates one section from the next.

Type three dashes on their own line, with a blank line above and below.

```
---
```

It makes a clean break like this:

---

Use dividers to separate major sections of a long note. For example, between the pre-meeting briefing and the post-meeting action log.

The blank line above matters.

- Three dashes directly under a line of text turn that line into a heading. They do not draw a divider.
- The **Divider** button in the toolbar types the three dashes for you. It does not add the blank line.
- So press Enter twice after your text before you use the button.

---

# Chapter 8 — Links

To refer to a web address, you can show it as a named link instead of a long raw URL.

- Put the text the reader sees in square brackets.
- Put the address in round brackets straight after it.

```
[Company Intranet](https://intranet.company.com)
[Q3 Report on SharePoint](https://sharepoint.company.com/reports/q3)
```

[Company Intranet](https://intranet.company.com)

The link text makes the note easier to read than a pasted long URL.

Links in the note are for reference only:

- They are shown as coloured, underlined text.
- They cannot be clicked.
- The address itself is not shown. It stays in the text of the note, and you can see it when you click in to edit.
- A web address or email address typed on its own is shown in the same link style, with the same limits.

The **Link** button in the toolbar wraps the selected text as `[text](https://)`. You then type the address after `https://`.

---

# Chapter 9 — Line Breaks and Special Characters

Two small things catch most people out at first: how lines are broken, and how to show a symbol exactly as typed.

## 9.1 New Lines and Paragraphs

Pressing Enter once does not start a new line in the finished note. Lines typed one under the other run together on one line. They look separate only while you are editing.

To break them apart, use one of these:

| Method | Result |
| --- | --- |
| Leave one empty line between them | A new paragraph, with a small gap |
| End the first line with `<br>` | A new line with no gap |
| End the first line with two spaces | The same as `<br>`. The spaces are invisible. |

```
Venue: Boardroom 2<br>
Time: 10:30

Dial-in details to follow.
```

Venue: Boardroom 2<br>
Time: 10:30

Dial-in details to follow.

Each list item, heading and table row already starts on its own line. So this matters only for ordinary text and for quotes.

## 9.2 Showing Symbols as Typed

Some characters have a special meaning, such as `*`, `_`, `#` and `>`. To show one exactly as typed, put a backslash in front of it.

```
Use \*\*stars\*\* to mark bold text.
```

Use \*\*stars\*\* to mark bold text.

Text between angle brackets can look like a web-page tag, such as `<name>`. The app treats it as a tag, and it disappears from the finished note. To show it:

- put it in backticks, like `` `<name>` ``; or
- put a backslash in front of each bracket.

HTML that could run scripts or restyle the page is removed for safety. Examples are embedded frames, style blocks and forms.

```
Send the form to \<your manager\> before Friday.
```

Send the form to \<your manager\> before Friday.

---

# Chapter 10 — Editing and the Toolbar

## 10.1 Opening the Note

| Screen | How the note works |
| --- | --- |
| Computer | The note is a panel on the right of the screen. It is open by default on wide screens. The button at the right-hand end of the top bar, next to your profile avatar, shows or hides it. Hover over it and it reads **Open note** or **Close note**. |
| Narrow screen, such as a phone | The note starts hidden. Tap your profile avatar and choose **Note**. Tap outside the panel to close it again. |

On each device, the note remembers whether you left it open or closed.

## 10.2 Editing and Viewing

When you are not editing, the note shows the formatted result. An empty note shows the hint *Take a note...*.

To start editing:

1. Click or tap the note.
2. It switches to a plain text box, where you see and type the symbols. The cursor is at the end of your text.

To stop editing:

- click or tap outside the text box; or
- press **Esc**.

The formatted result returns and the note is saved (see Chapter 11).

The toolbar buttons are greyed out until you are editing, except the four alignment buttons. Using the toolbar does not take you out of editing.

## 10.3 The Toolbar

The toolbar adds the symbols from the earlier chapters for you. It has four rows of seven buttons. Hover over a button to see its name.

| Buttons | What they do |
| --- | --- |
| Row 1: **Bold**, **Italic**, **Underline**, **Strikethrough**, **Highlight** | Wrap the selected text in the symbols or tags from Chapter 2 |
| Row 1: **Inline code** | Wraps the selected text in single backticks (Chapter 6) |
| Row 1: **Link** | Wraps the selected text as `[text](https://)` (Chapter 8) |
| Row 2: **Heading 1** to **Heading 6** | Start each selected line with one to six `#` symbols. The buttons are labelled H1 to H6 (Chapter 1) |
| Row 2: **Blockquote** | Starts each selected line with `>` (Chapter 4) |
| Row 3: **Divider** | Types `---` on its own line (Chapter 7) |
| Row 3: **Superscript**, **Subscript** | Wrap the selected text in the sup or sub tags (Chapter 2) |
| Row 3: **Code block** | Puts a line of three backticks above and below the selected text (Chapter 6) |
| Row 3: **Table** | Inserts a starter table, or turns the selected lines into one |
| Row 3: **Indent**, **Outdent** | Add or remove two spaces at the start of each selected line (Chapter 3) |
| Row 4: **Bullet list**, **Numbered list**, **Checklist** | Start each selected line with `-`, a number, or `- [ ]` (Chapter 3) |
| Row 4: **Align left**, **Align center**, **Align right**, **Justify** | Set how the whole note is aligned (see 10.5) |

**The style buttons** work on the text you have selected.

- Click the same button again, with the same text selected, to take the style off.
- With nothing selected, they insert the symbols and put the cursor between them, ready for you to type.
- They act on exactly what is selected. If your selection includes a space at either end, that space ends up inside the symbols. Then bold, italic or strikethrough will not show (see Chapter 2).

**The heading, blockquote and list buttons** work on every line your selection touches, even if you selected only part of a line.

- Click the same button again to remove the marker.
- Click a different heading or list button to switch.
- **Numbered list** numbers the selected lines 1, 2, 3 and so on.

**The Table button**

- With nothing selected, it inserts a starter table. The table has three columns, a header row and two rows of cells.
- If you select text first, it turns the selected lines into a table.
- The first line becomes the header row.
- Each line is split into columns at tab characters, as when you paste cells from a spreadsheet. If there are none, it splits at commas. If there are none, it splits at `|` symbols.
- A line with none of these becomes a single column.

## 10.4 Typing Shortcuts

These work while you are editing, without the toolbar.

- Press **Enter** at the end of a list item to start the next one.
  - A bullet list continues with a bullet.
  - A numbered list continues with the next number.
  - A task list continues with a fresh unchecked box.
  - Indentation is kept, so sub-items stay on their level.
- Press **Enter** on an empty list item to end the list. The empty item is removed, leaving a blank line. You carry on below it.
- Press **Esc** to stop editing.

## 10.5 Alignment

The four alignment buttons are at the right-hand end of the last row. They set how the whole note sits: **Align left**, **Align center**, **Align right** and **Justify**.

- The button for the current setting is highlighted.
- They work at any time, not only while editing.
- Your choice is remembered on that device only.

The note starts right-aligned. Align right also makes the note read from right to left:

- bullets, numbers and quote bars move to the right-hand side;
- table columns run from right to left;
- punctuation at the end of a line can appear at the left-hand end.

Choose **Align left** if you want the note to look like the examples in this guide.

---

# Chapter 11 — Saving and Privacy

## 11.1 Automatic Saving

There is no save button. The note is saved when you stop editing. That means when you:

- click or tap outside it;
- press **Esc**; or
- switch to another browser tab or app.

It is saved almost at once after that. Nothing is sent while you are still typing. So leave the editing box when you have finished.

If the app cannot reach the server at that moment, it keeps trying in the background for a short while. **Logout** stays unavailable until it has finished trying.

## 11.2 Size Limit

A note can hold up to 100,000 characters.

- There is no character counter.
- A note over the limit cannot be saved to your account. The app does not warn you. So keep very long material in a document instead.
- The server also limits the total data sent in one save to about 100 KB.
- A note written mostly in non-English scripts, or with a lot of emoji, reaches that limit with far fewer characters.

## 11.3 Privacy and Your Devices

Your note is private.

- It is stored with your account.
- It is not shown on your employee profile.
- No other employee can open or read it, whatever permissions they have.

Because it is stored with your account, the same note appears on every device you sign in to.

- If the app is open on two devices, a note saved on one appears on the other within moments.
- Only one version exists. Each save replaces the previous one. There is no history to go back to.
- If an update from another device arrives while you are editing, its text is not shown. You see **Changes were made from another device.** instead.
- What you have on screen is saved over that update when you stop editing. So avoid editing the note on two devices at the same time.

Alignment, and whether the panel is open, belong to each device. They are not shared between devices.
