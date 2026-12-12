/**
 * The product name and the identifiers built from it. To rename the product, change the
 * constants here, then follow "Renaming the product" in the README.
 */
export const PRODUCT_NAME = 'GTO Libre';
/**
 * The release stage. 'beta' shows the Beta badge in the top bar, adds "Beta" to the browser tab
 * title and shows the "This is a beta" section on the About page. For v1, change this one line to
 * 'stable'.
 */
export type ReleaseStage = 'beta' | 'stable';
export const RELEASE_STAGE: ReleaseStage = 'beta';
export const IS_BETA = RELEASE_STAGE === 'beta';
/** Where feedback and chart reports go: the community Discord invite. Used by the footer, the roadmap page and the chart report dialog. */
export const FEEDBACK_URL = 'https://discord.gg/E9R2HHGKnS';
/** The accessible name of every Feedback link. */
export const FEEDBACK_LINK_LABEL = 'Feedback on Discord (opens in a new tab)';
/** Where the Support link goes: the GitHub Sponsors page. */
export const SUPPORT_URL = 'https://github.com/sponsors/foreign99';
/**
 * Shows the Support link in the footer and the Support block on the About page. Off until the
 * sponsor page is live: while false, nothing about support is rendered anywhere. To turn it on,
 * set this to true.
 */
export const SUPPORT_ENABLED = false;
/** The accessible name of the footer Support link. */
export const SUPPORT_LINK_LABEL = 'Support the project on GitHub Sponsors (opens in a new tab)';
/** The name as it ends a browser tab title: "GTO Libre Beta" while in beta. */
export const TITLE_NAME = IS_BETA ? `${PRODUCT_NAME} Beta` : PRODUCT_NAME;
/** The line that goes with the logo. */
export const TAGLINE = 'Find the equilibrium. Take the edge.';
export const SOURCE_URL = 'https://github.com/foreign99/open-gto';
export const ISSUES_URL = `${SOURCE_URL}/issues`;

/**
 * Prefix of every browser storage key. Changing it after a release discards users' saved
 * progress unless a migration is added.
 */
export const STORAGE_PREFIX = 'opengto';
