import { PostflopScreen } from '../components/PostflopScreen';

/** Stub. Task B15 restyles the explorer. Fixed to cash, 6-max, 100bb. */
export function ExploreScreen() {
  return <PostflopScreen gameType="cash" format="6max" mttStackBb={40} />;
}
