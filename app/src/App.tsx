import type { GameType, StackDepthBb, TableFormat } from '@schema/preflop.types';
import { useState } from 'react';
import { Footer } from './components/Footer';
import { Header, type AppScreen } from './components/Header';
import { LandingGate } from './components/LandingGate';
import { PostflopScreen } from './components/PostflopScreen';
import { PreflopScreen } from './components/PreflopScreen';
import { QuickGuideDrawer } from './components/QuickGuideDrawer';
import { SolverSpikeScreen } from './components/SolverSpikeScreen';
import {
  hasSelectedFormatBefore,
  loadSavedFormat,
  loadSavedGameType,
  loadSavedMttStack,
  saveFormat,
  saveGameType,
  saveMttStack,
} from './lib/storage';

export function App() {
  const [gameType, setGameType] = useState<GameType>(() => loadSavedGameType());
  const [format, setFormat] = useState<TableFormat>(() => loadSavedFormat() ?? '6max');
  const [mttStackBb, setMttStackBb] = useState<StackDepthBb>(() => loadSavedMttStack());
  const [activeScreen, setActiveScreen] = useState<AppScreen>(() =>
    hasSelectedFormatBefore() ? 'preflop' : 'home',
  );
  const [isGuideOpen, setIsGuideOpen] = useState<boolean>(false);

  const handleLaunchScreen = (
    target: 'preflop' | 'postflop',
    nextGame: GameType,
    nextFormat: TableFormat,
  ) => {
    setGameType(nextGame);
    setFormat(nextFormat);
    saveGameType(nextGame);
    saveFormat(nextFormat);
    setActiveScreen(target);
  };

  const handleChangeGameType = (nextGame: GameType) => {
    setGameType(nextGame);
    saveGameType(nextGame);
  };

  const handleChangeFormat = (nextFormat: TableFormat) => {
    setFormat(nextFormat);
    saveFormat(nextFormat);
  };

  const handleChangeMttStack = (nextStack: StackDepthBb) => {
    setMttStackBb(nextStack);
    saveMttStack(nextStack);
  };

  const handleOpenBenchmark = () => {
    setActiveScreen('solver-spike');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="flex min-h-screen flex-col">
      {activeScreen !== 'home' && (
        <Header
          gameType={gameType}
          onChangeGameType={handleChangeGameType}
          format={format}
          onChangeFormat={handleChangeFormat}
          mttStackBb={mttStackBb}
          onChangeMttStack={handleChangeMttStack}
          activeScreen={activeScreen}
          onChangeScreen={setActiveScreen}
          onGoHome={() => setActiveScreen('home')}
          onOpenGuide={() => setIsGuideOpen(true)}
        />
      )}

      <div className="flex-1">
        {activeScreen === 'home' && (
          <LandingGate
            initialGameType={gameType}
            onSelectPreflop={(g, f) => handleLaunchScreen('preflop', g, f)}
            onOpenPostflop={(g, f) => handleLaunchScreen('postflop', g, f)}
            onOpenGuide={() => setIsGuideOpen(true)}
          />
        )}
        {activeScreen === 'preflop' && (
          <PreflopScreen gameType={gameType} format={format} mttStackBb={mttStackBb} />
        )}
        {activeScreen === 'postflop' && (
          <PostflopScreen gameType={gameType} format={format} mttStackBb={mttStackBb} />
        )}
        {activeScreen === 'solver-spike' && <SolverSpikeScreen />}
      </div>

      <Footer
        onOpenGuide={() => setIsGuideOpen(true)}
        onOpenBenchmark={handleOpenBenchmark}
      />

      <QuickGuideDrawer isOpen={isGuideOpen} onClose={() => setIsGuideOpen(false)} />
    </div>
  );
}
