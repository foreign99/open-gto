import { LibraryExplore } from '../components/LibraryExplore';
import { usePageTitle } from '../shell/usePageTitle';

/** Explore: the solved flop library. */
export function ExploreScreen() {
  usePageTitle('Explore solved flops');
  return <LibraryExplore />;
}
