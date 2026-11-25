// Mascot public API. Implementation is split across this folder:
//   Mascot.tsx (artwork pose), MascotProvider.tsx (provider, bubble, card),
//   lines.ts (copy EN/TH), assets.ts (expression → pose map). Styles: src/styles/mascot.css.
export { Mascot } from './Mascot';
export { MascotProvider, useMascot, MascotBubble, MascotCard, type MascotContextValue } from './MascotProvider';
export { pickLine, pickReaction } from './lines';
export { POSE_FOR_EXPRESSION, poseFor, poseUrl } from './assets';
export type { MascotEvent, MascotProps, MascotExpression } from './types';
