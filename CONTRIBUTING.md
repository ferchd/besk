# Contributing to Besk

Besk is currently developing version 0.1.0. Keep changes focused, avoid premature abstractions and preserve the synchronous API when appropriate. Do not include customer data, secrets, binaries, or application-specific code.

Fork the repository, create a focused branch, and open a pull request against `main`. Run `bun install`, `bun run check`, `bun run build:release` and `bun run smoke:native` on a supported desktop platform. Disclose checks that could not be run; do not represent mocked results as native verification. Keep tests under `tests/` and production code under `src/`.

Maintainers review all changes. Use squash or rebase merges, resolve discussions, and never rewrite published release tags. Report security issues privately as described in SECURITY.md. A contribution does not authorize a version bump or release.
