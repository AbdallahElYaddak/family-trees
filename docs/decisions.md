# Family Trees: decisions

Agreed with the project's owner on 2027-01-01.

| Subject | Decision |
|---|---|
| Kind | A reusable tool: each admin brings their own tree |
| Hosting | GitHub Pages, from a public repo. No family data and no sheet links in the repo |
| Family data | A private Google Sheet per tree, owned by its admin. Never shared or published |
| Saving | A script inside each admin's sheet reads and writes it, and checks every request |
| Roles | Admins edit directly. Normal users suggest; an admin approves |
| Who sees a tree | Only people the admin invites. The admin can make a tree public |
| Cloning | Only when the admin allows it. The clone is a separate copy in the user's own sheet |
| Themes | The olive tree and the simple diagram, kept from version 7 (`reference/`) |
| Artwork | The olive tree's pictures were generated with AI, and may be published |
| Profiles | One per person, with details and pictures |
| Language | Arabic first, built so English can be added |
| First real tree | The family tree in `reference/`, only after the trial passes with made-up names |
| Git | `reference/` stays out of Git: it holds relatives' names |

## Sign-in and saving: trial passed on 2027-01-01

- People sign in with the Google button. Each sign-in is tied to one tree, so another tree refuses it.
- The private sheet, roles, suggestions, approval and a private photo all worked on real Google.
- Requests took 1.4 to 4.1 seconds, so the site must not make people wait for each one.
- A second Google account worked as a relative, while the sheet's own link refused it.
- The trial's way of storing photos asks each admin for access to all their Drive files, which is too wide. See Photos below for what replaced it.
- Before release: check Google's signature in full. The trial used Google's development lookup.

## Sign-in and editing (agreed 2027-01-01)

| Subject | Decision |
|---|---|
| Getting a sheet | The admin copies one empty template sheet with the script inside. The template holds no family data |
| Inviting | A Members screen on the site: an email and a role |
| Suggestions | A normal user can suggest editing a person or adding a relative, not deleting |
| Deleting | Admins only, and only someone with no children in the tree |
| History | Every change is kept with who, when and the old value, and can be undone |
| Years | Impossible years are refused, and unlikely ones (a life over 120, a marriage before 10, a parent under 12, a mother over 60). A missing year does not hide a mistake: lifetimes and the time between generations are checked too. The unlikely limits are in each tree's Settings tab. Historical figures are not held to them |
| Calendar | Two boxes for each date, م and هـ; either or both may be filled. Only what was typed is saved, each in its own column |
| Calendar switch | Changes every date at once. It is each person's own choice, kept on the device; the admin sets the one seen first. A date that was worked out shows its original |
| Copy on the device | The tree opens at once from a saved copy, with a Refresh button. Signing out erases it |

## Photos and cloning (agreed 2027-01-02)

| Subject | Decision |
|---|---|
| Where photos are kept | In a tab of the private sheet, one in each cell. Google read one in 0.4 seconds from a sheet of 300, and no new permission is needed |
| How many | One portrait for each person for now |
| Phones and links | Up to 5 phones and 10 links a person, each with an optional label. Only invited members see them: a public tree never gives them to visitors. Links are copied with a tree; phones only when the admin turns on «أرقام الهواتف مع النسخة». Calls and links open from the profile, and WhatsApp for numbers with a country code |
| Nickname | One field, «اللقب/الكنية», in the profile and found by the search. In both graphs, and on the olive tree's ribbon, it takes the place of the name; the title above the tree always has the real one |
| Options | The bar keeps the two views, the search, the zoom and the ways out of a branch. Everything else is in a panel, «خيارات»: beside the tree on a computer, the lower half on a phone. Its button shows how many suggestions wait for the admin |
| Help | One page on the site, opened from «خيارات» and linked from the sheet's «ابدأ هنا»: a row for each feature with what it is for, how to use it, how it works and who can. Arabic only for now. Pictures come next |
| The ribbon | A switch, «الشريط»: «اللقب» (at first) or «الاسم الكامل»; each person's own choice, in the olive tree only. Where the real name is drawn, the ribbon has the full name either way |
| Which name is drawn | A choice in each profile, «الاسم الظاهر في الشجرة»: the nickname, unless the real name is chosen. Members may suggest it. A switch shows «الأسماء الحقيقية», «الألقاب» or «مخصص», what the profiles say; each person's own choice, «مخصص» at first |
| Where they show | In the profile, and in both graphs: filling the circle with the name on a ribbon in the olive tree, and beside the name in the diagram. A button hides them, on at first; PDF and print show what the screen shows |
| Cropping | The person adding it moves and zooms it inside a square before saving |
| Members | May suggest a photo; an admin approves it |
| Cloning | Invited members only, when the admin allows it, even if the tree is public. A clone includes the photos, with a separate switch to leave them out |
| A clone | Always a new tree, owned by the person who made it and separate from their others. Who copied what is in the first tree's history |
| A branch | The person, all descendants through sons and daughters, everyone they married, and only the direct fathers above. A spouse from another branch comes without their parents |
| Settings tab on the site | Switches for cloning, photos in a clone, and a public tree, which is asked about first. All off at first |
| Merging | Into a tree the person manages, from another of their trees: a list of proposed edits, and nothing changes before they approve. Deletions are never proposed |
| The list | Three groups with a tick for each line and one for the whole group: new people, missing details, and different values. Blanks are ticked already; where both trees have a value, the person's own stays unless they choose the other. Photos are treated the same way |
| New people | Added under their fathers. Refusing a father leaves out his children, and the list says so |
| Trees made apart | Pairs are suggested by name and father's name, and the person confirms each. Anyone not confirmed is a new person. Two people can also be linked by hand |
| Undoing a merge | A whole merge is one change in the history, undone at once if nothing it touched has changed since |
| Spouses switch | In the diagram only; the olive tree always shows the person's spouses |
| Order | Photos first, then cloning |

## Historical figures

| Subject | Decision |
|---|---|
| Data | Files in the site's repo |
| First tree | The Prophet Muhammad ﷺ |
| Upwards | Ancestors to Adnan, then the disputed names to Ismail and Ibrahim, marked "scholars differ" |
| Downwards | Children, grandchildren and the well-documented early generations. More in stages |
| Every entry | Carries its source, and a "scholars differ" mark where it applies |
| Pictures | No drawings of the Prophet ﷺ, other prophets, his family or the companions. The name in calligraphy instead |
| Approval | The owner, or someone trusted in seerah, before anything goes public |
| Corrections | A "Suggest a correction" form that saves to a private sheet of the owner's |

## Needed beyond version 7

- Each person links to both a father and a mother.
- A person can have several marriages.
- Everyone a person married is shown, with or without children. A child whose other parent is not
  recorded is not shown as the child of one of them. The diagram has a switch for husbands and wives.
