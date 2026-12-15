---
name: implement
description: "Implement a piece of work based on a spec or set of tickets."
disable-model-invocation: true
---

Read [the Git workflow](../../../documents/agents/git.md) before starting. Create `feat/<feature>` from local `main` or resume it in the original project directory. Use `ticket/<feature>/<NN>` from that feature branch only when isolation is needed. Include any uncommitted prerequisites from the coordinator.

If the user passes a ticket reference, fetch it (and its spec, if any) from the issue tracker and state its title before starting. If the reference is ambiguous, ask.

Call the Skill tool with "tdd" where possible, at pre-agreed seams.

Run typechecking regularly, single test files regularly, and the full test suite once at the end.

Review the ticket against its starting state or the full feature against local `main`. Include new files and follow the project delegation rules for code-review. Leave implementation, documentation and review fixes unstaged. Preserve any existing user staging.

Under implement-spec, report all changed, new and deleted files to the coordinator for integration. Otherwise, apply the accepted changes in the original feature working tree and follow the Git workflow for cleanup. Stop with the changes ready for user review. Never commit or push unless the user explicitly requests that specific action.
