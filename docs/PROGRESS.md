# Project progress

Last updated: 2026-12-19

## Project status

**Current stage:** Stage 0 — Discovery and requirements.

| Area | Status | Evidence / next step |
|---|---|---|
| Repository created | VERIFIED | Public repository exists. |
| Initial project overview | IMPLEMENTED AND TESTED | Documentation-only README commit on main. |
| Documentation baseline | IMPLEMENTED BUT UNTESTED | Project baseline, requirements, roadmap, learning path, contribution rules and ADRs added on docs/project-baseline. Review via PR #1. |
| Guest/staff journeys | IMPLEMENTED BUT UNTESTED | Draft journeys documented in docs/user-journeys.md. |
| Acceptance criteria | IMPLEMENTED BUT UNTESTED | Observable criteria documented in docs/acceptance-criteria.md; convert to automated tests during implementation. |
| Hotel operational facts | BLOCKED | Developer does not currently have access to hotel management. Keep facts as DEV_PLACEHOLDER. |
| Application scaffold | NOT IMPLEMENTED | Wait until Stage 0 exit gate and PR review. |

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

## Next actions

1. Review and merge the documentation baseline through a pull request.
2. Research only publicly verifiable hotel information, recording sources and dates.
3. Review journeys and acceptance criteria for contradictions and missing failure states.
4. Prepare Stage 0 exit review.
5. Do not start application coding until discovery is sufficiently documented.
