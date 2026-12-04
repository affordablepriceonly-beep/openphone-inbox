import { format, parseISO } from 'date-fns';
import { Message } from '../../types/message';
import { StatusIcon } from '../StatusIcon/StatusIcon';
import { MediaGallery } from '../MediaGallery/MediaGallery';
import { Avatar } from '../Avatar/Avatar';
import { useContactName } from '../../stores/contactsContext';
import './MessageBubble.css';

interface MessageBubbleProps {
  message: Message;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  showAvatar: boolean;
  onRetry?: (messageId: string) => void;
}

export const MessageBubble: React.FC<MessageBubbleProps> = ({
  message,
  isFirstInGroup: _isFirstInGroup,
  isLastInGroup,
  showAvatar,
  onRetry,
}) => {
  const resolveName = useContactName();
  const isOutgoing = message.direction === 'outgoing';
  const timestamp = format(parseISO(message.createdAt), 'MMM d, yyyy · h:mm a');

  return (
    <div 
      className={`message-bubble-wrapper ${isOutgoing ? 'outgoing' : 'incoming'}`}
      data-message-id={message.id}
      role="article"
      aria-label={`${isOutgoing ? 'Sent' : 'Received'} at ${timestamp}`}
      data-optimistic={message._optimistic ? 'true' : 'false'}
      data-status={message.status}
    >
      {/* Avatar (incoming only, last in group) */}
      {!isOutgoing && showAvatar && (
        <div className="message-avatar" aria-hidden="true">
          <Avatar 
            name={resolveName(message.from)} 
            size={32}
          />
        </div>
      )}
      
      {/* Spacer for outgoing */}
      {isOutgoing && showAvatar && <div className="avatar-spacer" aria-hidden="true" />}

      <div className="message-bubble-column">
        {/* Message bubble */}
        <div 
          className={`message-bubble ${message._optimistic ? 'optimistic' : ''} ${message.status === 'failed' ? 'failed' : ''}`}
          data-status={message.status}
        >
          {/* Media gallery */}
          {message.media?.length && (
            <MediaGallery 
              media={message.media} 
              maxWidth={320}
            />
          )}
          
          {/* Text content */}
          {message.text && (
            <div className="message-text" data-testid="message-text">
              {message.text}
            </div>
          )}
          
          {/* Failed state */}
          {message.status === 'failed' && onRetry && (
            <button 
              className="retry-button"
              onClick={(e) => {
                e.stopPropagation();
                onRetry(message.id);
              }}
              aria-label="Retry sending message"
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="14" height="14">
                <polyline points="1 4 1 10 7 10" />
                <polyline points="23 20 23 14 17 14" />
                <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
              </svg>
              <span>Retry</span>
            </button>
          )}
        </div>

        {/* Metadata row */}
        <div className="message-meta">
          <time
            className="message-timestamp"
            dateTime={message.createdAt}
            title={format(parseISO(message.createdAt), 'PPPP p')}
          >
            {timestamp}
          </time>
          
          {isOutgoing && (
            <StatusIcon 
              status={message.status} 
              size={14}
              ariaLabel={`Message ${message.status}`}
            />
          )}
        </div>
      </div>
    </div>
  );
};