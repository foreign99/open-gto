import { LibraryLoader } from './loader';

/** One loader for the whole app, so Explore and About share the manifest and the downloaded files. */
export const libraryLoader = new LibraryLoader();
