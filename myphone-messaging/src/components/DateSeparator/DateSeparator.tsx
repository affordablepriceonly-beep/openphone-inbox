import './DateSeparator.css';

interface DateSeparatorProps {
  label: string;
}

export const DateSeparator: React.FC<DateSeparatorProps> = ({ label }) => (
  <div 
    className="date-separator" 
    role="separator"
    aria-label={label}
  >
    <span className="date-separator-line" aria-hidden="true" />
    <span className="date-separator-text">{label}</span>
    <span className="date-separator-line" aria-hidden="true" />
  </div>
);