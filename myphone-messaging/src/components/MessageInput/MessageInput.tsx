import { useState, useRef, useEffect, useCallback } from 'react';
import './MessageInput.css';

interface MessageInputProps {
  onSend: (content: string) => Promise<void>;
  disabled?: boolean;
  placeholder?: string;
  maxLength?: number;
  onHeightChange?: (height: number) => void;
}

export const MessageInput: React.FC<MessageInputProps> = ({
  onSend,
  disabled = false,
  placeholder = 'Type a message...',
  maxLength = 1600,
  onHeightChange,
}) => {
  const [value, setValue] = useState('');
  const [height, setHeight] = useState(44);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const adjustHeight = useCallback(() => {
    const textarea = textareaRef.current;
    if (!textarea) return;
    
    textarea.style.height = 'auto';
    const newHeight = Math.min(Math.max(textarea.scrollHeight, 44), 148);
    textarea.style.height = `${newHeight}px`;
    setHeight(newHeight);
    onHeightChange?.(newHeight);
  }, [onHeightChange]);

  useEffect(() => {
    adjustHeight();
  }, [value, adjustHeight]);

  const handleChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const newValue = e.target.value;
    if (newValue.length <= maxLength) {
      setValue(newValue);
    }
  };

  const handleSend = useCallback(async () => {
    const content = value.trim();
    if (!content || disabled) return;

    try {
      await onSend(content);
      setValue('');
    } catch {
      // The conversation view displays the send error.
    }
  }, [value, disabled, onSend]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      void handleSend();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pastedText = e.clipboardData.getData('text');
    const remainingSpace = maxLength - value.length;
    if (pastedText.length > remainingSpace) {
      e.preventDefault();
      setValue(value + pastedText.slice(0, remainingSpace));
    }
  };

  return (
    <div className="message-input-container">
      <div className="message-input-wrapper">
        <textarea
          ref={textareaRef}
          className="message-input"
          value={value}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          placeholder={placeholder}
          disabled={disabled}
          rows={1}
          spellCheck={true}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="sentences"
          aria-label="Message input"
          aria-describedby="char-count"
          style={{ height: `${height}px` }}
        />
        <div className="message-input-actions">
          <button
            type="button"
            className="send-button"
            onClick={() => void handleSend()}
            disabled={!value.trim() || disabled}
            aria-label="Send message"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="24" height="24">
              <line x1="22" y1="2" x2="11" y2="13" />
              <polygon points="22 2 15 22 11 13 2 9 22 2" />
            </svg>
          </button>
        </div>
      </div>
      <div id="char-count" className="char-count" aria-live="polite">
        {value.length}/{maxLength}
      </div>
    </div>
  );
};