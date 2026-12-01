<p align="center">
  <img src="docs/readme/hero.png" alt="System Atlas: a system drawn as a graph. Each node is one coloured dot, a bright centre, dotted edges and one closed loop." width="100%">
</p>

# System Atlas

A page that draws a system as a graph: nodes grouped in coloured tiers, edges coloured by what they do, and closed loops you can click to trace. It is one HTML file, one script and one JSON file.

I made it to see my own working setup whole: the files an assistant reads, what it writes, what gets compressed into what, and which loops keep the thing alive. A list of folders did not show that. A graph did.

The data shipped here is an invented example, the notebook of a fictional ceramicist and her assistant. Replace `data/atlas.json` with your own system.

<p align="center">
  <img src="docs/readme/atlas.png" alt="The page: a legend of tiers, edge types and loops on the left, the graph in the middle" width="860">
</p>

## Run it

No build step and no packages. The page fetches its data, so it has to be served:

```bash
git clone https://github.com/vnicolescu/system-atlas.git
cd system-atlas
node serve.js          # http://127.0.0.1:8765, or set PORT
```

Any static server works as well (`python3 -m http.server 8080`). The graph library and the fonts load from a CDN, so the page needs a network connection. The scripts are pinned to a version and carry integrity hashes.

`serve.js` listens on your own machine only. Set `HOST` if you want it reachable from elsewhere, and know that it then serves this folder to whoever can reach it.

## Reading the graph

- **The colour of a node** is its tier.
- **The colour of an edge** is what it does: reads, writes, surfaces, compresses-to, grounds-in, feeds, refreshes, enables, self-improvement.
- **Dots moving along an edge** show which way the information flows.
- **A halo behind a node** marks the few that the sample sets apart: the centre, the digest that everything is compressed into, and the upkeep cycle.
- **A closed loop** in the left panel lights up its whole circuit when you click it and dims the rest.

Hover a node for one line about it. Click it for its description and its edges. Drag a node to move it. The nodes on the outer ring stay where they are, and dragging the centre moves the whole graph. Scroll to zoom. Press Escape or click empty space to let go. "Reset layout" runs the layout again.

## Put in your own system

Edit `data/atlas.json`. It has four lists.

| List | Each entry |
|---|---|
| `tiers` | an id from 1 to 9, a name, a colour, a description |
| `nodes` | an id, a label, its tier, an icon name from `icons.js`, a description; optionally `glow`, `pulse` or `rotate` for a halo |
| `edges` | a source, a target, a type from the nine above |
| `loops` | an id, a label, a description, and a path of node ids |

Then check it:

```bash
node tools/validate.js data/atlas.json
# ok: 24 nodes, 43 edges, 9 tiers, 3 loops
```

The checker names every edge that points at a missing node, every unknown tier, icon or edge type, and every step of a loop that has no edge under it.

**The honest limit:** the layout knows the sample's nodes by their ids. Five constants in `atlas.js` name them: `HERO_NODES` (the centre), `HUB_NODES`, `MEMBRANE_IDS` (the outer ring), `SMALL_NODES` and `TIER_CLUSTERS`. Between them they name all 24.

So there are two ways to make it yours. The easy one keeps the ids and the shape, and changes the labels, descriptions, tiers and edges: that needs the JSON file only. The full one changes the nodes themselves, and then you edit those five lists as well. The checker fails when an id that `atlas.js` expects is missing, so it tells you which.

## If a script or a model writes the data

A graph like this is tempting to generate: have an agent read your folders and write `atlas.json` every night. That works, and two things make it safe.

- **Text from the data file is shown as text.** Labels and descriptions are escaped before they reach the page. A description that contains a script tag is displayed and never run.
- **Run the checker before you publish.** A generated file with a wrong id draws a broken graph without complaining. `tools/validate.js` exits with an error, so a scheduled job can stop there.

A sketch of such a job: one step where the agent writes the file, one step where the checker passes or the old file stays.

```
0 6 * * *  cd /path/to/system-atlas && node tools/validate.js data/atlas.next.json && mv data/atlas.next.json data/atlas.json
```

The step that writes `atlas.next.json` is yours and is not included. Give the agent that writes it the right to write that one file, and nothing more. What it reads on the way is your own material, and some of it was written by other people.

## Files

```
system-atlas/
├── index.html        the page
├── style.css         type and colours
├── atlas.js          the graph, the layout, the interactions
├── icons.js          the node icons
├── serve.js          a small static server for this folder
├── data/atlas.json   the system: tiers, nodes, edges, loops
├── tools/validate.js checks a data file
└── tests/            node tests/index.js
```

## Tested

`node tests/index.js` runs 15 tests: the server (it serves only files inside its folder, refuses dotfiles and links that point outside, and answers a malformed address with an error where it used to crash), the escaping of data, and the checker against the shipped data and a broken copy.

I looked at the page in a browser with the sample data. I did not test it with a large graph or on a phone.

## Not built

- Other shapes for the same graph: a pyramid, a tree.
- Search by name.
- Reading the data from a live endpoint.

## Licence

MIT.
