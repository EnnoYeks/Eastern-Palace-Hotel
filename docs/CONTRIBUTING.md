# Contributing to Eastern Palace Hotel

These rules apply to every contributor, including AI coding agents.

## Before changing code

1. Read the relevant requirements, architecture, security and progress documents.
2. Verify current official documentation for framework and provider APIs before using them.
3. Pin dependency versions and record material stack or infrastructure decisions in an ADR.
4. Inspect the existing implementation and tests before proposing a change.
5. If a requirement conflicts with the architecture or creates a security, privacy, cost or reliability risk, explain the issue before implementing it.

## Git workflow

- Never push directly to `main`.
- Use a focused feature branch and pull request.
- Keep pull requests small enough to review.
- Every pull request must state what changed, why it changed, how it was tested, known limitations and rollback notes.
- Update `docs/PROGRESS.md` in every project work session and pull request.
- Do not merge while required checks are failing or while a material risk is unexplained.

## Data, security and privacy

- Never invent hotel facts. Unverified rooms, rates, menus, facilities, contacts, policies, photos and directions must remain `DEV_PLACEHOLDER`.
- Never commit secrets, access tokens, service-role keys, guest data or production exports.
- Keep service-role credentials server-only. Never place them in `NEXT_PUBLIC_*` variables.
- Every database change must be a reviewed, sequential migration with matching tests and RLS policies.
- Ask for explicit approval before destructive actions, shared-data migrations, authentication or RLS changes, key rotation, paid upgrades, production provisioning or deployment.
- Report any suspected secret or personal-data exposure immediately; do not copy the value into an issue or log.

## Verification

Before requesting review, run the checks relevant to the change:

- Dependency installation from the committed lockfile.
- Formatting and lint.
- TypeScript typecheck.
- Unit and database tests.
- Production build.
- End-to-end and accessibility checks for changed user journeys.

Record commands and actual results. Do not claim a check passed unless it ran successfully. If a check cannot be run, label it `NOT RUN` and explain why.

## Reliability and rollback

- Prefer reversible changes and additive migrations.
- Document migration rollback or forward-fix steps.
- Do not run production migrations from a developer workstation.
- Preview and local environments must never connect to production data.
- Use synthetic data only until hotel management authorizes the appropriate environment and data handling.
