# Project progress

Last updated: 2026-12-19

## Project status

**Current stage:** Stage 0 — Discovery and requirements.

| Area | Status | Evidence / next step |
|---|---|---|
| Repository created | VERIFIED | Public repository exists. |
| Initial project overview | IMPLEMENTED AND TESTED | Documentation-only README commit on main. |
| Documentation baseline | MERGED; REVIEWED | PR #1 merged to main as merge commit `1660818035332c0a4a9dff0bfc5a2a2420c6e0d0`. |
| Stage 0 documentation review | MERGED; REVIEWED | PR #2 merged as `1713c8872dee35830be397a69ca8b3e2f0426f93`; requirements, acceptance criteria, journeys, research and checklist updated. |
| Guest/staff journeys | DOCUMENTED; REVIEWED | Draft journeys cover discovery, accommodation requests, staff processing, content publishing and shared failure/recovery behaviour. |
| Acceptance criteria | DOCUMENTED; NOT TESTED | Functional and non-functional criteria are documented; automated tests are future implementation work. |
| Requirements traceability | DOCUMENTED; COVERAGE MAPPED | Functional and non-functional requirements map to acceptance criteria and planned verification; automated evidence remains future implementation work. |
| Stage 0 exit gate | NOT PASSED | See `docs/stage-0-exit-checklist.md`; management approvals and technical readiness items remain open. |
| Public research | EXPANDED; HOTEL FACTS UNVERIFIED | Official UTB register and Ministry Tourism E-Directory were checked. The available register snapshot does not establish a current licence record for this property; this is not evidence that it is unlicensed. |
| Hotel operational facts | BLOCKED | Developer does not currently have access to hotel management. Keep facts as `DEV_PLACEHOLDER`. |
| Application scaffold | NOT IMPLEMENTED | Do not start until Stage 0 exit conditions are met or explicitly deferred by the project owner. |

## Learning progress

| Skill area | Status |
|---|---|
| Product discovery and requirements engineering | IN PROGRESS |
| Git/GitHub workflow | IN PROGRESS |
| Frontend, backend, database and infrastructure | NOT STARTED |

## Decisions

- Repository visibility: public (ADR 0001).
- Phase 1 reservation behaviour: manual request, staff confirmation; pending requests do not block inventory by default (ADR 0002).
- Unknown operational facts remain placeholders until verified by hotel management.
- After the initial repository setup, changes go through feature branches and pull requests; no direct pushes to `main`.
- No application code has been started and no deployment exists.

## Next actions

1. Finish technical verification for hosting, service regions and latency, extensions, environment separation, migrations, backups and CI.
2. Resolve or formally defer management-dependent questions; do not invent hotel facts.
3. Obtain management verification for address, official contacts, room inventory, rates, facilities, policies, staff roles and approved photos.
4. Identify owners for data retention, guest-data access, incident handling, content approval and launch approval.
5. Reassess the Stage 0 exit checklist before creating the application scaffold.

## Pull request history

- PR #1: [Documentation baseline](https://github.com/EnnoYeks/Eastern-Palace-Hotel/pull/1) — **merged** on 2026-12-19.
- PR #1 merge commit: `1660818035332c0a4a9dff0bfc5a2a2420c6e0d0`.
- PR #2: [Stage 0 readiness and requirements](https://github.com/EnnoYeks/Eastern-Palace-Hotel/pull/2) — **merged** on 2026-12-19.
- PR #2 merge commit: `1713c8872dee35830be397a69ca8b3e2f0426f93`.
- PR #2 completed the requirements-to-acceptance-criteria mapping and resolved the outstanding review thread.
- This status correction is being prepared on `docs/post-pr2-merge-status`; it does not change `main` until reviewed and merged.
