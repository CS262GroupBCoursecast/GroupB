# Software Requirements Specification (SRS) — Crunch Week

## Revision History

Earlier changes are recorded in the repository's git history.

| Date | Author | Change |
| --- | --- | --- |
| 2026-10-10 | Colin Redder | Removed leftover drafting text, put the non-functional requirements in numeric order, and added an Open Issues section. |
| 2026-10-15 | Colin Redder | Added a user story for every non-functional requirement (US-33 to US-41), added US-26 and US-27 from issues #64 and #65, added FR-25 to FR-30 with user stories US-28 to US-32, extended the traceability matrix to non-functional requirements, and added open issues OI-08 and OI-09. |

## 1. Introduction

### 1.1 Purpose

This Software Requirements Specification (SRS) documents the requirements for **Crunch Week**, a student workload–planning application. The purpose of the software is to help college students see upcoming coursework, understand how much work they have each week, and recognize difficult weeks before they happen. This document defines the functional and non-functional requirements that the development team will build and that testers will validate.
This SRS also incorporates the "program requirements" for the same product, which cover login/authentication, syllabus input, and difficulty summaries. The two sets of requirements are at different levels of maturity, so the more tentative ones are marked as such (see Section 5, Open Issues).

### 1.2 Intended Audience

This SRS is intended for the people who produce and use requirements for this product: product owners and business analysts (who define requirements), developers (who understand what to build), testers (who create test cases and validate), project managers (who track scope and progress), and clients/stakeholders (who approve features and expectations). The requirements do not identify specific named individuals or departments.

### 1.3 Intended Use

This SRS establishes the single source of truth for what Crunch Week must do. It is used to:

*   Align the development team on functionality and constraints.
    
*   Provide a basis for writing test cases and acceptance checks.
    
*   Track scope and prevent unchecked additions during development.
    
*   Communicate expected behavior to stakeholders.
    
*   Provide traceability from user stories to functional and non-functional requirements (see Section 3.5).
    

Like any SRS, it is a living document that should be reviewed, updated, and validated as requirements evolve.

### 1.4 Product Scope

Crunch Week is a student workload–planning application whose purpose is to help college students see upcoming coursework, understand how much work they have each week, and recognize difficult weeks before they happen.
The current prototype scope explicitly excludes authentication, a database, server communication, and live Moodle integration; the prototype is intended to operate without them. The program-requirements draft additionally envisions login, authentication, and authorization, inputs such as syllabi, a Moodle calendar, and course reviews, and outputs such as class-difficulty-spike summaries; these are captured as functional requirements in this document, though several details remain undecided (for example, the specific authentication provider).

> **Note (uncertainty/conflict):** The prototype scope states the current system should operate without authentication, a database, server communication, or live Moodle integration, while the program-requirements draft lists login, authentication, Moodle-calendar input, and course reviews. These two sets of requirements conflict in scope and need to be resolved by the team.

### 1.5 Definitions and Acronyms

*   **SRS** — Software Requirements Specification.
    
*   **FR** — Functional Requirement.
    
*   **NFR** — Non-Functional Requirement.
    
*   **US** — User Story.
    
*   **Semester** — A 15-week academic term used by the application for workload planning.
    
*   **Workload** — The estimated hours of schoolwork for a given week.
    
*   **Capacity** — The number of hours a student has available for schoolwork in a week.
    
*   **Crunch week** — A week in which the estimated workload is greater than the student's available capacity.
    
*   **Crunch period** — A group of consecutive crunch weeks.
    
*   **EARS** — Easy Approach to Requirements Syntax (used for requirement phrasing).
    
*   **Expo** — A framework used to develop the application; the system is developed using Expo and React Native.
    
*   **Expo Web** — The mechanism by which the prototype runs in a web browser.
    
*   **Moodle** — A learning platform referenced as a possible input; not integrated within the current prototype.
    
*   **OAuth** — An authorization framework mentioned as a tentative option in the program-requirements draft.
    

## 2. Overall Description

### 2.1 User Needs

The primary user of Crunch Week is a college student. The product is needed because students want to see upcoming coursework, understand how much work they have each week, and recognize difficult weeks before they happen. Workload information must be presented so that a college student can understand it without needing technical knowledge.
The program-requirements draft indicates the product may also serve students seeking class-difficulty information, providing full summaries of class difficulty spikes, notifications, and a visual depiction of where assignments fall across weeks.
Questions addressed:

*   **Why is this product needed?** To help students see upcoming coursework, understand weekly workload, and recognize difficult weeks before they occur.
    
*   **Who is it for?** College students.
    
*   **Is it a new product?** The requirements describe a current prototype that is still being developed.
    

* **Integrations?** The prototype uses an Express REST API server and supports optional Supabase (Postgres) database storage. By default, the server uses an in-memory data store, so Supabase credentials are not required. Students sign up and sign in with an email and a password, through Better Auth on the server (US-20, US-21); the session is a cookie that lasts 30 days and is renewed each day the app is used (see `docs/design/LOGIN_DESIGN.md`). Live Moodle integration is not implemented. The program-requirements draft identifies Moodle calendar integration as a possible future input.

### 2.2 Assumptions and Dependencies

Assumptions and dependencies drawn directly from the requirements:

*   The current prototype depends on its Express server for data and for sign-in (Better Auth). It can use Supabase's Postgres for storage; without the Supabase settings, the server keeps its data and accounts in memory. It does not use live Moodle integration.
    
*   React Native/Expo and Expo Web are relied upon as the development and web-run platforms.
    
*   The program-requirements draft flags several external factors as tentative rather than decided: the authentication approach ("simple maybe OAuth", possibly reusing an existing provider), whether a Moodle calendar is used as an input, and the handling of course reviews. These are open dependencies pending clarification and are not asserted as final in this SRS.
    

> **Note (uncertainty):** The authentication approach, the Moodle-calendar input, and the treatment of course reviews are undecided in the requirements and need clarification.

## 3. System Features and Requirements

### 3.1 Functional Requirements

#### 3.1.1 Numbered and Described

The following functional requirements are taken from the Crunch Week requirements specification:

*   **FR-01 — Semester Workload:** The system shall display the student's estimated workload for each of the 15 weeks in the semester.
    
*   **FR-02 — Weekly Capacity:** The system shall display the number of hours the student has available for schoolwork each week.
    
*   **FR-03 — Workload Comparison:** The system shall compare the estimated workload for each week with the student's available weekly capacity.
    
*   **FR-04 — Crunch Detection:** The system shall identify a week as a crunch week when the estimated workload is greater than the student's available capacity.
    
*   **FR-05 — Crunch Periods:** The system shall group consecutive crunch weeks into one crunch period.
    
*   **FR-06 — Current Week Tasks:** The system shall display outstanding tasks for the current week.
    
*   **FR-07 — Task Prioritization:** The system shall order outstanding tasks by urgency, ranked by overdue tasks first, then tasks due sooner, then larger estimated tasks, then alphabetical order when necessary.
    
*   **FR-08 — Complete Task:** The system shall allow the student to mark an assignment as completed.
    
*   **FR-09 — Update Workload:** When a task is marked complete, the system shall remove its hours from the remaining workload.
    
*   **FR-10 — Shared Data:** The Semester screen and the This Week screen shall use the same semester state.
    
*   **FR-11 — Estimated Hours:** The system shall allow a task to contain an estimated number of hours.
    
*   **FR-12 — Missing Estimates:** The system shall allow tasks to exist even if estimated hours have not been provided.
    
*   **FR-13 — Multi-Week Tasks:** The system shall allow the workload of a large assignment to be distributed across multiple weeks.
    
*   **FR-14 — Start-By Recommendation:** The system shall calculate a recommended week for starting an assignment before its due week.
    
*   **FR-15 — Attendance Information:** The system shall display remaining allowable absences for a course when an attendance policy exists.
    
*   **FR-16 — Missing Attendance Policy:** The system shall indicate when a course does not have an attendance policy.
    
*   **FR-17 — Navigation:** The system shall allow the user to navigate between the Semester view and the This Week view.
    

The following functional requirements are taken from the program-requirements draft; they are more tentative in nature and several details remain undecided:

*   **FR-18 — Login:** The system shall provide a login feature. The specific implementation is not fully decided.
    
*   **FR-19 — Authentication:** The system shall authenticate users. The draft suggests simple authentication, possibly OAuth, and raises the option of searching for an existing provider; this choice is undecided.
    
*   **FR-20 — Authorization:** The system shall support authorization.
    
*   **FR-21 — Inputs:** The system shall accept inputs, including a syllabus, possibly a Moodle calendar, and course reviews.
    
*   **FR-22 — Input Storage:** The system shall store reviews (not the syllabus).
    
*   **FR-23 — Input Processing:** The system shall process inputs by scanning the syllabus, performing calculations, and processing crowd-sourcing input.
    
*   **FR-24 — Outputs:** The system shall produce a full summary of class difficulty spikes, provide test notifications with difficulty information, and provide a visual depiction of where assignments fall on which weeks.
    

> **Note (uncertainty/conflict):** FR-18 through FR-24 describe features (login, authentication, Moodle input) that lie outside the stated scope of the current prototype, which operates without authentication, a database, server communication, or live Moodle integration. Both sets of requirements are presented as-is from their respective sources and need to be reconciled.

The following functional requirements were added with user stories US-26 and US-28 to US-32:

*   **FR-25 — Syllabus Update Reminder:** The system shall remind the student to review and update their syllabus information. When and how often reminders are sent is not yet decided (see OI-09).
    
*   **FR-26 — Syllabus Text Entry:** The system shall allow the student to choose a course, enter that course's syllabus text, and see the assignments found in it along with any lines that could not be read.
    
*   **FR-27 — Syllabus PDF Upload:** The system shall accept a course syllabus as a PDF file and extract its text for scanning. When a PDF has no readable text, such as a scanned image, the system shall say so and offer text entry instead.
    
*   **FR-28 — Review Before Adding:** The system shall let the student edit the title, due week, and estimated hours of each assignment found in a syllabus, or remove it, before any of them are added to the semester.
    
*   **FR-29 — Undo Completion:** The system shall allow the student to mark a completed task as not completed, returning its hours to the remaining workload.
    
*   **FR-30 — Edit Weekly Capacity:** The system shall allow the student to change their weekly capacity, and shall use the new value for the workload comparison and crunch detection.
    

#### 3.1.2 EARS Format

Key requirements below are restated using EARS syntax ("When [event], the system shall [response]"):

*   When a week's estimated workload is greater than the student's available capacity, the system shall identify that week as a crunch week.
    
*   When a task is marked complete, the system shall remove the task's hours from the remaining workload.
    
*   When the student switches between the Semester view and the This Week view, the system shall present the same semester data in both views.
    
*   When the student returns to the workload display after completing a task, the system shall show the updated workload without a manual refresh.
    
*   When a course has an attendance policy, the system shall display the remaining allowable absences for that course.
    
*   When a course has no attendance policy, the system shall indicate that attendance information is unavailable.
    
*   When an assignment spans multiple weeks, the system shall distribute its workload across those weeks.
    
*   When a course receives sufficient crowd-sourcing input, the system shall process that input to contribute to difficulty estimations.
    
*   When the student submits syllabus text for a course, the system shall show the assignments found and the lines it could not read.
    
*   When an uploaded syllabus PDF contains no readable text, the system shall tell the student and offer text entry instead.
    
*   When the student confirms the reviewed assignments, the system shall add them to the semester.
    
*   When the student marks a completed task as not completed, the system shall return its hours to the remaining workload.
    
*   When the student changes their weekly capacity, the system shall recompute the workload comparison and the crunch weeks.
    

### 3.2 Non-Functional Requirements

#### 3.2.1 Performance

The requirements specify responsiveness rather than numeric performance targets:

*   **NFR-03 — Responsiveness:** When a student marks a task as completed, the displayed workload shall update without requiring the user to manually refresh the page.  
    No numeric performance targets (e.g., response-time percentiles) are stated in the requirements, and none have been added here.
    

#### 3.2.2 Security

The requirements do not define specific security requirements. The program-requirements draft mentions authentication and authorization as program requirements, but their details are undecided (e.g., whether OAuth or an existing provider is used). No further security requirements have been asserted.

#### 3.2.3 Platform, Usability, Reliability, and Maintainability

The remaining non-functional requirements are listed in numeric order (NFR-03 appears in Section 3.2.1).

*   **NFR-01 — Platform:** The system shall be developed using Expo and React Native.
    
*   **NFR-02 — Web Support:** The prototype shall be able to run in a web browser using Expo Web.
    
*   **NFR-04 — Reliability:** The application shall continue running when a task has no estimated hours or a course has no attendance policy.
    
*   **NFR-05 — Testability:** Workload calculations shall be separated from the user interface so they can be tested independently.
    
*   **NFR-06 — Maintainability:** The project shall keep data, calculation logic, and interface code in separate parts of the application.
    
*   **NFR-07 — Consistency:** Changes made on one screen shall be reflected correctly on the other screen.
    
*   **NFR-08 — Usability:** The system shall present workload information in a form that a college student can understand without needing technical knowledge.
    

* **NFR-09 — Prototype Scope:** The current prototype shall run without requiring a Supabase database, database credentials, real user authentication, or live Moodle integration. The client normally communicates with the Express REST API server, which uses an in-memory data store by default. When Supabase credentials are configured, the server can use persistent database storage instead. The client also supports a local fixture mode for demonstrations without a server.

No compliance-specific requirements are stated in the requirements, and none have been added here.

### 3.3 External Interface Requirements


The current prototype uses an Express REST API server to provide semester, course, task, and review data to the client.

The server uses an in-memory data store by default and can optionally connect to a hosted Supabase (Postgres) database when credentials are configured.

The client also supports a local fixture mode for demonstrations without server communication.

Live Moodle integration is not implemented. See `server/README.md` for the API endpoints and database setup instructions.

### 3.4 System Features

*   **Semester view:** Displays the student's estimated workload across the 15-week semester, available weekly capacity, workload-versus-capacity comparison, and identified crunch periods.
    
*   **This Week view:** Displays outstanding tasks for the current week ordered by urgency (overdue first, then due sooner, then larger, then alphabetical), and allows tasks to be marked completed.
    
*   **Start-by recommendations:** Provides a suggested week for starting larger assignments that may span several weeks.
    
*   **Attendance information:** Displays remaining allowable absences for courses with attendance policies and indicates absence of such information otherwise.
    
*   **Difficulty summary (program-requirements draft):** A full summary of class difficulty spikes, notifications including difficulty, and a visual depiction of where assignments fall on which weeks.
    

### 3.5 User Story Traceability

Connecting user stories to requirements ensures traceability throughout the development lifecycle. Each user story below is derived from one requirement: US-01 through US-32 from a functional requirement (FR), and US-33 through US-41 from a non-functional requirement (NFR). Consistent identifiers are used so each story maps unambiguously to a single requirement.

#### 3.5.1 User Stories

*   **US-01 (FR-01):** As a student, I want to view my estimated workload for each of the 15 weeks in the semester, so that I can plan my schoolwork across the term.
    
*   **US-02 (FR-02):** As a student, I want to see how many hours I have available for schoolwork each week, so that I know my weekly capacity.
    
*   **US-03 (FR-03):** As a student, I want to compare my estimated workload against my weekly capacity, so that I can see whether my schedule is balanced.
    
*   **US-04 (FR-04):** As a student, I want to identify the weeks where my workload is greater than my available capacity, so that I can recognize difficult weeks before they happen.
    
*   **US-05 (FR-05):** As a student, I want consecutive overloaded weeks grouped into a single crunch period, so that I can understand the full extent of a heavy stretch.
    
*   **US-06 (FR-06):** As a student, I want to view the tasks I need to complete during the current week, so that I know what to focus on now.
    
*   **US-07 (FR-07):** As a student, I want my current tasks ordered by urgency, so that more urgent work appears first and I can prioritize accordingly.
    
*   **US-08 (FR-08):** As a student, I want to mark a task as completed, so that I can track what I've finished.
    
*   **US-09 (FR-09):** As a student, I want a completed task removed from my remaining workload, so that my remaining hours stay accurate.
    
*   **US-10 (FR-09):** As a student, I want the workload forecast to update when I complete a task, so that I can see my updated workload without manually refreshing.
    
*   **US-11 (FR-10):** As a student, I want the Semester and This Week views to use the same data, so that information remains consistent between screens.
    
*   **US-12 (FR-11):** As a student, I want to include an estimated number of hours on a task, so that my workload can be calculated.
    
*   **US-13 (FR-12):** As a student, I want to keep tasks that do not yet have an estimated number of hours, so that I can track them even without estimates.
    
*   **US-14 (FR-13):** As a student, I want a large assignment's workload distributed across several weeks, so that I can plan long projects.
    
*   **US-15 (FR-14):** As a student, I want a suggested week for starting a larger assignment, so that I know when to begin.
    
*   **US-16 (FR-15):** As a student, I want to see remaining allowable absences for courses that have attendance policies, so that I know my attendance status.
    
*   **US-17 (FR-16):** As a student, I want to see that attendance information is unavailable when a course has no attendance policy, so that I am not misled.
    
*   **US-18 (FR-17):** As a student, I want to move between the Semester view and the This Week view, so that I can navigate the application.
    
*   **US-19 (FR-18):** As a student, I want to log in to the application, so that I can use it.
    
*   **US-20 (FR-19):** As a student, I want to be authenticated, so that my identity is verified.
    
*   **US-21 (FR-20):** As a student, I want proper authorization, so that I only access what I should.
    
*   **US-22 (FR-21):** As a student, I want to provide inputs such as a syllabus, possibly a Moodle calendar, and course reviews, so that the system has data to work with.
    
*   **US-23 (FR-22):** As a student, I want my reviews (not the syllabus) to be stored, so that crowd-sourced data can be retained.
    
*   **US-24 (FR-23):** As a student, I want my inputs processed (syllabus scanned, calculations performed, crowd-sourcing input handled), so that I get meaningful results.
    
*   **US-25 (FR-24):** As a student, I want a full summary of class difficulty spikes, notifications with difficulty information, and a visual depiction of where assignments fall on which weeks, so that I can assess course difficulty.
    

> **Note:** US-19 through US-25 map to the tentative program requirements (FR-18 through FR-24) and inherit the scope conflict noted in Sections 1.4 and 3.1.1 — these stories fall outside the current prototype's stated scope and need reconciliation.

The following functional user stories were added after the original set. They use the team's current format, "As a user, I can [action] to [goal]":

*   **US-26 (FR-25):** As a user, I can be reminded to update my syllabus to give the app the most recent class information.
    
*   **US-27 (FR-18):** As a user, I can visit the login screen to log in to the app.
    
*   **US-28 (FR-26):** As a user, I can paste a course's syllabus text and see the assignments found in it to avoid typing each assignment in by hand.
    
*   **US-29 (FR-27):** As a user, I can upload my syllabus as a PDF to skip copying its text out first.
    
*   **US-30 (FR-28):** As a user, I can fix or remove the assignments found in my syllabus before they are added to keep misread lines out of my forecast.
    
*   **US-31 (FR-29):** As a user, I can undo marking a task as done to recover from a mistaken tap.
    
*   **US-32 (FR-30):** As a user, I can change how many hours I have available each week to make crunch weeks match my real schedule.
    

> **Note:** US-26 and US-27 come from issues #64 and #65, where the requirement was marked "tbd". US-26 is mapped to FR-25, added in this revision, and US-27 to the existing FR-18 (Login), since the login screen is the first part of logging in.

The following user stories each restate one non-functional requirement from the point of view of the person it serves, in the same format. Stories about how the code is organized are written for a developer, since a user never sees that part.

*   **US-33 (NFR-01):** As a user, I can use the same app on my phone or in a web browser to plan my semester wherever I am.
    
*   **US-34 (NFR-02):** As a user, I can open the prototype in a web browser to try it without installing anything.
    
*   **US-35 (NFR-03):** As a user, I can see my workload update the moment I complete a task, without refreshing, to always know where I stand.
    
*   **US-36 (NFR-04):** As a user, I can keep using the app when a task has no estimate or a course has no attendance policy to plan even with incomplete information.
    
*   **US-37 (NFR-05):** As a developer, I can test the workload calculations separately from the screens to catch mistakes before users see them.
    
*   **US-38 (NFR-06):** As a developer, I can change the data, the calculation logic, or the interface code on its own to avoid breaking the other parts.
    
*   **US-39 (NFR-07):** As a user, I can make a change on one screen and see it reflected on the other to never see two different answers.
    
*   **US-40 (NFR-08):** As a user, I can read my workload in plain terms to understand it without technical knowledge.

* **US-41 (NFR-09):** As a developer, I can run the prototype using the Express server's in-memory data store without Supabase credentials, real authentication, or Moodle integration, so I can demonstrate the core workload forecast without configuring a database.


> **Note:** US-35 and US-39 describe the same behavior as US-10 and US-11, seen as a quality of the whole app rather than as a single feature, so each pair is traced to both an NFR and an FR. US-41 reflects the updated NFR-09: the prototype can run without Supabase credentials using the server's default in-memory store.

#### 3.5.2 Traceability Matrix

| User Story | Requirement |
| --- | --- |
| US-01 | FR-01 — Semester Workload |
| US-02 | FR-02 — Weekly Capacity |
| US-03 | FR-03 — Workload Comparison |
| US-04 | FR-04 — Crunch Detection |
| US-05 | FR-05 — Crunch Periods |
| US-06 | FR-06 — Current Week Tasks |
| US-07 | FR-07 — Task Prioritization |
| US-08 | FR-08 — Complete Task |
| US-09 | FR-09 — Update Workload |
| US-10 | FR-09 — Update Workload |
| US-11 | FR-10 — Shared Data |
| US-12 | FR-11 — Estimated Hours |
| US-13 | FR-12 — Missing Estimates |
| US-14 | FR-13 — Multi-Week Tasks |
| US-15 | FR-14 — Start-By Recommendation |
| US-16 | FR-15 — Attendance Information |
| US-17 | FR-16 — Missing Attendance Policy |
| US-18 | FR-17 — Navigation |
| US-19 | FR-18 — Login |
| US-20 | FR-19 — Authentication |
| US-21 | FR-20 — Authorization |
| US-22 | FR-21 — Inputs |
| US-23 | FR-22 — Input Storage |
| US-24 | FR-23 — Input Processing |
| US-25 | FR-24 — Outputs |
| US-26 | FR-25 — Syllabus Update Reminder |
| US-27 | FR-18 — Login |
| US-28 | FR-26 — Syllabus Text Entry |
| US-29 | FR-27 — Syllabus PDF Upload |
| US-30 | FR-28 — Review Before Adding |
| US-31 | FR-29 — Undo Completion |
| US-32 | FR-30 — Edit Weekly Capacity |
| US-33 | NFR-01 — Platform |
| US-34 | NFR-02 — Web Support |
| US-35 | NFR-03 — Responsiveness |
| US-36 | NFR-04 — Reliability |
| US-37 | NFR-05 — Testability |
| US-38 | NFR-06 — Maintainability |
| US-39 | NFR-07 — Consistency |
| US-40 | NFR-08 — Usability |
| US-41 | NFR-09 — Prototype Scope |

## 4. Other Requirements

### 4.1 Database Requirements


The Crunch Week server supports two data storage implementations.

By default, the server uses MemoryStore, which stores sample semester,
course, task, and review data in memory. This allows the prototype to
run without a Supabase account or database credentials. Changes made
in memory are lost when the server restarts.

When SUPABASE_URL and SUPABASE_SECRET_KEY are configured, the server
uses SupabaseStore to read and write data in a hosted Supabase
(Postgres) database. Changes persist across server restarts.

The database schema and setup scripts are located in server/db/:
schema.sql, seed.sql, and reset.sql.

See server/README.md for database setup instructions.

## 5. Open Issues

These questions are undecided in the current requirements. Each should be resolved by the team and then removed from this list, with the SRS updated to match.

| # | Issue | Affects | Where noted |
| --- | --- | --- | --- |

| OI-01 | Partially resolved: The prototype now includes an Express REST API server, a local login screen, course review endpoints, and optional Supabase persistence. Real authentication and live Moodle integration remain outside the implemented prototype. The team still needs to decide when these features will be implemented. | NFR-09, FR-18 to FR-24 | Sections 1.4, 3.1.1 |
| OI-02 | The authentication approach is undecided: simple authentication, OAuth, or an existing provider. | FR-18, FR-19, FR-20 | Sections 2.2, 3.1.1 |
| OI-03 | It is undecided whether a Moodle calendar is used as an input. | FR-21 | Section 2.2 |
| OI-04 | The handling of course reviews (collection, storage, and use as crowd-sourced input) is undecided. | FR-21, FR-22, FR-23 | Section 2.2 |
| OI-05 | No security requirements are defined beyond the undecided authentication and authorization features. | Section 3.2.2 | Section 3.2.2 |
| OI-06 | No numeric performance targets are defined. | NFR-03 | Section 3.2.1 |
| OI-07 | Resolved: The prototype now uses Supabase (Postgres) for optional persistent storage of semester, course, task, and review data. The database schema is defined in `server/db/schema.sql`, and the server's data access layer supports both SupabaseStore and MemoryStore. | FR-22 | Section 4.1 |
| OI-08 | Resolved: NFR-09 and US-41 have been updated to reflect the Express server, the login screen, and optional Supabase persistence. The server uses MemoryStore by default, so database credentials are not required. | NFR-09, US-41 | Sections 3.2.3, 3.5.1 |
| OI-09 | When and how often syllabus update reminders are sent is undecided. | FR-25, US-26 | Section 3.1.1 |
