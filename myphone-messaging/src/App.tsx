import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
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
const SELECTED_KEY_STORAGE_KEY = 'quo-selected-key';

const ENV_KEYS: { id: string; label: string }[] = [
  { id: 'key-1', label: 'Key 1' },
  { id: 'key-2', label: 'Key 2' },
  { id: 'key-3', label: 'Key 3' },
];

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

function loadSavedSelection(): KeySelection | null {
  const saved = localStorage.getItem(SELECTED_KEY_STORAGE_KEY);
  if (!saved) return null;
  const envKey = ENV_KEYS.find((k) => k.id === saved);
  if (envKey) return { type: 'env', id: saved };
  const stored = localStorage.getItem(CUSTOM_KEYS_STORAGE_KEY) || '{}';
  try {
    const customKeys: Record<string, string> = JSON.parse(stored);
    const match = Object.entries(customKeys).find(
      ([, k]) => `custom-${k.slice(-8)}` === saved,
    );
    if (match) {
      return { type: 'custom', key: match[1] };
    }
  } catch {
    // ignore corrupt storage
  }
  return null;
}

function saveSelection(selection: KeySelection | null) {
  if (!selection) {
    localStorage.removeItem(SELECTED_KEY_STORAGE_KEY);
    return;
  }
  if (selection.type === 'env') {
    localStorage.setItem(SELECTED_KEY_STORAGE_KEY, selection.id);
  } else if (selection.type === 'custom') {
    localStorage.setItem(SELECTED_KEY_STORAGE_KEY, `custom-${selection.key.slice(-8)}`);
  }
}

function clearSelection() {
  localStorage.removeItem(SELECTED_KEY_STORAGE_KEY);
  setKeySelection(null);
}

function AppContent() {
  const [keySelection, setKeySelectionState] = useState<KeySelection | null>(null);
  const queryClient = useQueryClient();

  // Initialize key selection from localStorage and sync with API client
  useEffect(() => {
    const saved = loadSavedSelection();
    if (saved) {
      setKeySelectionState(saved);
      setKeySelection(saved);
    }
  }, []);

  const statusQuery = useQuery({
    queryKey: ['api-status'],
    queryFn: api.status,
    retry: false,
    enabled: Boolean(keySelection),
  });

  // When key selection changes, sync with API client and refetch status
  useEffect(() => {
    if (keySelection) {
      setKeySelection(keySelection);
      void statusQuery.refetch();
    }
  }, [keySelection, statusQuery.refetch]);

  // Not signed in — show key selector to sign in
  if (!keySelection) {
    return (
      <main className="connection-state">
        <section>
          <h1>Connect your Dragon Phone workspace</h1>
          <p>Select or add a Dragon Phone API key to sign in.</p>
          <KeyManager
            initialSelection={null}
            onChange={(selection) => {
              if (!selection) return;
              setKeySelectionState(selection);
              saveSelection(selection);
            }}
          />
        </section>
      </main>
    );
  }

  if (statusQuery.isPending) {
    return <ConnectionState title="Connecting to Dragon Phone workspace…" />;
  }

  if (statusQuery.isError || !statusQuery.data?.configured) {
    return (
      <main className="connection-state">
        <section>
          <h1>Key not configured</h1>
          <p>
            {statusQuery.data?.configurationError ??
            'The selected key is not configured on this deployment.'}
          </p>
          <KeyManager
            initialSelection={keySelection}
            onChange={(selection) => {
              if (!selection) return;
              setKeySelectionState(selection);
              saveSelection(selection);
              void statusQuery.refetch();
            }}
          />
          <button
            type="button"
            onClick={() => {
              clearSelection();
              setKeySelectionState(null);
              queryClient.clear();
            }}
            className="connection-state__signout"
          >
            Choose a different key
          </button>
        </section>
      </main>
    );
  }

  // Signed in — show messaging app with key selector in toolbar
  return (
    <MessagingApp
      keySelection={keySelection}
      onChangeKey={(selection) => {
        if (!selection) {
          clearSelection();
          setKeySelectionState(null);
          queryClient.clear();
          return;
        }
        // Sync module-level API client key selection
        setKeySelection(selection);
        setKeySelectionState(selection);
        saveSelection(selection);
        // Refetch all data with the new key
        void statusQuery.refetch();
        queryClient.invalidateQueries({ predicate: (q) => q.queryKey[0] !== 'api-status' });
      }}
      onSignOut={() => {
        clearSelection();
        setKeySelectionState(null);
        queryClient.clear();
      }}
    />
  );
}

function MessagingApp({
  keySelection,
  onChangeKey,
  onSignOut,
}: {
  keySelection: KeySelection | null;
  onChangeKey: (selection: KeySelection | null) => void;
  onSignOut: () => void;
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
  const [refreshing, setRefreshing] = useState(false);
  const selectedPhoneNumber = phoneNumbers.find(
    (phoneNumber) => phoneNumber.id === selectedNumberId,
  ) ?? null;

  // Reset conversation state when the active key changes
  const prevKeyId = useRef<string | null>(null);
  useEffect(() => {
    const currentKeyId = keySelection?.type === 'env' ? keySelection.id : keySelection?.type === 'custom' ? `custom-${keySelection.key.slice(-8)}` : null;
    if (prevKeyId.current !== null && prevKeyId.current !== currentKeyId) {
      // Key changed — reset conversation state and mark refreshing
      setSelectedNumberId(null);
      setSelectedConversationId(null);
      setCreatedConversation(null);
      setCreatedMessage(null);
      setIsComposing(false);
      setMobileDetail(false);
      setRefreshing(true);
    }
    prevKeyId.current = currentKeyId;
  }, [keySelection]);

  // Default-select the first phone number once loaded
  useEffect(() => {
    if (!selectedNumberId && phoneNumbers.length) {
      setSelectedNumberId(phoneNumbers[0].id);
      setRefreshing(false);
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
      if (!selectedNumberId) throw new Error('Select a Dragon Phone number to load message previews.');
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
    } catch (error) {
      setSignOutError(error instanceof Error ? error.message : 'Could not notify server.');
    } finally {
      setSigningOut(false);
      // Always clear local state — sign out is local key selection
      onSignOut();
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
        <div className="messaging-toolbar__key-selector">
          <label htmlFor="active-key-select">Active Dragon Phone key</label>
          <select
            id="active-key-select"
            value={keySelection?.type === 'env' ? keySelection.id : keySelection?.type === 'custom' ? `custom-${keySelection.key.slice(-8)}` : ''}
            onChange={(e) => {
              const val = e.target.value;
              if (!val) {
                onChangeKey(null);
                return;
              }
              if (val.startsWith('key-')) {
                onChangeKey({ type: 'env', id: val });
                return;
              }
              // Custom key — look up by suffix
              const stored = localStorage.getItem(CUSTOM_KEYS_STORAGE_KEY) || '{}';
              try {
                const customKeys: Record<string, string> = JSON.parse(stored);
                const match = Object.entries(customKeys).find(
                  ([, k]) => `custom-${k.slice(-8)}` === val,
                );
                if (match) {
                  onChangeKey({ type: 'custom', key: match[1] });
                }
              } catch {
                // ignore
              }
            }}
          >
            <option value="">Select a key…</option>
            {ENV_KEYS.map((k) => (
              <option key={k.id} value={k.id}>
                {k.label} (configured)
              </option>
            ))}
            {(() => {
              try {
                const stored = localStorage.getItem(CUSTOM_KEYS_STORAGE_KEY) || '{}';
                const customKeys: Record<string, string> = JSON.parse(stored);
                return Object.entries(customKeys).map(([id, key]) => (
                  <option key={id} value={`custom-${key.slice(-8)}`}>
                    {id} ·…{key.slice(-4)}
                  </option>
                ));
              } catch {
                return [];
              }
            })()}
          </select>
          {keySelection && (
            <span className="key-selector__active-badge">
              Active: {keySelection.type === 'env' ? keySelection.id.replace('key-', 'Key ') : `Custom ·…${keySelection.key.slice(-4)}`}
            </span>
          )}
          {refreshing && (
            <span className="key-selector__refreshing">Loading…</span>
          )}
          <button
            type="button"
            onClick={() => void onSignOut()}
            disabled={signingOut}
            className="messaging-toolbar__signout"
          >
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
        {signOutError && (
          <span className="messaging-toolbar-error" role="alert">{signOutError}</span>
        )}
      </header>
      <div className={`messaging-layout ${mobileDetail ? 'mobile-detail' : ''}`}>
        <aside className="sidebar">
          <div className="sidebar__key-manager">
            <KeyManager
              initialSelection={keySelection}
              onChange={(selection) => {
                if (!selection) {
                  onChangeKey(null);
                  return;
                }
                onChangeKey(selection);
              }}
            />
          </div>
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
            <div className="sidebar-loading">No Dragon Phone numbers are available to this API key.</div>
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
