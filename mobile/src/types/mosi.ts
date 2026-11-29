export type MosiState =
  | 'idle'
  | 'greeting'
  | 'waving'
  | 'thinking'
  | 'listening'
  | 'responding'
  | 'celebrating'
  | 'scanning'
  | 'confused'
  | 'encouraging';

export type MosiSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface MosiProps {
  state?: MosiState;
  size?: MosiSize;
  /** Override surface palette for editorial onboarding or themed screens. */
  variant?: 'editorial' | 'themed';
  /** Accessibility label describing Mosi's current expression. */
  accessibilityLabel?: string;
  /** Prefer Rive runtime asset when a production .riv file is mounted. */
  preferRive?: boolean;
  /** Optional tap interaction handler. */
  onPress?: () => void;
}
