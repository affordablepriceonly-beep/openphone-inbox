export interface Message {
  id: string;
  conversationId: string;
  direction: 'incoming' | 'outgoing';
  from: string;
  to: string[];
  text: string;
  media?: MediaAttachment[];
  status: 'queued' | 'sent' | 'delivered' | 'undelivered' | 'received' | 'failed';
  userId?: string;
  createdAt: string;
  updatedAt: string;
  // Client-side computed
  _dateKey?: string;
  _optimistic?: boolean;
  _isFirstInGroup?: boolean;
  _isLastInGroup?: boolean;
  _nextMessageDateKey?: string;
}

export interface MediaAttachment {
  url: string;
  type?: string | null;
  thumbnailUrl?: string;
}

export interface DateGroup {
  dateKey: string;
  label: string;
  messages: Message[];
  firstMessageIndex: number;
}

export interface ConversationState {
  conversationId: string;
  participants: string[];
  phoneNumberId: string;
  messages: Message[];
  hasMore: boolean;
  oldestLoadedId?: string;
  newestLoadedId?: string;
  scrollPosition: number;
  loading: 'idle' | 'loading-older' | 'loading-newer' | 'sending';
  error: string | null;
}

export interface VirtualItem {
  type: 'date-separator' | 'message';
  group?: DateGroup;
  message?: Message;
  isFirstInGroup?: boolean;
  isLastInGroup?: boolean;
  height: number;
}