---
name: implement-spec
description: "Implement the result of /to-spec and /to-tickets in code."
disable-model-invocation: true
---

You have been provided a spec. This spec should have tickets associated with it, describing how to implement the spec.

Follow the [local issue tracker](../../../documents/agents/issue-tracker.md), [delegation rules](../../../documents/specs/README.md) and [Git workflow](../../../documents/agents/git.md).

The goal is the entire spec implemented on a single **integration branch**, with every ticket resolved the way the issue tracker closes work.

The tickets are not a list of steps. They are a **task graph** with blocking relationships between them. This means there is always a **frontier** of tickets which are ready to be grabbed.

Delegate all hands-on work, including debugging, to subagents, each started with a fresh context window.

Communication to and from subagents should be sparse. Communicate primarily through **context pointers**: to the spec, tickets, research notes, and previous commits. Don't duplicate information already available via pointers.

**Implementer subagents** should be run in the background where possible for maximum concurrency.

## Steps

1. Read the spec and tickets to understand the task graph.

2. (optional) Use an **exploration subagent** to conduct any exploration required by the tickets - relevant codebase files or external documentation. Ensure the exploration subagent can save files - it should save its markdown notes in a directory outside the repo, accessible by all future subagents. This lets **implementer subagents** focus on implementation rather than exploration.

3. Create `feat/<feature>` from dev or resume the existing feature branch. Use it as the integration branch for all tickets.

4. Use a fresh **implementer subagent** for each ticket, each in its own worktree on its own branch. Each implementer subagent:
   - creates or resumes `ticket/<feature>/<NN>` based on the integration branch, preserving existing changes;
   - calls the Skill tool with `tdd` to build the ticket;
   - commits only its changes using `feat(<feature>/<NN>): <description>` and reports the result to the coordinator.

5. Verify acceptance and squash each ticket into `feat/<feature>` as one `feat(<feature>/<NN>): <description>` commit. Integrate serially, verify the result and mark the ticket resolved before releasing dependent work.

6. If this changes the **frontier** of available tickets, kick off more **implementer subagents** to work on the new tickets. This allows for maximum concurrency.

7. Once all tickets are complete, call the Skill tool with `code-review` on the feature branch against dev. Apply and verify review fixes on the feature branch.

8. Report the feature branch and verification results. Stop there by default. Only on explicit request, squash the feature into dev as `feat(<feature>): <description>`. Merging dev into main requires its own explicit request and preserves feature commits. Push only when explicitly requested.

9. Clean up only clean worktrees created for successfully integrated tickets.
