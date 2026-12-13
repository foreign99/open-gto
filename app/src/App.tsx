import type { TableFormat } from '@schema/preflop.types';
import { lazy, useState } from 'react';
import { QuickGuideDrawer } from './components/QuickGuideDrawer';
import { loadLearnPrefs, saveLearnPrefs } from './lib/learn-prefs';
import type { AnyOpeningSeat } from './lib/preflop';
import { AboutScreen } from './screens/AboutScreen';
import { BasicsScreen } from './screens/BasicsScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { HandEntryScreen } from './screens/HandEntryScreen';
import { HandReplayScreen } from './screens/HandReplayScreen';
import { HandsScreen } from './screens/HandsScreen';
import { LandingScreen } from './screens/LandingScreen';
import { LearnScreen } from './screens/LearnScreen';
import { LessonScreen } from './screens/LessonScreen';
import { PractiseScreen } from './screens/PractiseScreen';
import { WhatsNextScreen } from './screens/WhatsNextScreen';
import { WorkDoneScreen } from './screens/WorkDoneScreen';
import { AppShell } from './shell/AppShell';
import { ScreenChunk } from './shell/ScreenChunk';
import { HAND_PLAY_PARAM, LIBRARY_PARAM, NEW_HAND_PARAM, parseSpotDrillParam, parseVsRaiseParam, routeHref, useRoute } from './shell/routes';

// The facing-a-raise screens bring a 2.4 MB data file with them, so they load only when opened.
const VsRaiseLearnScreen = lazy(() => import('./screens/VsRaiseLearnScreen').then((m) => ({ default: m.VsRaiseLearnScreen })));
const VsRaisePractiseScreen = lazy(() =>
  import('./screens/VsRaisePractiseScreen').then((m) => ({ default: m.VsRaisePractiseScreen })),
);
// "Drill one spot" brings the facing-a-raise data with it, so it loads only when opened.
const SpotDrillScreen = lazy(() => import('./screens/SpotDrillScreen').then((m) => ({ default: m.SpotDrillScreen })));
// The preflop library brings the facing-a-raise data with it, so it loads only when opened.
const HandPlayScreen = lazy(() => import('./screens/HandPlayScreen').then((m) => ({ default: m.HandPlayScreen })));
const PreflopWalkScreen = lazy(() => import('./screens/PreflopWalkScreen').then((m) => ({ default: m.PreflopWalkScreen })));
// The common spots bring their content file with them, so they load only when opened.
const SpotsScreen = lazy(() => import('./screens/SpotsScreen').then((m) => ({ default: m.SpotsScreen })));
const SpotScreen = lazy(() => import('./screens/SpotScreen').then((m) => ({ default: m.SpotScreen })));

function ScreenLoading({ text = 'Loading charts' }: { text?: string }) {
  return (
    <main className="page">
      <p role="status" className="mt-6 text-base text-[var(--ink-muted)]">
        {text}
      </p>
    </main>
  );
}

export function App() {
  const route = useRoute();
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  // Bumped to make Learn read the stored seat again when the search palette opens a chart.
  const [learnKey, setLearnKey] = useState(0);
  const openGuide = () => setIsGuideOpen(true);
  const vsRaise = parseVsRaiseParam(route.param);
  const drillId = route.path === '/practice' ? parseSpotDrillParam(route.param) : undefined;
  const isLibrary = route.path === '/learn' && route.param === LIBRARY_PARAM;
  const isHandPlay = route.path === '/learn' && route.param === HAND_PLAY_PARAM;
  const openChart = (seat: AnyOpeningSeat, format: TableFormat) => {
    const { openSizeBb } = loadLearnPrefs();
    saveLearnPrefs({ seat, openSizeBb, ...(format === '9max' ? { format } : {}) });
    setLearnKey((key) => key + 1);
    window.location.hash = routeHref('/learn');
  };

  return (
    <>
      <AppShell route={route} onOpenGuide={openGuide} onOpenChart={openChart}>
        {route.path === '/' && <LandingScreen onOpenGuide={openGuide} />}
        {route.path === '/learn' && !vsRaise.isVsRaise && !isLibrary && !isHandPlay && <LearnScreen key={learnKey} />}
        {isHandPlay && (
          <ScreenChunk fallback={<ScreenLoading text="Loading the charts" />}>
            <HandPlayScreen />
          </ScreenChunk>
        )}
        {isLibrary && (
          <ScreenChunk fallback={<ScreenLoading />}>
            <PreflopWalkScreen />
          </ScreenChunk>
        )}
        {route.path === '/learn' && vsRaise.isVsRaise && (
          <ScreenChunk fallback={<ScreenLoading />}>
            <VsRaiseLearnScreen chartId={vsRaise.chartId} />
          </ScreenChunk>
        )}
        {route.path === '/practice' && !vsRaise.isVsRaise && drillId === undefined && <PractiseScreen />}
        {drillId !== undefined && (
          <ScreenChunk fallback={<ScreenLoading />}>
            <SpotDrillScreen key={drillId} chartId={drillId} />
          </ScreenChunk>
        )}
        {route.path === '/practice' && vsRaise.isVsRaise && (
          <ScreenChunk fallback={<ScreenLoading />}>
            <VsRaisePractiseScreen chartId={vsRaise.chartId} />
          </ScreenChunk>
        )}
        {route.path === '/explore' && <ExploreScreen />}
        {route.path === '/about' && <AboutScreen />}
        {route.path === '/next' && <WhatsNextScreen />}
        {route.path === '/work' && <WorkDoneScreen />}
        {route.path === '/basics' && !route.param && <BasicsScreen />}
        {route.path === '/basics' && route.param && <LessonScreen key={route.param} lessonId={route.param} />}
        {route.path === '/spots' && (
          <ScreenChunk fallback={<ScreenLoading text="Loading the spots" />}>
            {route.param ? <SpotScreen spotId={route.param} /> : <SpotsScreen />}
          </ScreenChunk>
        )}
        {route.path === '/hands' && !route.param && <HandsScreen />}
        {route.path === '/hands' && route.param === NEW_HAND_PARAM && <HandEntryScreen />}
        {route.path === '/hands' && route.param && route.param !== NEW_HAND_PARAM && <HandReplayScreen key={route.param} handId={route.param} />}
      </AppShell>
      <QuickGuideDrawer isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </>
  );
}
