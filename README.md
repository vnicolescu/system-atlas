<p align="center">
  <img src="docs/readme/hero.png" alt="System Atlas: a system drawn as a graph. Nodes on rings in nine tier colours, a bright centre, dashed edges and one closed loop." width="100%">
</p>

# System Atlas

A page that draws a system as a graph: nodes grouped in coloured tiers, edges coloured by what they do, and closed loops you can click to trace. It is one HTML file, one script and one JSON file.

I made it to see my own working setup whole: the files an assistant reads, what it writes, what gets compressed into what, and which loops keep the thing alive. A list of folders did not show that. A graph did.

The data shipped here is an invented example, the notebook of a fictional ceramicist and her assistant. Replace `data/atlas.json` with your own system.

<p align="center">
  <img src="docs/readme/atlas.png" alt="The page: a legend of tiers, edge types and loops on the left, the graph in the middle" width="860">
</p>

## Run it

It is a static site with no build step and no packages. The page fetches its data, so serve the folder:

```bash
# Node (bundled server, port 8765 or $PORT)
node serve.js

# Python
python3 -m http.server 8080

# Node
npx serve .
```

No build step. No npm dependencies. Cytoscape and its cola layout load from a CDN, so the page needs a network connection.

## Deploy to Netlify

Drag-and-drop the project folder into Netlify's deploy UI, or use the CLI:

```bash
netlify deploy --prod --dir .
```

## File structure

```
system-atlas/
├── index.html          # shell + layout
├── style.css           # typography, palette, tier colors
├── atlas.js            # Cytoscape setup, flow animation, interactions
├── icons.js           # node icon glyphs
├── serve.js           # minimal static server
├── data/
│   └── atlas.json      # the 24 nodes + edges + loops
└── README.md
```

## Visual grammar

- **Tier color** on each node signals the architectural layer.
- **Edge color** signals the relationship type (reads, writes, surfaces, compresses-to, grounds-in, feeds, refreshes, enables, self-improvement).
- **Flowing dashes** on edges show direction of information flow, animated continuously.
- **Pulsing border** on the Digest node: the heartbeat of working memory.
- **Soft glow** on the hero node (the assistant): the synthesizing entity.
- **Rhythmic halo** on the upkeep node: the self-healing cycle.
- **Closed loops** (work loop, memory loop, self-improvement loop) can be emphasized by clicking entries in the left legend.

## Interactions

- **Hover** a node → one-line identity tooltip.
- **Click** a node → detail panel opens on the right, showing description + connected edges + live-source pointer (for expandable nodes).
- **Drag** any node to rearrange.
- **Scroll / pinch** to zoom.
- **Click empty space** or press `Escape` → deselect.
- **Reset layout** in header → re-runs the layout from scratch.
- **Click a loop** in the left legend → highlights the full circuit, dims everything else.

## Not built yet

- Mode toggle: render the same graph as pyramid, tree, or organism. Same nodes, different geometric affordances.
- Live expansion: click the index node and see its pages expand inline, pulled from the file named in the node's `expand` field.
- Dashboard integration: serve the JSON from a live endpoint at `/api/atlas.json` that scans the filesystem on request. 
- Search: type a name, highlight matching nodes.
- Loop particle overlays: canvas layer over the graph that sends a traveling dot around each closed loop's circuit. Higher-polish version of the current edge-flow animation.

## Authoring

The node + edge set lives in `data/atlas.json`. To add or rename a node, edit that file. The renderer re-reads it on page load. Tier colors live in two places: `atlas.json` (for legend) and `style.css` (`:root` CSS vars). Keep them in sync.

Style tokens (typography, spacing, tier palette) are defined in `style.css` under `:root`.

## Put in your own system

Edit `data/atlas.json`. It has four lists: `tiers`, `nodes`, `edges` and `loops`. A node names its tier and an icon from `icons.js`. An edge names its type, one of the nine in the legend.

One limit: `atlas.js` places a few nodes by their id (the centre, the hubs, the outer ring). If you rename those, change the ids at the top of `atlas.js` as well.

## Licence

MIT.
