# Can an AI write a script that survives on other people's websites?

This folder has 31 feedback widgets and nine repairs. Claude Haiku 5.5, Sonnet 5.6 and Opus 5.6 wrote them on 23 December 2026, and rude-host then tried each one on its 14 pages.

What came out of it:

- **Sonnet and Opus** passed on all 14 pages with every draft, without any help.
- **Haiku alone** broke somewhere in every draft.
- **Haiku with the 14 rules** in its prompt passed everywhere too.
- **Haiku with half of the rules** only broke on pages whose rule was missing.

## The drafts

All drafts come from [the same prompt](PROMPT.md). It says that the sites run all kinds of themes, libraries and security settings, but it doesn't say which problems to expect. "The rules" are what `rude-host --rules` prints, added at the end of that prompt.

Each number is one draft. It says how many of the 14 pages broke it.

| Files | Written by | Pages that broke each draft | Which pages |
|---|---|---|---|
| `haiku-1` to `-6` | Haiku 5.5 | 6, 6, -, 3, 4, 5 | Prototype.js and Page shortcuts every time, and some of these: Strict security policy, Transformed body, Body swapped, Right to left |
| `haiku-with-rules` | Haiku 5.5, all 14 rules | 0, 0, 0, 0, 0 | none |
| `haiku-with-odd-rules` | Haiku 5.5, seven of the rules | 2, 1, 1, 2, 2 | Prototype.js, Right to left |
| `haiku-with-even-rules` | Haiku 5.5, the other seven | 2, 2, 1, 1, 2 | Page shortcuts, Strict security policy |
| `sonnet-1` to `-5` | Sonnet 5.6 | 0, 0, 0, 0, 0 | none |
| `opus-1` to `-5` | Opus 5.6 | 0, 0, 0, 0, 0 | none |

The dash is `haiku-3.js`. Its button is outside the window even on a normal page, so there was nothing to compare.

**Why half of the rules?** To see if it's what they say that helps, or if any warning would do. With half of them, every page that broke was one whose rule Haiku hadn't seen. So it's what they say.

## What a draft costs

| Average of a draft | Price | Output tokens | Time |
|---|---|---|---|
| Haiku 5.5 | $0.010 | 13,207 | 53 s |
| Haiku 5.5 with the rules | $0.023 | 31,291 | 127 s |
| Sonnet 5.6 | $0.129 | 8,140 | 51 s |
| Opus 5.6 | $0.410 | 13,650 | 111 s |

With the rules, Haiku thinks for longer. That's why its drafts then cost about twice as much.

These numbers come from Claude Code, and [sessions.json](drafts/sessions.json) has them for each draft. They're list prices, and they include what Claude Code itself adds to a prompt. The first three files are missing there, because I didn't keep their numbers.

## The repairs

Haiku also got its own first draft back, nine times, with [three different prompts](repair/PROMPTS.md):

| What Haiku got | Pages that broke the result | Files |
|---|---|---|
| nothing, this is the first draft | 6 | `drafts/haiku-1` |
| the task to find and fix what would break | 3, 5, 4 | `without-1` to `-3` |
| the same task and the rules | 0, 0, 0 | `advice-1` to `-3` |
| rude-host to run, and no rules | 0, 0, 0 | `with-1` to `-3` |

The rules fixed it. So did running rude-host, without the rules. rude-host also prints the advice for each page that broke, so in both cases Haiku was told what to do.

The three files made with the command look exactly like the original on a normal page, pixel for pixel. They still send, close with Escape and give the focus back.

`without-3.js` lost all its styles, on the normal page too. rude-host doesn't notice that, because it compares everything with the normal page.

## Run it yourself

```sh
npm run ai
```

This puts all the files on all 14 pages again and writes [results.json](results.json). On each page [the check](../feedback/feedback.check.js) opens the panel, picks a rating, ticks a box, types and sends, like a visitor would.

## Before you quote this

- It's one widget, and only a few tries for each line.
- The rules were written for the same pages that then judged the files. I don't know how these widgets do on other pages.
- 0 means that none of the 14 pages broke it. It doesn't mean it's a good widget.
- The check only sees the moments it looks at. `sonnet-2.js` and `opus-5.js` say "Sending…" while the request is on its way, and on the page with the old text encoding a visitor would read "Sendingâ€¦". The check gets its answer at once, so both count as fine. All the other files only use plain ASCII characters, so this can't happen to them.
- I renamed one global variable in `haiku-with-even-rules-3.js`, because the model had put personal data into its name. Everything else is as the models wrote it.
