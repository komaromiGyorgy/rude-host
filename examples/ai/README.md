# What AI models wrote

31 feedback widgets and nine repairs, written on 23 December 2026 by Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6. The files are as the models left them, except for one name in `haiku-with-even-rules-3.js`: Claude Code tells the model the e-mail address of the account, and the model had made its domain part of a global variable. `npm run ai` uses each of them on all 14 pages with [the feedback check](../feedback/feedback.check.js), as a visitor would: open the panel, rate, tick, type, send. It writes [results.json](results.json).

## Drafts

All got [the same prompt](PROMPT.md), which says that the sites run all kinds of themes, libraries and security settings. "The rules" are what `rude-host --rules` prints, added to that prompt.

| files | written by | pages each breaks on, of 14 | which |
|---|---|---|---|
| `haiku-1` to `-6` | Haiku 5.5 | 6, 6, -, 3, 4, 5 | Prototype.js and Page shortcuts always, the others Strict security policy, Transformed body, Body swapped, Right to left |
| `haiku-with-rules` | Haiku 5.5, all 14 rules | 0, 0, 0, 0, 0 | none |
| `haiku-with-odd-rules` | Haiku 5.5, seven of the rules | 2, 1, 1, 2, 2 | Prototype.js, Right to left |
| `haiku-with-even-rules` | Haiku 5.5, the other seven | 2, 2, 1, 1, 2 | Page shortcuts, Strict security policy |
| `sonnet-1` to `-5` | Sonnet 5.6 | 0, 0, 0, 0, 0 | none |
| `opus-1` to `-5` | Opus 5.6 | 0, 0, 0, 0, 0 | none |

`haiku-3.js` has no number, because its button is outside the window on a normal page already.

The two halves are there to find out what the rules do. If they only reminded the model to be careful, half of them would help with all 14 pages. They did not: every page that broke is one whose rule was not in the prompt.

[sessions.json](drafts/sessions.json) has the price, the length and the time of each session as Claude Code reported them, except for the first three files, where they were not kept. The price is the list price of the whole session, with what Claude Code itself adds to a prompt. With the rules Haiku thinks for longer, which is why a draft then costs twice as much.

| average of a draft | price | output tokens | time |
|---|---|---|---|
| Haiku 5.5 | $0.010 | 13,207 | 53 s |
| Haiku 5.5 with the rules | $0.023 | 31,291 | 127 s |
| Sonnet 5.6 | $0.129 | 8,140 | 51 s |
| Opus 5.6 | $0.410 | 13,650 | 111 s |

## Repairs

Haiku got its first draft back nine times, with [three different prompts](repair/PROMPTS.md):

| it had | pages it breaks on, of 14 |
|---|---|
| nothing, as first written | 6 |
| the task to find and fix what would break (`without-1` to `-3`) | 3, 5, 4 |
| the same task and the rules (`advice-1` to `-3`) | 0, 0, 0 |
| `rude-host` to run (`with-1` to `-3`) | 0, 0, 0 |

So the rules do the repairing, with or without the command. What the command adds is that somebody knows where a repair is needed, and that it worked.

The three files made with the command look the same as the original on a normal page, pixel for pixel. They still send, close with Escape and give the focus back. `without-3.js` has lost all its styles, on the normal page too. rude-host does not notice that, because it compares with the normal page.

## What this does not show

- It is one widget, and a few sessions for each line.
- The rules were written for the same pages that judge the files. How the widgets do on pages that nobody wrote down is not known.
- 0 of 14 means that these pages did not break them, not that they are good widgets.
- The check sees only the moments it looks at. `sonnet-2.js` and `opus-5.js` say "Sending…" while the request is under way, and on the page with the old text encoding a visitor reads "Sendingâ€¦". The check gets its answer at once, so both files count as fine. All other files are plain ASCII.
