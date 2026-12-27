# Run the Degreepath auditor in Gobbldygook

Status: approved. Building in the order below

## Goal

A student can check their plan against the current St. Olaf rules, and
Gobbldygook never claims more than it knows.

The app's area files stop at the 2014-15 Bachelor of Arts and have no OLE
Core. `degreepath/stolaf-areas` has the current rules, and
`degreepath-core/auditor` (Python) already checks them. We run that auditor,
unchanged, in a web worker, and teach Gobbldygook to read its results.

This is the first of three pieces of work. The redesigned Plan, Explore and
What's New screens, and reading the "Offered ..." line in course
descriptions, get their own specs.

## Not included

- Porting the auditor to TypeScript. The reader below only sees the auditor's
  JSON, so a port could replace the worker later.
- Changing or removing the current checker, or the area editor that uses it.
- Overrides, substitutions and other exceptions.
- Music performances, recitals and proficiencies.
- Suggesting courses.

## What we already know

A throwaway trial ran the auditor in Pyodide 314.0.8 (Python 3.14).

| Question                             | Result                                                                          |
| ------------------------------------ | ------------------------------------------------------------------------------- |
| Does it match its own saved results? | Yes, for all 25 saved. The other 3 fixtures are known issues with nothing saved |
| Do the real areas load and run?      | All 100, against one small student                                              |
| Does it work in a browser worker?    | Yes, in Chromium. Ready in about 2.3s from a local server                       |
| How big is the download?             | About 6.4 MB compressed                                                         |
| How long is an audit?                | From milliseconds to effectively forever (see below)                            |
| Can we stop a long one?              | Yes. Setting `args.stop_after = 0` mid-run returns the best result so far       |

Audit time has a very long tail. One real audit was once estimated at 106 years, and was done by hand. In the trial, using random 35-course plans:

| Area             | Combinations (auditor's estimate) | Best answer last improved |
| ---------------- | --------------------------------- | ------------------------- |
| Biology          | 1                                 | at once                   |
| Music B.A.       | 511                               | 0.1s                      |
| Philosophy       | 147,429                           | 5.4s                      |
| History          | 160,160                           | at once                   |
| Bachelor of Arts | about 10^48                       | 4.1s                      |

The last three were stopped at 20s, so a later improvement is possible. The
estimate itself takes about 20ms.

Not tried yet: Safari, a real iPhone, or a slow connection.

The auditor asks for Python 3.15. Pyodide only has that in alpha, and both
versions gave the same results, so we use 314 and move when 315 is stable.

## Design

```
Student ──> input ──> audit worker ──> reader ──> results screen
            (TS)      (Pyodide + dp)    (TS)       (React)
```

| Piece          | Where                                | Job                                           |
| -------------- | ------------------------------------ | --------------------------------------------- |
| Input          | `modules/gob-auditor/input.ts`       | Turn a plan into the auditor's student JSON   |
| Reader         | `modules/gob-auditor/read.ts`        | Check and simplify the auditor's result JSON  |
| Worker         | `modules/gob-web/workers/audit.*.ts` | Load Python, run audits, enforce a time limit |
| Results screen | `modules/gob-web/modules/audit/`     | Show the reader's output                      |
| Fetch script   | `gob-web/scripts/fetch-auditor.ts`   | Collect the Python code and area files        |

`gob-auditor` has no React or worker code, so plain unit tests cover it.

### Getting the code and rules

A build step downloads the auditor and `stolaf-areas` at commits pinned in one
JSON file. It keeps only what is needed, converts the area YAML to JSON, and
writes an index of each area's code, name, type, degree and catalog years. The
output is served with the site and not committed. Updating the rules is a
change to one pinned commit.

Pyodide comes from npm and is served from our own site. Nothing loads until
someone opens the new audit.

Area files are passed to Python as data, not unpacked into its file system.
Python's zip reader silently skips names containing `..`, which includes
`B.A..yaml`.

### Input

Each course in the active schedules becomes one auditor course:

- `gereqs`, `credits`, `level`, `crsid` and `clbid` are copied across.
- A course in a finished term counts as done. The current term is in progress.
  Later terms are registered. The auditor reports these three separately.
- Labs, seminars and similar types map to the auditor's `sub_type`. The course
  data calls every ordinary course "Research", so that one is ignored.
- Transfer and AP credit counts as done once its year has started. A term abroad
  is in progress until its year ends.
- A course in two active schedules is sent once. The auditor crashes otherwise.
- Courses the student made up are included, with whatever fields they have.

An area we have no rules for is still sent as declared, because the degree
requires a major.

Gobbldygook has no grades, but the auditor needs one, so finished courses are
sent as an A. Any rule that depends on grades is then marked as not checked
(see below).

The catalog year is the student's matriculation year. The auditor's rule
applies: use the newest file at or before that year.

Areas are matched by name and type through the index, plus a short
list of aliases such as "Bachelor of Arts" to "B.A.". Philosophy (three codes)
and Neuroscience (two) are ambiguous, so the student picks one. An area with
no match says so. It never falls back to a similar name. Many areas
start in 2015-16, so someone who enrolled before then is told that. Emphases are checked as part of their major.

### Worker

- One worker, started on first use and kept alive.
- Each audit may search for up to **60 seconds**. At the limit, it returns the
  best result found, marked unfinished.
- The limit matters: the auditor stops early only when every requirement is
  _done_, so a plan with future courses always searches every combination.
- Audits run one at a time, in two rounds. First, every area gets about one
  second, so the student soon sees something for all of them. Then the
  unfinished ones run again for up to 60 seconds each. The auditor cannot
  resume, so the second round repeats the first second.
- The second round waits until the plan has been unchanged for two seconds, so
  editing doesn't start a string of long searches.
- The worker steps through the auditor's progress messages and yields between
  batches. A newer plan, or leaving the student, stops the old audit without
  restarting Python.
- Stopping early keeps the better of the two rounds, because the second starts
  over and may not have got as far.
- If the worker says nothing for 45 seconds, the page gives up on it and offers
  a retry.
- It sends the page the estimate, how many combinations it has tried, and the
  time spent, a few times a second.
- A Python error, a failed download or a crashed worker gives an error with a
  retry button. The site answers missing files with `index.html` and a 200, so
  the worker checks what it downloaded instead of trusting the status.
- The auditor answers a missing area with a normal-looking result, so we check
  that the area file exists before running.

### Reader

The reader does not convert to the current `EvaluationResult`. That format has
no place for in progress, registered, or "already used elsewhere", which are
what the redesign needs.

It checks the JSON's shape at the boundary; an unknown node type is an error,
not a blank. It returns a tree of requirements, each with:

- a status: done, in progress, registered, not met, or not checked
- the courses that counted
- courses that matched but were already used by another requirement
- how many are needed and how many are there
- whether the auditor's best match used it at all. In "one of these three", the
  other two come back looking unmet
- the message, cleaned: `stolaf-areas` messages contain HTML, so only text,
  lists and `https` links are kept

"Waived" reads as done, and "pending approval" as not checked, because the
department decides it.

### Not checked

This is the part that keeps the answers honest. A requirement is **not
checked** when it depends on something we don't have:

- **Course tags.** 88 of 98 current areas use tags such as
  `csci_designated_electives`. They live in the college's own system, and
  publishing them will take a while. An unmet "at
  least" rule that uses tags is not checked. If it is met anyway, it stands.
  A rule that excludes tagged courses is not checked when it looks met.
- **Grades, and S/U.** A "C or higher" rule is not checked when it looks met.
  If it is unmet even with straight As, it is not met. GPA rules are never
  checked.
  When the courses are all there and only grades could undo it, the screen says
  "Covered, if your grades are high enough" instead. Rules that also need
  something else, and limits on S/U courses, still say "Not checked".
- **Maximums and exact counts** over tags, grades or S/U are never checked.
- **Performances, recitals and proficiency exams.** We don't send these, so an
  unmet rule is not checked. A proficiency met by a course stands.
- **Courses already claimed elsewhere.** A rule that counts them, such as "six
  of these at the 300 level", is not checked when it is unmet and a tag rule in
  the same area was not checked.

It moves up the tree only when it matters. "Two of these three" with one met
and one not checked is not checked; with none met and one not checked, it is
not met, because the missing data could not rescue it.

The headline for an area is one of:

- **Not yet**, with what is missing, when the search finished
- **Not in the best match so far**, with what is missing, when it was cut off
- **On track**, when everything checkable is done, in progress or registered
- **On track, if your grades are high enough**, when nothing else is in doubt
- **On track, as far as we can check**, listing what we could not
- **We can't check this yet**, when no course counts toward anything we could
  check. Some concentrations, such as Public Health Studies, are only tag
  rules, and an empty plan must not read as on track

It never says "you will graduate".

When tags are published, they are added to the input as a map from `crsid` to
tags, and the reader stops treating them as missing. Nothing else changes.

### Results screen

A plain, working screen, not the redesign. It shows the headline, then each
requirement with its status and courses, and why anything was not checked. An
unfinished audit says "Best match found so far". It must work on phones and
computers, with nothing cut off, and announce when results arrive.

**Progress** shows in the main app, not only on this screen, so a student can
keep planning while it runs. A small line in the sidebar covers each stage:

- "Getting the audit ready", with a download bar the first time
- "Checking your major (1 of 2)", with a bar. If the search can finish, the bar
  shows combinations tried. If the estimate is far too big, a percentage would
  sit at zero, so the bar shows time toward the 60 seconds instead.
- "Finished", or "Finished. Some areas ran out of time", and a Stop button
  throughout

The first round's result stays on screen while the second runs, marked "Best
match found so far". The progress line says "Looking for a better match". Requirements may change from not met to met, so
the headline does not say "Not yet" unless the search finishes.

It opens from a "Try the new audit" link in the student's sidebar. The current
checker stays the default everywhere else. The choice is kept on the device,
not in the saved student.

## Testing

- **Reader:** all 25 of the auditor's saved results, plus small cases for each
  "not checked" rule.
- **Input:** past, current and future terms, labs, made-up courses, ambiguous
  and missing areas.
- **Real rules, end to end in Pyodide:**
  - ASIAN 220 counts for all six of its requirements under the 2012 rules.
  - Under the 2021 rules, a course with CRE, GHS, WAC and PAR counts for GHS,
    WAC and PAR but not CRE. With a second GHS course, CRE is met too.
- **Worker:** the 60-second limit (with a fake clock), both rounds, progress,
  Stop, a newer plan replacing an older one, errors and
  retry, and a missing file answered with `index.html`.
- **Browsers:** Playwright in Chromium, Firefox and WebKit, at phone and desktop sizes.
  WebKit is not a real iPhone, so memory and load time also need a check on
  one before the link is shown to everyone.

## Order of work

1. Reader and types
2. Input and the fetch script
3. Worker
4. Results screen and link

Each step can be reviewed by itself. All of it goes in its own pull request,
separate from the mobile layout in #3162.

## Risks

- **Python on phones.** 6.4 MB and Python's memory use may be too much for
  older iPhones. If so, the choices are a server or the TypeScript port.
- **Battery.** A minute of searching per area is real work for a phone. Stop,
  the two-second wait, and stopping when the student is closed keep it in check.
- **Known auditor issues.** Its fixtures record that courses named by a
  requirement are left out of tag and gen-ed searches in the same area, even
  when sharing is allowed. Some majors could show a requirement as unmet when
  it is met. That needs a fix in the auditor.
- **Not official.** `stolaf-areas` reflects one reading of the catalog. The
  screen links to the registrar and says the college has the final word.

## Permission

`stolaf-areas` has no license file. The maintainer confirmed on 2026-12-27
that Gobbldygook may use it.
