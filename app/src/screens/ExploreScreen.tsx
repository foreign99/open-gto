import { PostflopScreen } from '../components/PostflopScreen';

/** Explore: the postflop explorer, shown as a preview. Fixed to cash, 6-max, 100bb. */
export function ExploreScreen() {
  return <PostflopScreen gameType="cash" format="6max" mttStackBb={40} />;
}
