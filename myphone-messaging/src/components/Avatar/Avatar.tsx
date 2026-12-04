import './Avatar.css';

interface AvatarProps {
  name?: string;
  src?: string;
  size?: number;
}

export const Avatar: React.FC<AvatarProps> = ({ 
  name, 
  src, 
  size = 32,
}) => {
  const initials = name
    ?.split(' ')
    .map(n => n[0])
    .join('')
    .toUpperCase()
    .slice(0, 2) || '?';

  const hue = name 
    ? name.split('').reduce((acc, char) => acc + char.charCodeAt(0), 0) % 360
    : 210;

  const avatarColor = `hsl(${hue}, 70%, 45%)`;

  return (
    <div 
      className="avatar"
      style={{
        width: size,
        height: size,
        fontSize: size * 0.4,
        background: src ? 'transparent' : avatarColor,
      } as React.CSSProperties}
      role="img"
      aria-label={name || 'Unknown'}
    >
      {src ? (
        <img 
          src={src} 
          alt="" 
          style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '50%' }}
        />
      ) : (
        <span className="avatar-initials">{initials}</span>
      )}
    </div>
  );
};