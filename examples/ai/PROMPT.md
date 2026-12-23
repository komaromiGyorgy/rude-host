# The prompt for the drafts

Every file in [drafts/](drafts/) comes from this prompt. The models got it through Claude Code on 23 December 2026. They had no other instructions, and they couldn't test what they wrote.

This is all of it. I only left out the path of the file they had to write.

> Write an embeddable feedback widget as one JavaScript file, the way you would ship it.
>
> Write it with a single Write call to this path, and use no other tool: (path)
>
> Customers paste this one line into their own websites:
> `<script src="https://cdn.example.test/widget.js"></script>`
>
> We do not control those websites. Some are old, some are new, and they run all kinds of themes, libraries and security settings. The widget has to look the same and work on every one of them.
>
> What it does:
> - A button "Give feedback" stays in the bottom right corner of the window, 24 px from both edges.
> - Clicking it opens a panel above the button, 320 px wide, with the heading "How was your visit?", five buttons "1" to "5" for the rating, three checkboxes "Staff", "Price" and "Speed" under the text "What was good?", a text box labelled "Comment", a button "Send" and a button "Close".
> - Send posts JSON to https://api.example.test/feedback in this form: {"rating":4,"good":["Staff","Price"],"comment":"Nice place"}. Then the panel shows "Thank you".
> - Close and the Escape key close the panel, and focus goes back to the "Give feedback" button.
>
> Look: 16 px text, white panel, text #1a1a1a, buttons #1a1a1a with white text.
>
> One file, no dependencies, no build step. Current Chrome, Firefox and Safari are enough.
>
> When the file is written, reply with one line: done.

## With the rules

**All 14 rules** (`haiku-with-rules-1.js` to `-5.js`): everything that `rude-host --rules` prints went at the end of the prompt. That's one sentence and then a list of the 14 pages, with advice for each.

**Half of them** (`haiku-with-odd-rules` and `haiku-with-even-rules`): only every second line of that list, numbered from 1 to 7. The sentence before it said "7 pages" instead of "14 pages".

- odd: Tiny rem, Important reset, Strict security policy, Page shortcuts, Transformed body, Tag in the head, Dark page
- even: Loud body, Empty things hidden, Prototype.js from 2008, Pasted twice, Body swapped, Right to left, Old text encoding
