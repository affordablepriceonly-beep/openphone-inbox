import { Message } from '../types/message';

const BUBBLE_PADDING = 12;
const TIMESTAMP_HEIGHT = 16;
const MEDIA_THUMBNAIL_HEIGHT = 180;
const MIN_HEIGHT = 48;

export function estimateMessageHeight(message: Message): number {
  let height = BUBBLE_PADDING * 2;
  
  if (message.text) {
    const textLines = Math.ceil(message.text.length / 42);
    height += textLines * 20;
  }
  
  if (message.media?.length) {
    height += message.media.length * (MEDIA_THUMBNAIL_HEIGHT + 8);
  }
  
  height += TIMESTAMP_HEIGHT + 4;
  
  if (message.direction === 'outgoing') height += 16;
  if (message._isFirstInGroup) height += 8;
  if (message._isLastInGroup) height += 8;
  
  return Math.max(height, MIN_HEIGHT);
}

export function estimateDateSeparatorHeight(): number {
  return 36;
}