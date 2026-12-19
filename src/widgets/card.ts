// The layout registry also loads this file in a build-time VM without React Native.
export type Kind = 'moon' | 'today' | 'orbit';
type Ink = { background: string; text: string; secondary: string; accent: string };
export type Card = {
  kind: Kind;
  url: string;
  title: string;
  value: string;
  detail: string;
  date: string;
  image?: string;
  sky?: { background: string; compact?: string; wide?: string };
  wide?: boolean;
  colors?: { dark: Ink; light: Ink };
};

// Every size and state opens the same check-in screen, including previews and expired readings.
const checkInURL = 'qamar360:///habits?source=widget';

export function card(kind: Kind, title: string, value: string, detail = '', date = ''): Card {
  return { kind, url: checkInURL, title, value, detail, date };
}

export const samples = {
  moon: card('moon', 'Waxing crescent', '5 Shaʿbān', 'White Days · Jan 22–24'),
  today: card('today', 'Today', '3 left', '2 practices · 1 to-do'),
  orbit: card('orbit', 'Shaʿbān', '168°', '15 days left'),
};
