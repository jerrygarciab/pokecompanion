---
inclusion: auto
---

# PROJECT_CONTEXT.md Maintenance

After completing any task that changes the project's architecture, tooling, dependencies, configuration, or infrastructure, you MUST update `PROJECT_CONTEXT.md` at the project root to reflect the changes.

This file is the single source of truth for project decisions. Keeping it current ensures future sessions start with accurate context and reduces token usage by avoiding re-discovery of what's already been done.

## When to update

- New tooling or configuration added (linters, formatters, bundlers, CI)
- Dependencies or frameworks changed
- Architecture decisions made or revised
- New features implemented that change the project shape
- Hosting, infrastructure, or environment changes
- Security posture changes

## How to update

- Add or modify the relevant section in `PROJECT_CONTEXT.md`
- Keep the same style and structure as existing sections
- Be concise — document decisions and outcomes, not process
- Always read the file first to understand current structure before editing
