# Model layer
Read: AGENTS.md, PROGRESS.md, docs/architecture.md, config/models.toml
## Task
One interface: generate(task, input) returning validated data. Build fake first, then ollama, then one online provider. Check the provider's current docs before writing its adapter. Keep prompts in backend/app/models/prompts/.
## Accept when
- Switching provider needs only config changes.
- local_only = true blocks online calls.
- The app works with fake and no key.
## Stop
Report what changed and how to test it. Do not start the next prompt.
