# Interview notes

## Design decisions

**Row lock for claims.** A claim opens a transaction, locks the shift row with `SELECT ... FOR UPDATE`, checks the trade is still open, runs the rules, then saves. An atomic `UPDATE ... WHERE status = 'OPEN'` would also pick one winner, but a claim has to read the schedule, run four rules and write an audit entry as well. With the lock, all of that happens while nobody else can touch the shift.

**A second lock on the worker.** The shift lock doesn't stop one person from claiming two overlapping shifts in two tabs, because those are different rows. So a claim also locks the claimer's user row. The order is always shift first, then user, which avoids deadlocks.

**A partial unique index as a safety net.** The database allows only one open or pending trade per shift. The code checks this too, but the index still holds if someone adds a new code path and forgets. Prisma can't describe partial indexes, so I added it to the migration as plain SQL.

**Rules as small pure functions.** Each rule takes the shift and the schedule and returns a message or `null`. None of them touch the database, so edge cases are quick to test. The alternative was checking in SQL, which is harder to read and to turn into a helpful message.

**Rules run twice.** They run on claim and again on approval, because the schedule or the manager's settings can change in between. Pending claims count as part of a worker's schedule, so nobody can stack up claims that clash.

**Time zones.** Times are stored in UTC and each location has its own time zone. Weeks start on Monday in local time, while hours are counted as real elapsed time. That's why an 11 PM to 7 AM shift is 9 hours on the night the clocks go back.

**JWT in an httpOnly cookie.** JavaScript can't read the cookie, and `SameSite=Lax` stops other sites from sending it with a POST. The trade-off against sessions in the database is that I can't cancel one token before it expires in 7 days. I load the user on every request, so role changes still apply right away.

**Live updates only say "something changed".** The server sends a small event to everyone at a location and each screen reloads its own data. Sending the data itself would save a request, but the server would have to work out what every person is allowed to see. Reloading also covers phones that lost their connection.

**An audit row in the same transaction.** Every change saves who did it, with the state before and after. Because it is in the same transaction as the change, there can't be one without the other.

## Ten questions

1. **What happens if two people claim a shift at the same moment?**
   Both transactions ask for a lock on the shift row and one gets it. The other waits, then reads the trade again, sees it is pending and gets a 409 "already taken".

2. **How do you know that works?**
   A test sends 25 claims in parallel to a real PostgreSQL database and expects 1 success and 24 conflicts. When I took the lock out, 10 claims succeeded and the test failed.

3. **Why does the waiting transaction see the new status?**
   PostgreSQL's default level is Read Committed, where every statement sees what was committed before it started. The trade is read in a separate statement after the lock, so it is up to date.

4. **Why PostgreSQL and not MongoDB?**
   The data is relational and the hard part is several rows changing together. Row locks, foreign keys and partial unique indexes fit that directly.

5. **Can this deadlock?**
   Every path locks a shift first and a user second, and never locks two shifts. With a fixed order there is no circle of transactions waiting on each other.

6. **How does the weekly limit handle a shift that crosses Sunday midnight?**
   It checks each week the shift touches and counts only the hours inside that week, so the shift is split at midnight.

7. **What stops a worker from approving their own trade?**
   Manager routes sit behind a role check on the server. The trade code also checks that the manager belongs to that shift's location. Hiding buttons in the UI is only for convenience.

8. **How are the sockets secured?**
   The connection reads the same cookie as the API and is refused without a valid one. The server decides which rooms a person joins, so they can't ask for another location's updates.

9. **What would break first with many more users?**
   Every change makes everyone at that location reload. I would send the changed trade instead of a full reload, and add the Socket.io Redis adapter to run more than one server.

10. **What would you do differently?**
    Managers can't add staff or create shifts yet, so the app depends on seeded data. That comes first, along with limiting login attempts.
