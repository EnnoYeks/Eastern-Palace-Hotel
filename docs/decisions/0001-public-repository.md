# ADR 0001: Public repository

- **Status:** Accepted
- **Date:** 2026-12-19
- **Decision owner:** Enno Yeks

## Context

The project needs a Git repository for documentation, source code, collaboration and review. The repository was created empty and public. The project brief initially left visibility undecided.

## Decision

Keep `EnnoYeks/Eastern-Palace-Hotel` public.

## Consequences

- Public source code and project documentation can be viewed by anyone.
- Never commit secrets, personal guest data, private hotel documents or unapproved sensitive operational details.
- Public visibility does not imply permission to publish hotel content, photographs, rates or policies.
- Keep `main` protected after the initial documentation-only commit and use feature branches plus pull requests.
