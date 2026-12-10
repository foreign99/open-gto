export interface HeaderRule {
  pattern: string;
  headers: Record<string, string>;
  detach: string[];
}
export function parseHeaders(text: string): HeaderRule[];
export function previewHeaders(file: string): Record<string, string>;
