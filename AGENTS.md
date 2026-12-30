# RiabilApp — Project instructions

## Language

Communicate in English. Keep the main answer focused on the request.
Write commands, script names, parameters, developer output, code comments,
documentation and commit messages in English.

Keep the application in Italian, including the interface, user-facing messages,
reports, generated documents and visible sample data. When describing a task,
quote the exact Italian control labels. Use executable paths and commands.

## Context and sources

Read `README.md`, `docs/CONTEXT.md` and the three v1.2 analyses linked in the
README. Use the TXT files for the full text, the original PDFs for diagrams and
tables, and JSON for identifiers and relationships. The package is a v1.2
snapshot. Later instructions from the user take precedence. Keep the original
source documents and their manifest intact.

Keep RF, RT and DEC identifiers stable. A requirement appearing in the
specification does not prove implementation. Verify proposed technical choices
at bootstrap. Preserve the recorded decisions. DEC-008 and DEC-012 are confirmed.
DEC-011 remains open for the applicable deadlines. Demo data does not establish
operating rules for the pilots.

## Local environment

Work in the folder the user opened. Inspect existing files and repositories
before making changes or initializing Git. Preserve existing work.
Check the OS, shell, Git, Java/JDK, Node/npm, Docker and Compose. Distinguish
between an installed Docker executable, its version and a working daemon.
Use commands compatible with the detected shell. On Windows, handle paths
correctly and try `npm.cmd` if PowerShell blocks `npm.ps1`.

Start with the native Windows agent and the user's chosen local folder.
Consider WSL2 only if the workflow needs it or the user already relies on it.
Check versions and compatibility against official sources before building.
Record actual versions, wrappers and lockfiles. If a proposal is incompatible,
document the reason and the smallest necessary change in `docs/adr/`.

When a tool is missing, continue independent work and identify the exact
prerequisite blocking the next command. The user's instructions and client
rules govern installation and system changes.

## Implementation

Work in small, verifiable increments. Preserve the modular monolith, isolation
between organizations and both product profiles. Use synthetic data for demos
and tests. Start external integrations with replaceable simulators.
Link changes to requirements and update relevant documentation. Test persistence,
concurrency and isolation as specified in the technical analysis (AT).
Report what ran, what passed and what remains to be verified.

The initial task in the startup message covers the environment, local repository
and runnable foundation. Publish the repository and release services separately
when the user requests it.

## Development and releases with Gitflow

The default branch is `develop`. Until version 1.0, work and publish commits
directly on `develop` when appropriate. Keep `master` empty until the 1.0 release.

Create `feature/*` branches from `develop` and merge them back into `develop`.
Prepare a release on `release/*` from `develop`. When publishing, merge the
release into `master`, tag that commit (for example `v1.0.0`) and merge the
changes back into `develop`. For a published version, branch `hotfix/*` from
`master`, merge the fix into both branches and add a new tag on `master`.
