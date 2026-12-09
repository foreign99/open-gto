import type { TableFormat } from '@schema/preflop.types';
import { useState } from 'react';
import { QuickGuideDrawer } from './components/QuickGuideDrawer';
import { loadLearnPrefs, saveLearnPrefs } from './lib/learn-prefs';
import type { AnyOpeningSeat } from './lib/preflop';
import { AboutScreen } from './screens/AboutScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { LandingScreen } from './screens/LandingScreen';
import { LearnScreen } from './screens/LearnScreen';
import { PractiseScreen } from './screens/PractiseScreen';
import { AppShell } from './shell/AppShell';
import { routeHref, useRoute } from './shell/routes';

export function App() {
  const route = useRoute();
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  // Bumped to make Learn read the stored seat again when the search palette opens a chart.
  const [learnKey, setLearnKey] = useState(0);
  const openGuide = () => setIsGuideOpen(true);
  const openChart = (seat: AnyOpeningSeat, format: TableFormat) => {
    const { openSizeBb } = loadLearnPrefs();
    saveLearnPrefs({ seat, openSizeBb, ...(format === '9max' ? { format } : {}) });
    setLearnKey((key) => key + 1);
    window.location.hash = routeHref('/learn');
  };

  return (
    <>
      <AppShell route={route} onOpenGuide={openGuide} onOpenChart={openChart}>
        {route === '/' && <LandingScreen onOpenGuide={openGuide} />}
        {route === '/learn' && <LearnScreen key={learnKey} />}
        {route === '/practise' && <PractiseScreen />}
        {route === '/explore' && <ExploreScreen />}
        {route === '/about' && <AboutScreen />}
      </AppShell>
      <QuickGuideDrawer isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </>
  );
}
