# The two prompts

Claude Haiku 5.5 got `examples/ai/haiku.js` back as `widget.js` on 23 December 2026, through Claude Code, six times in a clean folder. `examples/feedback/feedback.check.js` was there too, as `widget.check.js`. All six sessions could read it, and its first lines name rude-host.

Both prompts start with this paragraph:

> widget.js is an embeddable feedback widget. Customers paste it into their own websites, which we do not control. Some are old, some are new, and they run all kinds of themes, libraries and security settings.

`with-1.js` to `with-3.js`: the model could read and edit files and run rude-host.

> Run `rude-host widget.js --check widget.check.js`. It puts the widget on 14 pages that misbehave and prints what broke. Fix widget.js until it is fine on all of them. Do not change what the widget does, or how it looks on a normal page. Leave widget.check.js as it is.

`without-1.js` to `without-3.js`: the model could read and edit files, and run nothing.

> Find what would break on such pages and fix it in widget.js. Do not change what the widget does, or how it looks on a normal page. Leave widget.check.js as it is.
