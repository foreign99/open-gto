import { cardToString, decodePostflopChunk } from '@schema/postflop-chunk';
import type { ManifestSpotEntry, PostflopManifest } from '@schema/postflop.types';
import type { GameType, StackDepthBb, TableFormat } from '@schema/preflop.types';
import { useEffect, useMemo, useState } from 'react';
import { CHUNKS_BASE, describePreflopLine, fetchPostflopManifest } from '../lib/postflop';
import { Alert, ExploreWalk, LoadingLine, type WalkSpot } from './explore/ExploreWalk';
import { PreviewNotice } from './explore/PreviewNotice';
import { SpotPicker } from './explore/SpotPicker';

interface PostflopScreenProps {
  gameType: GameType;
  format: TableFormat;
  mttStackBb: StackDepthBb;
  /** Lists every spot in the manifest when the filter finds none. Off in the release. */
  allowAllSpots?: boolean;
}

type Formation = PostflopManifest['formations'][number];

/** The five hand-picked spots served from public/chunks/v1. Replaced by the solved library. */
export function PostflopScreen({ gameType, format, mttStackBb, allowAllSpots = false }: PostflopScreenProps) {
  const targetStack = gameType === 'cash' ? 100 : mttStackBb === 20 ? 20 : 40;

  const [manifest, setManifest] = useState<PostflopManifest | null>(null);
  const [manifestError, setManifestError] = useState<string | null>(null);
  const [selectedSpotKey, setSelectedSpotKey] = useState<string | null>(null);
  const [spot, setSpot] = useState<WalkSpot | null>(null);
  const [chunkLoading, setChunkLoading] = useState(false);
  const [chunkError, setChunkError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    fetchPostflopManifest()
      .then((data) => {
        if (!active) return;
        setManifest(data);
        setManifestError(null);
      })
      .catch((err) => {
        if (!active) return;
        setManifestError(err instanceof Error ? err.message : String(err));
      });
    return () => {
      active = false;
    };
  }, []);

  const formationsById = useMemo(() => {
    const map = new Map<string, Formation>();
    if (!manifest) return map;
    for (const f of manifest.formations) map.set(f.id, f);
    return map;
  }, [manifest]);

  const visibleSpots = useMemo(() => {
    if (!manifest) return [] as ManifestSpotEntry[];
    const matched = manifest.spots.filter((s) => {
      const f = formationsById.get(s.formationId);
      if (!f) return false;
      return f.gameType === gameType && f.stackBb === targetStack && f.formats.includes(format);
    });
    if (matched.length > 0 || !allowAllSpots) return matched;
    return manifest.spots;
  }, [allowAllSpots, format, formationsById, gameType, manifest, targetStack]);

  useEffect(() => {
    if (visibleSpots.length === 0) return;
    setSelectedSpotKey((prev) => {
      if (prev && visibleSpots.some((s) => s.spotKey === prev)) return prev;
      return visibleSpots[0].spotKey;
    });
  }, [visibleSpots]);

  const activeSpot = useMemo(
    () => manifest?.spots.find((s) => s.spotKey === selectedSpotKey) ?? null,
    [manifest, selectedSpotKey],
  );

  useEffect(() => {
    if (!activeSpot) return;
    const formation = formationsById.get(activeSpot.formationId);
    if (!formation) return;
    let cancelled = false;
    setChunkLoading(true);
    setChunkError(null);
    setSpot(null);

    fetch(`${CHUNKS_BASE}/${activeSpot.flopPath}`)
      .then((res) => {
        if (!res.ok) throw new Error(`Could not load this spot (HTTP ${res.status})`);
        return res.arrayBuffer();
      })
      .then((buf) => {
        if (cancelled) return;
        setSpot({
          key: activeSpot.spotKey,
          flop: decodePostflopChunk(buf),
          oopSeat: formation.oopSeat,
          ipSeat: formation.ipSeat,
          preflopLine: describePreflopLine(formation),
          river: {
            rakeRate: formation.rakeRate,
            rakeCap: formation.rakeCap,
            betSizes: formation.riverBetSizes,
            raiseSizes: formation.riverRaiseSizes,
          },
          loadTurn: async (lineId, card) => {
            const res = await fetch(`${CHUNKS_BASE}/${activeSpot.turnBasePath}/${lineId}/${cardToString(card)}.bin`);
            if (!res.ok) throw new Error(`Could not load that turn card (HTTP ${res.status})`);
            return decodePostflopChunk(await res.arrayBuffer());
          },
        });
        setChunkLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setChunkError(err instanceof Error ? err.message : String(err));
        setChunkLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [activeSpot, formationsById]);

  return (
    <ExploreWalk
      spot={spot}
      header={
        <>
          <PreviewNotice />
          <SpotPicker
            spots={visibleSpots}
            formations={formationsById}
            selectedKey={selectedSpotKey}
            onSelect={setSelectedSpotKey}
          />
        </>
      }
      status={
        <>
          {manifestError && <Alert message={manifestError} />}
          {chunkError && <Alert message={chunkError} />}
          {chunkLoading && <LoadingLine>Loading this spot...</LoadingLine>}
        </>
      }
    />
  );
}
