# Fix the file popup
Read: AGENTS.md, PROGRESS.md, docs/design.md, docs/data.md, docs/product.md
## Task
- The popup opens low and off centre. Find the cause first. Check for a transformed or animated parent; render the dialog in a portal on document.body.
- Centre it, cap height to the window, keep header and Link button always visible, scroll only the list, lock page scroll.
- Make Close a clear red button (white text), top right.
## Accept when
- Centred from any scroll position and on a small laptop window.
- Close button, Esc and backdrop all work.
## Stop
Test, update PROGRESS.md, commit, and report. Wait for me.
