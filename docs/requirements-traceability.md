# Requirements traceability

This is a planning map from the current requirements register to user journeys, acceptance criteria and planned verification. It is not evidence that implementation or tests have passed.

| Requirement | Journey / workflow | Acceptance evidence | Planned verification |
|---|---|---|---|
| PUB-01 Public pages | Guest discovers hotel | Required page structure, navigation and responsive behaviour | Playwright page/navigation checks; axe; content placeholder guard |
| ENQ-01 Enquiries | Guest submits contact, dining or event enquiry | Valid submission acknowledged; invalid input rejected; staff can locate enquiry | Zod/unit tests; API integration tests; Playwright |
| RES-01 Manual request | Guest requests accommodation | Request reference created; no false booking confirmation | Unit/integration tests; Playwright |
| RES-02 Accurate status wording | Guest receives request outcome | Pending copy says request received, not booked | UI/content assertions; E2E |
| RES-03 Staff review | Staff processes accommodation request | Staff checks availability and explicitly confirms or declines | Authorization/integration tests; Playwright |
| ADM-01 Invite-only staff access and 2FA | Staff signs in | Only invited staff access admin; owner/manager 2FA enforced | Auth integration tests; negative permission tests |
| ADM-02 Admin operations | Staff manages requests, content and media | Role-appropriate actions; media and content workflow usable | Component/integration tests; Playwright |
| SEC-01 Security controls | All protected workflows | Server authorization, default-deny RLS, rate limits, CSRF controls and audit events | pgTAP; API security tests; manual security review |
| QA-01 Quality gates | Release candidate | Unit, database, E2E, accessibility and readiness checks pass | CI pipeline; Playwright; axe; pgTAP |

## Evidence rules

- A requirement is not complete because a document mentions it. Implementation and verification evidence are required.
- Test cases must include unauthorized access, invalid input, duplicate submissions, network failure and recovery where relevant.
- Any requirement without a testable acceptance criterion must be refined before its implementation starts.
- Hotel facts are a separate evidence class: record source, verification date and approver. Technical tests cannot prove hotel-owned facts.
- Keep requirement IDs stable. If scope changes, update this map and the decision record in the same pull request.
