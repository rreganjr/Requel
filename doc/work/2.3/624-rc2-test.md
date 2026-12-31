# 2.3.0-rc2 test (#624)

## Summary

Tests the published image `rreganjr/requel:2.3.0-rc2`, never a local build. The code is `2.3.0-rc1` and #703, which fixed
what [the test of rc1](624-rc1-test.md) found and moved Spring Boot to 3.5.16.

- **Part 1 is repeated in full:** a new install, an upgrade from 2.2.0, files from 2.2.0, and the whole app at once.
- **Part 2** has the row that failed, and each fix of #703. The other tickets passed on rc1, and 1.8 repeats their tests.
- **Part 3** needs a person. The rows with a real model were done on a build of #703, not on the image. The rest were done
  on the image, but for the import into another tool.
- **Result** is passed, failed or not tried. Not tried isn't passed.

| | Passed | Failed | Not tried |
|---|---|---|---|
| Part 1 | 12 | 0 | 0 |
| Part 2 | 11 | 0 | 0 |
| Part 3 | 5 | 0 | 1 |

## Findings

| # | What | Since |
|---|---|---|
| 1 | An import that starts while the checks of another project are still running can be refused with "This item is being updated. Try again in a moment." Nothing is saved, and importing the file again works. It happened once in 15 imports. Both write to the same assistant account, and unlike other saves an import isn't tried again by itself, because its file has been read | 2.2.0 or earlier, by the code |

It loses nothing and says what to do, so it doesn't hold up 2.3.0. It has its own issue in the backlog.

## Setup

As for rc1: a new install, an upgraded copy of the same 2.2.0 database, and one for the Playwright suite.

## Part 1: what the tests can't show

| # | Try | Should happen | Result |
|---|---|---|---|
| 1.1 | Pull the image. Look at both platforms, at the version the app and `requel-cli` give, and at the Spring Boot in the jar | `linux/amd64` and `linux/arm64` are there. Both say `2.3.0-rc2`. Spring Boot is 3.5.16 | passed. All three are right, commit `6cf6e8d`. `latest` is still 2.2.0 |
| 1.2 | New install: sign in as `admin`, then try `project`/`project` | `admin` has to choose a new password first. `project` is refused | passed |
| 1.3 | Upgrade the 2.2.0 database | V60 to V66 all succeed. No error in the log. Every item, link, issue, approval, baseline and report is still there, with the same count | passed. The two new tables are the only difference, and the exports of both projects are the same but for the new keys of reports and stakeholders |
| 1.4 | After the upgrade, sign in as each user, and use the old API token | `admin` as before. A `project` that still has its first password has to change it, and its token is refused until then. Other users notice nothing | passed. As for rc1, only the password of `project` was tried |
| 1.5 | Export both projects from 2.2.0, and import the files into the new install | The same items, keys, links and issues. An actor is a person | passed, without making the organization first. All 124 answers arrive. One import that was started right after another was refused (finding 1) |
| 1.6 | Restore a baseline that 2.2.0 took, over its project | The project is as it was then. *Before restore* takes it back | passed. *Before restore* brings back all 40 answers. One word issue goes away a few seconds later, when the check runs again and no longer finds it |
| 1.7 | Export from rc2, import it under another name, and compare the two | No difference but the name | passed. Also when the copy is exported and imported again |
| 1.8 | The whole Playwright suite against the image | No failure, no unexpected failed call | passed. 373 tests, none retried, no unexpected failed call, all log counts 0. 16 min 41 s. An earlier run had the dictionary loaded, which CI turns off: six tests failed, because the checks then link terms and raise issues that the tests don't expect. All six fail on rc1 too, set up like that |
| 1.9 | Open every page, wide and narrow, in light and dark | Nothing is cut off or overlaps, and the browser's console has no error | passed. 109 pages in four views, compared with rc1's pictures by pixel. The ones that differ most were looked at. No message in the console on 40 pages. axe has the same false alarm on the model tree as before |
| 1.10 | Take the user guide's screenshots against the image | The same as in #683, or #683 gets the new ones | passed. The 27 pictures match #683's but for dates and keys, and `goals.png`: #683's still has the focus ring that #703 took away. #683 gets the new one |
| 1.11 | The attached `requel-cli` jar, and an MCP client, against the server: read a project, make an item, run a report | Each works with a token, and is refused without the permission | passed. Also a baseline history export, a search, and a report to a file. Refused with a wrong token, and without the permission |
| 1.12 | After all of the above, look through the logs | No `Command execution failed`, `TransientObject`, `Lock wait timeout`, `Assistant run failed` or `Unable to locate parameter` | passed. All counts are 0 on the installs. The log has a stack trace each time a page with live updates is closed, as on rc1 |

## Part 2: what failed on rc1, and its fixes

| Ticket | Try | Should happen | Result |
|---|---|---|---|
| #639, #703 Consistency review | An item's own AI review and the consistency review raise the same issue (stand-in model) | The results list the issue once, and each item once | passed |
| #703 Answers that read the same | Restore a baseline over a project with several "Yes" answers, then *Before restore*. Export and import it twice in a row | Every question has the answers it had. The file refers to no answer that isn't in it | passed. 40 answers before and after. 124 after each import |
| #703 The same argument twice | Two people write "I agree." under one answer | Both are shown, and both are in an export | passed |
| #703 Writing "Yes" | In a project from Web Application, write "Yes" under an issue of your own. Then choose **Yes** on the question about search engines | Each question keeps its own **Yes**, and it adds what that question adds | passed. It adds two goals |
| #703 A project from another server | Import a file whose organization is new here, with a user who is new too | It is imported. One organization is made | passed |
| #703 Projects page on a phone | Open it at 390 px | **New Project** and **Import** are on the screen | passed. **Import** ends at 252 of 390 |
| #703 Focus | Open a page and press Tab. Open the appearance settings, and close them with Escape | Tab reaches "Skip to content". The focus is back on the button. Sign-in still starts in the user name | passed |
| #703 Review of a document | With more items than fit the window, choose one near the end of the list. Then search for another one | The whole panel is in view, with its buttons above the apply bar. It shows the item that the search lists | passed. Playwright |
| #703 Names in a consistency review | Look at its issues, with the stand-in model and in row 3.2 | They call items by their names. None has a database id | passed. The stand-in wrote keys, and the issues, positions and summary have names |
| #703 Permissions after an upgrade | Upgrade a database with several projects of one user, one from 2.1.0 and one that rc1 upgraded already | The user has the same permissions in each project, with **Propose a model** and **Approve** | passed. In both databases, all three projects have the same 45 permissions. The buttons were looked at in the one that rc1 had upgraded, and all three projects have them |
| #683 User guide | The names and steps on its pages that #703 touches: Projects, Issues and discussion | They are still right | passed |

## Part 3: needs a person

| # | Try | Result |
|---|---|---|
| 3.1 | With a real model: import a document, start from an idea, and propose a model. Is what it finds useful, and is the evidence right? | passed, by the developer, on a build of #703 with a real model, just before `2.3.0-rc2` was cut from it |
| 3.2 | With a real model: **Review with AI** on a goal and a use case, and a consistency review. Are the findings worth reading? | passed, by the developer, on a build of #703 with a real model, just before `2.3.0-rc2` was cut from it |
| 3.3 | Make a small project from nothing, as a new user would, with only the guide. Where do you hesitate? | passed, by the developer, on the image |
| 3.4 | Open one of your own projects after the upgrade, and use it for ten minutes | passed, by the developer, on the image |
| 3.5 | Light and dark, on a phone and on a wide screen. Does anything look wrong? | passed, by the developer, on the image |
| 3.6 | Import the ReqIF file into the tool you use, if you use one | not tried in a requirements tool. Instead, the files of both test projects were read with the Python library `reqif`: every item is there, no link is broken, and nothing is lost when it writes the file again |
