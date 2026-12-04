import { useVirtualizer } from '@tanstack/react-virtual';
import {
  useMemo,
  useRef,
  useCallback,
  useEffect,
  useLayoutEffect,
  forwardRef,
  ForwardedRef,
} from 'react';
import { DateGroup, Message, VirtualItem as AppVirtualItem } from '../../types/message';
import { DateSeparator } from '../DateSeparator/DateSeparator';
import { MessageBubble } from '../MessageBubble/MessageBubble';
import { Spinner } from '../Spinner/Spinner';
import { estimateMessageHeight, estimateDateSeparatorHeight } from '../../utils/messageHeight';
import './MessageList.css';

interface MessageListProps {
  dateGroups: DateGroup[];
  onLoadOlder: () => Promise<void>;
  hasMore: boolean;
  loadingOlder: boolean;
  loading: boolean;
  onNewMessages: () => void;
  onRetry?: (messageId: string) => void;
}

const MessageList = forwardRef<HTMLDivElement, MessageListProps>(
  (
    {
      dateGroups,
      onLoadOlder,
      hasMore,
      loadingOlder,
      loading,
      onNewMessages,
      onRetry,
    },
    ref: ForwardedRef<HTMLDivElement>
  ) => {
    const internalScrollContainerRef = useRef<HTMLDivElement>(null);
    const scrollContainerRefFinal = internalScrollContainerRef;
    const heightBeforePagination = useRef<number | null>(null);
    const previousNewestMessageId = useRef<string | null>(null);
    const wasAtBottom = useRef(true);

    const setScrollContainerRef = useCallback((element: HTMLDivElement | null) => {
      internalScrollContainerRef.current = element;
      if (typeof ref === 'function') ref(element);
      else if (ref) ref.current = element;
    }, [ref]);

    // Flatten date groups into virtual items
    const virtualItems = useMemo(() => {
      const items: AppVirtualItem[] = [];
      dateGroups.forEach((group) => {
        // Date separator
        items.push({ 
          type: 'date-separator', 
          group, 
          height: estimateDateSeparatorHeight() 
        });
        // Messages
        group.messages.forEach((msg, idx) => {
          items.push({ 
            type: 'message', 
            message: msg, 
            group,
            isFirstInGroup: idx === 0,
            isLastInGroup: idx === group.messages.length - 1,
            height: estimateMessageHeight(msg)
          });
        });
      });
      return items;
    }, [dateGroups]);

    // Handle scroll for infinite loading
    const handleScroll = useCallback(() => {
      const scrollElement = scrollContainerRefFinal.current;
      if (!scrollElement) return;

      const { scrollTop, scrollHeight, clientHeight } = scrollElement;
      const threshold = 200;
      wasAtBottom.current = scrollHeight - scrollTop - clientHeight < 100;

      // Load older messages (scrolling up)
      if (
        scrollTop <= threshold
        && hasMore
        && !loadingOlder
        && dateGroups[0]?.messages[0]?.id
      ) {
        heightBeforePagination.current = scrollHeight;
        void onLoadOlder();
      }
    }, [hasMore, loadingOlder, dateGroups, onLoadOlder]);

    useEffect(() => {
      const lastGroup = dateGroups[dateGroups.length - 1];
      const newestMessageId = lastGroup?.messages[lastGroup.messages.length - 1]?.id ?? null;
      const isNewMessage = previousNewestMessageId.current !== null
        && newestMessageId !== null
        && newestMessageId !== previousNewestMessageId.current;

      if (isNewMessage && wasAtBottom.current) onNewMessages();
      previousNewestMessageId.current = newestMessageId;
    }, [dateGroups, onNewMessages]);

    const virtualizer = useVirtualizer({
      count: virtualItems.length,
      getScrollElement: () => scrollContainerRefFinal.current,
      estimateSize: (index) => virtualItems[index]?.height ?? 50,
      overscan: 10,
      getItemKey: (index) => {
        const item = virtualItems[index];
        return item?.type === 'message' 
          ? `msg-${item.message?.id ?? index}` 
          : `date-${item?.group?.dateKey ?? index}`;
      },
      initialOffset: 0,
      scrollPaddingStart: 0,
      scrollPaddingEnd: 0,
    });

    // Attach scroll listener
    useEffect(() => {
      const element = scrollContainerRefFinal.current;
      if (!element) return;

      element.addEventListener('scroll', handleScroll, { passive: true });
      return () => element.removeEventListener('scroll', handleScroll);
    }, [handleScroll]);

    useLayoutEffect(() => {
      const element = scrollContainerRefFinal.current;
      const previousHeight = heightBeforePagination.current;
      if (!element || previousHeight === null || loadingOlder) return;

      const heightAdded = element.scrollHeight - previousHeight;
      if (heightAdded > 0) element.scrollTop += heightAdded;
      heightBeforePagination.current = null;
    }, [dateGroups, loadingOlder]);

    return (
      <div 
        className="message-list-container"
        role="log"
        aria-live="polite"
        aria-label="Message history"
      >
        {/* Load older indicator */}
        {(loading || loadingOlder) && (
          <div className="load-indicator top" aria-label="Loading older messages" role="status">
            <Spinner size="sm" />
            <span>{loading ? 'Loading messages…' : 'Loading earlier messages…'}</span>
          </div>
        )}

        <div 
          ref={setScrollContainerRef}
          className="message-list-scroll"
          style={{ height: '100%', overflowY: 'auto' }}
        >
          <div
            style={{
              height: virtualizer.getTotalSize(),
              width: '100%',
              position: 'relative',
            }}
          >
            {virtualizer.getVirtualItems().map((virtualRow) => {
              const item = virtualItems[virtualRow.index];
              if (!item) return null;
              
              if (item.type === 'date-separator' && item.group) {
                return (
                  <div
                    key={`date-${item.group.dateKey}`}
                    ref={virtualizer.measureElement}
                    data-index={virtualRow.index}
                    style={{
                      position: 'absolute',
                      top: virtualRow.start,
                      left: 0,
                      right: 0,
                    }}
                  >
                    <DateSeparator label={item.group.label} />
                  </div>
                );
              }

              if (item.type === 'message' && item.message) {
                return (
                  <MessageBubbleWrapper
                    key={`msg-${item.message.id}`}
                    measureElement={virtualizer.measureElement}
                    data-index={virtualRow.index}
                    message={item.message}
                    isFirstInGroup={item.isFirstInGroup ?? false}
                    isLastInGroup={item.isLastInGroup ?? false}
                    showAvatar={item.isLastInGroup ?? false}
                    onRetry={onRetry}
                    style={{
                      position: 'absolute',
                      top: virtualRow.start,
                      left: 0,
                      right: 0,
                    }}
                  />
                );
              }

              return null;
            })}
          </div>
        </div>

      </div>
    );
  }
);

MessageList.displayName = 'MessageList';

const MessageBubbleWrapper: React.FC<{
  measureElement: (element: HTMLDivElement | null) => void;
  'data-index': number;
  message: Message;
  isFirstInGroup: boolean;
  isLastInGroup: boolean;
  showAvatar: boolean;
  onRetry?: (messageId: string) => void;
  style: React.CSSProperties;
}> = ({
  measureElement,
  'data-index': dataIndex,
  message,
  isFirstInGroup,
  isLastInGroup,
  showAvatar,
  onRetry,
  style,
}) => (
  <div ref={measureElement} data-index={dataIndex} style={style}>
    <MessageBubble
      message={message}
      isFirstInGroup={isFirstInGroup}
      isLastInGroup={isLastInGroup}
      showAvatar={showAvatar}
      onRetry={onRetry}
    />
  </div>
);

export { MessageList };