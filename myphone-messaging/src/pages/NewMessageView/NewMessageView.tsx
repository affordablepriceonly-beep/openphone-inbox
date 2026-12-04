import { useState } from 'react';
import { api } from '../../api/client';
import type { PhoneNumber } from '../../api/client';
import { MessageInput } from '../../components/MessageInput/MessageInput';
import type { Message } from '../../types/message';
import './NewMessageView.css';

interface NewMessageViewProps {
  phoneNumber: PhoneNumber;
  onCancel: () => void;
  onCreated: (message: Message, recipient: string, phoneNumberId: string) => void;
}

export function NewMessageView({
  phoneNumber,
  onCancel,
  onCreated,
}: NewMessageViewProps) {
  const [recipient, setRecipient] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSend = async (content: string) => {
    const normalizedRecipient = normalizePhoneNumber(recipient);
    if (!normalizedRecipient) {
      const validationError = new Error('Enter a phone number in international format, such as +14155550134.');
      setError(validationError.message);
      throw validationError;
    }

    setError(null);
    setSending(true);
    try {
      const response = await api.messages.send({
        content,
        from: phoneNumber.id,
        to: [normalizedRecipient],
      });
      onCreated(response.data, normalizedRecipient, phoneNumber.id);
    } catch (sendError) {
      setError(sendError instanceof Error ? sendError.message : 'Could not send this message.');
      throw sendError;
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="new-message-view" aria-label="New message">
      <header className="new-message-header">
        <div>
          <h1>New message</h1>
          <p>From {phoneNumber.name || phoneNumber.number}</p>
        </div>
        <button type="button" onClick={onCancel}>Cancel</button>
      </header>

      <div className="new-message-recipient">
        <label htmlFor="new-message-recipient">To</label>
        <input
          id="new-message-recipient"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          autoFocus
          placeholder="+14155550134"
          value={recipient}
          onChange={(event) => {
            setRecipient(event.target.value);
            setError(null);
          }}
        />
        <p>Enter a recipient’s number with country code.</p>
      </div>

      {error && <div className="new-message-error" role="alert">{error}</div>}

      <div className="new-message-spacer" aria-hidden="true" />
      <MessageInput
        onSend={handleSend}
        disabled={sending || !recipient.trim()}
        placeholder="Write your message..."
        maxLength={1600}
      />
    </section>
  );
}

function normalizePhoneNumber(value: string): string | null {
  const normalized = value.trim().replace(/[\s().-]/g, '');
  return /^\+[1-9]\d{6,14}$/.test(normalized) ? normalized : null;
}
