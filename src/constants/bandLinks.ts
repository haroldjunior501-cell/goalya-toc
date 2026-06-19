const BAND_APP_ORIGIN = 'https://app.band.ai';

/** Ouvre la salle de discussion Band (vue humaine) — REACT_APP_BAND_CHAT_ID */
export function getBandChatUrl(): string {
  const chatId = process.env.REACT_APP_BAND_CHAT_ID?.trim();
  if (chatId) return `${BAND_APP_ORIGIN}/chat/${chatId}`;
  return `${BAND_APP_ORIGIN}/chats`;
}

export function openBandChat(): void {
  window.open(getBandChatUrl(), '_blank', 'noopener,noreferrer');
}
