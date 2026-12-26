# Kindred

**Your family tree, beautifully laid out.** Kindred is a modern viewer for GEDCOM files, the format that nearly every genealogy program can export. It is a single HTML file: nothing to install, no account, and your family data stays on your computer.

![The family tree with the details panel](docs/tree.png)

## Try it

1. Download [`index.html`](index.html) (or clone this repository).
2. Open it in an up-to-date browser. Kindred is tested in Chromium, so Chrome and Edge are the safest choice.
3. Choose **Open GEDCOM file**, drop a `.ged` file on the page, or pick **Explore a sample family** to look around first.

The sample is a fictional family of 951 people with ancestors over 17 generations. It is also available as a file: [`sample/kindred-sample.ged`](sample/kindred-sample.ged).

To get your own file, look for "Export GEDCOM" in Ancestry, MyHeritage, Gramps, RootsMagic, Family Tree Maker, MacFamilyTree or whichever program you use.

## What you can do

**English and German.** Kindred follows the language of your browser; the main menu switches it. Dates, kinship words, life stories, the family book and everything you export are in that language too.

### See the whole family

| View | What it is good for |
| --- | --- |
| **Tree** | Ancestors, descendants, siblings and partners on one canvas. Open branches as you go. Four switches turn it into pictures to explore like any other view: **Botanical** (ancestors as leaves, descendants as roots), **Night sky** (everyone a star, the longer the life the larger), **Tree rings** (every piece ends in the year someone was born) and **River** (every line flows down through the years, coloured by region; dashed or dotted where the file cites no source for a birth). |
| **Fan chart** | Up to 20 generations in rings: ancestors above, coloured by grandparent line, and descendants below. **Generations** puts numbered bands with their birth years behind it. **Siblings** adds the brothers and sisters of every ancestor, paler, beside them. |
| **Timeline** | Everyone's life as a bar, so you can see who lived at the same time. |
| **Pedigree** | One column per generation, for following long lines far back. |
| **Lights** | Everyone as a light in the night sky, placed by birth year. Press play to watch the family grow. |

![Fan chart](docs/fan.png)

![Botanical tree](docs/leaf.png)

![Night sky](docs/sky.png)

![Tree rings](docs/rings.png)

![River](docs/river.png)

**Look both ways.** Select anyone and press **Both ways** (`V`): they move to the middle, with all their ancestors on one side and all their descendants on the other, in the tree and in the fan chart. Start from your earliest ancestor to see everyone who came from them; the way down to you is outlined in the fan.

**Watch the family film.** In Lights, press play: people light up when they are born, couples are joined when they marry, and lights go out at death, while the years pass by. Drag the slider to any year, or zoom in until every light has a name. The hills behind the slider, here as on the map and in time travel, show how many were alive in each year.

![Lights, with the family in 1880](docs/lights.png)

### Get to know each person

Every person has a **profile** with a life story written from the records, a family chart, their life events, the places they lived, and the lives of the people around them.

![Profile page](docs/profile.png)

![The lives around one person](docs/lifetimes.png)

**Godparents.** The profile names the godparents, and everyone this person was godparent to, with dates and parents. Godparents were often relatives, so this can help to find missing parents. Kindred reads them from the file (`ASSO`) and never links a bare name to someone by itself.

### Browse the file

**Browse** lists people, surnames, places and sources, all linked to each other. Open a village to see everyone who was born, married or died there, or a church book to see who it documents. **Highlights** shows records, coming anniversaries and someone new to meet.

**Find anything.** The search box looks through names, places, notes, occupations and events, and takes you to any page: type “calendar” or “poster”. Under People you can combine filters, such as farmers born between 1800 and 1850 in Sweden, then highlight them in a chart or save the list as CSV.

**Nothing stays hidden.** Every profile ends with “In the file”: each line recorded about the person, including those Kindred has no other use for. “The file” shows which program made it, what it contains and how complete it is.

**A map of places.** See where everyone lived and how the family moved, for all years or one time, for everyone, your ancestors or a single life. It uses the coordinates in your file and knows countries and larger towns by name, so older files work too. Every place and every circle tells which branches of your tree its people belong to, and lights them up in the tree with a click; Point at a branch to see it alone: where it lived, and the way it came down to you from one birthplace to the next. **Branches** colours the whole map that way; click a name in its legend to keep that branch. Different spellings of a place with the same coordinates share one spot. The map is part of the page: your places are not sent to a map service, unless you click **Google Maps** at a place or beside the birthplace in the details panel, which opens that one place in a new tab.

![Map of places](docs/map.png)

**A day in their life.** Pick a person and a date: how old everyone around them was, who had died, who was on the way, who else was in town, and who could have come to dinner.

![A day in their life](docs/day.png)

**Sources as lines.** Press **Sources** in the tree, the fan chart or the pedigree: a solid line where the step to the parents has a source for the birth or christening, dashed where only something else is sourced, dotted where nothing is. Whoever hangs on a dotted line has a dashed edge.

**Open questions.** For every ancestor whose parents, birth or death are missing: what the file already hints at, couples who were in the right place at the right time, and which of your sources to try next. Save it all as a research list.

**Family calendar.** Birthdays, weddings and remembrance days month by month, for everyone, living people or your ancestors. Save them as an `.ics` file for your calendar app.

![Family calendar](docs/calendar.png)

**DNA.** Who carries the same Y-DNA or mitochondrial DNA, where someone's X-DNA can come from, and how much each living relative is expected to share. It is worked out from the tree; no DNA results are read.

![DNA](docs/dna.png)

**Notebook.** Write your own notes on anyone and tick them off when done. They stay in your browser and follow you to a newer copy of the file. You can save them back into a GEDCOM copy.

**Dive.** Fly up one line of the river, from yourself to an ancestor of your choice or as far as your file goes, resting at everyone on the way for a line about their life.

**Migration film.** The map by night: every ancestor is a glowing thread from their birthplace to their child's, and the years run until all lines meet at the home person. Map → Film.

**Family crest.** Every surname gets a coat of arms of its own. Someone's shield joins those of their four grandparents, the border stands for the 16 great-great-grandparents, and the seal in the middle is theirs alone. Crests can also replace the initials all over Kindred.

**Posters.** Your ancestors as a botanical tree, a night sky or the rings of a tree, for A4 to A1 at 300 dpi or as SVG. Names and dates of living people are left out.

![Poster](docs/poster.png)

**Compare two files.** See what a newer copy changed, or what a cousin's file adds: people only one of them has, grouped by where they join your tree, and everyone recorded differently, side by side. Neither file is changed.

![Browse highlights](docs/browse.png)

### And more

- **Never get lost.** A trail shows the line from the home person to where you are. **Back** undoes any step, and **Overview** takes you home.
- **Chain of hands.** How few people separate you from the 1400s? See a chain of close relatives whose lives overlapped, so each could have met the next.
- **Uncertain parents.** Parents the file names as probable or possible, but does not link, appear in every chart when you switch **Uncertain** on: dashed and paler, with everyone above them. Books and posters never include them.
- **Wall of documents.** Every scan the file mentions at once, in a column for each family: tall means well documented, and names without a single document are listed below. Next to it the same as a list to sort. The pictures come from the linked folder.
- **Branches.** A dense list, by grandparent or by surname: how many people, how many generations, from when to when, and from where to where they moved. A line opens to the names and people in it.
- **Horizon of lives.** Everyone in the file at once, each a hairline from birth to death, the oldest at the bottom, the darker the better sourced. Point at a line to see who it is, click to read their profile, or save it as a picture.
- **Godparent network.** Who was asked to stand godparent for whom: the whole file as a net of surnames, or one person with the children and godparents around them. Families are joined only by two contacts or by a godparent who is linked, and a name without a link is never matched to anyone.
- **Where lines meet.** Ancestors who appear more than once (pedigree collapse, Ahnenschwund) drawn as loops: which couple, by which two lines, and whether they link two of the four branches. Also shows marriages between branches. **Meeting lines** draws the same loops on the fan chart and the pedigree.

  ![Where lines meet](docs/meet.png)

- **Statistics.** A page of its own: records (oldest person, longest marriage, most descendants, youngest and oldest parents, …), the longest chains from parent to child, ages and seasons, how things changed over the centuries (**Then and now**: age at death, how far apart couples were born, who died where they were born, births and weddings through the year), and tables of people, couples, surnames, first names, places and occupations that sort by any column, filter and save as CSV. It counts from the person your chart starts with: their ancestors and descendants, or with one tick also everyone indirectly related (the map works the same way). All of it for the whole family or for one grandparent's branch, and **Side by side** compares all four.
- **Family patterns.** Names and trades passed down, twins, children named after a lost brother or sister, and how ages and family sizes changed by century.
- **Family book.** Your ancestors told chapter by chapter, with an index of names, to print, save as PDF or download as a web page. Living people are left out unless you choose otherwise.
- **Share safely.** Save a copy of your GEDCOM file without the details of living people. Read the copy through before you pass it on.
- **Picks up where you left off.** Tree depth, open branches, the place you were looking at and each view's settings are remembered, also in a newer copy of the same file.
- **How are they related?** Pick two people to see the relationship and the path between them, including in-laws and step-family. Every step shows how well your file sources it, and the weakest one is named.
- **Direct lines and ancestor list.** Follow the father's, mother's or longest line, and save numbered ancestors as CSV.
- **Colour by** birth century, birthplace, surname, lifespan or completeness of the record.
- **Places** in the tree and the fan chart: whoever belongs to the same place stands on the same ground, so you see where a line stayed and where it moved on. Without a recorded birthplace Kindred takes the best hint, from another event or a close relative, and marks it.
- **Time travel.** Pick a year and see who was alive.
- **Research checks.** Impossible dates, possible duplicates and the ends of lines still to research.
- **High-resolution export.** Save any view as a PNG of up to 400 megapixels, ready for poster printing, or as an SVG that is sharp at any size.
- **Photos and documents.** Link the folder with your pictures and portraits appear with the people they belong to. Scans of church books and certificates open from the event they prove, with their source and notes, and enlarge with a click. In Chromium browsers Kindred remembers the folder. Without it you still see what each document is.
- Light and dark appearance, and a layout for phones.

![Pedigree view](docs/pedigree.png)

## Keyboard shortcuts

| Key | Action | Key | Action |
| --- | --- | --- | --- |
| `/` | Search people, places, surnames | `Backspace` | Back |
| `H` | Overview | `P` | Open or close the profile |
| `B` | Browse | `1` – `7` | Tree, fan chart, timeline, pedigree, lights, map, statistics |
| `↑` / `⇧ ↑` | Father / mother | `↓` | Back toward the home person |
| `L` | Direct lines | `A` | Ancestor list |
| `K` | Chain of hands | `Space` | Play or pause the film in Lights |
| `T` | Time travel | `E` | Export the view |
| `N` | Names on the map | `V` | Both ways: ancestors and descendants of the selected person |

Press `?` in the app for all of them.

**Links.** The address always names what you are looking at: a view, a profile, a place on the map, even an open dialog. Bookmark it or reload, and with the same file open you are back there. The browser's Back and Forward follow every step. Links hold record numbers and short codes, never names.

Right-click anything (a person, a place, the chart, the map, a photo) for what you can do with it. Shift and right-click opens the browser's own menu.

## Privacy

Your GEDCOM file is read inside the browser and is never uploaded. The last file you opened, your stars, notes and settings are kept in the browser's own storage, so Kindred can pick up where you left off. **Close file** in the menu removes the stored file. Of a linked picture folder only its location is remembered, never the pictures; they are only read, and nothing outside that folder can be opened.

Kindred needs no connection: everything, including its fonts, is in the one file. The only exception is photos. If your GEDCOM file refers to photos by web address, the browser loads them from there. **Google Maps** is an ordinary link: Google sees the coordinates or name of that place, and only when you click it.

## Good to know

- Kindred is a viewer: it never changes your file.
- It reads UTF-8, UTF-16, ANSEL and Windows-1252 files, and copes with many of the quirks of older exporters.
- Large files are fine. It is tested with more than 8,000 people.
- Life stories are put together from the facts in the file by simple rules, in English or German. No AI service is involved.

## For developers

What you open is `index.html`, one file that works offline. It is built from the sources in `app/` with Vite and Vue: `npm install` once, then `npm run dev` while working and `npm run build` to write `index.html`.

```
index.html              the built app, including the embedded sample
app/                    the sources
sample/                 the sample family as a .ged file
tools/make-sample.mjs   generates the sample
tools/embed-fonts.py    refreshes the built-in fonts
tools/test/             browser tests and timings
```

Run the tests with Node.js 22 or newer, Python 3 and Chromium on the path:

```sh
tools/test/check.sh          # build, parser and the built page, a few seconds
tools/test/all.sh            # everything in headless Chromium, about two minutes
tools/test/run.sh pages      # one suite, with screenshots in tools/test/out/pages/
```

The built-in fonts, [Figtree](https://github.com/erikdkennedy/figtree) and [Fraunces](https://github.com/undercasetype/Fraunces), are licensed under the SIL Open Font License 1.1.

[`CLAUDE.md`](CLAUDE.md) describes how the code is organised and the rules it follows.
