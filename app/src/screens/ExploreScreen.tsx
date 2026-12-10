import { LibraryExplore } from '../components/LibraryExplore';
import { PostflopScreen } from '../components/PostflopScreen';

/**
 * Explore: the postflop explorer. With a solved library in the build it shows the library;
 * without one, the five old spots (cash, 6-max, 100bb).
 */
export function ExploreScreen() {
  if (__LIBRARY_PRESENT__) return <LibraryExplore />;
  return <PostflopScreen gameType="cash" format="6max" mttStackBb={40} />;
}
