import { useState, useEffect, useMemo } from 'react';
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { api, setKeySelection, type KeySelection } from './api/client';
import type { Conversation, MessagesResponse } from './api/client';
import { ConversationView } from './pages/ConversationView/ConversationView';
import { NewMessageView } from './pages/NewMessageView/NewMessageView';
import { ConversationList } from './components/ConversationList/ConversationList';
import { PhoneNumberSwitcher } from './components/PhoneNumberSwitcher/PhoneNumberSwitcher';
import { KeyManager } from './components/KeyManager/KeyManager';
import type { Message } from './types/message';
import { usePhoneNumbers } from './hooks/usePhoneNumbers';
import { useConversations } from './hooks/useMessages';
import './styles/globals.css';
import './styles/layout.css';

const CUSTOM_KEYS_STORAGE_KEY = 'quo-custom-keys';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
const EMPTY_MESSAGES: Message[] = [];

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AppContent />
    </QueryClientProvider>
  );
}

const ENV_KEYS: { id: string; label: string }[] = [
  { id: 'key-1', label: 'Key 1' },
  { id: 'key-2', label: 'Key 2' },
  { id: 'key-3', label: 'Key 3' },
];

function AppContent() {
  const [keySelection, setKeySelectionState] = useState<KeySelection>(null);

  // Initialize key selection from localStorage and sync with API client
  useEffect(() => {
    const saved = localStorage.getItem('quo-selected-key');
    if (saved) {
      const envKey = ENV_KEYS.find((k) => k.id === saved);
      if (envKey) {
        setKeySelectionState({ type: 'env', id: saved });
        setKeySelection({ type: 'env', id: saved });
        return;
      }
      const stored = localStorage.getItem(CUSTOM_KEYS_STORAGE_KEY) || '{}';
      const customKeys: Record<string, string> = JSON.parse(stored);
      if (customKeys[saved]) {
        const selection: KeySelection = { type: 'custom', key: customKeys[saved] };
        setKeySelectionState(selection);
        setKeySelection(selection);
      }
    }
  }, []);

  const statusQuery = useQuery({
    queryKey: ['api-status'],
    queryFn: api.status,
    retry: false,
  });

  if (statusQuery.isPending) {
    return <ConnectionState title="Connecting to local Quo bridge…" />;
  }

  if (statusQuery.isError) {
    return (
      <ConnectionState
        title="Local app server is unavailable"
        detail={statusQuery.error.message}
        action={<button onClick={() => void statusQuery.refetch()}>Retry</button>}
      />
    );
  }

  if (!statusQuery.data.configured) {
    return (
      <ConnectionState
        title="Connect your Quo workspace"
        detail={statusQuery.data.configurationError
          ?? 'Select or add a Quo API key to connect your workspace.'}
        action={
          <KeyManager
            initialSelection={keySelection}
            onChange={(selection) => {
              setKeySelectionState(selection);
              setKeySelection(selection);
              void statusQuery.refetch();
            }}
          />
        }
      />
    );
  }

  return (
    <div>
      <KeyManager
        initialSelection={keySelection}
        onChange={(selection) => {
          setKeySelectionState(selection);
          setKeySelection(selection);
          void statusQuery.refetch();
        }}
      />
      <MessagingApp onCheckSignedOut={async () => (
        (await statusQuery.refetch()).data?.configured === false
      )} />
    </div>
  );
}

function QuoKeySetup({
  onCheckConnection,
}: {
  onCheckConnection: () => Promise<boolean>;
}) {
  const [apiKey, setApiKey] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSaving(true);

    try {
      await api.configure(apiKey);
      setApiKey('');
      setSaved(true);

      for (let attempt = 0; attempt < 20; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 500));
        if (await onCheckConnection()) return;
      }

      setError('The key was saved, but the local server did not reconnect. Restart it and reload this page.');
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : 'Could not save the key locally.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="setup-instructions" onSubmit={(event) => void handleSubmit(event)}>
      <label htmlFor="quo-api-key">Quo API key</label>
      <input
        id="quo-api-key"
        type="password"
        value={apiKey}
        onChange={(event) => setApiKey(event.target.value)}
        autoComplete="off"
        autoCapitalize="none"
        spellCheck={false}
        required
      />
      <p>
        The key is sent only to this computer&apos;s local server, saved in
        <code> .env.local </code>
        with owner-only permissions, and used by the server for Quo requests.
        It is not stored in browser storage.
      </p>
      {error && <p className="setup-error" role="alert">{error}</p>}
      {saved && !error && (
        <p role="status">Key saved. Waiting for the local server to reconnect&hellip;</p>
      )}
      <button type="submit" disabled={saving || !apiKey.trim()}>
        {saving ? 'Connecting…' : 'Connect'}
      </button>
    </form>
  );
}

function MessagingApp({
  onCheckSignedOut,
}: {
  onCheckSignedOut: () => Promise<boolean>;
}) {
  const queryClient = useQueryClient();
  const {
    phoneNumbers,
    isLoading: loadingNumbers,
    error: phoneNumberError,
    refetch: refetchPhoneNumbers,
  } = usePhoneNumbers();
  const [selectedNumberId, setSelectedNumberId] = useState<string | null>(null);
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);
  const [mobileDetail, setMobileDetail] = useState(false);
  const [isComposing, setIsComposing] = useState(false);
  const [createdConversation, setCreatedConversation] = useState<Conversation | null>(null);
  const [createdMessage, setCreatedMessage] = useState<Message | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [signOutError, setSignOutError] = useState<string | null>(null);
  const selectedPhoneNumber = phoneNumbers.find(
    (phoneNumber) => phoneNumber.id === selectedNumberId,
  ) ?? null;

  // Default-select the first phone number once loaded
  useEffect(() => {
    if (!selectedNumberId && phoneNumbers.length) {
      setSelectedNumberId(phoneNumbers[0].id);
    }
  }, [phoneNumbers, selectedNumberId]);

  const {
    data: convData,
    isLoading: loadingConversations,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    error: conversationsError,
    refetch: refetchConversations,
  } = useConversations(selectedNumberId ?? undefined, Boolean(selectedNumberId));

  const latestMessagesQuery = useQuery({
    queryKey: ['inbox-latest-messages', selectedNumberId],
    queryFn: () => {
      if (!selectedNumberId) throw new Error('Select a Quo phone number to load message previews.');
      return api.messages.list({
        phoneNumberId: selectedNumberId,
        limit: 50,
      });
    },
    enabled: Boolean(selectedNumberId),
    staleTime: 30_000,
    refetchInterval: 30_000,
    refetchIntervalInBackground: false,
  });

  const conversations = useMemo(
    () => {
      const byId = new Map(
        (convData?.pages.flatMap((page) => page.data) ?? [])
          .map((conversation) => [conversation.id, conversation]),
      );
      if (
        createdConversation
        && createdConversation.phoneNumberId === selectedNumberId
        && !byId.has(createdConversation.id)
      ) {
        byId.set(createdConversation.id, createdConversation);
      }
      return [...byId.values()].sort((a, b) => (
        b.lastActivityAt ?? b.createdAt ?? ''
      ).localeCompare(a.lastActivityAt ?? a.createdAt ?? ''));
    },
    [convData, createdConversation, selectedNumberId]
  );

  // Default-select the first conversation
  useEffect(() => {
    if (!selectedConversationId && conversations.length) {
      setSelectedConversationId(conversations[0].id);
    }
  }, [conversations, selectedConversationId]);

  const selectedContactPhone = useMemo(() => {
    const conv = conversations.find((c) => c.id === selectedConversationId);
    return conv?.participants[0];
  }, [conversations, selectedConversationId]);
  const selectedConversation = conversations.find(
    (conversation) => conversation.id === selectedConversationId,
  );

  const handleSelectConversation = (id: string) => {
    setSelectedConversationId(id);
    setIsComposing(false);
    setMobileDetail(true);
  };

  const handleBack = () => {
    setIsComposing(false);
    setMobileDetail(false);
  };

  const handleSignOut = async () => {
    setSigningOut(true);
    setSignOutError(null);
    try {
      await api.signout();
      for (let attempt = 0; attempt < 20; attempt += 1) {
        await new Promise((resolve) => window.setTimeout(resolve, 500));
        if (await onCheckSignedOut()) {
          queryClient.removeQueries({
            predicate: (query) => query.queryKey[0] !== 'api-status',
          });
          return;
        }
      }
      throw new Error('The key was removed, but the local server did not restart. Restart it and reload this page.');
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not sign out.');
    } finally {
      setSigningOut(false);
    }
  };

  const handleConversationCreated = (
    message: Message,
    recipient: string,
    phoneNumberId: string,
  ) => {
    const conversation: Conversation = {
      id: message.conversationId,
      phoneNumberId,
      participants: [recipient],
      createdAt: message.createdAt,
      lastActivityAt: message.createdAt,
      name: null,
    };
    setCreatedConversation(conversation);
    setCreatedMessage(message);
    setSelectedNumberId(phoneNumberId);
    queryClient.setQueryData<MessagesResponse>(
      ['inbox-latest-messages', phoneNumberId],
      (old) => old && ({
        ...old,
        data: [message, ...old.data.filter((item) => item.id !== message.id)]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
          .slice(0, 50),
      }),
    );
    setSelectedConversationId(conversation.id);
    setIsComposing(false);
    setMobileDetail(true);
    void refetchConversations();
  };

  return (
    <div className="messaging-app-shell">
      <header className="messaging-toolbar">
        {signOutError && (
          <span className="messaging-toolbar-error" role="alert">{signOutError}</span>
        )}
        <button
          type="button"
          className="messaging-toolbar-signout"
          onClick={() => void handleSignOut()}
          disabled={signingOut}
        >
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </header>
      <div className={`messaging-layout ${mobileDetail ? 'mobile-detail' : ''}`}>
        <aside className="sidebar">
          <PhoneNumberSwitcher
            phoneNumbers={phoneNumbers}
            selectedId={selectedNumberId}
            onSelect={(id) => {
              setSelectedNumberId(id);
              setSelectedConversationId(null);
              setCreatedConversation(null);
              setCreatedMessage(null);
              setIsComposing(false);
            }}
          />
          <div className="sidebar-compose">
            <button
              type="button"
              className="sidebar-new-message"
              onClick={() => {
                setIsComposing(true);
                setMobileDetail(true);
              }}
              disabled={!selectedPhoneNumber}
            >
              <span aria-hidden="true">+</span>
              New message
            </button>
          </div>
          {loadingNumbers ? (
            <div className="sidebar-loading">Loading numbers&hellip;</div>
          ) : phoneNumberError ? (
            <div className="sidebar-loading" role="alert">
              <p>{phoneNumberError.message}</p>
              <button type="button" onClick={() => void refetchPhoneNumbers()}>Retry</button>
            </div>
          ) : phoneNumbers.length === 0 ? (
            <div className="sidebar-loading">No Quo phone numbers are available to this API key.</div>
          ) : conversationsError ? (
            <div className="sidebar-loading" role="alert">
              <p>{conversationsError.message}</p>
              <button type="button" onClick={() => void refetchConversations()}>Retry</button>
            </div>
          ) : (
            <>
              {latestMessagesQuery.error && (
                <div className="sidebar-loading" role="alert">
                  Message previews unavailable: {latestMessagesQuery.error.message}
                </div>
              )}
              <ConversationList
                conversations={conversations}
                latestMessages={latestMessagesQuery.data?.data ?? EMPTY_MESSAGES}
                selectedId={selectedConversationId}
                onSelect={handleSelectConversation}
                isLoading={loadingConversations}
                loadingMore={isFetchingNextPage}
                hasMore={!!hasNextPage}
                onLoadMore={() => fetchNextPage()}
              />
            </>
          )}
        </aside>

        <main className="detail">
          {isComposing && selectedPhoneNumber ? (
            <NewMessageView
              phoneNumber={selectedPhoneNumber}
              onCancel={handleBack}
              onCreated={handleConversationCreated}
            />
          ) : selectedConversationId && selectedNumberId ? (
            <ConversationView
              conversationId={selectedConversationId}
              phoneNumberId={selectedNumberId}
              conversationCreatedAt={selectedConversation?.createdAt ?? null}
              participants={selectedConversation?.participants
                ?? (selectedContactPhone ? [selectedContactPhone] : [])}
              conversationName={selectedConversation?.name}
              initialMessage={selectedConversationId === createdConversation?.id
                ? createdMessage ?? undefined
                : undefined}
              onBack={handleBack}
            />
          ) : (
            <div className="detail-empty">
              <p>Select a conversation</p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

function ConnectionState({
  title,
  detail,
  action,
}: {
  title: string;
  detail?: string;
  action?: React.ReactNode;
}) {
  return (
    <main className="connection-state">
      <section>
        <h1>{title}</h1>
        {detail && <p>{detail}</p>}
        {action}
      </section>
    </main>
  );
}

export default App;