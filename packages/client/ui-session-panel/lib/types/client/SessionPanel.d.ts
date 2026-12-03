/** Floating Session panel in the Chat View's aside: section titles drawn from the section roster, bodies from the section slot. */
import { type ReactNode } from 'react';
import type { SessionPanelProps } from './slots.ts';
/**
 * Render the panel while it docks or shows as an overlay, and always its
 * dock probe. Each section keeps its title row and body; CSS hides a section
 * whose body rendered nothing. The overlay closes on Escape and on an
 * outside pointerdown. CSS sizes the docked panel from the Chat View's end
 * gutter and makes the probe 1px wide while that gutter holds the panel; the
 * plugin observes the probe, so the panel renders again only when the
 * docking decision flips.
 * @param props - Session values, shared visibility, sections, the dock probes and their ref factory, and copy.
 * @returns the dock probe and, unless hidden, the panel.
 */
export declare function SessionPanel({ sessionId, useVisibility, useSections, useProbes, createProbeRef, closeOverlay, renderSlot, t, }: SessionPanelProps): ReactNode;
//# sourceMappingURL=SessionPanel.d.ts.map