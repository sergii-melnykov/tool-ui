# Changelog

## 1.1.3 - 2027-01-02

### Features

- release: only commit the release branch and print the next steps
- release: the release commit has the changelog and is undone after an error

### Fixes

- deps: take the fixed next and es-toolkit
- publish: upload an archive packed by the job, never move latest back
- release: write the changelog of a first release, name an undo that failed

### Documentation

- name no consumers, untrack the test report
- release through the fork, CI rules
- exceptions of the scans live in .trivyignore.yaml
- the commit of a release tag, dist-tags

### CI

- check that the repo names no consumers
- lab registry for installs, pin the GitHub workflows
- publish: build and pack inside BuildKit, upload the archive
- workflow rules, scanners and the nightly scan
- github: install lock entries of the lab registry from npmjs
- pin the job image 1.5.0 by its digest
- job image 1.6.0
- job image 2.0.0
- publish: the merge of a release publishes, then CI makes the tag and the Gitea release

### Chores

- let Renovate propose updates
