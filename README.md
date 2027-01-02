# Family Trees

A website for family trees, Arabic first. Each family keeps its data in its own private
Google Sheet; this repository holds the code only, never a family's data.

What has been agreed so far is in [docs/decisions.md](docs/decisions.md).

## What it does now

- Without a tree's link, it shows a made-up family in two themes, with a profile for each person.
- With a link (`#tree=…`), it opens a private tree for the people invited to it. Admins edit;
  members suggest edits and new relatives for an admin to approve. Every change is kept in
  the history and can be undone.

```
node scripts/serve.js         shows the site at http://localhost:8795
node scripts/rehearse.js      a made-up private tree with three made-up people, without Google
npm test                      runs the tests (Node 18 or later)
node scripts/mutate-sheet.js  takes each check out of the sheet's script and sees that the tests notice
```

| Path | What it is |
|---|---|
| `site/` | The website, served as it is. No build step |
| `site/js/model.js` | The family: parents, marriages, search, and each person's place in the tree |
| `site/js/diagram.js` | The simple diagram |
| `site/js/olive.js` | The olive tree |
| `site/js/profile.js` | A person's profile |
| `site/js/export.js` | PDF and printing |
| `site/js/session.js` | Signing in, asking a tree's script, and the copy kept on the device |
| `site/js/editor.js` | Forms, suggestions, members and history |
| `site/js/crop.js` | Choosing the square of a picture that is kept |
| `site/js/contact.js` | Phone numbers and links: how they are kept and opened |
| `site/js/faces.js` | Photos in the drawn tree |
| `site/js/clone.js` | Copying a tree, or a branch, into the person's own new tree |
| `site/js/merge.js` | Comparing two trees, and what a merge would change. No page in it |
| `site/js/picker.js` | Choosing a person by searching |
| `site/js/merge-box.js` | The screens of a merge |
| `site/js/config.js` | The site's Google client, and the link of the empty sheet new admins copy |
| `site/js/version.js` | The version of the sheet's script this site was made with. Raise it here and in `sheet/Code.gs` with every change to the script; a test checks it. An admin whose copy is older is told in «إدارة» |
| `sheet/` | The script inside each admin's private sheet, and the permissions it asks for |
| `site/js/text.js` | Every word on the page, ready for a second language |
| `site/help.html` | The help page: every feature, how to use it, how it works and who can. Its text is in `site/js/help-text.js`; a change to a feature changes its row there |
| `site/data/sample.json` | The made-up family |
| `site/art/` | The olive tree's pictures, generated with AI. If one is missing, the page shows the diagram |

## How a private tree stays private

- The sheet is never shared. Its script runs as the admin and answers only the people in
  its Members tab; their role is read again on every request.
- The script accepts a sign-in only when Google signed it, for this site and for this tree.
  One tree's owner cannot use a visitor's sign-in on another tree.
- It asks the admin for that one sheet, not for their Drive.
- The copy on a device is erased on signing out, when someone else signs in, or when the
  sheet says the person is no longer invited.
- Photos are in the same private sheet. The script gives one only to people who may read the tree,
  and one that is not in the tree, suggested or replaced, only to an admin. They are not kept on the device.
- «الإعدادات» in «إدارة»: a switch lets anyone with the link read the tree, others allow copying. All are off at first.

## Phones and links

`phones` and `links` in the People tab hold one in each line, then ` | ` and a short label when it
has one: `+20 100 000 0000 | جوال`. At most 5 phones and 10 links. Only signed-in members get them;
the script takes them out of what it gives to visitors of a public tree. A copy has the links, and
the phones only when `clonePhones` is on. A tree made earlier gets the new columns with its next change.

## Photos

Each person can have one portrait. The browser cuts out the chosen square, makes it small
enough for one cell (under 48,000 characters) and sends a new JPEG, without what the camera
wrote in the file, such as the place. It goes in the `Photos` tab under a new number, and the
person's `photo` column holds that number. A replaced or removed picture stays in the tab, so
that the change can be undone; to remove one for good, delete its row in the `Photos` tab.
A declined suggestion's picture is deleted. A tree from before photos gets the column and the
tab with its first photo.

Both graphs show the photos: in the olive tree the photo fills the circle and the name is on a
ribbon below it; in the diagram a small round photo is beside the name. They use a tiny copy
(`small` in the `Photos` tab, 128 points wide, under 8,000 characters), asked for after the tree is
on the screen. A picture from before has none until an admin opens the tree: their browser makes
it then. A button hides the photos, also in the PDF and in print; the choice is kept on the device.

## Copying a tree

When the admin allows it, an invited member can copy the tree, or one person's branch, into a
new tree of their own. The member makes that tree from the template as any admin does. The
browser then reads from one script and writes to the other, signed in to each separately.

- A branch is the person, all their descendants, everyone those married, and the line of fathers
  above. A husband or wife from another branch comes without their parents.
- It goes only into a tree that holds nothing but its first ancestor. What arrives is checked
  like any other change, except for unlikely years, which the first tree already accepted.
- Members, suggestions and history are never copied. The first tree's history says who copied what.
- People and marriages go in one step, and photos 20 at a time. `copying` in the Settings tab marks
  an unfinished copy; starting again goes on from there.
- The `Origins` tab keeps the tree and number each person first had (`identity` in the Settings tab),
  through any number of copies, so that two trees can be compared later.

Turning it off does not stop someone who can read the tree from copying it by hand.

## Merging a tree

«دمج شجرة» in «إدارة» takes what another tree has and this one lacks. The person must be an admin of
both. The browser reads both trees, compares them and sends this tree's script only what was chosen;
the other tree is not changed, apart from getting its `identity` if it had none.

- People are the same when the `Origins` of both lead to the same tree and number. Others are
  suggested by name and father's name, and the admin confirms each pair. Two people nobody was
  asked about can be linked by hand on the same screen. Confirmed pairs are added
  to `Origins`, so the next merge knows them.
- The script checks everything it gets as if it were typed here, the years included, and writes it
  as one change. One refusal stops the whole merge, and the site names the person it is about.
- Pictures come first, 20 at a time, with `(merge)` in place of the person. Those of a merge that was
  never finished are removed when the next one starts.
- Someone in the other tree with no tie to anyone here is not added; the site says how many there are.

## Years

Each date has two columns, one for each calendar: `born` and `bornHijri`, and so on. Both hold
only what someone typed. The site works out the other calendar when it is needed
(`site/js/dates.js`), so switching between م and هـ never changes a date. A year alone covers two
years of the other calendar; a whole date is converted with the Umm al-Qura calendar and may be a
day off. `calendar` in the Settings tab is the one people see first; each person's own choice is
kept on their device.

Dates are free text. When a year can be read from them, the script refuses what cannot be:
dying before birth, marrying before birth or after death, a marriage ending before it began,
a child born no later than a parent, after the mother's death, or more than a year after the
father's, years that have not come, and two calendars that do not agree. It also refuses the unlikely. Each
limit is a row in the Settings tab; an empty one is switched off:

| Row | Usual limit |
|---|---|
| `maxLife` | A life of 120 years at most |
| `minMarriageAge` | Married at 10 or older |
| `minParentAge` | A parent at 12 or older |
| `maxMotherAge` | A mother at 60 or younger |

A missing year does not hide a mistake: someone who died before `minMarriageAge` cannot be
married, someone who died before `minParentAge` cannot be a parent, and a couple must have been
old enough while both were alive. Someone without a birth year is still bounded by their
ancestors, so generations too close together or too far apart are refused as well.

A mistake already in the sheet does not stop other changes. Historical figures are in the site's own
files and are not held to the unlikely limits.

## How a family is drawn

- Someone with a nickname is drawn with it in place of their name, on the olive tree's ribbon too, unless
  their profile says the real name (`drawAs` in the People tab is then `name`). A switch shows real names
  or nicknames for everyone, or what the profiles say, also in the PDF and in print; the choice is kept on
  the device. The title above the olive tree always has the real name. Another switch puts the full
  name on the ribbon while the circles keep the nicknames.
- «خيارات» opens a panel with these switches, the calendar, the photos and numbers, PDF and print, and
  the tree's own buttons, with the link to the help page at its end. It sits beside the tree, or takes the lower half of a phone's screen.
- The tree holds the first ancestor's descendants. A husband or wife from outside has a
  profile, but no place of their own in the tree.
- When two cousins marry, their children are drawn once, under the father. Both parents'
  profiles list them.
- The olive tree shows everyone the person married, with or without children. Children are
  grouped by their other parent when there is more than one, and those whose other parent is
  not recorded get a circle of their own.
- The diagram shows descendants only, or with everyone they married. The switch is each
  person's own choice, kept on their device.
- A couple known only from their children is shown as married. Recording the marriage adds
  its years and a note.
- In the diagram, an oval marks a line that passes through a woman, and a dashed edge an
  unconfirmed name.
