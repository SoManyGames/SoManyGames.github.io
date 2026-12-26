// Keep old cached game pages working after moving the tracker to the shared module.
import {faceScanner} from '../tracking.js?v=1';
export {headRoll,makeTracker,TiltFilter} from '../tracking.js?v=1';
export const racingScanner=video=>faceScanner(video,null);
