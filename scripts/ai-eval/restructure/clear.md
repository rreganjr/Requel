# Tool Library Online: requirements

Version 1.0

The tool library lends drills, ladders, sanders and garden tools to people who live in the town. This document says what the website must do that replaces the paper loan book at the desk.

## Who decides

### SH-1 Library Committee

The members' elected committee. It sets the lending rules and answers for members' data.

### SH-2 Town

Owns the resident register and decides who may use it, and for what.

## Who uses it

### A-1 Member

A resident who has joined the library and may borrow tools.

### A-2 Desk Volunteer

Someone who works at the library's desk, lends tools and takes them back.

### A-3 Resident

Someone who lives in the town and has not joined the library.

### A-4 Resident Register

The town's system that holds the address of every resident. The website reads it.

## Words

### T-1 Loan

One tool lent to one member, from the day it is lent until the day it comes back.

### T-2 Overdue

Said of a tool that is still on loan after its due date.

## Goals and rules

### G-1 Tools come back on time

Tools are back by their due date, so that the next member can have them. Owner: Library Committee.

### G-2 A member with an overdue tool cannot borrow or renew

The website records no new loan and no renewal for a member who has an overdue tool. This is a constraint. Owner: Library Committee. Supports G-1.

### G-3 A loan lasts 14 days

A loan is due 14 days after the day it starts, and a renewal adds 7 days. This is a constraint. Owner: Library Committee. Supports G-1.

### G-4 A reserved tool is kept for 3 days

A reserved tool that has come back is set aside for the member for 3 days, and then goes back on the shelf. This is a constraint. Owner: Library Committee.

### G-5 Only residents are members

Someone can join only with an address that is in the resident register. This is a constraint. Owner: Library Committee.

### G-6 The resident register is never changed

The website reads the resident register and writes nothing to it. This is a constraint. Owner: Town.

### G-7 Members' details stay private

Only desk volunteers see a member's address, phone number and reservations. This is a constraint. Owner: Library Committee.

### G-8 Pages open within 2 seconds

Every page shows its content within 2 seconds on a phone with a mobile connection. Owner: Member.

### G-9 Normal wear is free

A member is not charged for a tool that wears out in normal use. This is a constraint. Owner: Library Committee.

## Stories

### S-1 Find a tool

As a member, I want to search the catalogue by the name of a tool or by the job I have to do, so that I can find a tool without knowing what it is called.

### S-2 Reserve a tool

As a member, I want to reserve a tool that is out on loan, so that I get it when it comes back.

### S-3 See my loans

As a member, I want to see which tools I have on loan and when each one is due, so that I can bring them back on time. Serves G-1.

### S-4 Report a broken tool

As a member, I want to report that a tool broke while I had it, so that the next person does not take home a broken tool.

### S-5 Check in several tools at once

As a desk volunteer, I want to check in several returned tools at once, so that the queue stays short on Saturday mornings.

### S-6 Renew from home

As a member, I want to renew a loan from home, so that I can finish a job without a trip to the library.

### S-7 The tool that was never lent out

Something goes wrong. A member brings back three tools on a Saturday, and one of them was never recorded as lent, because the desk was busy that day. The website names that tool and ends the other two loans. The desk volunteer puts the third tool back on the shelf and the queue moves on.

## Use cases

### UC-1 Borrow a tool

A member borrows a tool at the desk. Primary actor: Member. Also takes part: Desk Volunteer. Serves G-2 and G-3.

#### UC-1.1 The loan is recorded (main scenario)

1. The member asks for a tool that is on the shelf.
2. The desk volunteer scans the member card and the tool.
3. The website records the loan and shows the due date.

#### UC-1.2 The member has an overdue tool

1. The member asks for a tool that is on the shelf.
2. The desk volunteer scans the member card and the tool.
3. The website refuses the loan and names the overdue tool.

### UC-2 Join the library

A resident joins and becomes a member. Primary actor: Resident. Also takes part: Resident Register. Serves G-5.

#### UC-2.1 The member card is issued (main scenario)

1. The resident enters a name and an address.
2. The website finds the address in the resident register.
3. The website issues a member card.

#### UC-2.2 The address is not in the register

1. The resident enters a name and an address.
2. The website does not find the address in the resident register.
3. The website turns the request down and says why.

### UC-3 Renew a loan

A member renews a loan from the list of their loans. Primary actor: Member. Serves G-3.

#### UC-3.1 The due date moves (main scenario)

1. The member opens the loan and chooses to renew it.
2. The website finds that the tool is not overdue and that nobody has reserved it.
3. The website moves the due date by 7 days and shows it.

#### UC-3.2 Somebody has reserved the tool

1. The member opens the loan and chooses to renew it.
2. The website says that the tool is reserved and leaves the due date as it is.

## Open questions

### Q-1 How many tools may a member have on loan at once?

The Library Committee has not decided this. It changes UC-1.
