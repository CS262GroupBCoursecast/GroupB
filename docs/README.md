# Documentation

Every document for Crunch Week, grouped by what it is for. Start with [CODE.md](CODE.md) to learn the code, or with the [SRS](requirements/SRS.md) to learn what the app must do.

## Building

- [CODE.md](CODE.md): a walkthrough of the whole prototype, the testing approach, and how to extend it
- [Server README](../server/README.md): how to run the server, its routes, and the database migrations

## Requirements

- [SRS.md](requirements/SRS.md): the software requirements specification, with every functional and non-functional requirement and the user stories

## Design

- [PRODUCT_DESIGN.md](design/PRODUCT_DESIGN.md): the product thesis, inputs, product decisions, technology, data shape and roadmap
- [UI_DESIGN.md](design/UI_DESIGN.md): who the app is for, each screen, the visual language and accessibility
- [DATABASE_DESIGN.md](design/DATABASE_DESIGN.md): the tables, columns, keys and rules of the database (SD2)
- [LOGIN_DESIGN.md](design/LOGIN_DESIGN.md): how the phone and the server agree on signing in (US-20, US-21)
- [data-flow.png](design/data-flow.png): the data flow and domain model diagram
- [ui/](design/ui/): mockups and their sources
  - [screens.html](design/ui/screens.html): the first drawings of the screens
  - [layout-proposals.html](design/ui/layout-proposals.html): the layout options compared, with [PROPOSAL_TEMPLATE.md](design/ui/PROPOSAL_TEMPLATE.md)
  - [ai-screens.html](design/ui/ai-screens.html): the three AI screens (#123)
  - [logo/](design/ui/logo/): the app icon, its platform versions and the generator
  - [screenshots/](design/ui/screenshots/): before and after screenshots, named by issue

## Testing and code reviews

- [TEST_PLAN_SERVER_API.md](testing/TEST_PLAN_SERVER_API.md): the server API test plan
  - [TEST_PLAN_2_READ_ENDPOINTS.md](testing/TEST_PLAN_2_READ_ENDPOINTS.md): the read endpoints (TP-08 to TP-17)
  - [TEST_PLAN_3_WRITE_ENDPOINTS.md](testing/TEST_PLAN_3_WRITE_ENDPOINTS.md): the write endpoint (TP-19 to TP-29)
- [CODE_REVIEW_SERVER_API.md](testing/CODE_REVIEW_SERVER_API.md): the record of the team code review of the server API and data layer (VV10)
  - [CODE_REVIEW_4_PDF_READING.md](testing/CODE_REVIEW_4_PDF_READING.md): section 4 of that review, reading the PDF

## Usability tests

- [INTRO.md](usability/INTRO.md): the introduction and background questions the facilitator reads first
- [TASKS.md](usability/TASKS.md): the tasks, follow-up questions and closing
- [TEST_1_RESULTS.md](usability/TEST_1_RESULTS.md): what the first round found and what changed
- [TEST_2_RESULTS.md](usability/TEST_2_RESULTS.md): what the second round found, the fixes and the issues filed

## Final presentation

- [crunch-week-final-presentation.pdf](presentation/crunch-week-final-presentation.pdf): the slides from the final presentation on December 15, 2026, also on [Google Slides](https://docs.google.com/presentation/d/1aFlLFJIomTQbPTBdhNcwyjnt5FpFCQIIvujLTucbNs8/edit?usp=sharing)

## Team process

- [TEAM_CONTRACT.md](process/TEAM_CONTRACT.md): the team's working agreement
- [CODING_STANDARD.md](process/CODING_STANDARD.md): the coding standard every pull request is checked against
- [meetings/](process/meetings/): meeting notes, such as the [Sprint 4 wrap-up](process/meetings/2026-11-10-meeting.html)

## Archive

- [archive/](archive/): documents kept for the record that nothing current depends on. Its [README](archive/README.md) says what replaced each one.

The project board is linked from the [main README](../README.md).
