import './Spinner.css';

interface SpinnerProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const sizeMap = {
  sm: 16,
  md: 24,
  lg: 32,
};

export const Spinner: React.FC<SpinnerProps> = ({ size = 'md', className = '' }) => (
  <div 
    className={`spinner ${className}`}
    style={{ 
      width: sizeMap[size], 
      height: sizeMap[size],
    } as React.CSSProperties}
    role="status"
    aria-label="Loading"
  >
    <svg viewBox="0 0 50 50" style={{ width: '100%', height: '100%' }}>
      <circle
        cx="25"
        cy="25"
        r="20"
        fill="none"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
        strokeDasharray="90 150"
        className="spinner-circle"
      />
    </svg>
  </div>
);