import { useMemo } from 'react';
import { format, parseISO, isToday, isYesterday } from 'date-fns';
import type { Conversation } from '../../api/client';
import type { Message } from '../../types/message';
import { Avatar } from '../Avatar/Avatar';
import { Spinner } from '../Spinner/Spinner';
import { useContactName } from '../../stores/contactsContext';
import './ConversationList.css';

interface ConversationListProps {
  conversations: Conversation[];
  latestMessages: Message[];
  selectedId: string | null;
  onSelect: (id: string) => void;
  isLoading: boolean;
  loadingMore: boolean;
  hasMore: boolean;
  onLoadMore: () => void;
}

export const ConversationList: React.FC<ConversationListProps> = ({
  conversations,
  latestMessages,
  selectedId,
  onSelect,
  isLoading,
  loadingMore,
  hasMore,
  onLoadMore,
}) => {
  const resolveName = useContactName();
  const latestMessageByConversation = useMemo(() => {
    const messages = [...latestMessages]
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const byConversation = new Map<string, Message>();
    messages.forEach((message) => {
      if (!byConversation.has(message.conversationId)) {
        byConversation.set(message.conversationId, message);
      }
    });
    return byConversation;
  }, [latestMessages]);

  const items = useMemo(
    () =>
      conversations.map((c) => {
        const participant = c.participants[0] ?? '';
        return {
          id: c.id,
          name: c.name || resolveName(participant),
          phone: participant,
          lastActivityAt: c.lastActivityAt,
          lastMessage: latestMessageByConversation.get(c.id),
        };
      }),
    [conversations, latestMessageByConversation, resolveName]
  );

  if (isLoading) {
    return (
      <div className="conversation-list loading">
        <Spinner size="md" />
      </div>
    );
  }

  if (!items.length) {
    return (
      <div className="conversation-list empty">
        <p>No conversations for this phone number.</p>
      </div>
    );
  }

  return (
    <div className="conversation-list" role="list">
      {items.map((item) => (
        <div key={item.id} role="listitem">
          <button
            type="button"
            className={`conversation-item ${item.id === selectedId ? 'selected' : ''}`}
            onClick={() => onSelect(item.id)}
            aria-current={item.id === selectedId ? 'true' : undefined}
          >
            <Avatar name={item.name} size={44} />
            <div className="conversation-item-body">
              <div className="conversation-item-top">
                <span className="conversation-item-name">{item.name}</span>
                {item.lastActivityAt && (
                  <time className="conversation-item-time">
                    {formatRelativeTime(item.lastActivityAt)}
                  </time>
                )}
              </div>
              <div className="conversation-item-preview">
                {item.lastMessage
                  ? `${item.lastMessage.direction === 'outgoing' ? 'You: ' : ''}${item.lastMessage.text || 'Media attachment'}`
                  : item.phone}
              </div>
            </div>
          </button>
        </div>
      ))}

      {hasMore && (
        <div role="listitem">
          <button
            className="conversation-list-more"
            onClick={onLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? <Spinner size="sm" /> : 'Load more'}
          </button>
        </div>
      )}
    </div>
  );
};

function formatRelativeTime(iso: string): string {
  const date = parseISO(iso);
  if (isToday(date)) return format(date, 'h:mm a');
  if (isYesterday(date)) return 'Yesterday';
  return format(date, 'MMM d');
}