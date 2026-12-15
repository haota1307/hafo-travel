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

Communication to and from subagents should be sparse. Communicate primarily through **context pointers**: to the spec, tickets, research notes, and the current working files. Don't duplicate information already available via pointers.

**Implementer subagents** should be run in the background where possible for maximum concurrency.

## Steps

1. Read the spec and tickets to understand the task graph.

2. (optional) Use an **exploration subagent** to conduct any exploration required by the tickets - relevant codebase files or external documentation. Ensure the exploration subagent can save files - it should save its markdown notes in a directory outside the repo, accessible by all future subagents. This lets **implementer subagents** focus on implementation rather than exploration.

3. In the original project directory, create and check out `feat/<feature>` from local `main` or resume the existing feature branch. Keep the feature branch checked out there throughout integration. Reserve temporary worktrees for ticket branches.

4. Use a fresh **implementer subagent** for each ticket. For parallel work, use separate temporary worktrees on `ticket/<feature>/<NN>` branches created from the feature branch. Supply the current uncommitted prerequisites and record the starting state so the agent can isolate its changes. Each implementer uses `tdd`, verifies the ticket and reports new, modified and deleted files. All agents leave changes unstaged. Preserve any existing user staging.

5. Integrate one ticket at a time by applying its changes to the original feature working tree, including new files and deletions. Resolve overlaps without overwriting other work. Verify the integrated result and mark the ticket resolved before releasing dependent work.

6. Start newly unblocked tickets with the latest integrated changes, including uncommitted files.

7. Once all tickets are complete, use `code-review` against local `main`. Review `git diff --merge-base main` and the contents of untracked files listed by `git ls-files --others --exclude-standard`. Apply and verify fixes in the feature working tree.

8. Verify each ticket's actual changes in the original directory before cleaning up its temporary worktree and deleting its local branch. Follow the Git workflow to preserve unrelated work and report outstanding exceptions.

9. Run `git branch` and `git status --short -uall` in the original directory. Verify that only `main` and the checked-out `feat/<feature>` remain locally and that the agent's work is unstaged in Changes. Report the branch, checks and pending work. Stop for user review. The user commits, pushes and handles merges into `dev` and `main`. Never perform any of those actions without an explicit request for that action.
