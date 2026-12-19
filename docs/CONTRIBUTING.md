# Contributing and AI working rules

## Git workflow

- Keep `main` protected. No direct pushes after the initial documentation-only commit.
- Create focused feature branches and open pull requests.
- Keep PRs small and include what changed, why, test evidence and rollback notes.
- Do not force-push or rewrite shared history.
- Update `docs/PROGRESS.md` during each work session and in each PR.

## Engineering rules

- Read the existing code and documentation before changing anything.
- Verify current official library documentation and pin versions before implementation. Never invent APIs.
- Keep the modular monolith boundaries clear; avoid unnecessary abstractions and dependencies.
- Use migrations for database changes. Every new table must include appropriate RLS policies and tests.
- Validate all external input with Zod or an equivalent documented boundary.
- Keep service-role keys and all secrets server-only. Never commit secrets or guest data.
- Do not use production data in preview or local environments.
- Do not claim a feature is complete without relevant test evidence.

## Safety and approval gates

Ask before destructive or high-impact actions, including migrations against shared data, auth/RLS changes, key rotation, deleting data or changing production configuration.

If a requirement or architecture decision appears unsafe, incorrect or over-engineered, explain the issue before implementing it.

## Content integrity

- Do not invent hotel facts, testimonials, facilities, room details, prices, menus, policies, contact details or photos.
- Keep unverified content marked `DEV_PLACEHOLDER`.
- Public launch must be blocked while placeholders or seed content remain in published content.
- Record content approver and approval time for launch content.

## Required status labels

- `IMPLEMENTED AND TESTED`
- `IMPLEMENTED BUT UNTESTED`
- `BLOCKED`
- `NOT IMPLEMENTED`

For requirements and hotel facts, also use `VERIFIED`, `OPEN`, `ASSUMPTION` and `DEV_PLACEHOLDER` where appropriate.
