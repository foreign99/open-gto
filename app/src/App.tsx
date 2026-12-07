import type { GameType, StackDepthBb, TableFormat } from '@schema/preflop.types';
import { useState } from 'react';
import { Footer } from './components/Footer';
import { Header, type AppScreen } from './components/Header';
import { LandingGate } from './components/LandingGate';
import { PostflopScreen } from './components/PostflopScreen';
import { PreflopScreen } from './components/PreflopScreen';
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
  const [hasChosen, setHasChosen] = useState<boolean>(() => hasSelectedFormatBefore());
  const [gameType, setGameType] = useState<GameType>(() => loadSavedGameType());
  const [format, setFormat] = useState<TableFormat>(() => loadSavedFormat() ?? '6max');
  const [mttStackBb, setMttStackBb] = useState<StackDepthBb>(() => loadSavedMttStack());
  const [activeScreen, setActiveScreen] = useState<AppScreen>('preflop');

  const handleLandingSelect = (nextGame: GameType, nextFormat: TableFormat) => {
    setGameType(nextGame);
    setFormat(nextFormat);
    saveGameType(nextGame);
    saveFormat(nextFormat);
    setHasChosen(true);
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

  if (!hasChosen) {
    return (
      <div className="flex min-h-screen flex-col">
        <div className="flex-1">
          <LandingGate onSelect={handleLandingSelect} />
        </div>
        <Footer />
      </div>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <Header
        gameType={gameType}
        onChangeGameType={handleChangeGameType}
        format={format}
        onChangeFormat={handleChangeFormat}
        mttStackBb={mttStackBb}
        onChangeMttStack={handleChangeMttStack}
        activeScreen={activeScreen}
        onChangeScreen={setActiveScreen}
      />
      <div className="flex-1">
        {activeScreen === 'preflop' && (
          <PreflopScreen gameType={gameType} format={format} mttStackBb={mttStackBb} />
        )}
        {activeScreen === 'postflop' && (
          <PostflopScreen gameType={gameType} format={format} mttStackBb={mttStackBb} />
        )}
        {activeScreen === 'solver-spike' && <SolverSpikeScreen />}
      </div>
      <Footer />
    </div>
  );
}
