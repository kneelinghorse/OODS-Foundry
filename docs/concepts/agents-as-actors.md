# Agents as actors

An AI agent that acts inside a product is an **actor, not a user**. In OODS Foundry it is an object of its own, `Agent`. Both `Agent` and `User` compose `Actor`, which models their ability to act. It answers to a sponsor, holds roles, has a lifecycle, and acts for people and organizations under grants that your product checks. A generated app's history line can name who acted for whom and under which grant, when the app is told.

![The Agent list: each agent with its status, its sponsor and an Agent mark among its row labels](agents-as-actors/agent-list-light.png)

## Why not a kind of user

Many products store their agents as users, often with a flag. They do it because their roles, licences and audit logs can only point at users. In OODS a `User` is a person's account, with home and billing addresses, notification preferences and a required email, and none of that describes an agent. The newer identity systems give agents a principal type of their own: Google's agent identities, Okta's AI agents, the SCIM `Agent` resource draft and AWS AgentCore's workload identities.

OODS composes objects from traits, so the fix is in the traits: everything that names an actor accepts any object that can act.

## The object and its traits

`Agent` composes five traits:

| Trait | What it gives an agent |
|---|---|
| `Actor` (kind `agent`) | The ability to act: to be named in history, hold a role, own a record. An agent is marked **Agent** in lists, cards and its own page. |
| `Ownerable` | A required **sponsor**: a person or a team the agent answers to. |
| `Authable` | Roles, through the same memberships people have. A membership names a user (`user_id`) or any other actor (`actor_id` with `actor_kind`). |
| `Stateful` | A lifecycle: draft, active, paused, retired. |
| `Timestampable` | When it was created and last changed. |

`User` composes `Actor` too, as a person. Its fields and screens are unchanged.

Agent's own fields are one line of text each, so they show on its page and edit in its form:

- `provider`: who built or runs it;
- `skills`: what it can do, such as "Look up invoices; Match payments to invoices; Resend payments";
- `acts_for`: who it acts for, one phrase per party restating the grant it holds for that party, such as "Tidewater Co-op · invoices and payments · until 31 Dec 2026". A standing yes inside a grant is covered by the grant it sits in. These are your product's words beside the record: the agent's page also lists who it acts for from the grants themselves;
- `allowed_actions`, `asks_first_for` and `never_allowed`: its rules, what it may do with no one's yes, what needs a person's yes first (asked each time, or given in advance under a grant), and what nothing permits.

A list is written as one line with its items separated by "; ", and "None" when it is empty.

![An agent's page: its status, sponsor, approval rules and the history of who changed it](agents-as-actors/agent-detail-light.png)

## Who a change can name

The line an agent leaves in another record's history is its most-seen screen. Every recorded change can name three parties, through optional fields on a history entry (`Stateful`'s `state_history`, `Auditable`'s `audit_log`):

| Field | Holds |
|---|---|
| `actor_name`, `actor_id` | who acted |
| `actor_kind` | person, agent or system |
| `on_behalf_of_name`, `on_behalf_of_id` | who it acted for |
| `approved_by_name`, `approved_by_id` | who approved it, when someone did |
| `approval_id`, `approval_level` | the approval the yes is kept in, and its level of yes |
| `grant_id`, `grant_name` | the grant the agent acted under |
| `task_id`, `task_name` | the task the change was made under |

Every history in OODS Foundry prints them as one line:

- **Billing Agent for Tidewater Co-op · approved by Ruth Adeyemi (level: Approval) · grant: Tidewater invoices and payments · task: Get INV-2026-0155 paid**: an agent acting for an organization under the grant it holds, with a person's approval at the level the change needed, as part of a task;
- **Ruth Adeyemi**: a person acting for herself;
- **Billing Agent**: an agent acting as itself.

A history written before these fields, with no names, shows exactly as it always has.

![A payment's timeline: the transfer was returned, then sent again by the Billing Agent for Tidewater Co-op, approved by Ruth Adeyemi at the Approval level, under the Tidewater grant, as part of the task Get INV-2026-0155 paid](agents-as-actors/transaction-timeline-light.png)

## On whose behalf: a grant

"On behalf of" is a grant, not a property of the agent. A `Grant` is a standing yes from the person or organization acted for to the agent:

- it keeps who gave it and in what capacity, who it is for, who holds it, what it covers, its three lines for that party, its limits and its end, and who answers for it;
- its lifecycle is its own: requested, then given (active), declined, withdrawn or expired unanswered; once given it may be paused and resumed, and it ends revoked, expired or replaced;
- in OODS Foundry's samples, every line the agent writes for the party names it (your product writes those two optional fields), and the agent's `acts_for` restates it on its own page.

See [Grants as standing yeses](grants-as-standing-yeses.md). A `Relationship` of type `delegation` is the link alone, for teams that keep one.

**Handing work to another agent passes on no authority.** Each agent acts under its own grant. A second agent, such as one that checks the tax on an invoice, is its own `Agent`, with its own sponsor, roles, rules and grants. The work it is given now has a record, its own `Task`, which names the task it came from and the first ask; being given the work still gives it none of the first agent's authority (see [Tasks as asks](tasks-as-asks.md)). In this release a helper acts under its own grant from the one the work is for, given by a person: the first agent may ask for it, and the grant records that it asked. A grant passed on from one agent to another is not modelled: a grant runs from the person or organization acted for to its holder, and nothing ties a helper's grant to the grant it came from, limits it to that grant's scope and end, or ends it when that grant ends. A history line names one party acted for, not a chain.

## Approval and work

Approval is a rule per action, not a trait of the agent: an action is allowed, needs a person's yes first (asked each time, or given in advance by a standing yes under a grant), or is never taken. That is what `allowed_actions`, `asks_first_for` and `never_allowed` record. When a person approves an action the agent asked about, the change names them (`approved_by_name`), and can point at the approval itself (`approval_id`) and name its level (`approval_level`). The approval is a record of its own: see [Approvals as decisions](approvals-as-decisions.md).

The work an agent is asked to do is a `Task`: one ask to one actor, with who asked, for whom, who is doing it and who answers for it (see [Tasks as asks](tasks-as-asks.md)). An agent protocol's own task record keeps the states its protocol gives it. A2A v1.0.1 defines nine task states, written as that version writes them: `TASK_STATE_SUBMITTED`, `TASK_STATE_WORKING`, `TASK_STATE_INPUT_REQUIRED`, `TASK_STATE_AUTH_REQUIRED`, `TASK_STATE_COMPLETED`, `TASK_STATE_FAILED`, `TASK_STATE_CANCELED`, `TASK_STATE_REJECTED` and `TASK_STATE_UNSPECIFIED`. Eight arrive through the importer as a `Stateful` lifecycle on the record that holds them; the ninth, which A2A describes as an unknown or indeterminate state, is read as a placeholder and left out.

## Bringing your own agent records

`object_import` recognizes agent records where the schema carries the evidence, and grades each proposal by it: owners or sponsors that point at people or groups, a run-as or on-behalf-of reference, a bot or app flag beside an app reference, an enabled flag. A name alone is weak evidence, and nothing is applied without your acceptance. See [IMPORTING-OBJECTS.md](../../packages/foundry/IMPORTING-OBJECTS.md).

## When a product needs the agent to be a user

Some features only accept users: a seat licence, a mention picker, a sign-in. Microsoft's Entra Agent ID handles this with an optional agent user, a user account linked one-to-one to the agent identity and made only where the agent has to act as a user. In OODS, model the same thing as two records: the `Agent`, and a `User` for the account that feature needs, linked by a `Relationship`. Keep the agent's approval rules, sponsor and history on the `Agent`.

## What OODS Foundry does not do

It models and renders. It does not run agents, issue tokens, check permissions or enforce approval rules; those belong to your runtime, your identity provider and your directory.
