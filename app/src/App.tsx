import type { TableFormat } from '@schema/preflop.types';
import { useState } from 'react';
import { Footer } from './components/Footer';
import { Header, type AppScreen } from './components/Header';
import { LandingGate } from './components/LandingGate';
import { PreflopScreen } from './components/PreflopScreen';
import { SolverSpikeScreen } from './components/SolverSpikeScreen';
import { hasSelectedFormatBefore, loadSavedFormat, saveFormat } from './lib/storage';

export function App() {
  const [hasChosen, setHasChosen] = useState<boolean>(() => hasSelectedFormatBefore());
  const [format, setFormat] = useState<TableFormat>(() => loadSavedFormat() ?? '6max');
  const [activeScreen, setActiveScreen] = useState<AppScreen>('preflop');

  const handleSelectFormat = (next: TableFormat) => {
    setFormat(next);
    saveFormat(next);
    setHasChosen(true);
  };

  if (!hasChosen) {
    return (
      <div className="flex min-h-screen flex-col">
        <div className="flex-1">
          <LandingGate onSelectFormat={handleSelectFormat} />
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        format={format}
        onChangeFormat={handleSelectFormat}
        activeScreen={activeScreen}
        onChangeScreen={setActiveScreen}
      />
      <div className="flex-1">
        {activeScreen === 'preflop' ? (
          <PreflopScreen format={format} />
        ) : (
          <SolverSpikeScreen />
        )}
      </div>
      <Footer />
    </div>
  );
}
