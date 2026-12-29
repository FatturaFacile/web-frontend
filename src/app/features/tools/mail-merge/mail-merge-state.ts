import { CommunicationCampaignList } from '@core';

/** The fields every message has, besides the columns of the list. */
export const BUILT_IN_FIELDS: readonly string[] = ['email', 'campaign_name', 'date'];

export function mergeFields(list: CommunicationCampaignList | null): string[] {
  return [...new Set([...(list?.columns ?? []).map((column) => column.name), ...BUILT_IN_FIELDS])];
}

/** Puts a field over the selection of a text and says where the caret goes. */
export function insertField(
  text: string,
  field: string,
  start: number,
  end: number,
): { text: string; caret: number } {
  const token = `{{${field}}}`;
  return { text: text.slice(0, start) + token + text.slice(end), caret: start + token.length };
}

/** UTF-8, or the Windows code page spreadsheets still save CSV files in. */
export function decodeText(buffer: ArrayBuffer): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer);
  }
}
