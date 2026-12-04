import { Avatar } from '../Avatar/Avatar';
import { useContactName } from '../../stores/contactsContext';
import './ConversationHeader.css';

interface ConversationHeaderProps {
  conversationId: string;
  phoneNumberId: string;
  participants?: string[];
  conversationName?: string | null;
  contactPhone?: string;
  onBack?: () => void;
  onInfo?: () => void;
  onCall?: () => void;
  onVideoCall?: () => void;
}

export const ConversationHeader: React.FC<ConversationHeaderProps> = ({
  conversationId: _conversationId,
  phoneNumberId: _phoneNumberId,
  participants = [],
  conversationName,
  contactPhone,
  onBack,
  onInfo,
  onCall,
  onVideoCall,
}) => {
  const resolveName = useContactName();
  const phone = contactPhone ?? participants[0] ?? '';
  const contactName = conversationName
    || (participants.length > 1
      ? participants.map(resolveName).join(', ')
      : phone ? resolveName(phone) : 'Conversation');
  const detail = participants.length > 1
    ? `${participants.length} participants`
    : phone || 'Dragon Phone conversation';

  return (
    <header className="conversation-header" role="banner">
      {onBack && (
        <button 
          className="header-back" 
          onClick={onBack}
          aria-label="Back"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="24" height="24">
            <polyline points="15 18 9 12 15 6" />
          </svg>
        </button>
      )}

      <div className="header-main">
        <Avatar 
          name={contactName} 
          size={40}
        />
        <div className="header-info">
          <h1 className="header-name">{contactName}</h1>
          <div className="header-status">
            <span className="status-text">{detail}</span>
          </div>
        </div>
      </div>

      <div className="header-actions">
        <button 
          className="header-action" 
          onClick={onVideoCall}
          aria-label="Video call"
          disabled={!onVideoCall}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
            <polygon points="23 7 16 12 23 17 23 7" />
            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
          </svg>
        </button>
        <button 
          className="header-action" 
          onClick={onCall}
          aria-label="Voice call"
          disabled={!onCall}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
        </button>
        <button 
          className="header-action" 
          onClick={onInfo}
          aria-label="Conversation info"
          disabled={!onInfo}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
        </button>
      </div>
    </header>
  );
};