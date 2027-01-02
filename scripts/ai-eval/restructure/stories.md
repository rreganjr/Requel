# Tool Library Online: user stories

Version 0.4, for comments

## About this document

The tool library lends drills, ladders, sanders and garden tools to people who live in the town. Today the desk volunteers write every loan in a paper book. This document has the user stories for the website that replaces the book. Members will use it at home and on their phones. Desk volunteers will use it on the computer at the desk.

A loan is one tool lent to one member. A tool is overdue when it is still on loan after its due date.

## User stories

### US-1 Find a tool

As a member, I want to search the catalogue by the name of a tool or by the job I have to do, so that I can find a tool without knowing what it is called.

Acceptance criteria:

- Given the catalogue has a belt sander, when a member searches for "smooth a table top", then the belt sander is in the results.
- Each result says whether the tool is on the shelf, on loan or being repaired.

### US-2 Overdue members

As a member with an overdue tool, I want to be stopped from borrowing, so that tools come back for the next person.

Acceptance criteria:

- Given a member with an overdue ladder, when they ask for a drill, then the loan is refused and the member is told which tool is overdue.
- Given a member with nothing overdue, when they ask for a drill that is on the shelf, then the loan is recorded and the member is told the due date.
- The due date is worked out as in US-4.

### US-3 Reserve a tool

As a member, I want to reserve a tool that is out on loan, so that I get it when it comes back.

Acceptance criteria:

- Given a drill that is on loan, when a member reserves it, then the reservation is listed under the member's name.
- Given a reserved drill, when it comes back to the desk, then the member who reserved it is sent a message and the drill is set aside.
- A tool that is set aside goes back on the shelf if the member does not collect it in time.

### US-4 Loan length

As a member, I want a loan to last 14 days, so that everybody gets a turn with the popular tools.

Acceptance criteria:

- Given a member borrows a drill on 1 March, when the loan is recorded, then its due date is 15 March.

### US-5 My loans

As a member, I want to see which tools I have on loan and when each one is due, so that I can bring them back on time.

Acceptance criteria:

- The tool that is due first is at the top of the list.
- Given a member with nothing on loan, when they open the list, then it says so and offers the catalogue.

### US-6 Residents only

As the system, I want to check the address of everyone who joins against the town's resident register, so that only residents borrow tools.

Acceptance criteria:

- Given an address that is in the register, when someone asks to join, then a member card is issued.
- Given an address that is not in the register, when someone asks to join, then the request is turned down.
- The register belongs to the town. The library may read it and may not change it.

### US-7 Report a broken tool

As a member, I want to report that a tool broke while I had it, so that the next person does not take home a broken tool.

Acceptance criteria:

- Given a member with a sander on loan, when they report it broken, then the sander is marked as being repaired and can no longer be reserved.
- Nobody is charged for a tool that wears out in normal use.

### US-8 Late borrowers

As a desk volunteer, I want nobody to be given a tool while they still have one that is late, so that I do not have to argue at the desk.

Acceptance criteria:

- Given a member with a late sander, when the volunteer tries to lend them a ladder, then the system does not record the loan.
- See also US-2.

### US-9 Check in returned tools

As a desk volunteer, I want to check in several returned tools at once, so that the queue stays short on Saturday mornings.

Acceptance criteria:

- Given a member brings back three tools, when the volunteer scans all three, then the three loans end.
- Given one of the scanned tools was never lent out, when the volunteer checks the tools in, then the system names that tool and still ends the other loans.

### US-10 Member details

As the system, I want to show members' addresses and phone numbers to desk volunteers only, so that members can trust the library with them.

Acceptance criteria:

- Given a tool that somebody has reserved, when another member looks it up, then they see that it is reserved and not by whom.

### US-11 Renew a loan

As a member, I want to renew a loan from home, so that I can finish a job without a trip to the library.

Acceptance criteria:

- Given a loan that is not overdue and a tool that nobody has reserved, when the member renews the loan, then its due date moves.
- A loan lasts three weeks, and a renewal adds one more week.
- Someone who is holding on to a late tool cannot renew or borrow anything.

### US-12 Fast pages

As any user, I want the website to be fast, so that I do not have to wait.

Acceptance criteria:

- Pages open quickly, also on a phone.
