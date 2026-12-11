# Bring your own objects

`object_import` reads a schema your team already has and drafts OODS Foundry objects. Review the drafts and accept the objects, traits and related lists you want. `object_registry` validates hand-written object or trait YAML; `object_register` saves it.

## Files in

Supported inputs are OpenAPI/Swagger 2.0, OpenAPI 3.0–3.2, JSON Schema draft-07 or 2020-12, Postgres DDL and migrations, Prisma schemas, dbt manifests/projects, OData CSDL XML/JSON, GraphQL SDL/introspection, or the [OODS hub](object-hub.schema.json). Pass one local file, a schema folder, or inline content up to 1 MiB. `source.format` can select `openapi`, `json-schema`, `sql`, `prisma`, `dbt`, `odata` or `graphql`; otherwise the document and extension select the reader. Files have a combined limit of 128 MiB, checked before reading. Folder entries are processed in deterministic order.

OODS Foundry does not fetch a URL, connect to an API/database, import a module, or run your code. Local JSON Pointer `$ref`s and relative file references are supported within the source folder. References that escape it, including through symbolic links, are refused with the source file and pointer. A source folder that holds any symbolic link is refused, even a link that points inside the folder. Unreachable network and absolute references, missing local files and named anchors are reported at their file/pointer and skipped; nothing is fetched. Download remote specs yourself before importing them.

```json
{"action":"draft","source":{"path":"/path/to/openapi.json"}}
```

The response gives an `importId`, counts, object names in dependency order, shipped-name clashes, trait proposal grades, the number of proposed related lists in `proposalLists`, and a diff-file path. For SQL, `tablesNotRead` names each table whose `CREATE TABLE` the reader could not parse, with its file, line, column and the parser's reason. Such a table is not drafted, and a key, `ALTER` or index aimed at it says it was not read. The key appears only when there is such a table. The reply lists at most 80 object names and 80 unread tables, and sets `objectsTruncated` or `tablesNotReadTruncated` when it cuts either list. It lists at most 30 shipped-name clashes and 30 names in `diff.dropsOnOverwrite`, with no such flag. `order.json` has the complete order and cycles, and `diff.json` every comparison. Nothing is registered at this step.

The complete bundle is in `~/.oods-foundry/imports/<importId>/`, beside your objects and traits, outside the package install. A portable installation may set `OODS_FOUNDRY_HOME` before starting the server. `objects/` holds the draft YAML, `hub.json` the normalized schemas, `report.json` every outcome, and `diff.json` the comparison with currently registered definitions. `import.json` is content-addressed and binds the hashes of its separately streamed hub and report; editing any of them invalidates the import. To hand-edit a draft, use `object_registry` to validate and `object_register` to save that YAML.

## Review and accept

Call `object_import_read`:

```json
{"action":"show","importId":"<from draft>","object":"YourObject"}
```

The `show` action returns one draft’s YAML, trait proposals, related-list proposals in `lists`, unmapped elements and a comparison with the registered definition. The comparison identifies field, trait and relationship changes and the screens they could affect. `traitFields` names the fields that previously accepted traits contributed and the rebuilt draft no longer has; they are not repeated under `fields.removed`. For related lists, `kept` names registered declarations offered again, `gone` names declarations the draft can no longer supply, and `open` names declarations proposed in the draft that differ from the registered lists. These names are list ids such as `charges`. To accept a list, find it under `lists` and pass the enclosing proposal’s `id` in `objects[].proposals`. Include the proposal ids for kept lists you want to keep when overwriting. A list id occupied by a different declaration must be resolved before acceptance, even with `overwrite: true`.

On re-import, the comparison rebuilds the draft with the compatible traits, lists and currency declarations you accepted before. An identical rebuild shows `unchanged`. The draft's `diff.dropsOnOverwrite` names team objects to review before replacing them. To carry earlier choices forward, copy `keep.proposals` and any `keep.currencies` into `objects[]` when applying with `overwrite: true`. The pointers in `edits` show existing values the rebuilt definition does not produce. Apply reports the traits, lists, currencies and edits it replaced and the staged path to the previous YAML.

One name is weak evidence. Proposals based only on names grade weak. The memory rule grades medium when it finds a person, memory text and a recognized memory signal of compatible types. Types, enums, formats and read-only declarations provide structural evidence. Trait parameter schemas validate trait proposals. Accepting a trait adds views over the fields your source supplies. Trait fields your source lacks are generally left out. With `Remembered`, an absent `origin`, `removing_leaves` or `remains` can still appear as “Not known” or “Not reported”. List proposals are checked against the source and target fields. Each proposal carries its evidence and effects, and you can accept it when it passes validation. A key to the record's own kind is offered as a category tree (`Classifiable`), except where it is named replaced by, superseded by, supersedes or replaces: that is a replacement pointer, proposed as `Supersedable` and bound where the key is held as text. In a record of changes (a history, event, change or audit log, revision or journal), a field named for the kind of change (event, change type, action, operation) is read as that, not as the record's lifecycle, and no other enum stands in for one: only a field named for the record's own state is proposed as `Stateful`. The report names each field set aside.

### Related lists from your keys

A foreign key on a charge can give an account a list of its charges. Review the account with `show`. The proposal contains the list declaration, the source file and pointer, its strong evidence grade, and the effect of acceptance. Pass the proposal’s `id` in the account’s `objects[].proposals`. Accept the charge object in the same call if it is new. Accept the lists your readers need.

The importer reads SQL foreign keys, Prisma relations with a stored key, dbt relationships tests, and OData navigations with a single-field referential constraint. A producer can also declare a stored key in a schema's own `x-oods.relationships`, as a many-to-one entry; the hub's top-level `x-oods` is not read for keys. A list is proposed only when both objects are in the draft. A schema reference, a field name or an OData value help alone supplies no list. The report explains skipped value helps, link records whose composite primary key consists of foreign keys, shared primary keys, and keys referencing a field other than the target’s record key.

When exactly one stored key points from a source to the target and the target declares exactly one matching Prisma list or OData collection navigation, the heading can use its name. If that name differs from the source record type, the heading also identifies the rows, such as “Membership records in Teams”. Accepting the proposal replaces that generated array of ids with the matching records. Several keys from the same source to a target get separate labels. The same applies when a record points to another of its own kind. Lists for fields such as `created_by` start collapsed. Replacing a shipped object requires its name in `confirmShipped` and replaces its existing list declarations in the team’s copy.

Across 15 local schema sources, the importer proposed 375 lists. Pagila supplied 32, the cal.com Prisma schema 156, its SQL migrations 155, jaffle-shop one, Northwind seven, and the SAP CAP sample 24. TripPin, SAP’s travel fixture, GitHub’s GraphQL and REST schemas, JSON Resume, Stripe, Akeneo, inRiver and the package.json schema supplied none. Each count describes that source’s declarations. In Pagila, the child payment partitions each declare their own keys, so their lists are separate proposals.

**Which enum is the lifecycle, and which time is the creation time.** A record with several string enums is proposed `Stateful` on one of them. Where a rule on this page recognizes the record (an answer, a work's states, a grant's states), it is that state. Otherwise it is the enum named `status` or `state`, or failing that one whose name ends so (`consentStatus`, `grant_state`), ahead of one whose name sorts first, as FDX's `durationType` does before its `status`; failing that, the one whose name sorts first. The others stay in the report as alternatives. `Timestampable` uses `created_at` when present. Otherwise it takes the eligible date-time field whose name sorts first, wherever it sits in the source, skipping `updated_at` and fields named for an end or removal, such as `expires_at`, `deleted_at` and `forgotten_at`. The creation time stays unbound if no field qualifies.

### Agent records and work states

An agent is an actor, not a user: in OODS it is an object of its own that composes `Actor` (kind agent). Where a schema carries the evidence, the importer proposes the agent traits, graded on structure:

| Evidence in the schema | Proposal | Grade |
|---|---|---|
| `owners` or `sponsors` referencing a user, group, organization, team or directory record | `Ownerable` (sponsors as a user or team) | medium |
| A run-as, on-behalf-of, acting-for or identity-parent field referencing a user or other principal | `Actor` (kind agent); keep the grant it acts under as a `Grant` record (the importer drafts none from this field) | medium |
| An `is_bot`, `app` or `is_agent` flag beside a reference to an app or installation record, or a type field declared `"agent"` | `Actor` (kind agent) | medium |
| An `active` or `enabled` flag | `Stateful` with two states; the flag binds no status until you map it to one | weak |
| Any of these field names with no reference or declaration behind it | the same trait | weak |

A per-record bot or app flag says some records are agents; OODS keeps agents in an object of their own, so separate people from agents before accepting `Actor` as an agent. A boolean named `owner` is a role flag, not an owner reference.

Work states arrive through `Stateful`. A proto3 JSON enum (its string values beside an `*_UNSPECIFIED` sentinel pattern and the int32 wire form, as in A2A's `TaskStatus.state`) is read as its string values, without the sentinel. A `status` or `state` field that references a record holding one state enum is flattened to those states, so A2A's `Task`, in the file A2A publishes at `/latest/`, is proposed `Stateful` with its eight task states, and `TaskStatus` stays its own object. The file A2A publishes for v1.0.1 points those references at other files by name (`lf.a2a.v1.TaskStatus.jsonschema.json`); imported alone, the references are reported and skipped, so its `Task` drafts its two ids and `TaskStatus` keeps the eight states.

A person or other principal is a record whose name is user, account, organization, team, group, directory object, person, member or principal. The name is read with one technical suffix off (DTO, VO, Model, Entity, Bean, Resource, Response, Schema, Representation) and with a plural s, so Jira's `UserDTO` and a `users` table count; a name with another word beside it, such as `UserLinkDTO` or `CommitUser`, does not. The same match feeds every rule on this page except the memory rule, whose person is a record named user, person, member or account.

### Approval records

An approval is a decision, not a status: one person's answer about one thing, kept as a record of its own (see [Approvals as decisions](https://github.com/kneelinghorse/OODS-Foundry/blob/v0.26.0/docs/concepts/approvals-as-decisions.md)). Where another system keeps a table of approvals, one answer per row, the importer proposes `Decision` for it, graded on structure:

| Evidence in the schema | Proposal | Grade |
|---|---|---|
| A reference to a person or other principal, beside an answer enum: an approve value, a reject, decline or request-changes value, and every other value is the wait for an answer or how an ask ends (pending, requested, comment, dismissed, withdrawn, expired and the like) | `Decision`, with the chosen principal as the one asked (`asked_of_id`), and `Stateful` on the answer | medium |
| The same, with a reference to one other record, dates, a comment or a commit | the same, with those bound too | medium |
| An answer enum with no eligible principal reference, a principal reference with no answer enum, or a lifecycle with states beyond an answer (draft, published) | nothing | |

An eligible principal reference points to one record and is not named for the asker, author or owner. The importer chooses the first eligible reference to a user, account, person, member or principal. If there is no such reference, it chooses the first eligible reference. The importer binds the rest by structure and name: a reference named for the asker (`requested_by`, `requester`, `author`) as `requested_by_id`; the one other record it references as the thing (`subject_id`); a date-time named for when it was answered (`submitted_at`, `decided_at`), asked (`requested_at`) or due (`due_date`) as `answered_at`, `asked_at` or `due_at`; free text named `body`, `comment` or `notes` as the comment; and a `commit_id`, `sha` or `revision` as what was shown. Every other `Decision` field is bound only to a source field of its own name and type, and otherwise stays unbound: a fact the source lacks is not on the record, and nothing is invented for it. An id bound without its name is shown as the id.

The record's lifecycle is its answer, even where another enum sorts first (Bitbucket's `participant` has `role`, then `state`), and the other enum is reported as an alternative. A default named in the schema takes precedence if it is an enum value. Otherwise, if the first value is an approval, rejection, decline or request for changes and the enum has a pending value, the importer proposes the first pending value in source order. In other cases it keeps the first value. The pending values are pending, waiting, awaiting, requested, not requested, request review, review requested, awaiting approval, pending approval and not yet asked.

Accepting `Decision` never fails for a fact the source lacks. The screen where an answer is given places the available facts on the answer screen. The shipped Approval form shows them above its Answer select. The five facts are the thing, exactly what was shown, the level, the meaning and who is asking, with who it is asked for when the record keeps it. A bound asker is read on the form as a fact, by its id when its name is not bound, and is not edited there. Where the record keeps none of some of them (no field, or only fields declared `unavailable: true`), the accepted object's form composes, and `design_compose`'s reply warns `OODS-V222`, naming them; the warning is not shown at acceptance, so compose the form to see it. If you bind a fact and a screen leaves it out, or puts it in another tab or on the other side of a dialog from the answer, `design_compose` refuses that screen (`OODS-V221`). The answer is the record's status control, or a button for an action its lifecycle declares (Stateful `actions`, such as Approve or Decline), which compose binds at the screen's root; a button that is no declared action is not an answer, since what it does is your product's own code.

Measured on three published schemas: Jira Service Management's `ApproverDTO` is proposed `Decision` with its approver and answer, keeping neither the thing, what was shown, the level, the meaning nor who asked; Gitea's `PullReview` with its reviewer, answer, submission time, body and commit; Bitbucket Cloud's `participant` with its user, answer and time of taking part. Jira's `ApprovalDTO`, the ask that holds its approvers and their final decision, has no person beside its outcome, so it gets no `Decision`; its two dates are links to `DateDTO`, a record of three text renderings and a number, not date fields.

The importer does not propose `Approvable`: an approval outcome kept as a field on the thing, such as GitHub's `reviewDecision`, is not read. A person referenced through a numeric key, such as an integer foreign key, is not bound, because `Decision` keeps ids as text, so that table gets no proposal.

### Records of work

A task is an ask, not a ticket: one ask to one person or agent to do one piece of work, and what became of it (see [Tasks as asks](https://github.com/kneelinghorse/OODS-Foundry/blob/v0.26.0/docs/concepts/tasks-as-asks.md)). Where another system keeps a record of work, the importer proposes `Assignment` for it, graded on structure:

| Evidence in the schema | Proposal | Grade |
|---|---|---|
| A state enum holding a working value, a finished value and a value that means a person is needed, beside a single reference to the one doing the work: a reference to an agent's or an app's own record, or a reference to a person or other principal named for the one doing it | `Assignment`, with the one doing it as `asked_of_id`, and `Stateful` on those states | medium |
| The same, with who asked, the thing, a reference to its own kind, a due date, what was asked, the result or a count of tries | the same, with those bound too | medium |
| Those states with no reference to the one doing the work, such a reference with no such states, a field named like the one doing it that references nothing, or states that never say a person is needed | nothing | |

**The states.** The working values are working, in progress, running, active, processing, started, executing and ongoing. The finished values are finished, completed, complete, done, succeeded, success and successful. A person is needed where a value reads input required, needs input, awaiting input, waiting for input, input needed, requires input, user input required, requires user input, awaiting user input, waiting for user input, waiting for user, awaiting user, waiting on user, needs user, needs human, awaiting human, waiting for human or human input required. Values are read in any case, with their words joined by capitals, underscores, hyphens or spaces (`awaitingInput`, `INPUT_REQUIRED`, `in-progress`), and with a prefix every value shares taken off, so A2A's `TASK_STATE_INPUT_REQUIRED` reads input required. A value written as one run of letters, such as `inprogress`, is not read. Blocked, waiting and pending do not say a person is needed, because they wait on anything: a tracker's blocked issue is the ticket, not a task.

**The one doing the work.** A reference to an agent's or an app's own record (one named agent, assistant, bot, app, application, integration, installation or service principal) is the one doing the work, unless it is named for who asked. Otherwise it is a reference to a person or other principal whose name says so: assignee, assigned to, asked of, agent, app user, app, bot, worker, performer, executor, doer, delegate, delegated to, runner or handler. A reference to a person named for nothing else, such as `user`, is not read as the one doing the work: in an agent's product it is often the person who asked.

**What else is bound.** Who asked: a reference to a person or agent named requested by, requester, creator, created by, submitter, initiator, started by, asked by, triggered by, reporter or author (`requested_by_id`). The thing: the one other record it references or, where it references several, the one named subject, issue, ticket, case, item, work item, target, pull request, merge request, document or record (`subject_id`). The task it came from: a reference to its own kind (`parent_id`). A date-time named due or deadline (`due_at`), free text named prompt, instruction or ask (`instruction`), free text named result or outcome (`result`), and a whole number named tries, attempts, run count or session count (`tries`). Each is bound only where its type matches the trait's field: a same-named field of another type, such as a boolean named `result`, is left unbound, and the proposal stays valid. Every other `Assignment` field (who the work is for, what it waits on, the first ask, the last try, the kept names and the kinds) is bound only to a source field of its own name and type, and otherwise stays unbound.

**Two guesses stop where it fires.** A reference to the record's own kind is the task it came from, so it is not also proposed as a category tree (`Classifiable`). The one doing the work and who asked are bound to their own fields (`asked_of_id` and `requested_by_id`), so they are not also proposed as an owner with nothing bound (`Ownerable`). A reference to an owner still proposes `Ownerable`: on a task, the owner is the one who answers for the work. Where the rule does not fire, it adds nothing: the record gets what the importer drafts without it, including how the lifecycle and the creation time are chosen. The record's lifecycle is its work's states, even where another enum sorts first; the other enum is reported as an alternative.

Measured on five published schemas:

- Linear's `AgentSession` is proposed `Assignment` with its app user as the one doing the work, its creator as who asked and its issue as the thing, and its status as its lifecycle. Linear says that when an automation hands an issue to an agent, the creator is the issue's assignee, on whose behalf the agent works: check who asked before accepting.
- A2A's `Task` and MCP's `Task` hold such states but name no one: no field references a person or an agent, so they gain nothing, and an agent's work keeps the states its protocol gives it.
- GitHub's agent task holds them too (`in_progress`, `completed`, `waiting_for_user`), but nothing in it references the one doing the work: its custom agent is an object written inside the task, not a reference to a record, and so is its creator, who would be who asked. It gains no `Assignment`. Its lifecycle is its `state`, not `creator_type` (user or organization), the enum that sorts first.
- Devin's session references no person's or agent's record, and writes a person needed as `blocked`, which the importer does not read as one.
- A tracker's issue gets nothing new: Linear's `Issue` references its assignee and its parent, but its state is a record a team defines, not an enum.

A reference held as a number or in a UUID column is not read as the one doing the work, because `Assignment` keeps ids as text, so that table gets no proposal. Who answers for the work is never guessed from the one doing it: accept `Ownerable` where the record names an owner.

#### How other systems' states read against a task's

The importer keeps each system's own states and renames none. This is how they read against `Task`'s eleven, for a person mapping one to the other; "none" means the system has no such state.

| Task | A2A v1.0.1 | MCP 2025-11-25 | Linear agent session | GitHub agent task | Devin session |
|---|---|---|---|---|---|
| Not started | `TASK_STATE_SUBMITTED` | none | `pending` | `queued` | none |
| Working | `TASK_STATE_WORKING` | `working` | `active` | `in_progress` | `working`, `resumed` |
| Needs input | `TASK_STATE_INPUT_REQUIRED`, `TASK_STATE_AUTH_REQUIRED` | `input_required` | `awaitingInput` | `waiting_for_user` | `blocked`, which Devin describes as waiting for user input |
| Waiting | none | none | none | none | none |
| Paused | none | none | none | none | none |
| Outcome unknown | none arrives: `TASK_STATE_UNSPECIFIED`, which A2A describes as an unknown or indeterminate state, is read as a placeholder and not imported | none | none | none | none |
| Finished | `TASK_STATE_COMPLETED` | `completed` | `complete` | `completed` | `finished` |
| Failed | `TASK_STATE_FAILED` | `failed` | `error` | `failed` | none |
| Declined | `TASK_STATE_REJECTED` | none | none | none | none |
| Cancelled | `TASK_STATE_CANCELED` | `cancelled` | none | `cancelled` | none |
| Handed over | none | none | none | none | none |

Not placed, because their schemas say too little: Linear's `stale` and `stopping`; GitHub's `idle`, and its `timed_out`, which could be a failure or an outcome nobody knows yet; and Devin's `expired` and its requests to suspend and resume.

### Records of a grant

A grant is a standing yes, not a setting: one set of terms on which one actor may act for one person or organization, until it ends (see [Grants as standing yeses](https://github.com/kneelinghorse/OODS-Foundry/blob/v0.26.0/docs/concepts/grants-as-standing-yeses.md)). Where another system keeps a record of a grant, a consent or a connection, the importer proposes `Mandate` for it, graded on structure:

| Evidence in the schema | Proposal | Grade |
|---|---|---|
| All three together: a state enum holding a value in force beside a value that says it was revoked or ended; a date-time named for an end; and a single text reference to an agent's or an app's own record, not named for who asked | `Mandate`, with the agent or app as who holds it (`granted_to_id`) and the end as `ends_at`, and `Stateful` on those states | medium |
| The same, with references for who gave it, who asked for it, who ended it and who it is for, or a date-time named for its last use | the same, with those bound too | medium |
| Any one or two of the three | nothing | |

**The states.** In force: active, granted, authorised, authorized, in force and valid. Revoked or ended: revoked, expired, ended, terminated, withdrawn and deactivated. They are read in any case and spelling, with a prefix every value shares taken off, as a record of work's are. Approved is an answer, not a state in force, and cancelled ends a subscription as often as a grant, so neither is read. A grant record's state is its lifecycle, even where another enum sorts first.

**The end.** A date-time named expires, expiry, expiration, expired, valid until, valid to, end or ends, in any spelling (`expirationTime`, `consentExpiry`, `token_expires_at`, `valid_until`, `ends_at`).

**Who holds it, and who else it names.** Who holds it is a reference to an agent's or an app's own record (one named agent, assistant, bot, app, application, integration, installation or service principal), unless it is named for who asked; where the record references several, the one named granted to, grantee, holder, held by, agent, app, application, client, delegate, delegated to, bot, integration or installation. Among its references to people and organizations, the importer then binds who gave it (named granted by, grantor, giver, given by, authorised by, consented by or issued by: `granted_by_id`), who asked for it (the names that say who asked for a record of work: `requested_by_id`) and who ended it (revoked by, ended by, terminated by, withdrawn by or deactivated by: `ended_by_id`). Who it is for (`granted_for_id`) is the one left once those, and any owner or sponsor, are taken; where several are left, it is the one named granted for, on behalf of, for, principal, customer, account, organization, org, tenant, user, subject or resource owner. A date-time named last used or last accessed is its last use (`last_used_at`). Every other `Mandate` field binds only to a field of its own name and type, such as the scope, what the holder may do (`allowed_actions`), asks first for (`asks_first_for`) and never does (`never_allowed`), the limits, why it ended, the time zone and the end in people's own words (`ends_note`). A same-named field of another type, such as a `scope` kept as a list, stays unbound, and the proposal stays valid.

**What it stops.** The references it binds are not also proposed as an owner with nothing bound (`Ownerable`) or as the record acting for someone (`Actor`). A reference to an owner or a sponsor still proposes `Ownerable`: the one who answers for a grant. Where all three facts hold, the grant wins over an answer enum's reading as an approval: a consent record that keeps a person's answer (approved, rejected) beside its state (active, revoked) and an end gets `Mandate`, not `Decision`; without the end it gets `Decision`, as before.

Measured on four published grant schemas and a team's table, downloaded on 14 November 2026:

- FDX 6.6's Consent Grant has the state (`ACTIVE`, `EXPIRED`, `REVOKED`) and the end (`expirationTime`), but its parties are a list of objects written inside the grant, not a reference to the app's record, so it gets no `Mandate`. Its lifecycle is its `status`, not `durationType`, which sorts first.
- Stripe's shared payment issued token, a preview API, has a state (`active`, `deactivated`, `requires_action`), but its end is inside its usage limits, and its times are Unix seconds, not date-times, so it gets no `Mandate`. Its lifecycle is its `status`, not `deactivated_reason`, which sorts first.
- ReBIT's Account Aggregator 2.1.0 splits its consent in two. The consent artefact has the state (`ACTIVE`, `PAUSED`, `REVOKED`, `EXPIRED`) and no end; the signed consent detail has the end (`consentExpiry`) and no state, and writes its data consumer inside itself. Neither gets `Mandate`. The signed detail's creation time is its `consentStart`, never its `consentExpiry`.
- GitHub's organization programmatic access grant has no state (only a `token_expired` flag), writes its end as text with no date-time format, and its one reference is the token's user. It gets no `Mandate`, and its lifecycle guess is still `repository_selection`, its only enum.
- A team's flat grant table in Prisma, with text ids, binds each of these it has a column for: `Mandate` with its agent as who holds it, its organization as who it is for, who gave it, asked for it and ended it, its end, its last use, its scope and its time zone, and its status as its lifecycle. The same table in SQL with uuid ids gets none, because `Mandate` keeps ids as text and a trait field binds only a field of its own type.

**Where the evidence stops.** The published grant schemas nest their terms: FDX's resources, Stripe's usage limits, UK Open Banking's control parameters. An import fills in the state, the end, the people, agents and organizations held as single references, and the times; it never fills the scope or the limits written inside the record. A holder held as a number or a UUID proposes no `Mandate`, and any other reference held so binds nothing. Bind the rest by hand when you accept, or keep them as the record's own fields.

### Records of what an assistant keeps

A memory is a claim, not a fact: what an assistant or an agent keeps about a person, which may be what they said or what it concluded on its own (see [Memories as claims](https://github.com/kneelinghorse/OODS-Foundry/blob/v0.26.0/docs/concepts/memories-as-claims.md)). Where a team's own store keeps memories, the importer proposes `Remembered`, graded on structure:

| Evidence in the schema | Proposal | Grade |
|---|---|---|
| All three together: a person, either a reference to a person's record or a text field named `user_id`, `person_id`, `about_id` or `subject_id`; the free text a memory says, named memory, content, text, words, body or fact; and one signal: a field named for how it was made whose values map to the trait's, a boolean named synthesized, inferred or derived, or a key named replaced by or superseded by | `Remembered`, with who it is about (`about_id`) and what it says (`words`) | medium |
| The same, with the person held only as a named text field | the same, no higher | medium |
| Any one or two of the three | nothing | |

A `scope` is never read as a person: stores use it for a user, a team or anything else. A chat table has a person and text but no signal, so it gets nothing.

**How it was made.** A field named origin, origin type, provenance, source type, memory origin or created via binds as how a memory was made (`origin`), and its values read by their words: told, stated, said, explicit, user or direct reads "Said by the person it is about"; inferred, concluded, derived, implicit, assistant or guessed, "Concluded, not said by the person"; combined, synthesized, merged, consolidated or summary, "Made from other memories"; imported, import, copied or migrated, "Copied in from another store"; and added, admin, manual or operator, "Added by someone else". A value whose words name none of them, or two, reads "Not known". Accepting the proposal writes those labels on the field. Where the source has no such field, how it was made stays the trait's own field and reads "Not known": the importer never guesses it from a flag or a state.

**The other fields.** A reference to an agent's own record, or a text or UUID field named agent, assistant, bot or kept by, is who keeps it (`kept_by_id`). A key named replaced by or superseded by is the memory that replaced it (`replaced_by_id`); a key named supersedes or replaces names the memory this one replaced, which the trait does not hold, so it binds nothing and is no signal. A declared self-reference is also proposed as `Supersedable`, so accept the one that fits. A date-time named expires, expiry or expiration is when it expires (`expires_at`). A date-time named removed, forgotten, deleted or erased, on its own or with at, on, date or time, can bind as its removal time (`removed_at`) when a kept memory can leave it empty. A memory with that time set shows no words. The report flags a field named for a removal that is not a date-time (a date or a boolean, for example), one every record must hold, and several candidates when the lifecycle cannot tell them apart. Other fields bind by their own name and type. `Remembered`'s ids bind a uuid key as well as a text one; every other trait's ids bind text only. The person and the agent it binds are not also proposed as an owner. A memory is never named by its words: where the store keeps no name of its own, the draft names it by its id, and its pages title it with the person it is about. Add a name field to name it as the shipped `Memory` does ("Memory about Ruth Adeyemi, Sep 28, 2026, 9:12 PM UTC").

**Accepting it.** The accepted object is read-only, as the shipped `Memory` is: your product's store writes it, so it composes no form, and so no workflow, Edit or Delete. It shows on a card as well as a list and a detail page. A state named removed, forgotten, deleted or erased or a set removal time hides the memory’s words, its source note and its statement. Where the store does not say what removing a memory would leave, or what remains once it is removed, those stay the trait's own fields and read "Not reported", as how it was made reads "Not known".

When a re-import binds a previously unbound removal time, `object_import_read` with action `show` lists the old Remembered configuration under `diff.traits.gone` and its replacement under `diff.traits.open`. Copy the new Remembered proposal’s `id` from `proposals`, add it to `diff.keep.proposals`, and pass those IDs in `objects[].proposals` when applying with `overwrite: true`.

#### Examples from the import fixtures

| The store | What arrives |
|---|---|
| Mem0's published API description, whole (`GET /v1/memories/{memory_id}/`, the only one of its 64 drafted objects proposed `Remembered`): `user_id` as text, `memory`, `synthesized` and `replaced_by` | `Remembered`, medium: who it is about (`user_id`), what it says (`memory`), who keeps it (`agent_id`) and the memory that replaced it (`replaced_by`). Mem0 does not say how a memory was made, so it reads "Not known"; `synthesized` is evidence, not bound. Its `expiration_date` is a date, not a date-time, and stays unbound, and its `lifecycle_state` declares no values, so no lifecycle is proposed. |
| A team's Postgres table: a person reference, a text column, an origin enum and a `superseded_by` key | `Remembered`, medium: who it is about (`user_id`, a uuid reference), what it says (`content`), how it was made (`origin`, its values labeled: `user_stated` reads "Said by the person it is about"), who keeps it (`agent_id`), the memory that replaced it (`superseded_by`), when it expires (`expires_at`) and when it was forgotten (`forgotten_at`), with `Stateful` on its state and `Supersedable` for `superseded_by`. Its chat table gets nothing. |
| Microsoft's published `MemoryItem`, for its agent service's memory: `memory_id`, `updated_at`, `scope`, `content` and `kind` | Nothing: it holds no person and no signal, and keeps no created time either. A team that keeps these writes its own object composing `Remembered`, binding `about_id` to the field that names the person in its own records. |
| A store of files, as Anthropic's memory tool and Letta's memory files keep them | Nothing to import: a file has no schema. Write one object composing `Remembered` for what your product shows of each file. |

### Apply what you accept

Call `object_import` with `action: "apply"`:

```json
{"action":"apply","importId":"<from draft>","objects":[{"name":"YourObject","proposals":["<accepted proposal id>"]}]}
```

Omit `proposals` to accept the base draft with none of its proposed traits or lists. Accept dependencies in the same call unless they are already registered. The batch validates all definitions, writes them in dependency order, and composes each supported context transiently, including timeline where declared or contributed by an accepted lifecycle/history trait. Read-only sources omit form. Cyclic relationships are retained: all files exist before composition. A write or composition failure restores previous files byte for byte and removes newly created files. A filesystem lock excludes concurrent registration/import writes; this is rollback on operation failure, not a crash-recovery database transaction.

`overwrite: true` permits replacing your existing objects. Replacing a shipped object requires its exact name in `confirmShipped`, for example `"confirmShipped":["User"]`; the first replacement needs nothing else. Replacing your team's copy of it again also needs `overwrite: true`. Naming one shipped object does not confirm another.

## What is preserved

Primitive fields, supported formats, nullability, examples, defaults and constraints become object fields. Compatible `allOf` declarations merge; conflicting intersections are reported. `oneOf`/`anyOf` alternatives remain distinct, including discriminators; a null-plus-one-type union can become a nullable field. Named object references become relationship identifier fields, including a reference wrapped in `allOf` beside nothing but annotations, the way OpenAPI 3.0 writes a described reference. Swagger 2.0's `file` type is read as a binary string. Source names and every normalized value retain file/pointer provenance. A schema an API writes inline, in an operation, is named by its title or, failing that, by where it sits: the method, the path and its role there, so the response of `GET /v1/memories/{memory_id}/` drafts as `GetV1MemoriesMemoryIdResponse`. An inline record with the same shape as one already read, apart from its descriptions, is drafted once, and a schema that only points at a named schema is that schema, drafted under its own name; the report names each place.

Read-only fields are omitted from editable forms. Write-only fields and their samples are omitted from read screens. Maps, nested documents, unconstrained values, unsupported unions and unsupported metadata remain in the hub with explicit unmapped outcomes. API operations do not become executable actions. Samples without supplied examples are illustrative, not customer records. The report's mapped, proposed and unmapped counts sum to its total. In a mixed SQL or Prisma folder, the report names files outside the selected reader.

Generated forms carry required fields, native types, supported string lengths and patterns, and inclusive numeric bounds. An integer's exclusive bound becomes the nearest permitted integer. Patterns that are invalid under the browser's Unicode sets flag are reported and skipped. Other formats such as hostname, UUID, currency codes and phone, `multipleOf`, item counts beyond the existing TagInput limits, database precision and scale, and dbt lengths have no additional native form check. Your service still validates writes.

## The hub vocabulary

The hub is JSON Schema 2020-12 plus `x-oods` annotations, with its own Ajv vocabulary instance. Its [schema](object-hub.schema.json) ships beside this guide. `$defs` contains named schemas. `x-oods.version` is `1`; `sources`, `sourceNames` and `provenance` record the input identity. A provenance key is a hub JSON Pointer, and its value is `{ "file": "source.json", "pointer": "/components/schemas/Widget" }`.

Schema annotations can carry `relationships` (target, via, cardinality, label), `enumLabels`, `localeLabels`, `currency` (field, optional positive minorUnits divisor), `unit` (field or symbol), `lifecycle` (field, states, initialState), `history` (field, timestampField), and `traitProposals` (name, parameters, grade, evidence). These annotations are preserved even when the current object projection cannot use them. Explicit currency annotations become money semantics; field names never imply money. Each proposal's evidence has file, pointer, reason, and kind (`name`, `structure`, `declaration`). Name-only evidence stays weak even if a producer labels it strong.

## Export from your own tools

Run the export in your own trusted project, save the resulting JSON, then give only that file to OODS Foundry. These are export expressions/commands, not programs OODS Foundry runs:

| Source | One-line export |
| --- | --- |
| [Zod 4](https://zod.dev/json-schema) | `console.log(JSON.stringify(z.toJSONSchema(YourSchema)))` |
| [Valibot](https://valibot.dev/guides/json-schema/) | `console.log(JSON.stringify(toJsonSchema(YourSchema)))` using `toJsonSchema` from `@valibot/to-json-schema` |
| [TypeBox](https://github.com/sinclairzx81/typebox) | `console.log(JSON.stringify(YourTypeBoxSchema))` |
| [Effect 3](https://effect.website/docs/v3/schema/json-schema) | `console.log(JSON.stringify(JSONSchema.make(YourSchema)))` using `JSONSchema` from `effect` |
| [Pydantic](https://docs.pydantic.dev/latest/concepts/json_schema/) | `print(json.dumps(YourModel.model_json_schema()))` with Python's `json` module |
| [TypeScript types](https://github.com/vega/ts-json-schema-generator) | `npx ts-json-schema-generator --path 'src/model.ts' --type 'YourType' > schema.json` |

Converters cannot represent every transformation, refinement or runtime behavior as JSON Schema. Review their export diagnostics and the import report. OODS Foundry's accepted YAML stays the canonical object definition; another discovery tool can produce the documented hub without access to OODS Foundry internals.

Broken local JSON Pointers are preserved as `x-oods-unresolved-ref` with an unmapped link and source location; they never become invented relationships. Network and named-anchor references are reported and skipped. Outside-folder and escaping-symlink references refuse the whole import before an outside read, and so does any symbolic link in a source folder. Traversal is bounded to 160 nesting levels and ten million values, including YAML alias expansion.

Imported records use declared titles or natural keys, then identifiers. An email-address object can use its address as its reference label when the source supplies no title. Authored enum labels travel with the accepted definition and remain visible when you read it back. Samples are deterministic and checked against enum, pattern, format and bounds; unsatisfiable sample constraints are reported. Field help comes only from source descriptions. Date-only values display without a time. Declared relationships use related sample records in form pickers; applications supply their live choices. Accepting a related-list proposal adds its declaration to `metadata.relatedLists` on the object whose page shows the matching records.

## Postgres DDL and migrations

Pass a `.sql` file or migration folder, or `source.format: "sql"` with inline SQL. The reader parses schema declarations and replays them in memory; it never connects to a database or executes SQL. It reads columns/types, NOT NULL, literal defaults, enum types, primary/unique keys, scalar foreign keys, comments, literal CHECK comparisons/IN lists, and direct-column view projections. `now()` supplies timestamp evidence without evaluation. Views are read-only. A foreign key written `REFERENCES t`, with no column, is read as PostgreSQL reads it, as a key to `t`'s declared primary key, never a column guessed to be the key. It is read across files and in any order; where `t` or its primary key is declared after the key, which PostgreSQL would refuse, the report says so. Where `t` declares no primary key, or the key's columns do not match it, the key is reported and its field kept without a relationship. `DEFERRABLE`, `INITIALLY` and `NOT VALID` on a key are read, and do not change the object. Composite foreign keys, complex view expressions, procedural SQL and unsupported syntax are individually reported.

Prisma migration timestamp folders, Flyway numeric versions, golang-migrate `.up.sql` files and Rails `structure.sql` work as files. Drizzle follows `meta/_journal.json`; unlisted SQL and down/undo migrations are reported and skipped. ALTER, DROP and RENAME update the replayed schema. Postgres is the supported dialect; MySQL and SQL Server dialect support remains later work, with unsupported statements reported rather than guessed.

## Prisma and dbt

Pass `source.format: "prisma"` with a `.prisma` file or a schema folder. Models, enums, native types, keys, literal defaults and documentation are projected. Relation navigation uses its declared foreign key when available. Generated defaults and `@updatedAt` are read-only; source table/column mappings remain in the hub. Generators and datasource declarations are never executed.

Pass `source.format: "dbt"` with a manifest or a project properties folder. A compiled manifest is authoritative when supplied. YAML models, sources, snapshots, column tests, constraints and semantic declarations provide fields and relationships; both standalone semantic models and embedded column entities/dimensions with simple metrics are supported. All dbt objects are read-only. Snapshots include history and offer Supersedable. Jinja, SQL expressions, custom tests and dynamic descriptions are reported without execution. Missing types stay unmapped; a familiar column name does not supply a type.

## OData and GraphQL

OData accepts CSDL JSON or XML/EDMX (`source.format: "odata"`). Entity/complex types, enums, keys, inheritance and navigation references become hub schemas. Draft names use local type names with deterministic collision suffixes; full service names stay in provenance. Scalar navigation uses its declared foreign key in one editor, including v2 association constraints. HeaderInfo names records, LineItem supplies `metadata.listColumns`, FieldGroup/Facets group details, Common labels/text/value lists shape fields and pickers, ISO currency pairs supply money semantics, literal units label values, and capability restrictions remove forms when inserts and updates are prohibited. Nullable display text is supported. Dynamic units, unresolved translation tokens and unsupported vocabulary expressions stay preserved and reported. XML refuses DTD/entity declarations; vocabulary URLs are never fetched. XML and JSON retain their respective nullability defaults.

GraphQL accepts SDL (`.graphql`/`.gql`) or introspection JSON (`source.format: "graphql"`). Object types draft as records; mutation input types remain explicitly reported and are not drafted as records. Enums, nullability, lists, descriptions and deprecation metadata are retained; interfaces and unions remain alternatives, not merged records. Object fields become relationships. Operation roots and resolvers are not run. Custom scalar names do not supply types: only explicitly supported `@specifiedBy` URLs provide format evidence. Duplicate field declarations are reported and the first stays in effect.

Hand-written objects can use `metadata.listColumns: [{field: name, label: Name}, {field: total}]` to select and order fields in list rows. Every column must name a composed field. Source annotation support uses the same object contract.

## Accepted trait field bindings

A proposal carries one configuration per trait and all of its evidence. Accepting a Timestampable or Stateful proposal records `fieldBindings` on the trait reference. Screens and generated React and Vue apps then use the bound source fields for the record's status, history, created and updated times, and last event and its time, and, in an object that binds them, its archive flag and archive time. Related lists follow the binding for lifecycle history. In a list source, `state_history[].<key>` names that history role even when the record keeps it under another field name. An alternative configuration stays in the report with its reason; review the selected binding before accepting.

Hand-written object definitions can use the same declaration. For a record whose own key is neither `id` nor `<object_name>_id`, set `semantics.<field>.ui_hints.primaryKey: true` on the single field that identifies it. The form omits a marked UUID key. A key a person types, such as a SKU, stays on the form.

```yaml
traits:
  - name: Stateful
    parameters:
      states: [open, closed]
      initialState: open
    fieldBindings:
      status: state
  - name: Timestampable
    fieldBindings:
      created_at: placedAt
      updated_at: updatedAt
      last_event: null
      last_event_at: null
```

Binding targets must be fields declared in the object's schema with a matching type. `null` explicitly omits a canonical field the source does not provide, including its view bindings. Without `fieldBindings`, a trait keeps its existing fields and behavior. Imported proposals omit each canonical record field the source does not supply, with a `null` binding. `Remembered` keeps three as its own fields instead: an absent `origin` reads "Not known", and an absent `removing_leaves` or `remains` reads "Not reported". A proposal with no supported field bindings says that it contributes no record views. A single supplied creation time also serves the list timestamp. Timestamped objects can show that fact on their timeline without invented lifecycle events.

Detail screens resolve related records from the same sample lookup used by form pickers. OData `Common.Text` supports a local label field or one navigation hop through a declared foreign-key constraint, such as `Agency/Name`. Generated lookup labels contain imported samples only: connect your application's relationship data for real records. Declared list-column labels take precedence over field semantics labels, then the human-readable field name.

## Declare money when accepting

A numeric field remains a number until its currency is declared in the source or explicitly accepted. Use `object_import_read` with `action: "show"` to review a draft, then add `currencies` to its accepted object when you call `object_import` with `action: "apply"`:

```json
{"action":"apply","importId":"<reviewed importId>","objects":[{"name":"Order","proposals":["<reviewed proposal id>"],"currencies":{"total":{"field":"currency"}}}]}
```

The currency field must be a declared string field. Add `minorUnits: 100` for amounts stored as cents; omit it for major units. The whole batch is validated before any definition changes.
