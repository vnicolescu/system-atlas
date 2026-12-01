/* ============================================================
   System Atlas — renderer
   Cytoscape.js + cola (continuous physics) + icons + DOM-overlay
   feathered glow + custom edge-flow animation
   ============================================================ */

(async function () {
  'use strict';

  const Icons = window.AtlasIcons; // from icons.js

  // atlas.json may be written by hand, a script or a model: treat every
  // string in it as untrusted. Anything that goes into innerHTML passes esc().
  function esc(v) {
    return String(v == null ? '' : v)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  // A node whose tier is missing or not in "tiers" has no colour or place.
  // Skip it and say so in the console, like an edge with an unknown
  // endpoint below; tools/validate.js names it as an error.
  function knownTierNodes(nodes, tierById) {
    return nodes.filter(n => {
      const ok = tierById.has(n.tier);
      if (!ok) console.warn(`atlas: node ${n.id} skipped (unknown tier ${JSON.stringify(n.tier)})`);
      return ok;
    });
  }

  // --------------------------------------------------------
  // 1. Load data
  // --------------------------------------------------------
  const atlasResp = await fetch('data/atlas.json');
  if (!atlasResp.ok) {
    document.body.innerHTML = '<div style="padding:40px;font-family:sans-serif;color:#c33">Failed to load atlas data.</div>';
    return;
  }
  const atlas = await atlasResp.json();

  const tierById = new Map(atlas.tiers.map(t => [t.id, t]));
  const nodes = knownTierNodes(atlas.nodes, tierById);

  document.getElementById('meta-generated').textContent = `Generated ${atlas.generated}`;
  document.getElementById('meta-nodes').textContent = `${nodes.length} nodes · ${atlas.tiers.length} tiers`;

  // --------------------------------------------------------
  // 2. Populate legend — with grouping
  // --------------------------------------------------------
  const legendList = document.getElementById('legend-list');

  const TIER_GROUPS = [
    { name: 'Substrate',   tiers: [1, 2, 3, 4] },
    { name: 'Reasoning',   tiers: [6] },
    { name: 'Work',        tiers: [5, 9] },
    { name: 'Surfaces',    tiers: [7] },
    { name: 'Maintenance', tiers: [8] }
  ];

  TIER_GROUPS.forEach(group => {
    const header = document.createElement('li');
    header.className = 'legend-subheader';
    header.textContent = group.name;
    legendList.appendChild(header);
    group.tiers.forEach(tid => {
      const t = tierById.get(tid);
      if (!t) return;
      const li = document.createElement('li');
      const sw = document.createElement('span');
      sw.className = 'tier-swatch';
      sw.style.background = String(t.color);  // the browser drops an invalid colour
      const nm = document.createElement('span');
      nm.textContent = t.name;
      li.append(sw, nm);
      li.title = t.description;
      legendList.appendChild(li);
    });
  });

  // Group edge legend into primary / secondary
  const edgeLegendList = document.getElementById('edge-legend-list');
  const EDGE_GROUPS = [
    { name: 'Primary',   types: ['reads', 'writes', 'compresses-to', 'self-improvement'] },
    { name: 'Secondary', types: ['surfaces', 'grounds-in', 'feeds', 'refreshes', 'enables'] }
  ];
  edgeLegendList.innerHTML = '';
  EDGE_GROUPS.forEach(group => {
    const header = document.createElement('li');
    header.className = 'legend-subheader';
    header.textContent = group.name;
    edgeLegendList.appendChild(header);
    group.types.forEach(t => {
      const li = document.createElement('li');
      li.innerHTML = `<span class="edge-swatch edge-${esc(t)}"></span> ${esc(t)}`;
      edgeLegendList.appendChild(li);
    });
  });

  const loopList = document.getElementById('loop-list');
  atlas.loops.forEach(loop => {
    const li = document.createElement('li');
    li.dataset.loopId = loop.id;
    li.innerHTML = `<span class="loop-label">${esc(loop.label)}</span>`;
    li.title = loop.description;
    loopList.appendChild(li);
  });

  // --------------------------------------------------------
  // 3. Register cola extension (continuous physics)
  // --------------------------------------------------------
  if (typeof cytoscapeCola !== 'undefined' && typeof cytoscape.use === 'function') {
    cytoscape.use(cytoscapeCola);
  }
  // Note: fcose was a fallback earlier in the iteration; cola won
  // because we need continuous physics for interior node drag. fcose
  // registration removed in an earlier rewrite.

  // --------------------------------------------------------
  // 4. Size hierarchy
  // --------------------------------------------------------
  const HERO_NODES = new Set(['assistant-wren']);                                 // 92 — the nucleus
  const HUB_NODES  = new Set([
    'notes-digest', 'notes-index', 'archive-transcripts', 'upkeep-cycle'
  ]);                                                                              // 52
  // Membrane nodes form the cell boundary — locked on an outer ring
  const MEMBRANE_IDS = [
    'view-chat',
    'view-wiki',
    'view-board',
    'view-shell',
    'outside-services'
  ];
  const MEMBRANE_SET = new Set(MEMBRANE_IDS);
  const SMALL_NODES = new Set([...MEMBRANE_IDS, 'assistant-builds']);              // 36

  function nodeSize(id) {
    if (HERO_NODES.has(id)) return 80;
    if (HUB_NODES.has(id)) return 44;
    if (SMALL_NODES.has(id)) return 30;
    return 36;
  }

  // --------------------------------------------------------
  // 5. Build elements + edge bidirectionality detection
  // --------------------------------------------------------
  const elements = [];
  const PAPER = '#FBF9F4';

  const EDGE_FLOW_SPEEDS = {
    'reads': 0.45,
    'writes': 0.55,
    'surfaces': 0.25,
    'compresses-to': 0.70,
    'grounds-in': 0.22,
    'feeds': 0.50,
    'refreshes': 0.35,
    'enables': 0.35,
    'self-improvement': 0.60
  };

  nodes.forEach(n => {
    const tier = tierById.get(n.tier);
    const size = nodeSize(n.id);
    const iconUri = Icons.iconDataUri(n.icon || 'sparkles', PAPER) || Icons.iconDataUri('sparkles', PAPER);
    elements.push({
      group: 'nodes',
      data: {
        id: n.id,
        label: n.label,
        tier: n.tier,
        tierName: tier.name,
        tierColor: tier.color,
        iconUri,
        size,
        description: n.description,
        pulse: !!n.pulse,
        glow: !!n.glow,
        rotate: !!n.rotate,
        pulseValue: 0.12,
        glowValue: 0.08
      }
    });
  });

  // Build a directional key for detecting parallel reverse edges
  const edgeByPair = new Map();
  atlas.edges.forEach(e => {
    const key = `${e.source}::${e.target}`;
    edgeByPair.set(key, (edgeByPair.get(key) || 0) + 1);
  });

  atlas.edges.forEach((e, idx) => {
    const speed = EDGE_FLOW_SPEEDS[e.type] || 0.4;
    elements.push({
      group: 'edges',
      data: {
        id: `e-${idx}`,
        source: e.source,
        target: e.target,
        type: e.type,
        flow: !!e.flow,
        flowSpeed: speed,
        dashOffset: 0
      },
      classes: `edge-${e.type}`
    });
  });

  // ---------- Structural edges: invisible springs that shape the cell ----------
  // Two-shell topology:
  //   - Outer shell: membrane nodes at radius ~500 from the hero node
  //   - Inner shell: everything else at radius ~180 from the hero node
  //   - Ring: consecutive membrane nodes kept ~530 apart (even spacing)
  //   (the membrane ids are MEMBRANE_IDS in section 4)

  // Amplify structural-edge influence by adding N copies of each.
  // cola.js treats each cytoscape edge as an independent spring; N copies
  // = N× the spring force at same preferred length. This makes structural
  // edges dominate real edges without needing per-edge weight support.
  const STRUCTURAL_COPIES = 4;

  // Radial-outer: the hero node → each membrane
  MEMBRANE_IDS.forEach((mid, i) => {
    for (let c = 0; c < STRUCTURAL_COPIES; c++) {
      elements.push({
        group: 'edges',
        data: {
          id: `struct-out-${i}-${c}`,
          source: 'assistant-wren',
          target: mid,
          type: 'structural',
          flow: false,
          structuralKind: 'radial-outer'
        },
        classes: 'edge-structural'
      });
    }
  });
  // Adjacent chord: consecutive membrane nodes (short chord of pentagon)
  for (let i = 0; i < MEMBRANE_IDS.length; i++) {
    const a = MEMBRANE_IDS[i];
    const b = MEMBRANE_IDS[(i + 1) % MEMBRANE_IDS.length];
    for (let c = 0; c < STRUCTURAL_COPIES; c++) {
      elements.push({
        group: 'edges',
        data: {
          id: `struct-ring-${i}-${c}`,
          source: a,
          target: b,
          type: 'structural',
          flow: false,
          structuralKind: 'chord'
        },
        classes: 'edge-structural'
      });
    }
  }
  // Long chord / diagonal: non-adjacent membrane pairs
  for (let i = 0; i < MEMBRANE_IDS.length; i++) {
    const a = MEMBRANE_IDS[i];
    const b = MEMBRANE_IDS[(i + 2) % MEMBRANE_IDS.length];
    for (let c = 0; c < STRUCTURAL_COPIES; c++) {
      elements.push({
        group: 'edges',
        data: {
          id: `struct-diag-${i}-${c}`,
          source: a,
          target: b,
          type: 'structural',
          flow: false,
          structuralKind: 'diagonal'
        },
        classes: 'edge-structural'
      });
    }
  }
  // Same-tier clustering: weak attractive edges between inner nodes of
  // the same tier. Nodes of a kind tend to stick together naturally
  // without breaking other constraints.
  const TIER_CLUSTERS = {
    1: ['found-charter', 'found-profile', 'found-principles', 'found-handbook', 'found-priorities'],
    2: ['notes-index', 'notes-journal', 'notes-digest', 'notes-signals'],
    3: ['motion-todo', 'motion-weekly', 'motion-budget'],
    5: ['area-studio', 'area-teaching', 'area-garden']
  };
  Object.keys(TIER_CLUSTERS).forEach(tierId => {
    const ids = TIER_CLUSTERS[tierId];
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        elements.push({
          group: 'edges',
          data: {
            id: `tier-${tierId}-${i}-${j}`,
            source: ids[i],
            target: ids[j],
            type: 'structural',
            flow: false,
            structuralKind: 'tier-cluster'
          },
          classes: 'edge-structural'
        });
      }
    }
  });

  // Radial-inner: the hero node → every non-membrane node other than the hero node.
  // 4× copies — firm pull toward the hero node. Combined with the RAF clamp
  // this reliably keeps inner nodes inside the pentagon.
  const INNER_COPIES = 4;
  let innerIdx = 0;
  nodes.forEach(n => {
    if (n.id === 'assistant-wren') return;
    if (MEMBRANE_SET.has(n.id)) return;
    for (let c = 0; c < INNER_COPIES; c++) {
      elements.push({
        group: 'edges',
        data: {
          id: `struct-in-${innerIdx++}`,
          source: 'assistant-wren',
          target: n.id,
          type: 'structural',
          flow: false,
          structuralKind: 'radial-inner'
        },
        classes: 'edge-structural'
      });
    }
  });

  // --------------------------------------------------------
  // 6. Style
  // --------------------------------------------------------
  const EDGE_HEX = {
    'reads':            '#3E6AA3',
    'writes':           '#C97F4C',
    'surfaces':         '#B4BAC0',
    'compresses-to':    '#2C3E66',
    'grounds-in':       '#9AA6B4',
    'feeds':            '#C99158',
    'refreshes':        '#7FA88A',
    'enables':          '#B4BAC0',
    'self-improvement': '#7256A8'
  };
  const EDGE_PRIMARY = new Set(['reads', 'writes', 'compresses-to', 'self-improvement']);

  // Edges are STATIC in Cytoscape — no dash-offset animation. Flow
  // direction is signaled by traveling particles on a separate SVG
  // layer (see flow-particles below). This fully eliminates the
  // phantom-stroke artifact that came from repeatedly updating
  // line-dash-offset during continuous cola simulation.
  const edgeStyles = Object.keys(EDGE_HEX).map(type => ({
    selector: `edge.edge-${type}`,
    style: {
      'line-color': EDGE_HEX[type],
      'target-arrow-color': EDGE_HEX[type],
      'opacity': EDGE_PRIMARY.has(type) ? 0.55 : 0.22,
      'width': EDGE_PRIMARY.has(type) ? 1.4 : 1.0
    }
  }));

  const style = [
    // ---------- cytoscape state-selector suppression ----------
    // Kill Cytoscape's default visual for :active / :grabbed / :selected —
    // those produce the grey box that otherwise appears on drag. Every one of
    // these pseudo-states gets overlay-opacity: 0 so no box appears.
    {
      selector: 'node:active, node:grabbed, node:selected',
      style: {
        'overlay-opacity': 0,
        'overlay-color': 'transparent',
        'overlay-padding': 0,
        'background-blacken': 0
      }
    },
    {
      selector: 'edge:active, edge:selected',
      style: {
        'overlay-opacity': 0
      }
    },
    // ---------- base node ----------
    {
      selector: 'node',
      style: {
        'background-color': 'data(tierColor)',
        'background-image': 'data(iconUri)',
        'background-fit': 'contain',
        'background-clip': 'node',
        'background-width': '46%',   // padded-viewBox icons can be bigger
        'background-height': '46%',
        'label': 'data(label)',
        'color': '#1F2330',
        'font-family': 'Fraunces, Georgia, serif',
        'font-size': 10.5,
        'font-weight': 500,
        'text-valign': 'bottom',
        'text-halign': 'center',
        'text-margin-y': 6,
        // High-quality text rendering at any zoom level — Cytoscape
        // renders labels to a cached canvas; this forces higher-res.
        'min-zoomed-font-size': 6,
        'width': 'data(size)',
        'height': 'data(size)',
        'border-width': 1.2,
        'border-color': '#FBF9F4',
        'border-opacity': 1
      }
    },

    // hero node typography
    {
      selector: 'node[id = "assistant-wren"]',
      style: {
        'font-size': 15,
        'font-weight': 600,
        'text-margin-y': 10,
        'background-width': '42%',
        'background-height': '42%'
      }
    },

    // Digest pulse: soft tier-tone underlay breathing
    {
      selector: 'node[?pulse]',
      style: {
        'underlay-color': '#3E6AA3',
        'underlay-opacity': 'data(pulseValue)',
        'underlay-padding': 10,
        'underlay-shape': 'ellipse'
      }
    },

    // the hero node — Cytoscape underlay is SUPPLEMENTARY;
    // the real feathered halo is a DOM overlay (see .outer-glow in CSS)
    {
      selector: 'node[?glow]',
      style: {
        'underlay-color': '#D9A64B',
        'underlay-opacity': 0,  // DOM overlay does the work
        'underlay-padding': 0
      }
    },

    // Consolidation rhythmic halo
    {
      selector: 'node[?rotate]',
      style: {
        'underlay-color': '#7FA88A',
        'underlay-opacity': 'data(pulseValue)',
        'underlay-padding': 11,
        'underlay-shape': 'ellipse'
      }
    },

    // Hovered — soft tier-color underlay (no black border)
    {
      selector: 'node.hovered',
      style: {
        'underlay-color': 'data(tierColor)',
        'underlay-opacity': 0.22,
        'underlay-padding': 7,
        'underlay-shape': 'ellipse',
        'border-color': '#FBF9F4',
        'border-width': 1.5
      }
    },

    // Selected — stronger tier-color underlay, still no black
    {
      selector: 'node.selected-node',
      style: {
        'underlay-color': 'data(tierColor)',
        'underlay-opacity': 0.35,
        'underlay-padding': 12,
        'underlay-shape': 'ellipse',
        'border-color': '#FBF9F4',
        'border-width': 1.5
      }
    },

    // Dimmed — strong fade so the selected node / loop path pops
    {
      selector: 'node.dimmed',
      style: {
        'opacity': 0.08
      }
    },

    // ---------- base edge ----------
    // Solid thin lines now (dashes + particles would be visually busy).
    // The particle overlay carries the flow signal.
    {
      selector: 'edge',
      style: {
        'width': 1.0,
        'curve-style': 'straight',
        'target-arrow-shape': 'triangle',
        'target-arrow-fill': 'filled',
        'arrow-scale': 0.85,
        'opacity': 0.38,
        'line-style': 'solid',
        'line-cap': 'butt'
      }
    },
    // Structural edges are the invisible springs that hold the cell
    // shape together. Width 0, opacity 0, no arrow — they contribute
    // only to cola's physics.
    {
      selector: 'edge.edge-structural',
      style: {
        'width': 0,
        'opacity': 0,
        'target-arrow-shape': 'none',
        'events': 'no'
      }
    },
    ...edgeStyles,

    // Emphasis states
    {
      selector: 'edge.highlighted',
      style: {
        'opacity': 1.0,
        'width': 2.2,
        'z-index': 999
      }
    },
    {
      selector: 'edge.loop-active',
      style: {
        'opacity': 1.0,
        'width': 2.8,
        'line-dash-pattern': [14, 6],
        'z-index': 1000
      }
    },
    // Dimmed — completely invisible. This is critical to prevent the
    // fat-grey-ribbon artifact caused by stacked dimmed dashed edges.
    {
      selector: 'edge.dimmed',
      style: {
        'opacity': 0,
        'events': 'no'
      }
    }
  ];

  // --------------------------------------------------------
  // 7. Cytoscape init + layout (cola with size-proportional edges)
  // --------------------------------------------------------
  // Cytoscape throws on an edge whose endpoint does not exist, which leaves
  // a blank page. Drop such edges (a renamed hard-coded id above, or a typo
  // in atlas.json) and say so in the console; tools/validate.js names them.
  const nodeIdSet = new Set(nodes.map(n => n.id));
  const drawable = elements.filter(el => {
    if (el.group !== 'edges') return true;
    const ok = nodeIdSet.has(el.data.source) && nodeIdSet.has(el.data.target);
    if (!ok && el.data.type !== 'structural') {
      console.warn(`atlas: edge ${el.data.source} -> ${el.data.target} skipped (unknown node)`);
    }
    return ok;
  });

  const cy = cytoscape({
    container: document.getElementById('cy'),
    elements: drawable,
    style,
    minZoom: 0.35,
    maxZoom: 2.8,
    wheelSensitivity: 0.25,
    // Use device pixelRatio for crisp rendering on retina displays
    // (phantom-stroke bug is gone, so we don't need pixelRatio: 1 anymore).
    pixelRatio: 'auto',
    textureOnViewport: false,
    motionBlur: false,
    hideEdgesOnViewport: false,
    // Disable the gray box that appears on drag (Cytoscape's default
    // selection rectangle / multi-select affordance — we don't use it).
    boxSelectionEnabled: false,
    selectionType: 'single',
    autoungrabify: false,
    autounselectify: false,
    layout: buildLayoutConfig()
  });

  let currentLayout = null;

  function buildLayoutConfig() {
    if (typeof cytoscapeCola !== 'undefined') {
      return {
        name: 'cola',
        animate: true,
        infinite: true,
        refresh: 2,                 // slower cadence — fewer ghost-trail frames
        fit: false,
        padding: 60,
        randomize: false,       // respect big-bang seedPositions() (all inner at cellCenter)
        avoidOverlap: true,
        handleDisconnected: false,
        nodeSpacing: function (node) {
          const s = node.data('size') || 42;
          return Math.max(22, s * 0.55);
        },
        edgeLength: function (edge) {
          const kind = edge.data('structuralKind');
          // Structural — these alone shape the membrane ring:
          if (kind === 'radial-outer')  return 400;  // the hero node ↔ membrane
          if (kind === 'radial-inner')  return 160;  // inner shell radius
          if (kind === 'chord')         return 470;  // 2R·sin(36°)
          if (kind === 'diagonal')      return 761;  // 2R·sin(72°)
          if (kind === 'tier-cluster')  return 130;  // same-tier attraction (looser)

          // Real edges touching a membrane node: preferred length set to
          // the same-side chord (membrane at 500, inner at 180) so the
          // edge pulls inner nodes INWARD rather than out past the
          // pentagon's inscribed circle.
          const srcId = edge.source().id();
          const tgtId = edge.target().id();
          const touchesMembrane = MEMBRANE_SET.has(srcId) || MEMBRANE_SET.has(tgtId);
          // Since membrane is locked, real edges touching membrane
          // only pull the INNER endpoint. Preferred length is very
          // large so the spring force is near-zero in practice.
          // Effectively: these edges don't influence inner-node
          // positioning much. Keeps membrane mechanics separated
          // from inner-node physics.
          if (touchesMembrane) return 1200;

          // Inner regular edges: tight clustering (v1.7 values — these
          // are known to produce a stable pentagon).
          const src = edge.source().data('size') || 42;
          const tgt = edge.target().data('size') || 42;
          return 55 + (src + tgt) * 0.6;
        },
        unconstrIter: 2,
        userConstIter: 1,
        allConstIter: 1,
        convergenceThreshold: 0.002
      };
    }
    // cola is always available (loaded from CDN); no fallback needed.
    return { name: 'cose', animate: true, fit: true, padding: 60 };
  }

  // ============================================================
  // SUBSYSTEM 3/3: CELL FRAME — organic model
  // ============================================================
  // The cell has a single moving point, `cellCenter`. Five membrane
  // nodes are positioned rigidly around it (pentagon, fixed radius).
  // the hero node is NOT locked at cellCenter — it's a free node that the
  // animation loop springs back toward cellCenter whenever it's not
  // being held. cellCenter itself drifts toward the hero node while the
  // user is dragging the hero node, so the whole pentagon follows the drag
  // with a natural lag.
  //
  // Behavior:
  //   Quick tug on the hero node, release → the hero node wiggles, polygon still
  //   Sustained drag → polygon follows with softly damped lag
  //   Fast flick → the hero node ahead of polygon, polygon catches up
  //   Release after long drag → the hero node snaps to (now-drifted) center
  //
  // Membrane nodes are `ungrabify()` so users can't accidentally deform
  // the cell. Their positions are set each RAF frame from cellCenter.
  //
  // Resolved in an earlier rewrite.
  const MEMBRANE_RADIUS = 400;
  const cellCenter = { x: 0, y: 0 };
  window._cellCenter = cellCenter;  // DEBUG
  window._cy = cy;  // DEBUG (window.cy is shadowed by <main id="cy">)

  // Spring/damping constants (per-frame fraction toward target)
  const HERO_SPRING = 0.14;    // the hero node → cellCenter during post-release settling
  const CELL_FOLLOW    = 0.045;   // cellCenter → the hero node while dragged

  // State flags for the hero node physics state machine.
  let bbUserDragging = false;
  let bbWasDragging = false;
  let bbSettling = false;
  // the hero node's offset from cellCenter during an active drag (in model
  // coords). Updated from tapdrag events. In RAF we position the hero node
  // at cellCenter + bbOffset, so you see it move during drag.
  let bbOffset = { x: 0, y: 0 };
  let bbDragStartPos = null;

  function membraneTarget(i) {
    const angle = -Math.PI / 2 + (i / MEMBRANE_IDS.length) * 2 * Math.PI;
    return {
      x: cellCenter.x + MEMBRANE_RADIUS * Math.cos(angle),
      y: cellCenter.y + MEMBRANE_RADIUS * Math.sin(angle)
    };
  }

  function seedPositions() {
    const bb = cy.getElementById('assistant-wren');
    if (bb.length) {
      bb.position({ x: cellCenter.x, y: cellCenter.y });
      bb.lock();  // cola runs AFTER RAF each frame; only locking prevents drift
    }

    MEMBRANE_IDS.forEach((id, i) => {
      const n = cy.getElementById(id);
      if (!n.length) return;
      n.position(membraneTarget(i));
      n.ungrabify();
      n.lock();
    });

    // Big-bang spawn: every inner node starts at cellCenter with a
    // tiny random offset. Cola's spring physics then pulls each node
    // outward to its equilibrium (radial-inner + tier-cluster + real
    // edge forces). Visual effect: the cell's interior emerges from
    // the nucleus rather than appearing in pre-assigned positions.
    nodes.forEach(n => {
      if (n.id === 'assistant-wren') return;
      if (MEMBRANE_SET.has(n.id)) return;
      const cyn = cy.getElementById(n.id);
      if (!cyn.length) return;
      // Small jittered offset so cola doesn't degenerate from
      // coincident positions (many nodes at one exact point breaks
      // the spring math).
      const a = Math.random() * 2 * Math.PI;
      const r = 3 + Math.random() * 6;  // 3-9 units from center
      cyn.position({
        x: cellCenter.x + r * Math.cos(a),
        y: cellCenter.y + r * Math.sin(a)
      });
    });
  }

  function startLayout() {
    if (currentLayout) {
      try { currentLayout.stop(); } catch (_) {}
    }
    seedPositions();
    currentLayout = cy.layout(buildLayoutConfig());
    currentLayout.run();
  }
  startLayout();

  cy.ready(() => {
    setTimeout(() => {
      const container = document.getElementById('cy');
      const rect = container.getBoundingClientRect();
      const frameRadius = MEMBRANE_RADIUS + 100;
      const targetZoom = Math.min(rect.width, rect.height) / (frameRadius * 2.2);
      cy.zoom(targetZoom);
      cy.center(cy.getElementById('assistant-wren'));
      updateBoundary();
    }, 1400);
  });

  const boundaryOverlay = document.getElementById('boundary-layer');

  // Custom drag for the hero node via tap* events (which fire on locked
  // nodes). Cytoscape's native grab doesn't work on the locked hero node,
  // so we track pointer position ourselves and drive cellCenter.
  cy.on('tapstart', 'node', evt => {
    hideTooltip();
    if (evt.target.id() !== 'assistant-wren') return;
    bbUserDragging = true;
    bbDragStartPos = { x: evt.position.x, y: evt.position.y };
    bbOffset = { x: 0, y: 0 };
    boundaryOverlay.classList.add('dragging');
  });

  cy.on('tapdrag', evt => {
    if (!bbUserDragging) return;
    const p = evt.position;
    // Desired hero node position in model coords = pointer position.
    // Compute offset from cellCenter; apply containment.
    const dx = p.x - cellCenter.x;
    const dy = p.y - cellCenter.y;
    const dist = Math.hypot(dx, dy);
    const MAX_BB_OFFSET = 240;
    if (dist > MAX_BB_OFFSET) {
      // Past the boundary — cellCenter snaps so the hero node sits at
      // the boundary circle. Further drag translates the whole cell.
      const excess = dist - MAX_BB_OFFSET;
      cellCenter.x += (dx / dist) * excess;
      cellCenter.y += (dy / dist) * excess;
      bbOffset.x = (dx / dist) * MAX_BB_OFFSET;
      bbOffset.y = (dy / dist) * MAX_BB_OFFSET;
    } else {
      cellCenter.x += dx * CELL_FOLLOW;
      cellCenter.y += dy * CELL_FOLLOW;
      // Recompute offset after cellCenter drift
      bbOffset.x = p.x - cellCenter.x;
      bbOffset.y = p.y - cellCenter.y;
    }
    updateBoundary();
  });

  cy.on('tapend', () => {
    if (!bbUserDragging) return;
    bbUserDragging = false;
    boundaryOverlay.classList.remove('dragging');
  });
  document.addEventListener('mouseup', () => {
    if (bbUserDragging) {
      bbUserDragging = false;
      boundaryOverlay.classList.remove('dragging');
    }
  });

  // --------------------------------------------------------
  // 8. Feathered hero node DOM-overlay glow
  // --------------------------------------------------------
  const glowEl = document.getElementById('hero-outer-glow');
  const cyContainer = document.getElementById('cy');
  const boundaryPath = document.getElementById('boundary-path');

  // ---------- Cell boundary: smooth closed curve through membrane points ----------
  function updateBoundary() {
    if (!boundaryPath) return;
    const pts = MEMBRANE_IDS
      .map(id => cy.getElementById(id))
      .filter(n => n.length)
      .map(n => n.renderedPosition());
    if (pts.length < 3) return;

    // Sort by angle from centroid to get consistent polygon ordering
    const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const cy_c = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    pts.sort((a, b) =>
      Math.atan2(a.y - cy_c, a.x - cx) - Math.atan2(b.y - cy_c, b.x - cx)
    );

    // Expand each point outward ~48px so the boundary sits just outside
    // the membrane nodes, giving them room to breathe
    const expand = 48;
    const outer = pts.map(p => {
      const ang = Math.atan2(p.y - cy_c, p.x - cx);
      const d = Math.hypot(p.x - cx, p.y - cy_c) + expand;
      return { x: cx + d * Math.cos(ang), y: cy_c + d * Math.sin(ang) };
    });

    // Catmull-Rom closed spline
    const n = outer.length;
    const tension = 0.4;
    let d = `M ${outer[0].x.toFixed(1)} ${outer[0].y.toFixed(1)}`;
    for (let i = 0; i < n; i++) {
      const p0 = outer[(i - 1 + n) % n];
      const p1 = outer[i];
      const p2 = outer[(i + 1) % n];
      const p3 = outer[(i + 2) % n];
      const cp1x = p1.x + (p2.x - p0.x) * tension / 6;
      const cp1y = p1.y + (p2.y - p0.y) * tension / 6;
      const cp2x = p2.x - (p3.x - p1.x) * tension / 6;
      const cp2y = p2.y - (p3.y - p1.y) * tension / 6;
      d += ` C ${cp1x.toFixed(1)} ${cp1y.toFixed(1)}, ${cp2x.toFixed(1)} ${cp2y.toFixed(1)}, ${p2.x.toFixed(1)} ${p2.y.toFixed(1)}`;
    }
    d += ' Z';
    boundaryPath.setAttribute('d', d);
  }

  // Track loop-active halos (DOM overlays per node)
  const loopHaloEls = new Map();

  function ensureLoopHalo(nodeId, tierColor) {
    if (loopHaloEls.has(nodeId)) return loopHaloEls.get(nodeId);
    const el = document.createElement('div');
    el.className = 'loop-halo';
    // Single-color soft gradient — no multi-stop rainbow, no sharp boundary
    el.style.background = `radial-gradient(circle, ${hexToRgba(tierColor, 0.38)} 0%, ${hexToRgba(tierColor, 0.12)} 55%, ${hexToRgba(tierColor, 0)} 85%)`;
    cyContainer.appendChild(el);
    loopHaloEls.set(nodeId, el);
    return el;
  }

  function removeAllLoopHalos() {
    loopHaloEls.forEach(el => el.remove());
    loopHaloEls.clear();
  }

  function hexToRgba(hex, a) {
    const h = hex.replace('#', '');
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    return `rgba(${r}, ${g}, ${b}, ${a})`;
  }

  function updateGlow() {
    const n = cy.getElementById('assistant-wren');
    if (!n || !n.length || !glowEl) return;
    const pos = n.renderedPosition();
    const outer = n.renderedOuterWidth();
    const size = outer * 2.2;      // tight + heavy blur = clean soft glow
    const half = size / 2;
    glowEl.style.transform = `translate(${pos.x - half}px, ${pos.y - half}px)`;
    glowEl.style.width = `${size}px`;
    glowEl.style.height = `${size}px`;
    glowEl.style.opacity = n.data('glowValue') || 0.45;
  }

  function updateLoopHalos(tSec) {
    if (loopHaloEls.size === 0) return;
    const pulse = 0.60 + 0.40 * (0.5 + 0.5 * Math.sin(tSec * (2 * Math.PI / 3.2)));
    loopHaloEls.forEach((el, nodeId) => {
      const n = cy.getElementById(nodeId);
      if (!n || !n.length) return;
      const pos = n.renderedPosition();
      const outer = n.renderedOuterWidth();
      const size = outer * 1.9;  // tighter halo
      const half = size / 2;
      el.style.transform = `translate(${pos.x - half}px, ${pos.y - half}px)`;
      el.style.width = `${size}px`;
      el.style.height = `${size}px`;
      el.style.opacity = pulse;
    });
  }

  cy.on('render pan zoom', () => {
    updateGlow();
    updateLoopHalos(performance.now() / 1000);
    updateBoundary();
  });

  const SVG_NS = 'http://www.w3.org/2000/svg';


  // ---------- Flow particles ----------
  const flowSvg = document.getElementById('flow-layer');
  const flowParticles = [];

  // Build one particle per flow edge. Structural edges get none.
  cy.edges().forEach(edge => {
    if (!edge.data('flow')) return;
    if (edge.data('type') === 'structural') return;
    const type = edge.data('type');
    const color = EDGE_HEX[type] || '#9AA3A8';
    const isPrimary = EDGE_PRIMARY.has(type);

    const circle = document.createElementNS(SVG_NS, 'circle');
    // Smaller, calmer particles — less visual crowding
    circle.setAttribute('r', isPrimary ? 2.0 : 1.5);
    circle.setAttribute('fill', color);
    circle.style.opacity = isPrimary ? '0.75' : '0.40';
    flowSvg.appendChild(circle);

    flowParticles.push({
      edgeId: edge.id(),
      el: circle,
      t: Math.random(),
      speed: edge.data('flowSpeed') || 0.4,
      baseColor: color,
      isPrimary
    });
  });

  function updateFlowParticles(dt) {
    flowParticles.forEach(p => {
      const edge = cy.getElementById(p.edgeId);
      if (!edge || !edge.length) { p.el.style.display = 'none'; return; }

      const srcDim = edge.source().hasClass('dimmed');
      const tgtDim = edge.target().hasClass('dimmed');
      const edgeDim = edge.hasClass('dimmed');
      if (edgeDim || (srcDim && tgtDim)) {
        p.el.style.display = 'none';
        return;
      } else {
        p.el.style.display = '';
      }

      const loopActive = edge.hasClass('loop-active');
      const highlighted = edge.hasClass('highlighted');
      const speedMult = loopActive ? 2.4 : (highlighted ? 1.5 : 1.0);

      p.t = (p.t + p.speed * speedMult * dt * 0.00045) % 1;  // slower drift

      const srcPos = edge.source().renderedPosition();
      const tgtPos = edge.target().renderedPosition();
      const srcSize = edge.source().renderedOuterWidth() / 2;
      const tgtSize = edge.target().renderedOuterWidth() / 2;
      const dx = tgtPos.x - srcPos.x;
      const dy = tgtPos.y - srcPos.y;
      const d = Math.hypot(dx, dy) || 1;

      // Start at source node surface, end at target node surface
      const startT = srcSize / d;
      const endT = 1 - tgtSize / d;
      const tClamped = startT + (endT - startT) * p.t;

      // All edges render as straight lines now.
      const x = srcPos.x + dx * tClamped;
      const y = srcPos.y + dy * tClamped;
      p.el.setAttribute('cx', x.toFixed(1));
      p.el.setAttribute('cy', y.toFixed(1));

      if (loopActive) p.el.style.opacity = '1.0';
      else if (highlighted) p.el.style.opacity = '0.95';
      else p.el.style.opacity = p.isPrimary ? '0.85' : '0.45';
    });
  }

  // --------------------------------------------------------
  // 9. Edge-flow animation (with loop boost)
  // --------------------------------------------------------
  let animationRunning = true;
  let lastFrame = performance.now();

  function animate(now) {
    if (!animationRunning) return;
    const dt = Math.min(now - lastFrame, 50);
    lastFrame = now;
    const tSec = now / 1000;

    cy.batch(() => {
      const pulseOpacity = 0.22 + 0.48 * (0.5 + 0.5 * Math.sin(tSec * (2 * Math.PI / 3.8)));
      cy.nodes('[?pulse]').forEach(n => {
        n.data('pulseValue', pulseOpacity);
        n.style('underlay-opacity', pulseOpacity);
      });

      const rotOpacity = 0.16 + 0.34 * (0.5 + 0.5 * Math.sin(tSec * (2 * Math.PI / 5.0)));
      cy.nodes('[?rotate]').forEach(n => {
        n.data('pulseValue', rotOpacity);
        n.style('underlay-opacity', rotOpacity);
      });

      const glow = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(tSec * (2 * Math.PI / 3.2)));
      cy.nodes('[?glow]').forEach(n => n.data('glowValue', glow));

      // the hero node position is ALWAYS set by us, never by cola. Target:
      //   dragging: cellCenter + bbOffset (offset driven by pointer)
      //   settling: interpolate toward cellCenter at HERO_SPRING
      //   stable:   cellCenter exactly
      //
      // the hero node is locked; unlock-set-lock is atomic in cy.batch so
      // cola can't sneak in between the unlock and re-lock.
      const bb = cy.getElementById('assistant-wren');

      if (bbWasDragging && !bbUserDragging) {
        bbSettling = true;
      }
      bbWasDragging = bbUserDragging;

      let bbTarget;
      if (bbUserDragging) {
        bbSettling = false;
        bbTarget = { x: cellCenter.x + bbOffset.x, y: cellCenter.y + bbOffset.y };
      } else if (bbSettling) {
        const curPos = bb.position();
        const dx = cellCenter.x - curPos.x;
        const dy = cellCenter.y - curPos.y;
        const dist = Math.hypot(dx, dy);
        if (dist < 1) {
          bbSettling = false;
          bbTarget = { x: cellCenter.x, y: cellCenter.y };
        } else {
          bbTarget = {
            x: curPos.x + dx * HERO_SPRING,
            y: curPos.y + dy * HERO_SPRING
          };
        }
      } else {
        bbTarget = { x: cellCenter.x, y: cellCenter.y };
      }

      // Apply target via unlock-set-lock (atomic inside cy.batch)
      const curPos = bb.position();
      if (curPos.x !== bbTarget.x || curPos.y !== bbTarget.y) {
        bb.unlock();
        bb.position(bbTarget);
        bb.lock();
      }

      // Membrane: unlock → set position from cellCenter → re-lock (atomic
      // within cy.batch so cola never sees them in a mid-state).
      MEMBRANE_IDS.forEach((id, i) => {
        const m = cy.getElementById(id);
        if (!m.length) return;
        const target = membraneTarget(i);
        const cur = m.position();
        if (cur.x !== target.x || cur.y !== target.y) {
          m.unlock();
          m.position(target);
          m.lock();
        }
      });

      // Inner clamp uses the current cell center (which may be moving).
      const clampCenter = { x: cellCenter.x, y: cellCenter.y };

      // Inner nodes → soft radius clamp against current cell center.
      const MAX_INNER_R = 300;
      cy.nodes().forEach(n => {
        const id = n.id();
        if (id === 'assistant-wren') return;
        if (MEMBRANE_SET.has(id)) return;
        if (n.grabbed()) return;
        const pos = n.position();
        const dx = pos.x - clampCenter.x;
        const dy = pos.y - clampCenter.y;
        const d = Math.hypot(dx, dy);
        if (d > MAX_INNER_R) {
          const excess = d - MAX_INNER_R;
          const newD = MAX_INNER_R + excess * 0.15;
          const k = newD / d;
          n.position({ x: clampCenter.x + dx * k, y: clampCenter.y + dy * k });
        }
      });

      // Pairwise overlap resolution — cola's avoidOverlap isn't
      // reliable with our strong attraction forces. O(n²) pass is
      // trivial for 18 inner nodes (~153 pairs per frame).
      const innerIds = [];
      cy.nodes().forEach(n => {
        const id = n.id();
        if (id === 'assistant-wren') return;
        if (MEMBRANE_SET.has(id)) return;
        innerIds.push(id);
      });
      // Six iterations of overlap resolution to thoroughly resolve
      // chains. Cola's attractive forces fight us, so we need to win
      // decisively each frame or overlaps persist visually.
      for (let iter = 0; iter < 6; iter++) {
        let anyOverlap = false;
        for (let i = 0; i < innerIds.length; i++) {
          const a = cy.getElementById(innerIds[i]);
          if (a.grabbed()) continue;
          const ap = a.position();
          const ar = (a.data('size') || 36) / 2;
          for (let j = i + 1; j < innerIds.length; j++) {
            const b = cy.getElementById(innerIds[j]);
            if (b.grabbed()) continue;
            const bp = b.position();
            const br = (b.data('size') || 36) / 2;
            const dx = bp.x - ap.x;
            const dy = bp.y - ap.y;
            const d = Math.hypot(dx, dy);
            const minDist = ar + br + 16;  // slightly more breathing room
            if (d > 0.01 && d < minDist) {
              anyOverlap = true;
              // Push each node 0.6 × overlap = 1.2× total. Overshoots
              // so cola gets less room to pull them back together.
              const push = (minDist - d) * 0.6;
              const ux = dx / d;
              const uy = dy / d;
              a.position({ x: ap.x - ux * push, y: ap.y - uy * push });
              b.position({ x: bp.x + ux * push, y: bp.y + uy * push });
            }
          }
        }
        if (!anyOverlap) break;
      }
    });

    updateGlow();
    updateLoopHalos(tSec);
    updateFlowParticles(dt);

    requestAnimationFrame(animate);
  }
  requestAnimationFrame(animate);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      animationRunning = false;
    } else if (!animationRunning) {
      animationRunning = true;
      lastFrame = performance.now();
      requestAnimationFrame(animate);
    }
  });

  // --------------------------------------------------------
  // 10. Interactions
  // --------------------------------------------------------
  const tooltip = document.getElementById('node-tooltip');
  const detailPanel = document.getElementById('detail-panel');
  const panelLabel = document.getElementById('panel-label');
  const panelDescription = document.getElementById('panel-description');
  const panelTier = document.getElementById('panel-tier');
  const panelEdges = document.getElementById('panel-edges');
  const panelExpand = document.getElementById('panel-expand');

  cy.on('mouseover', 'node', evt => {
    evt.target.addClass('hovered');
    showTooltip(evt.target);
  });
  cy.on('mousemove', 'node', evt => {
    positionTooltip(evt.renderedPosition || evt.position);
  });
  cy.on('mouseout', 'node', evt => {
    evt.target.removeClass('hovered');
    hideTooltip();
  });

  cy.on('tap', 'node', evt => {
    hideTooltip();
    selectNode(evt.target);
  });

  cy.on('tap', evt => {
    if (evt.target === cy) {
      deselectAll();
      closeDetailPanel();
    }
  });

  document.querySelectorAll('#loop-list li').forEach(li => {
    li.addEventListener('click', () => {
      const loop = atlas.loops.find(l => l.id === li.dataset.loopId);
      if (loop) {
        closeDetailPanel();
        highlightLoop(loop);
      }
    });
  });

  document.getElementById('btn-close-panel').addEventListener('click', () => {
    deselectAll();
    closeDetailPanel();
  });

  document.getElementById('btn-reset').addEventListener('click', () => {
    deselectAll();
    closeDetailPanel();
    startLayout();
    setTimeout(() => {
      const container = document.getElementById('cy');
      const rect = container.getBoundingClientRect();
      const frameRadius = MEMBRANE_RADIUS + 100;
      const targetZoom = Math.min(rect.width, rect.height) / (frameRadius * 2.2);
      cy.zoom(targetZoom);
      cy.center(cy.getElementById('assistant-wren'));
    }, 1400);
  });

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') {
      deselectAll();
      closeDetailPanel();
    }
  });

  function showTooltip(n) {
    tooltip.innerHTML = `
      <span class="tooltip-label">${esc(n.data('label'))}</span>
      <span class="tooltip-tier">${esc(n.data('tierName'))}</span>
    `;
    tooltip.classList.remove('hidden');
  }
  function positionTooltip(pos) {
    const offset = 14;
    const container = document.getElementById('cy').getBoundingClientRect();
    tooltip.style.left = (container.left + pos.x + offset) + 'px';
    tooltip.style.top = (container.top + pos.y + offset) + 'px';
  }
  function hideTooltip() {
    tooltip.classList.add('hidden');
  }

  function selectNode(n) {
    deselectAll();
    n.addClass('selected-node');
    const neighborhood = n.closedNeighborhood();
    cy.elements().difference(neighborhood).addClass('dimmed');
    n.connectedEdges().addClass('highlighted');
    openDetailPanel(n);
  }

  function deselectAll() {
    cy.elements().removeClass('dimmed selected-node highlighted loop-active hovered');
  }

  function openDetailPanel(n) {
    const tier = tierById.get(n.data('tier'));
    panelTier.textContent = `${tier.name} · Tier ${tier.id}`;
    panelTier.style.color = tier.color;
    panelLabel.textContent = n.data('label');
    panelDescription.textContent = n.data('description');

    const edgesHtml = [];
    const outgoing = n.outgoers('edge');
    const incoming = n.incomers('edge');

    if (outgoing.length) {
      edgesHtml.push('<h3>This node</h3>');
      outgoing.forEach(e => {
        edgesHtml.push(`
          <div class="edge-item">
            <span class="edge-verb">${esc(e.data('type'))}</span>
            →
            <span class="edge-target">${esc(e.target().data('label'))}</span>
          </div>
        `);
      });
    }
    if (incoming.length) {
      edgesHtml.push('<h3 style="margin-top:14px">Connected from</h3>');
      incoming.forEach(e => {
        edgesHtml.push(`
          <div class="edge-item">
            <span class="edge-target">${esc(e.source().data('label'))}</span>
            <span class="edge-verb">${esc(e.data('type'))}</span>
            → this
          </div>
        `);
      });
    }
    panelEdges.innerHTML = edgesHtml.join('');

    const raw = atlas.nodes.find(x => x.id === n.data('id'));
    if (raw && raw.expand && raw.expand.source) {
      const sources = Array.isArray(raw.expand.source) ? raw.expand.source : [raw.expand.source];
      panelExpand.innerHTML = `<strong>Live source:</strong><br>${sources.map(s => `<code>${esc(s)}</code>`).join('<br>')}`;
    } else {
      panelExpand.innerHTML = '';
    }

    detailPanel.classList.remove('closed');
  }

  function closeDetailPanel() {
    detailPanel.classList.add('closed');
  }

  function highlightLoop(loop) {
    deselectAll();
    removeAllLoopHalos();
    for (let i = 0; i < loop.path.length - 1; i++) {
      const a = loop.path[i];
      const b = loop.path[i + 1];
      // Filter by id instead of a selector string: an id with a quote
      // would otherwise break (or rewrite) the selector.
      cy.edges().filter(e => e.source().id() === a && e.target().id() === b).addClass('loop-active');
    }
    loop.path.forEach(id => {
      const n = cy.getElementById(id);
      if (!n.length) return;
      n.addClass('selected-node');
      ensureLoopHalo(id, n.data('tierColor'));
    });
    const loopNodes = cy.collection(loop.path.map(id => cy.getElementById(id)));
    const loopEdges = cy.edges('.loop-active');
    const loopElements = loopNodes.union(loopEdges);
    cy.elements().difference(loopElements).addClass('dimmed');
  }

  // Clear loop halos on any non-node-tap or panel-close/reset/escape.
  // (deselectAll already clears the class state; these clear the DOM halos.)
  cy.on('tap', e => { if (e.target === cy) removeAllLoopHalos(); });
  document.getElementById('btn-close-panel').addEventListener('click', removeAllLoopHalos);
  document.getElementById('btn-reset').addEventListener('click', removeAllLoopHalos);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') removeAllLoopHalos(); });
})();
