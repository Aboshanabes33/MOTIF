import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
/** Built-in task recommendations under the empty task catalog; choosing one prefills a new Session. */
import { useId } from 'react';
import { Button, IconClockOutlineRegular, IconPlusOutlineRegular } from '@deepseek-ai/dsh-client-ui-primitives';
import { BranchGlyph, CalendarCheckGlyph, CloudSunGlyph, DumbbellGlyph, IssueGlyph, NewspaperGlyph, PluginCheckGlyph, SunriseGlyph, } from "./RecommendationArtwork.js";
import css from './TaskManagerPage.module.css';
const RECOMMENDATIONS = [
    { id: 'dailyBrief', Glyph: SunriseGlyph },
    { id: 'weeklyReview', Glyph: CalendarCheckGlyph },
    { id: 'issueScan', Glyph: IssueGlyph },
    { id: 'pluginCompat', Glyph: PluginCheckGlyph },
    { id: 'topicTracking', Glyph: NewspaperGlyph },
    { id: 'branchCleanup', Glyph: BranchGlyph },
    { id: 'weather', Glyph: CloudSunGlyph },
    { id: 'workout', Glyph: DumbbellGlyph },
];
/**
 * Render the built-in recommendations as a two-column grid of tiles, each with
 * its title, description, and default run time.
 * @param props - copy and the prefill action.
 * @returns the section listing every recommendation.
 */
export function ScheduleRecommendations({ t, onUse }) {
    const baseId = useId();
    return (_jsxs("section", { className: css.recommendations, "aria-labelledby": `${baseId}-heading`, "data-testid": "schedule-recommendations", children: [_jsx("h2", { id: `${baseId}-heading`, className: css.recommendationsHeading, children: t('recommend.heading') }), _jsx("ul", { className: css.recommendationGrid, children: RECOMMENDATIONS.map(({ id, Glyph }) => (_jsx("li", { children: _jsxs(Button, { className: css.recommendation, "aria-label": t(`recommend.${id}.title`), "aria-describedby": `${baseId}-${id}-description ${baseId}-${id}-schedule`, onClick: () => { onUse(t(`recommend.${id}.prompt`)); }, children: [_jsxs("span", { className: css.tile, children: [_jsx(Glyph, { className: css.tileGlyph }), _jsx(IconPlusOutlineRegular, { className: css.tilePlus, size: 18 })] }), _jsxs("span", { className: css.recommendationContent, children: [_jsx("span", { className: css.recommendationTitle, children: t(`recommend.${id}.title`) }), _jsxs("span", { className: css.recommendationDetails, children: [_jsx("span", { id: `${baseId}-${id}-description`, className: css.recommendationDescription, children: t(`recommend.${id}.description`) }), _jsxs("span", { id: `${baseId}-${id}-schedule`, className: css.recommendationWhen, children: [_jsx(IconClockOutlineRegular, { className: css.whenGlyph, size: 14 }), t(`recommend.${id}.schedule`)] })] })] })] }) }, id))) })] }));
}
//# sourceMappingURL=ScheduleRecommendations.js.map