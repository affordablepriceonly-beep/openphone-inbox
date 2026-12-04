import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import type { InfiniteData } from '@tanstack/react-query';
import { useEffect, useMemo } from 'react';
import { api } from '../api/client';
import type { Conversation, MessagesResponse } from '../api/client';
import type { Message } from '../types/message';
import { groupMessagesByDate } from '../utils/dateGroups';

const MESSAGES_PER_PAGE = 50;
const MESSAGE_REFRESH_INTERVAL_MS = 30_000;

interface MessageStream {
  direction: 'incoming' | 'outgoing';
  from?: string;
  to?: string;
  toAll?: string[];
  after: string | null;
  buffer: Message[];
  exhausted: boolean;
}

interface ThreadCursor {
  streams: MessageStream[];
}

interface MessagesPage {
  data: Message[];
  nextCursor: ThreadCursor | null;
}

interface ConversationsPage {
  data: Conversation[];
  nextCursor: string | null;
}

function updateConversationActivity(
  queryClient: ReturnType<typeof useQueryClient>,
  conversationId: string,
  lastActivityAt: string,
) {
  queryClient.setQueriesData<InfiniteData<ConversationsPage, string | null>>(
    { queryKey: ['conversations'] },
    (old) => old && ({
      ...old,
      pages: old.pages.map((page) => ({
        ...page,
        data: page.data.map((conversation) => conversation.id === conversationId
          ? { ...conversation, lastActivityAt }
          : conversation),
      })),
    }),
  );
}

function createStreams(participants: string[]): MessageStream[] {
  const uniqueParticipants = [...new Set(participants)].filter(Boolean);
  const incoming = uniqueParticipants.map((from): MessageStream => ({
    direction: 'incoming',
    from,
    after: null,
    buffer: [],
    exhausted: false,
  }));
  const outgoing: MessageStream = uniqueParticipants.length === 1
    ? {
      direction: 'outgoing',
      to: uniqueParticipants[0],
      after: null,
      buffer: [],
      exhausted: false,
    }
    : {
      direction: 'outgoing',
      toAll: uniqueParticipants,
      after: null,
      buffer: [],
      exhausted: false,
    };

  return [...incoming, outgoing];
}

async function loadMessagePage(
  conversationId: string,
  phoneNumberId: string,
  participants: string[],
  createdAt: string | null,
  cursor: ThreadCursor | null,
): Promise<MessagesPage> {
  const createdAtTimestamp = createdAt ? Date.parse(createdAt) : Number.NaN;
  const createdAtFloor = Number.isFinite(createdAtTimestamp)
    ? new Date(createdAtTimestamp - 1).toISOString()
    : undefined;
  const streams = cursor
    ? cursor.streams.map((stream) => ({ ...stream, buffer: [...stream.buffer] }))
    : createStreams(participants);

  for (const stream of streams) {
    while (stream.buffer.length === 0 && !stream.exhausted) {
      const response = await api.messages.list({
        phoneNumberId,
        limit: MESSAGES_PER_PAGE,
        after: stream.after ?? undefined,
        direction: stream.direction,
        from: stream.from,
        to: stream.to,
        toAll: stream.toAll,
        createdAt: createdAtFloor ? { gt: createdAtFloor } : undefined,
      });

      stream.after = response.nextCursor;
      stream.exhausted = response.nextCursor === null;
      stream.buffer = response.data
        .filter((message) => message.conversationId === conversationId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
  }

  const pageMessages: Message[] = [];
  const pageIds = new Set<string>();

  while (pageMessages.length < MESSAGES_PER_PAGE) {
    let newestStream: MessageStream | undefined;

    for (const stream of streams) {
      const candidate = stream.buffer[0];
      if (candidate && (
        !newestStream
        || candidate.createdAt > newestStream.buffer[0].createdAt
      )) {
        newestStream = stream;
      }
    }

    if (!newestStream) break;

    const message = newestStream.buffer.shift();
    if (message && !pageIds.has(message.id)) {
      pageIds.add(message.id);
      pageMessages.push(message);
    }
  }

  const hasMore = streams.some((stream) => stream.buffer.length > 0 || !stream.exhausted);
  return {
    data: pageMessages,
    nextCursor: hasMore ? { streams } : null,
  };
}

async function loadRecentMessages(
  conversationId: string,
  phoneNumberId: string,
  participants: string[],
  createdAt: string | null,
): Promise<MessagesPage> {
  const messages = new Map<string, Message>();
  let cursor: ThreadCursor | null = null;

  do {
    const page = await loadMessagePage(
      conversationId,
      phoneNumberId,
      participants,
      createdAt,
      cursor,
    );
    page.data.forEach((message) => messages.set(message.id, message));
    cursor = page.nextCursor;
  } while (cursor);

  return { data: [...messages.values()], nextCursor: null };
}

export function useMessages(
  conversationId: string,
  phoneNumberId: string,
  participants: string[],
  conversationCreatedAt: string | null,
  initialMessage?: Message,
) {
  const queryClient = useQueryClient();
  const participantList = useMemo(
    () => [...new Set(participants)].filter(Boolean),
    [participants],
  );
  const participantKey = [...participantList].sort().join(',');
  const queryKey = useMemo(
    () => ['messages', conversationId, phoneNumberId, participantKey] as const,
    [conversationId, phoneNumberId, participantKey],
  );
  const latestQueryKey = useMemo(
    () => ['latest-messages', conversationId, phoneNumberId, participantKey] as const,
    [conversationId, phoneNumberId, participantKey],
  );

  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    isPending,
    error: queryError,
    refetch,
  } = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) => loadMessagePage(
      conversationId,
      phoneNumberId,
      participantList,
      conversationCreatedAt,
      pageParam,
    ),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: null as ThreadCursor | null,
    initialData: initialMessage
      ? {
        pages: [{
          data: [initialMessage],
          nextCursor: { streams: createStreams(participantList) },
        }],
        pageParams: [null],
      }
      : undefined,
    staleTime: 30_000,
    gcTime: 10 * 60 * 1000,
    enabled: Boolean(conversationId && phoneNumberId && participantList.length),
  });

  const newestServerMessageAt = useMemo(() => {
    const newestPage = data?.pages[0]?.data ?? [];
    return newestPage.find((message) => !message._optimistic)?.createdAt
      ?? conversationCreatedAt;
  }, [conversationCreatedAt, data]);
  const latestCreatedAt = newestServerMessageAt
    ? new Date(Math.max(
      Date.parse(conversationCreatedAt ?? newestServerMessageAt),
      Date.parse(newestServerMessageAt),
    ) - 1).toISOString()
    : null;

  const latestQuery = useQuery({
    queryKey: latestQueryKey,
    queryFn: () => loadRecentMessages(
      conversationId,
      phoneNumberId,
      participantList,
      latestCreatedAt,
    ),
    enabled: false,
    staleTime: 0,
    retry: 1,
  });

  useEffect(() => {
    if (!data) return;

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void latestQuery.refetch();
      }
    }, MESSAGE_REFRESH_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [Boolean(data), latestQuery.refetch]);

  useEffect(() => {
    const latestPage = latestQuery.data;
    if (!latestPage) return;

    queryClient.setQueryData<InfiniteData<MessagesPage, ThreadCursor | null>>(
      queryKey,
      (old) => {
        if (!old?.pages.length) return old;

        const existingPage = old.pages[0];
        const newestMessages = new Map<string, Message>();
        [...latestPage.data, ...existingPage.data.filter((message) => message._optimistic)]
          .forEach((message) => newestMessages.set(message.id, message));
        const mergedMessages = [...newestMessages.values()]
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const firstPageMessages = mergedMessages.slice(0, MESSAGES_PER_PAGE);
        const overflowMessages = mergedMessages.slice(MESSAGES_PER_PAGE);
        const pages = old.pages.map((page, index) => index === 0
          ? {
            ...page,
            data: firstPageMessages,
            nextCursor: page.nextCursor,
          }
          : page);

        if (overflowMessages.length) {
          if (pages.length > 1) {
            const olderPageMessages = new Map<string, Message>();
            [...overflowMessages, ...pages[1].data]
              .forEach((message) => olderPageMessages.set(message.id, message));
            pages[1] = {
              ...pages[1],
              data: [...olderPageMessages.values()]
                .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
            };
          } else {
            pages.push({
              data: overflowMessages,
              nextCursor: existingPage.nextCursor,
            });
          }
        }

        return {
          ...old,
          pages,
        };
      },
    );
  }, [latestQuery.data, queryClient, queryKey]);

  const messages = useMemo(
    () => {
      const uniqueMessages = new Map<string, Message>();
      data?.pages.forEach((page) => {
        page.data.forEach((message) => {
          if (!uniqueMessages.has(message.id)) uniqueMessages.set(message.id, message);
        });
      });
      return [...uniqueMessages.values()]
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    [data],
  );
  const dateGroups = useMemo(
    () => groupMessagesByDate(messages),
    [messages],
  );

  const sendMutation = useMutation({
    mutationFn: (content: string) => api.messages.send({
      content,
      from: phoneNumberId,
      to: participantList,
    }),
    onMutate: async (content) => {
      await queryClient.cancelQueries({ queryKey });
      const previousData = queryClient.getQueryData<
        InfiniteData<MessagesPage, ThreadCursor | null>
      >(queryKey);
      const optimisticId = `temp-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const optimisticMessage: Message = {
        id: optimisticId,
        conversationId,
        direction: 'outgoing',
        from: phoneNumberId,
        to: participantList,
        text: content,
        status: 'queued',
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
        _optimistic: true,
      };

      queryClient.setQueryData<InfiniteData<MessagesPage, ThreadCursor | null>>(
        queryKey,
        (old) => old && ({
          ...old,
          pages: old.pages.map((page, index) => index === 0
            ? { ...page, data: [optimisticMessage, ...page.data] }
            : page),
        }),
      );

      return { previousData, optimisticId };
    },
    onError: (_error, _content, context) => {
      if (context?.previousData) queryClient.setQueryData(queryKey, context.previousData);
    },
    onSuccess: (response, _content, context) => {
      queryClient.setQueryData<InfiniteData<MessagesPage, ThreadCursor | null>>(
        queryKey,
        (old) => old && ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: page.data.map((message) => message.id === context?.optimisticId
              ? response.data
              : message),
          })),
        }),
      );
      queryClient.setQueryData<MessagesResponse>(
        ['inbox-latest-messages', phoneNumberId],
        (old) => old && ({
          ...old,
          data: [response.data, ...old.data.filter((message) => message.id !== response.data.id)]
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .slice(0, MESSAGES_PER_PAGE),
        }),
      );
      updateConversationActivity(
        queryClient,
        conversationId,
        response.data.createdAt,
      );
    },
  });

  const retryMutation = useMutation({
    mutationFn: (messageId: string) => api.messages.retry(messageId),
    onSuccess: (response) => {
      queryClient.setQueryData<InfiniteData<MessagesPage, ThreadCursor | null>>(
        queryKey,
        (old) => old && ({
          ...old,
          pages: old.pages.map((page) => ({
            ...page,
            data: page.data.map((message) => message.id === response.data.id
              ? response.data
              : message),
          })),
        }),
      );
    },
  });

  const refreshMessages = async () => {
    sendMutation.reset();
    retryMutation.reset();
    if (queryError) return isFetchNextPageError ? fetchNextPage() : refetch();
    return latestQuery.refetch();
  };

  return {
    messages,
    dateGroups,
    hasMore: hasNextPage,
    loading: isPending,
    loadingOlder: isFetchingNextPage,
    loadOlder: () => fetchNextPage(),
    sendMessage: sendMutation.mutateAsync,
    retryMessage: retryMutation.mutateAsync,
    sending: sendMutation.isPending,
    error: sendMutation.error ?? retryMutation.error ?? queryError ?? latestQuery.error,
    refetch: refreshMessages,
  };
}

export function useConversations(phoneNumberId?: string, enabled = true) {
  return useInfiniteQuery({
    queryKey: ['conversations', phoneNumberId],
    queryFn: ({ pageParam }) => api.conversations.list({
      phoneNumberId,
      limit: 50,
      sort: 'updatedAt:desc',
      after: pageParam ?? undefined,
    }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
    initialPageParam: null as string | null,
    staleTime: 60_000,
    enabled,
  });
}
