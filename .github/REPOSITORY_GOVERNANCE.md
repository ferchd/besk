# Repository governance — Besk 0.1.0

The JSON files in `.github/rulesets/` are proposed importable GitHub rulesets, **not active configuration**. A repository administrator must import each through Settings > Rules > Rulesets > New ruleset > Import a ruleset, inspect targets, bypass actors and enforcement, and save. Alternatively, use an authenticated local GitHub CLI with Administration write access: `gh api --method POST repos/ferchd/besk/rulesets --input .github/rulesets/01-branch-integrity.json` (repeat for 02–04). Check existing names first to avoid duplicates. Never commit or share access tokens.

- 01 protects main and release branches against deletion, history rewriting and merge commits; no bypass.
- 02 requires pull requests, one approval, CODEOWNERS review, dismissal of stale approvals and resolved threads. Repository admins may bypass review through a PR only, avoiding deadlock while a single maintainer is responsible. Remove that exception once independent reviewers are available. Branch-integrity rules still apply.
- 03 prohibits deletion and updates of all existing tags, including forced updates. No bypass.
- 04 restricts new tags to repository admins; this exception does not bypass 03. Do not tag v0.1.0 until it is validated.

Settings > General: allow squash and rebase, disable merge commits, enable automatic deletion of merged feature branches. Keep public forks enabled. Do not add untrusted contributors as write collaborators.

Settings > Actions > General: read-only default token; disable Actions creating or approving PRs; require approval for all outside collaborators. Use GitHub-hosted runners for external PRs; never run untrusted PR code with secrets or pull_request_target privileges. Review third-party actions and pin verified full commit SHAs in a separate change.

Settings > Code security: enable private vulnerability reporting, Dependabot alerts and security updates, secret scanning and push protection wherever available. Do not expose credentials in issues or logs. Review the project license separately; none is selected by this change.

CI run 46867452855 failed at checkout on both platforms. Do not mark native build as validated. Once CI has a successful PR run, add required status checks `verify (windows-latest)` and `verify (ubuntu-latest)` (select actual observed check names and GitHub Actions source), require up-to-date branches, and verify a failing PR cannot merge. This is deliberately not an active required check yet. Verify rules using `gh api repos/ferchd/besk/rulesets` and the branch rule UI. Check admin settings after activation.
