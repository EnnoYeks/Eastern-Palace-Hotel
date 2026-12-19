# Requirements traceability

This is a planning map from the requirements register to user journeys, acceptance criteria and planned verification. It is not evidence that implementation or tests have passed.

| Requirement | Journey / workflow | Acceptance evidence | Planned verification |
|---|---|---|---|
| PUB-01 Public pages | Guest discovers hotel | Published content only; no placeholders presented as real facts | Playwright route/content checks; placeholder guard |
| PUB-02 Responsive accessibility | Guest browses and uses public controls | Keyboard/screen-reader support, responsive layout, WCAG 2.2 AA target, reduced motion | axe; Playwright keyboard flows; manual screen-reader and contrast review |
| PUB-03 Contact actions | Guest contacts hotel | Links appear only with approved hotel-owned contact values | Unit tests for formatting/configuration; Playwright |
| SEO-01 Search metadata | Search engine/social crawler visits public pages | Unique metadata, sitemap/robots, verified-only structured data, noindex admin/temporary routes | Metadata assertions; sitemap/robots checks; structured-data validation |
| ENQ-01 Enquiries | Guest submits contact, dining or event enquiry | Valid submission acknowledged; invalid input rejected; staff can locate enquiry | Zod/unit tests; API integration tests; Playwright |
| RES-01 Manual request | Guest requests accommodation | Request reference created; no false booking confirmation | Unit/integration tests; Playwright |
| RES-02 Accurate status wording | Guest receives request outcome | Pending copy says request received, not booked | UI/content assertions; E2E |
| RES-03 Staff review | Staff processes accommodation request | Staff checks availability and explicitly confirms or declines | Authorization/integration tests; Playwright |
| ADM-01 Invite-only staff access and 2FA | Staff signs in | Only invited staff access admin; owner/manager 2FA enforced | Auth integration tests; negative permission tests |
| ADM-02 Admin operations | Staff manages requests, content and media | Role-appropriate actions; media and content workflow usable | Component/integration tests; Playwright |
| SEC-01 Security controls | All protected workflows | Server authorization, default-deny RLS, rate limits, CSRF controls and audit events | pgTAP; API security tests; manual security review |
| PRIV-01 Privacy and data lifecycle | Guest submits data; staff accesses or exports it | Data minimization, notice/consent, retention/anonymisation, controlled export/delete | Privacy-flow tests; role-negative tests; manual legal/management review |
| REL-01 Weak connectivity | Guest or staff uses site during poor connectivity | No false success; retry-safe forms; idempotent mutations; lightweight fallbacks | Playwright network-throttling/offline tests; duplicate-mutation tests |
| PERF-01 Performance budgets | Guest loads public pages on constrained device/network | LCP <2.5s, CLS <0.1, INP <200ms, JS <150 KB gzipped, hero <150 KB | Lighthouse/Web Vitals on agreed profile; bundle-size CI budget |
| QA-01 Quality gates | Release candidate | Unit, database, E2E, accessibility, performance and readiness checks pass | CI pipeline; Vitest; pgTAP; Playwright; axe; performance budget job |

## Evidence rules

- A requirement is not complete because a document mentions it. Implementation and verification evidence are required.
- Test cases must include unauthorized access, invalid input, duplicate submissions, network failure and recovery where relevant.
- Any requirement without a testable acceptance criterion must be refined before its implementation starts.
- Hotel facts are a separate evidence class: record source, verification date and approver. Technical tests cannot prove hotel-owned facts.
- Keep requirement IDs stable. If scope changes, update this map and the decision record in the same pull request.
