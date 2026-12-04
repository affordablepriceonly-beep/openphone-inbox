import { useState, useRef, useEffect } from 'react';
import { PhoneNumber } from '../../api/client';
import './PhoneNumberSwitcher.css';

interface PhoneNumberSwitcherProps {
  phoneNumbers: PhoneNumber[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export const PhoneNumberSwitcher: React.FC<PhoneNumberSwitcherProps> = ({
  phoneNumbers,
  selectedId,
  onSelect,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const selected = phoneNumbers.find((p) => p.id === selectedId) ?? null;

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, []);

  return (
    <div className="phone-switcher" ref={ref}>
      <button
        className="phone-switcher-trigger"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        <span className="phone-switcher-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
            <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
          </svg>
        </span>
        <span className="phone-switcher-label">
          {selected ? selected.name || selected.number : 'Select number'}
        </span>
        <svg
          className={`phone-switcher-chevron ${open ? 'open' : ''}`}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          width="16"
          height="16"
          aria-hidden="true"
        >
          <polyline points="6 9 12 15 18 9" />
        </svg>
      </button>

      {open && (
        <ul className="phone-switcher-menu" role="listbox">
          {phoneNumbers.map((p) => (
            <li key={p.id}>
              <button
                className={`phone-switcher-option ${p.id === selectedId ? 'selected' : ''}`}
                onClick={() => {
                  onSelect(p.id);
                  setOpen(false);
                }}
                role="option"
                aria-selected={p.id === selectedId}
              >
                <span className="option-name">{p.name || 'Unnamed'}</span>
                <span className="option-number">{p.number}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};