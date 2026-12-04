import './StatusIcon.css';

type MessageStatus = 'queued' | 'sent' | 'delivered' | 'undelivered' | 'received' | 'failed';

interface StatusIconProps {
  status: MessageStatus;
  size?: number;
  className?: string;
  ariaLabel?: string;
}

const statusIcons: Record<MessageStatus, JSX.Element> = {
  queued: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M12 6v6l4 2" />
    </svg>
  ),
  sent: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  delivered: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  undelivered: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  ),
  received: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <polyline points="22 4 12 14.01 9 11.01" />
    </svg>
  ),
  failed: (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <line x1="15" y1="9" x2="9" y2="15" />
      <line x1="9" y1="9" x2="15" y2="15" />
    </svg>
  ),
};

const statusColors: Record<MessageStatus, string> = {
  queued: '#8e8e93',
  sent: '#8e8e93',
  delivered: '#8e8e93',
  undelivered: '#ff9500',
  received: '#34c759',
  failed: '#ff3b30',
};

export const StatusIcon: React.FC<StatusIconProps> = ({ 
  status, 
  size = 14, 
  className = '',
  ariaLabel,
}) => (
  <span
    className={`status-icon ${className}`}
    style={{ 
      width: size, 
      height: size,
      color: statusColors[status],
    }}
    role="img"
    aria-label={ariaLabel || `Message ${status}`}
  >
    {statusIcons[status]}
  </span>
);