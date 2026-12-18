# Local CI

With TripSphere running, execute `scripts/ci.ps1` from PowerShell. It checks package graphs and authorization regressions, runs browser, Python and API suites, then runs TypeScript and the Next production build. Evidence is generated separately. The checked-in workflow YAML is a reference for syntax and gate order. A local release tag follows manual review of the test results and project report.
