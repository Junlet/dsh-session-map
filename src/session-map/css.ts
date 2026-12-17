/**
 * The plugin's whole stylesheet, injected once per apply.
 *
 * The product has no `styles` service outside the dynamic runtime, so the
 * sheet travels as this string and `apply` owns the `<style>` element that
 * carries it.
 *
 * NOTE: this stylesheet is a template literal. Never write a backtick or a
 * dollar-brace sequence inside it, not even in a CSS comment: the first
 * backtick ends the string and the rest is parsed as JavaScript.
 *
 * @module dsh-session-map/session-map/css
 */

/** Every rule the overview and the canvas use, in one sheet. */
export const CSS = `
.dsv-ov {
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding: 24px 28px;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  line-height: 1.6;
}
.dsv-ov--panel { padding: 14px 16px; gap: 12px; }
.dsv-ov__head { font-size: 15px; font-weight: 600; }
.dsv-ov--panel .dsv-ov__head { font-size: 14px; }
.dsv-ov__sub { color: var(--dsw-alias-label-secondary); font-size: 12px; margin-top: 2px; }
.dsv-ov__grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 12px; }
.dsv-ov--panel .dsv-ov__grid { grid-template-columns: repeat(auto-fill, minmax(118px, 1fr)); gap: 8px; }
.dsv-ov__card {
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  padding: 12px 14px;
  background: var(--dsw-alias-bg-layer-1);
}
.dsv-ov--panel .dsv-ov__card { padding: 8px 10px; border-radius: 8px; }
.dsv-ov__cardLabel { color: var(--dsw-alias-label-secondary); font-size: 12px; margin-bottom: 6px; }
.dsv-ov--panel .dsv-ov__cardLabel { margin-bottom: 2px; }
.dsv-ov__cardValue { font-size: 20px; font-weight: 600; }
.dsv-ov--panel .dsv-ov__cardValue { font-size: 16px; }
.dsv-ov__actions { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dsv-ov__button {
  appearance: none;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  border-radius: 8px;
  padding: 7px 14px;
  font-size: 13px;
  font-family: inherit;
  cursor: pointer;
}
.dsv-ov__button:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dsv-ov__error { color: var(--dsw-alias-state-error-primary); font-size: 12px; }
.dsv-ov__foot { color: var(--dsw-alias-label-secondary); font-size: 12px; word-break: break-all; }

.dsm-launch {
  appearance: none;
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  border-radius: 8px;
  padding: 5px 10px;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
}
.dsm-launch:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
/* The launcher and the reason its last click failed, kept on one line. */
.dsm-launchWrap { display: inline-flex; align-items: center; gap: 6px; }

/* The composer's Git branch badge. It is a reading, not a control, so it has
   no border or hover fill; it sits in the tool row at the host's text scale. */
.dsm-git {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  max-width: 220px;
  height: 24px;
  padding: 0 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 1;
  white-space: nowrap;
  user-select: none;
}
.dsm-git--muted { opacity: 0.72; }
.dsm-git--error .dsm-git__name { color: var(--dsw-alias-state-error-primary); }
.dsm-git__glyph { flex: 0 0 auto; display: block; opacity: 0.8; }
.dsm-git__name {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  color: var(--dsw-alias-label-primary);
  font-weight: 500;
}
.dsm-git--muted .dsm-git__name {
  color: var(--dsw-alias-label-secondary);
  font-weight: 400;
}

/* height:100% resolves only where the seat has a definite height (the right
   column's pane); in the conversation the parent is auto-height, so this
   collapses to auto and the panel keeps its viewport-derived basis. */
.dsm {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px 20px 24px;
  box-sizing: border-box;
  height: 100%;
  min-height: 0;
  color: var(--dsw-alias-label-primary);
  font-size: 13px;
  container-type: inline-size;
}
.dsm__bar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.dsm__title { font-size: 15px; font-weight: 600; }
.dsm__meta { color: var(--dsw-alias-label-secondary); font-size: 12px; }
.dsm__error { color: var(--dsw-alias-state-error-primary); font-size: 11px; }
.dsm__spacer { flex: 1 1 auto; }
.dsm__btn {
  appearance: none;
  border: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  border-radius: 8px;
  padding: 5px 11px;
  font-size: 12px;
  font-family: inherit;
  cursor: pointer;
  min-width: 32px;
}
.dsm__btn:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dsm__iconBtn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 5px 7px;
  min-width: 30px;
}
.dsm__zoomReset { min-width: 54px; }
/* The view switches fold into one popover so a narrow right column keeps its
   canvas area instead of stacking checkbox rows. */
.dsm__views { position: relative; display: inline-flex; }
.dsm__views > summary { list-style: none; cursor: pointer; }
.dsm__views > summary::-webkit-details-marker { display: none; }
.dsm__views[open] > summary { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dsm__viewsPanel {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 10px 12px;
  min-width: 176px;
  background: var(--dsw-alias-bg-layer-1);
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  box-shadow: 0 8px 24px rgba(0, 0, 0, .18);
  white-space: nowrap;
}
/* A narrow column: drop the title and stats, and tighten the remaining
   controls so one or two rows of buttons never eat the canvas. */
@container (max-width: 430px) {
  .dsm__title, .dsm__meta { display: none; }
  .dsm__bar { gap: 6px; }
  .dsm__btn { padding: 4px 8px; }
}
.dsm__toggle {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  color: var(--dsw-alias-label-secondary);
  cursor: pointer;
  user-select: none;
}
.dsm__toggle input {
  margin: 0;
  accent-color: var(--dsw-alias-brand-primary);
}
/* The canvas-scope switch: one segmented control whose active option is filled,
   because "which Sessions am I looking at" is a state the bar has to state. */
.dsm__seg {
  display: inline-flex;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  overflow: hidden;
}
.dsm__segBtn {
  appearance: none;
  border: 0;
  border-radius: 0;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-secondary);
  padding: 5px 10px;
  font-family: inherit;
  font-size: 12px;
  line-height: 1.2;
  white-space: nowrap;
  cursor: pointer;
}
.dsm__segBtn + .dsm__segBtn { border-left: 1px solid var(--dsw-alias-border-l2); }
.dsm__segBtn:hover { color: var(--dsw-alias-brand-primary); }
.dsm__segBtn[data-active='true'] {
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-brand-primary);
  font-weight: 600;
}
/* A neutral explanation in the toolbar, next to the error text it is not. */
.dsm__note { color: var(--dsw-alias-label-secondary); font-size: 11px; }
/* The retry control sits inside the failure note, so it stays inline and keeps
   the note's height instead of adding another toolbar button. */
.dsm__retry {
  appearance: none;
  margin-left: 6px;
  padding: 1px 7px;
  border: 1px solid currentColor;
  border-radius: 6px;
  background: transparent;
  color: inherit;
  font-family: inherit;
  font-size: 11px;
  line-height: 1.5;
  cursor: pointer;
}
.dsm__retry:hover { color: var(--dsw-alias-brand-primary); }
/* The keyboard affordance keeps the shortcut list out of the toolbar until it
   is asked for: one glyph, and a panel anchored under it. */
.dsm__help { position: relative; display: inline-flex; }
.dsm__helpBtn { display: inline-flex; align-items: center; justify-content: center; padding: 5px 8px; }
.dsm__helpBtn[data-open='true'] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
.dsm__helpPanel {
  position: absolute;
  right: 0;
  top: calc(100% + 6px);
  z-index: 5;
  display: flex;
  flex-direction: column;
  gap: 3px;
  box-sizing: border-box;
  min-width: 208px;
  padding: 9px 11px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: 0 6px 20px rgb(0 0 0 / 22%);
}
.dsm__helpRow { display: flex; align-items: baseline; gap: 10px; font-size: 11px; line-height: 1.6; }
.dsm__helpKey { flex: 0 0 auto; min-width: 92px; color: var(--dsw-alias-label-primary); font-weight: 600; }
.dsm__helpText { color: var(--dsw-alias-label-secondary); }
/* flex-basis stays the viewport clamp; flex-grow claims whatever the seat has
   left over, so a tall right column gets a tall canvas. */
.dsm__panel {
  position: relative;
  flex: 1 1 auto;
  height: clamp(380px, 60vh, 760px);
  min-height: 380px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 12px;
  background: var(--dsw-alias-bg-base);
  overflow: hidden;
  cursor: grab;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.dsm__panel[data-dragging='true'] { cursor: grabbing; }
/* Zoom controls float over the canvas' top-right corner instead of taking a
   toolbar row; they stay clickable above the transformed stage. */
.dsm__zoom {
  position: absolute;
  top: 10px;
  right: 10px;
  z-index: 6;
  display: flex;
  gap: 6px;
  padding: 4px;
  border-radius: 10px;
  background: color-mix(in srgb, var(--dsw-alias-bg-layer-1) 88%, transparent);
  border: 1px solid var(--dsw-alias-border-l2);
  backdrop-filter: blur(6px);
}
.dsm__stage { position: absolute; left: 0; top: 0; transform-origin: 0 0; }
.dsm__svg { position: absolute; left: 0; top: 0; overflow: visible; pointer-events: none; }
.dsm__edge { fill: none; stroke: var(--dsw-alias-border-l2); stroke-width: 1.5; }
.dsm__edge--chain { stroke: var(--dsw-alias-border-l2); }
.dsm__edge--fork { stroke: var(--dsw-alias-border-l2); }
.dsm__edge--sub { stroke-dasharray: 4 4; }
/* An archived branch keeps its place in the tree but reads as history. */
.dsm__edge[data-archived='true'] { stroke: var(--dsw-alias-border-l1); opacity: 0.55; }
/* The open branch is the reader's place in the tree: brand-coloured, thicker
   and softly lit, overriding the archive grey when the open Session is hidden
   from the directory. */
.dsm__edge[data-current='true'] {
  stroke: var(--dsw-alias-brand-primary);
  stroke-width: 2.2;
  opacity: 0.95;
  filter: drop-shadow(0 0 3px color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, transparent));
}
.dsm__caption {
  position: absolute;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--dsw-alias-label-secondary);
  white-space: nowrap;
}
/* border-l2 is the theme's stronger neutral line; unselected cards need it to
   read as cards at all against the canvas. The left stripe is the Session's own
   colour, so a chain of own turns reads as one line. */
.dsm__node {
  position: absolute;
  display: flex;
  flex-direction: column;
  justify-content: center;
  gap: 1px;
  box-sizing: border-box;
  padding: 5px 9px 5px 11px;
  border: 1.5px solid var(--dsw-alias-border-l2);
  border-left: 3px solid var(--dsm-tone, var(--dsw-alias-border-l2));
  border-radius: 9px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
  overflow: hidden;
}
.dsm__node:hover {
  border-color: var(--dsw-alias-brand-primary);
  border-left-color: var(--dsm-tone, var(--dsw-alias-brand-primary));
}
.dsm__node[data-current='true'] {
  border-color: var(--dsw-alias-brand-primary);
  border-left-color: var(--dsm-tone, var(--dsw-alias-brand-primary));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 7%, var(--dsw-alias-bg-layer-1));
  box-shadow:
    0 0 0 2px var(--dsw-alias-brand-primary),
    0 0 14px color-mix(in srgb, var(--dsw-alias-brand-primary) 38%, transparent);
}
/* The open Session stays accent-coloured even when the directory hides it as
   a branch; otherwise the archive grey would erase the selection cue. */
.dsm__node[data-current='true'][data-archived='true'] {
  filter: none;
  opacity: 1;
}
/* The single-click target for the composer: a lighter ring than the open
   Session, and a dashed hint that this is where typing will go. */
.dsm__node[data-selected='true']:not([data-current='true']) {
  border-color: var(--dsw-alias-brand-primary);
  box-shadow:
    0 0 0 1.5px color-mix(in srgb, var(--dsw-alias-brand-primary) 55%, transparent),
    0 0 10px color-mix(in srgb, var(--dsw-alias-brand-primary) 18%, transparent);
}
@keyframes dsm-current-pulse {
  0%, 100% {
    box-shadow:
      0 0 0 2px var(--dsw-alias-brand-primary),
      0 0 10px color-mix(in srgb, var(--dsw-alias-brand-primary) 28%, transparent);
  }
  50% {
    box-shadow:
      0 0 0 2px var(--dsw-alias-brand-primary),
      0 0 18px color-mix(in srgb, var(--dsw-alias-brand-primary) 52%, transparent);
  }
}
.dsm__node[data-current='true'][data-head='true'] {
  animation: dsm-current-pulse 2.6s ease-in-out infinite;
}
@media (prefers-reduced-motion: reduce) {
  .dsm__node[data-current='true'][data-head='true'] { animation: none; }
}
/* The inherited prefix of the current Session stays visible as context without
   competing with the Session's own strong ring. */
.dsm__node[data-on-current-path='true'] {
  border-color: color-mix(in srgb, var(--dsw-alias-brand-primary) 45%, var(--dsw-alias-border-l2));
  border-left-color: var(--dsm-tone, var(--dsw-alias-border-l2));
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 5%, var(--dsw-alias-bg-layer-1));
}
.dsm__node[data-subagent='true'] { border-style: dashed; }
.dsm__node[data-menu='true'] {
  border-color: var(--dsw-alias-brand-primary);
  border-left-color: var(--dsm-tone, var(--dsw-alias-brand-primary));
}
/* A Session with no own turn still gets a place in the tree: its label is the
   whole card, and the dashed edge says this is an anchor rather than a turn. */
.dsm__node[data-kind='head'] {
  border-style: dashed;
  background: var(--dsw-alias-bg-layer-2);
}
.dsm__tagRow {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  padding-right: 34px;
}
.dsm__tag {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  max-width: 100%;
  padding: 0 6px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsm-tone, var(--dsw-alias-border-l2)) 16%, transparent);
  color: var(--dsm-tone, var(--dsw-alias-label-secondary));
  font-size: 10px;
  font-weight: 600;
  line-height: 16px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsm__tagText {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.dsm__tagNote {
  color: var(--dsw-alias-label-secondary);
  font-size: 9px;
  white-space: nowrap;
}
.dsm__mainBadge {
  flex: 0 0 auto;
  padding: 0 4px;
  border-radius: 999px;
  background: color-mix(in srgb, var(--dsw-alias-brand-primary) 20%, transparent);
  color: var(--dsw-alias-brand-primary);
  font-size: 9px;
  font-weight: 700;
  line-height: 14px;
  white-space: nowrap;
}
.dsm__currentBadge {
  flex: 0 0 auto;
  padding: 0 5px;
  border-radius: 999px;
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-bg-layer-1);
  font-size: 9px;
  font-weight: 700;
  line-height: 15px;
  white-space: nowrap;
}
.dsm__selectedBadge {
  flex: 0 0 auto;
  padding: 0 5px;
  border: 1px solid var(--dsw-alias-brand-primary);
  border-radius: 999px;
  color: var(--dsw-alias-brand-primary);
  font-size: 9px;
  font-weight: 700;
  line-height: 13px;
  white-space: nowrap;
}
.dsm__prompt {
  display: block;
  padding-right: 34px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  line-height: 15px;
}
.dsm__node[data-kind='head'] .dsm__prompt { color: var(--dsw-alias-label-secondary); }
.dsm__node[data-placeholder='true'] .dsm__prompt {
  color: var(--dsw-alias-label-tertiary, var(--dsw-alias-label-secondary));
  font-style: italic;
}
.dsm__branch {
  position: absolute;
  top: 4px;
  right: 6px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 9px;
  line-height: 13px;
  white-space: nowrap;
}
/* Eight stable session tones. The tag tints itself with the tone and the card's
   left stripe carries it down the Session's own chain. */
.dsm__node[data-tone='0'] { --dsm-tone: #4f7cff; }
.dsm__node[data-tone='1'] { --dsm-tone: #2aa889; }
.dsm__node[data-tone='2'] { --dsm-tone: #c26a2e; }
.dsm__node[data-tone='3'] { --dsm-tone: #9a5cd0; }
.dsm__node[data-tone='4'] { --dsm-tone: #c94f75; }
.dsm__node[data-tone='5'] { --dsm-tone: #6b8e23; }
.dsm__node[data-tone='6'] { --dsm-tone: #3f8fa8; }
.dsm__node[data-tone='7'] { --dsm-tone: #8a6d3b; }
/* Archived Sessions are history: their whole branch turns light grey while the
   layout still places them beside the live branches. */
.dsm__node[data-archived='true'] { filter: grayscale(1); opacity: 0.55; }
/* An important node keeps its strong ring and earns an amber accent plus a
   star, so it stays findable while panning. */
.dsm__node[data-important='true'] {
  border-color: var(--dsw-alias-state-warn-primary);
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--dsw-alias-state-warn-primary) 55%, transparent);
}
.dsm__node[data-important='true'][data-current='true'] {
  border-color: var(--dsw-alias-state-warn-primary);
  box-shadow: 0 0 0 1.5px var(--dsw-alias-state-warn-primary);
}
.dsm__starInline {
  color: var(--dsw-alias-state-warn-primary);
  margin-right: 3px;
  font-size: 11px;
}
/* One folded straight run: the plus count that opens the middle again. It sits
   on the straight chain edge between the run's kept head and tail. */
.dsm__marker {
  position: absolute;
  display: block;
  box-sizing: border-box;
  padding: 0 10px;
  line-height: 20px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 999px;
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 10px;
  font-weight: 600;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  cursor: pointer;
}
.dsm__marker:hover { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-brand-primary); }
/* The node's action popover. It lives outside the zoom transform, so its text
   stays legible at any canvas scale; its coordinates are derived from the
   target's screen position on every render, which keeps it pinned while
   panning. */
.dsm__menu {
  position: absolute;
  z-index: 3;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  padding: 6px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: 0 6px 20px rgb(0 0 0 / 22%);
}
.dsm__menuTitle {
  padding: 2px 6px 6px;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.dsm__menuItem {
  appearance: none;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-primary);
  padding: 6px 8px;
  font-family: inherit;
  font-size: 12px;
  text-align: left;
  cursor: pointer;
}
.dsm__menuItem:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-brand-primary); }
.dsm__menuItem--danger { color: var(--dsw-alias-state-error-primary); }
.dsm__menuItem--danger:hover {
  background: color-mix(in srgb, var(--dsw-alias-state-error-primary) 10%, transparent);
  color: var(--dsw-alias-state-error-primary);
}
.dsm__menuItem:disabled { opacity: 0.55; cursor: default; color: var(--dsw-alias-label-secondary); }
.dsm__menuItem:disabled:hover { background: transparent; color: var(--dsw-alias-label-secondary); }
.dsm__menuNote {
  padding: 2px 8px 4px;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  line-height: 1.5;
}
/* Inline rename form — a native prompt is unreliable inside the detached window. */
.dsm__rename {
  position: absolute;
  z-index: 4;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  display: flex;
  flex-direction: column;
  gap: 8px;
  box-sizing: border-box;
  width: 260px;
  padding: 12px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 10px;
  background: var(--dsw-alias-bg-overlay);
  box-shadow: 0 8px 28px rgb(0 0 0 / 30%);
}
.dsm__renameTitle {
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
}
.dsm__renameInput {
  box-sizing: border-box;
  width: 100%;
  padding: 6px 8px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 6px;
  background: var(--dsw-alias-bg-layer-1);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
}
.dsm__renameInput:focus { outline: 1px solid var(--dsw-alias-brand-primary); border-color: var(--dsw-alias-brand-primary); }
.dsm__renameActions { display: flex; justify-content: flex-end; gap: 8px; }
.dsm__btnPrimary {
  background: var(--dsw-alias-brand-primary);
  color: var(--dsw-alias-bg-layer-1);
}
.dsm__btnPrimary:hover { filter: brightness(1.08); }
.dsm__btnPrimary:disabled { opacity: 0.55; cursor: default; }
.dsm__dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-label-secondary); flex: 0 0 auto; }
.dsm__dot[data-state='running'] { background: var(--dsw-alias-state-success-primary); }
.dsm__dot[data-state='completed'] { background: var(--dsw-alias-state-warn-primary); }
.dsm__empty {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: var(--dsw-alias-label-secondary);
  font-size: 13px;
}
/* The map's own composer: it sends into the current Session without leaving the
   canvas, and says which Session it is talking to. */
.dsm__composer {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  border: 1px solid var(--dsw-alias-border-l1);
  border-radius: 10px;
  background: var(--dsw-alias-bg-layer-1);
}
.dsm__composerHead {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  min-width: 0;
}
.dsm__composerLabel {
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-secondary);
  font-size: 11px;
}
.dsm__composerHint {
  flex: 0 0 auto;
  color: var(--dsw-alias-label-secondary);
  font-size: 10px;
  opacity: 0.8;
}
.dsm__composerRow { display: flex; align-items: flex-end; gap: 8px; }
.dsm__input {
  flex: 1 1 auto;
  min-width: 0;
  min-height: 36px;
  max-height: 120px;
  resize: vertical;
  box-sizing: border-box;
  padding: 7px 10px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 8px;
  background: var(--dsw-alias-bg-base);
  color: var(--dsw-alias-label-primary);
  font-family: inherit;
  font-size: 12px;
  line-height: 1.5;
}
.dsm__input:focus { outline: none; border-color: var(--dsw-alias-brand-primary); }
.dsm__input:disabled { opacity: 0.65; }
.dsm__send { flex: 0 0 auto; }
.dsm__send:disabled { opacity: 0.5; cursor: default; }
.dsm__send:disabled:hover { border-color: var(--dsw-alias-border-l2); color: var(--dsw-alias-label-primary); }

/* Frame-level floating map: mounted in the layout's root-scoped overlay slot,
   so switching Sessions never unmounts the canvas or resets its transform. */
.dsmFloat {
  position: absolute;
  z-index: 10;
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  overflow: hidden;
  pointer-events: auto;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: 12px;
  background: var(--dsw-alias-bg-layer-1);
  box-shadow: 0 16px 48px rgba(0, 0, 0, .32);
  color: var(--dsw-alias-label-primary);
  font-size: 12px;
}
.dsmFloat__head {
  position: relative;
  z-index: 4;
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1));
  cursor: move;
  touch-action: none;
  -webkit-user-select: none;
  user-select: none;
}
.dsmFloat__grip { color: var(--dsw-alias-label-secondary); font-size: 13px; line-height: 1; }
.dsmFloat__title { font-size: 12px; font-weight: 600; }
.dsmFloat__spacer { flex: 1 1 auto; }
.dsmFloat__headBtn {
  position: relative;
  z-index: 7;
  appearance: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 22px;
  height: 22px;
  padding: 0;
  border: 1px solid transparent;
  border-radius: 6px;
  background: transparent;
  color: var(--dsw-alias-label-secondary);
  font-size: 15px;
  line-height: 1;
  cursor: pointer;
}
.dsmFloat__headBtn:hover {
  border-color: var(--dsw-alias-border-l2);
  color: var(--dsw-alias-label-primary);
}
.dsmFloat__body { flex: 1 1 auto; min-height: 0; overflow: hidden; }
.dsmFloat__body > .dsm { height: 100%; padding: 10px 12px 12px; gap: 8px; }
.dsmFloat__body > .dsm .dsm__panel { flex: 1 1 auto; height: auto; min-height: 0; }
/* Eight resize zones: four edges and four corners. They sit above the header
   background but below its buttons, so dragging the title still moves the
   panel while the top/corner zones stay reachable. */
.dsmFloat__edge { position: absolute; z-index: 5; touch-action: none; }
.dsmFloat__edge--n { top: 0; left: 12px; right: 12px; height: 6px; cursor: ns-resize; }
.dsmFloat__edge--s { bottom: 0; left: 12px; right: 12px; height: 8px; cursor: ns-resize; }
.dsmFloat__edge--e { right: 0; top: 12px; bottom: 12px; width: 8px; cursor: ew-resize; }
.dsmFloat__edge--w { left: 0; top: 12px; bottom: 12px; width: 8px; cursor: ew-resize; }
.dsmFloat__edge--ne { right: 0; top: 0; width: 14px; height: 14px; cursor: nesw-resize; }
.dsmFloat__edge--nw { left: 0; top: 0; width: 14px; height: 14px; cursor: nwse-resize; }
.dsmFloat__edge--se { right: 0; bottom: 0; width: 16px; height: 16px; cursor: nwse-resize; }
.dsmFloat__edge--sw { left: 0; bottom: 0; width: 16px; height: 16px; cursor: nesw-resize; }
.dsmFloat[data-minimized='true'] .dsmFloat__edge { display: none; }
.dsmFloat[data-minimized='true'] .dsmFloat__head { border-bottom: 0; }
.dsmFloat[data-dragging='true'] { box-shadow: 0 20px 56px rgba(0, 0, 0, .42); }
.dsmFloat__headBtn:disabled { opacity: .45; cursor: default; }
.dsmFloat__headBtn:disabled:hover { border-color: transparent; color: var(--dsw-alias-label-secondary); }
.dsmFloat__pipError {
  max-width: 240px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-state-error-primary);
  font-size: 11px;
}
.dsmFloat__detached {
  display: flex;
  flex: 1 1 auto;
  align-items: center;
  justify-content: center;
  height: 100%;
  padding: 12px;
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  text-align: center;
}
.dsmFloat[data-detached='true'] .dsmFloat__edge { display: none; }
.dsmPip {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  width: 100%;
  height: 100%;
  min-height: 0;
}
.dsmPip__head {
  display: flex;
  flex: 0 0 auto;
  align-items: center;
  gap: 8px;
  padding: 6px 8px 6px 10px;
  border-bottom: 1px solid var(--dsw-alias-border-l2);
  background: var(--dsw-alias-bg-layer-2, var(--dsw-alias-bg-layer-1));
  -webkit-user-select: none;
  user-select: none;
}
.dsmPip[data-minimized='true'] .dsmFloat__detached { flex: 1 1 auto; }

/* Full-page Session map selected from the left sidebar, same shape as the
   right-column canvas but with the main area's full height. */
.dsmMain {
  display: flex;
  flex: 1 1 auto;
  min-height: 0;
  height: 100%;
  box-sizing: border-box;
  overflow: hidden;
}
.dsmMain > .dsm { flex: 1 1 auto; height: 100%; }
.dsmSideMap { display: inline-flex; align-items: center; justify-content: center; }
.dsmSideMap--active { color: var(--dsw-alias-brand-primary); }
`
