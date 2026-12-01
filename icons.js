/* ============================================================
   System Atlas — icon glyph set
   Minimalist line-art, Lucide-style, 24x24 viewBox.
   Each icon returns an SVG string with {{color}} placeholder
   that the renderer replaces with the node's tier color.
   ============================================================ */

const ICON_PATHS = {
  // Kernel
  'settings':
    '<circle cx="12" cy="12" r="3"/>' +
    '<path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',

  'user':
    '<circle cx="12" cy="8" r="4"/>' +
    '<path d="M20 21a8 8 0 1 0-16 0"/>',

  'book-open':
    '<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/>' +
    '<path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>',

  'cpu':
    '<rect x="4" y="4" width="16" height="16" rx="2" ry="2"/>' +
    '<rect x="9" y="9" width="6" height="6"/>' +
    '<line x1="9" y1="1" x2="9" y2="4"/>' +
    '<line x1="15" y1="1" x2="15" y2="4"/>' +
    '<line x1="9" y1="20" x2="9" y2="23"/>' +
    '<line x1="15" y1="20" x2="15" y2="23"/>' +
    '<line x1="20" y1="9" x2="23" y2="9"/>' +
    '<line x1="20" y1="14" x2="23" y2="14"/>' +
    '<line x1="1" y1="9" x2="4" y2="9"/>' +
    '<line x1="1" y1="14" x2="4" y2="14"/>',

  'target':
    '<circle cx="12" cy="12" r="10"/>' +
    '<circle cx="12" cy="12" r="6"/>' +
    '<circle cx="12" cy="12" r="2"/>',

  // Memory
  'share':
    '<circle cx="18" cy="5" r="3"/>' +
    '<circle cx="6" cy="12" r="3"/>' +
    '<circle cx="18" cy="19" r="3"/>' +
    '<line x1="8.59" y1="13.51" x2="15.42" y2="17.49"/>' +
    '<line x1="15.41" y1="6.51" x2="8.59" y2="10.49"/>',

  'clock':
    '<circle cx="12" cy="12" r="10"/>' +
    '<polyline points="12 6 12 12 16 14"/>',

  'sparkles':
    '<path d="M12 3l1.5 4.5L18 9l-4.5 1.5L12 15l-1.5-4.5L6 9l4.5-1.5L12 3z"/>' +
    '<path d="M19 14l.6 1.8L21 16.4l-1.4.6L19 19l-.6-1.8L17 16.4l1.4-.6L19 14z"/>' +
    '<path d="M5 14l.5 1.5L7 16l-1.5.5L5 18l-.5-1.5L3 16l1.5-.5L5 14z"/>',

  'activity':
    '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>',

  // Operational state
  'check-square':
    '<polyline points="9 11 12 14 22 4"/>' +
    '<path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',

  'calendar':
    '<rect x="3" y="4" width="18" height="18" rx="2" ry="2"/>' +
    '<line x1="16" y1="2" x2="16" y2="6"/>' +
    '<line x1="8" y1="2" x2="8" y2="6"/>' +
    '<line x1="3" y1="10" x2="21" y2="10"/>',

  'dollar-sign':
    '<line x1="12" y1="1" x2="12" y2="23"/>' +
    '<path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>',

  // Ground truth
  'scroll':
    '<path d="M8 21h12a2 2 0 0 0 2-2v-2h-8v2a2 2 0 1 1-4 0V5a2 2 0 1 0-4 0v3h4"/>' +
    '<path d="M19 17V5a2 2 0 0 0-2-2H4"/>',

  // Domain work
  'briefcase':
    '<rect x="2" y="7" width="20" height="14" rx="2" ry="2"/>' +
    '<path d="M16 21V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v16"/>',

  'users':
    '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/>' +
    '<circle cx="9" cy="7" r="4"/>' +
    '<path d="M23 21v-2a4 4 0 0 0-3-3.87"/>' +
    '<path d="M16 3.13a4 4 0 0 1 0 7.75"/>',

  'heart':
    '<path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/>',

  // Agent
  'bot':
    '<rect x="3" y="11" width="18" height="10" rx="2"/>' +
    '<circle cx="12" cy="5" r="2"/>' +
    '<line x1="12" y1="7" x2="12" y2="11"/>' +
    '<line x1="8" y1="16" x2="8" y2="16"/>' +
    '<line x1="16" y1="16" x2="16" y2="16"/>',

  'code':
    '<polyline points="16 18 22 12 16 6"/>' +
    '<polyline points="8 6 2 12 8 18"/>',

  // Surfaces
  'layout-grid':
    '<rect x="3" y="3" width="7" height="7" rx="1"/>' +
    '<rect x="14" y="3" width="7" height="7" rx="1"/>' +
    '<rect x="14" y="14" width="7" height="7" rx="1"/>' +
    '<rect x="3" y="14" width="7" height="7" rx="1"/>',

  'git-fork':
    '<circle cx="12" cy="18" r="3"/>' +
    '<circle cx="6" cy="6" r="3"/>' +
    '<circle cx="18" cy="6" r="3"/>' +
    '<path d="M18 9v2c0 .6-.4 1-1 1H7c-.6 0-1-.4-1-1V9"/>' +
    '<path d="M12 12v3"/>',

  'message-circle':
    '<path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>',

  'terminal':
    '<polyline points="4 17 10 11 4 5"/>' +
    '<line x1="12" y1="19" x2="20" y2="19"/>',

  // Maintenance
  'refresh-cw':
    '<polyline points="23 4 23 10 17 10"/>' +
    '<polyline points="1 20 1 14 7 14"/>' +
    '<path d="M3.51 9a9 9 0 0 1 14.85-3.36L23 10M1 14l4.64 4.36A9 9 0 0 0 20.49 15"/>',

  // External
  'plug':
    '<path d="M12 22v-5"/>' +
    '<path d="M9 7V2"/>' +
    '<path d="M15 7V2"/>' +
    '<path d="M6 13V8h12v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4Z"/>'
};

// Wrap raw paths in full SVG shell with {{color}} as stroke.
// The viewBox is padded outward (-5 to 29 instead of 0 to 24) so every
// icon has built-in breathing room. Cytoscape's background-fit: contain
// then fits the *padded* box into the icon display area, leaving the
// actual icon content naturally inset from the circle edge.
function buildIconSvg(name, color) {
  const raw = ICON_PATHS[name];
  if (!raw) return null;
  const svg =
    '<svg xmlns="http://www.w3.org/2000/svg" width="34" height="34" viewBox="-5 -5 34 34" ' +
    'fill="none" stroke="' + color + '" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">' +
    raw +
    '</svg>';
  return svg;
}

function iconDataUri(name, color) {
  const svg = buildIconSvg(name, color);
  if (!svg) return null;
  return 'data:image/svg+xml;utf8,' + encodeURIComponent(svg);
}

// Expose globally for atlas.js
window.AtlasIcons = { ICON_PATHS, buildIconSvg, iconDataUri };
