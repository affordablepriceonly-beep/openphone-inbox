import { useCallback, useEffect, useRef } from 'react';
import { MessageList } from '../../components/MessageList/MessageList';
import { MessageInput } from '../../components/MessageInput/MessageInput';
import { ConversationHeader } from '../../components/ConversationHeader/ConversationHeader';
import { useMessages } from '../../hooks/useMessages';
import type { Message } from '../../types/message';
import './ConversationView.css';

interface ConversationViewProps {
  conversationId: string;
  phoneNumberId: string;
  conversationCreatedAt: string | null;
  participants: string[];
  conversationName?: string | null;
  initialMessage?: Message;
  onBack?: () => void;
}

export const ConversationView: React.FC<ConversationViewProps> = ({
  conversationId,
  phoneNumberId,
  conversationCreatedAt,
  participants,
  conversationName,
  initialMessage,
  onBack,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const didInitialScroll = useRef(false);

  const {
    messages,
    dateGroups,
    hasMore,
    loading,
    loadingOlder,
    loadOlder,
    sendMessage,
    retryMessage,
    sending,
    error,
    refetch,
  } = useMessages(
    conversationId,
    phoneNumberId,
    participants,
    conversationCreatedAt,
    initialMessage,
  );

  const handleLoadOlder = useCallback(async () => {
    await loadOlder();
  }, [loadOlder]);

  const handleSend = useCallback(async (content: string) => {
    await sendMessage(content);
  }, [sendMessage]);

  const handleRetry = useCallback(async (messageId: string) => {
    await retryMessage(messageId);
  }, [retryMessage]);

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const container = scrollContainerRef.current;
    if (container) {
      container.scrollTo({ top: container.scrollHeight, behavior });
    }
  }, []);

  useEffect(() => {
    didInitialScroll.current = false;
  }, [conversationId]);

  useEffect(() => {
    if (!loading && messages.length && !didInitialScroll.current) {
      didInitialScroll.current = true;
      requestAnimationFrame(() => scrollToBottom('auto'));
    }
  }, [loading, messages.length, scrollToBottom]);

  return (
    <div className="conversation-view" role="main">
      <ConversationHeader
        conversationId={conversationId}
        phoneNumberId={phoneNumberId}
        participants={participants}
        conversationName={conversationName}
        onBack={onBack}
      />

      <MessageList
        ref={scrollContainerRef}
        dateGroups={dateGroups}
        onLoadOlder={handleLoadOlder}
        hasMore={Boolean(hasMore)}
        loadingOlder={loadingOlder}
        loading={loading}
        onNewMessages={scrollToBottom}
        onRetry={handleRetry}
      />

      <MessageInput
        onSend={handleSend}
        disabled={sending || participants.length === 0}
        placeholder={
          participants.length === 0
            ? 'Cannot reply: this conversation has no participants'
            : 'Type a message...'
        }
        maxLength={1600}
      />

      {error && (
        <div className="error-banner" role="alert">
          <span>{error.message}</span>
          <button onClick={() => void refetch()}>Refresh messages</button>
        </div>
      )}
    </div>
  );
};
