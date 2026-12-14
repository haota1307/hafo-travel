---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Read [the Git workflow](../../../documents/agents/git.md) before starting. Work on `ticket/<feature>/<NN>` based on `feat/<feature>`, or on `feat/<feature>` based on dev for a spec without tickets. Never commit directly to main or dev.

If the user passes a ticket reference, fetch it (and its spec, if any) from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Commit only your changes using `feat(<feature>/<NN>): <description>` for tickets or `feat(<feature>): <description>` for an unsplit spec.

Review against the feature branch for a ticket or dev for an unsplit spec. Follow the project delegation rules for code-review. Commit fixes on the same working branch.

Under implement-spec, leave integration to the coordinator. Otherwise, squash each accepted ticket into the feature branch as one ticket commit. Stop at the feature branch unless the user explicitly requests further integration. Push only when explicitly requested.
