# Virtual Caseworker — December 10 feature lock

**Lock date:** December 8, 2026 (Pacific time)

**Owner:** Virtual Caseworker product owner

**Target:** Instructor demonstration by December 10, 2026

**Environment:** Vercel Authentication protected Preview, fictional accounts and documents only

This locks the **class demonstration feature set**. It does not declare the full first-version PRD accepted, authorize PTK participant sessions, or permit real participant records. The governing PRD and Research and Decision Log remain the source for the broader product. A later feature can enter this locked build only through a dated product-owner scope decision and a new integrated test run.

## Included in the locked demo

| Area | Participant-visible behavior to keep working | Minimum proof |
| --- | --- | --- |
| Start and intake | Welcome screen; supervision-first guided choices; optional source invitation; participant-chosen goals and support; one-page review; save and resume. | Desktop and phone browser checks plus hosted signed-in intake. |
| Goals and coordination | More than one goal; distinct Education, Work, Supervision, Mental health, Substance healing, and Other paths; participant-chosen priority; shared self-reported progress without turning it into verified completion. | Goal-path and four-goal fictional service checks; profile browser check. |
| Source documents | Private upload and account-checked retrieval; exact source text; uncertain or missing words shown as unknown; participant review before a passage can become a confirmed requirement. Uploaded copies and extracted readings remain separate from outside verification. | Clear and unclear fictional source journeys, source correction checks, and account-isolation checks. The class demo uses the already verified `.eml` fixtures. |
| Plans | Draft from selected goals and participant-confirmed source passages; participant edits and explicitly approves a version; reload preserves it; a corrected or removed source, changed intake, or deleted goal sends affected plans to **Needs review**. Optional plain-language questions help add a chosen next step, progress signal, personal target date, strength, support or opportunity, barrier, and response. These answers are participant planning notes, never documented requirements. | Hosted goal-to-plan journey; local plan, retry, correction, and Trash checks; desktop and phone guidance check. |
| Profile and portable record | Clickable goal-area folders, current next step and history, source and evidence labels, preview and download of only participant-selected items. | Hosted profile and selected-record journey; desktop and phone browser checks. |
| Skill exploration | Browse the four approved Guide categories, topic and outside learning links, including a participant-described alternative. Browsing changes no goal, plan, achievement, or recorded interest. | Skill resource unit and browser checks. |
| Reliability and privacy | Clerk sign-in, per-account access, honest save/read failures, same-request retry protection, and fictional goal/document Trash transitions. | Two-account hosted check, failure browser checks, fictional service checks, and the complete local gate. |

## Deliberately outside this class lock

- Saving, correcting, or trashing Development Guide interests; self-reported skill entry and assessed achievements beyond the currently tested progress flow.
- Live AI planning or document interpretation, course enrollment, calendar/email connections, provider links, and outside issuer or program verification.
- Enabled human reviewer routing for unfamiliar real documents, a reviewed template library, and real scanned-document accuracy claims. The app has fictional reviewer controls, but the demo must not claim that an outside issuer authenticated a file.
- PTK staff or participant trial results, use by minors, real participant data, Production promotion, and provider backup-expiry approval.

## Lock rule

1. Keep existing test assertions intact. Correct a stale environment guard only with the owner's separate approval already recorded for fictional endpoint updates.
2. Until December 10, changes to the included set are limited to a demonstrated defect, safety/access issue, or a dated owner-approved addition. Record the reason and changed files before changing the locked list.
3. After any change, rerun `npm test` on the verified fictional Neon branch, the GitHub push workflow, and the affected signed-in journey on the exact protected Preview. Check desktop and phone layout, failed requests, and page errors. A failing, blocked, or unrun check is not a pass.
4. Keep Production, Neon main, and real participant records outside this lock. Do not use PTK participants until the separate protocol and data gates are met.

## Evidence at lock creation

- Commit `0a0cef226c2daea399dfc6cd38cbe9e46a6715cc` passed `npm test` locally: lint, 51 unit, 5 active Vitest, build, 104 desktop/phone browser checks, and all fictional service stages. Twelve Vitest cases remain `todo` and are not counted as passes.
- GitHub push run `48096313053` passed. The workflow runs TypeScript, lint, unit, active Vitest, and desktop/phone browser checks; it does not run Neon/Blob service tests.
- Protected Preview `https://virtual-caseworker-mqewvjt99-stevieceejay.vercel.app/` passed the signed-in clear-source journey, second-account isolation, and unclear-source rejection with fictional `.eml` fixtures. Instructor access to this exact URL has not been verified.
- The existing parole/recovery/barber PDF demo packet is **not** counted as a passed hosted journey. It needs its own observed check before anyone presents it as tested.

## Decisions or changes after this lock

| Date | Owner decision | Scope change | Checks and exact Preview |
| --- | --- | --- | --- |
| December 8, 2026 | Owner asked to build AI-guided planning as the default with a self-guided choice. | Local first slice adds an AI suggestion to draft-plan review; participant edits, adds, and separately approves. The AI receives only answers submitted with Ask. No source or profile import is enabled. | Lint, type check, 53 unit tests, build, 108 desktop/phone browser checks, six focused access/mode checks, and screenshots passed. Three continuous `npm test` attempts stopped in older Neon service stages (WebSocket error, transaction timeout, WebSocket error); relevant fixture counts were zero and stages passed individually. Live model response, GitHub workflow, exact hosted Preview, and lock gate remain pending. |
| December 8, 2026 | Owner directed a connection repair, one complete green run, Preview update, and a real AI suggestion with fictional answers. | Replaced the app's Neon WebSocket Prisma adapter with a bounded PostgreSQL TCP pool on the same verified fictional branch. The participant-reviewed AI planning scope above is unchanged. | Unchanged `npm test` exited 0 with network access: lint, 53 unit tests, 5 active Vitest (12 todo), build, 110 desktop/phone browser checks, and every fictional Neon/Blob service stage. GitHub push check [run 48242492852](https://github.com/stevieceejay/Virtual-Caseworker/actions/runs/48242492852) passed for commit `9b69bfa`. Protected Preview [virtual-caseworker-ie2x6023f-stevieceejay.vercel.app](https://virtual-caseworker-ie2x6023f-stevieceejay.vercel.app/) is Ready and passed a signed-in fictional goal → source → requirement → plan journey with an actual AI suggestion (HTTP 200), manual Add, explicit approval, persistence after reload, correction-triggered review, and second-account isolation. No failed app requests or page errors occurred on the passing run. The AI suggestion panel was inspected at desktop and phone widths without horizontal overflow. One earlier hosted attempt stopped on a suspended browser network request during intake; the app displayed an uncertain-save message, and the subsequent run passed. Presenter access, PTK sessions, real data, Production, and provider copy-expiry remain separate gates. |
| December 8, 2026 | Owner approved building the plain-language planning questions before December 10. | Added optional questions to draft-plan review; kept manual approval and source boundaries. | `npm test` passed: lint, 51 unit, 5 active Vitest (12 todo), build, 106 desktop/phone browser checks, and all fictional service stages. GitHub push run `48110883411` passed. Protected fictional Preview `https://virtual-caseworker-nkhz1vs4z-stevieceejay.vercel.app/` passed the full signed-in journey and a separate guided-step journey: the step entered the draft, persisted after approval and reload, and produced no failed app requests or page errors. The desktop draft screenshot was inspected. Presenter access remains unverified. |
