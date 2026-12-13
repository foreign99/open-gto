export const SITE_ORIGIN: string;
export function collectHtmlUrls(distDir: string, origin?: string): string[];
export function buildSitemapXml(urls: readonly string[]): string;
export function writeSitemap(distDir: string, origin?: string): string[];
