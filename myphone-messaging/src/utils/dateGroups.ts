import { format, isToday, isYesterday, parseISO } from 'date-fns';
import { Message, DateGroup } from '../types/message';

export function groupMessagesByDate(messages: Message[]): DateGroup[] {
  const groups = new Map<string, Message[]>();
  
  messages.forEach((msg) => {
    const date = parseISO(msg.createdAt);
    const dateKey = format(date, 'yyyy-MM-dd');
    
    if (!groups.has(dateKey)) {
      groups.set(dateKey, []);
    }
    groups.get(dateKey)!.push({
      ...msg,
      _dateKey: dateKey,
    });
  });

  const dateGroups: DateGroup[] = [];
  let globalIndex = 0;
  
  Array.from(groups.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .forEach(([dateKey, messages]) => {
      const date = parseISO(dateKey);
      let label: string;
      
      if (isToday(date)) label = 'Today';
      else if (isYesterday(date)) label = 'Yesterday';
      else label = format(date, 'MMM d, yyyy');
      
      messages.forEach((msg, i) => {
        msg._isFirstInGroup = i === 0;
        msg._isLastInGroup = i === messages.length - 1;
        msg._nextMessageDateKey = messages[i + 1]?._dateKey;
      });
      
      dateGroups.push({
        dateKey,
        label,
        messages,
        firstMessageIndex: globalIndex,
      });
      
      globalIndex += messages.length + 1;
    });
  
  return dateGroups;
}

export function formatTimestamp(isoString: string): string {
  return format(parseISO(isoString), 'h:mm a');
}

export function formatFullDate(isoString: string): string {
  return format(parseISO(isoString), 'PPPP p');
}