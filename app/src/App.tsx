import { useState } from 'react';
import { QuickGuideDrawer } from './components/QuickGuideDrawer';
import { AboutScreen } from './screens/AboutScreen';
import { ExploreScreen } from './screens/ExploreScreen';
import { LandingScreen } from './screens/LandingScreen';
import { LearnScreen } from './screens/LearnScreen';
import { PractiseScreen } from './screens/PractiseScreen';
import { AppShell } from './shell/AppShell';
import { useRoute } from './shell/routes';

export function App() {
  const route = useRoute();
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const openGuide = () => setIsGuideOpen(true);

  return (
    <>
      <AppShell route={route} onOpenGuide={openGuide}>
        {route === '/' && <LandingScreen onOpenGuide={openGuide} />}
        {route === '/learn' && <LearnScreen />}
        {route === '/practise' && <PractiseScreen />}
        {route === '/explore' && <ExploreScreen />}
        {route === '/about' && <AboutScreen />}
      </AppShell>
      <QuickGuideDrawer isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </>
  );
}
