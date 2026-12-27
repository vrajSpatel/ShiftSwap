# Metrics

Measured on 27 December 2026 on my Windows laptop (Node 22.17, PostgreSQL 18), with the server and database on the same machine.

| What | Result | Command |
| --- | --- | --- |
| 25 people claim one shift at the same time | 1 succeeds, 24 get "This shift is already taken." | `npm test` |
| Same test with the row lock removed | 10 people "succeed", so the test fails | Removed `FOR UPDATE OF s` in `server/src/trades.ts`, then `npm test` |
| Unit and integration tests | 43 passing (23 cover the scheduling rules) | `npm test` |
| End-to-end tests | 3 passing | `npm run test:e2e` |
| Server line coverage | 96.48% | `npm test -- --coverage` |
| Posting a shift until a coworker's screen is told | median 22.0 ms, p95 27.9 ms over 50 runs | `npm test -- --reporter=verbose` |

The last number covers the HTTP request, the database transaction and the Socket.io message. It leaves out real network delay and the browser reloading its list.
