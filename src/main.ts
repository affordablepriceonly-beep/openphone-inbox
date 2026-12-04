const PAGE_SIZE = 50;
const OVERSCAN = 8;
const TOTAL_DEMO_MESSAGES = 8000;
const LOAD_THRESHOLD = 220;
const JUMP_THRESHOLD = 180;

interface Message {
  id: string;
  cursor: number | null;
  direction: 'incoming' | 'outgoing';
  text: string;
  createdAt: string;
  status: 'sent' | 'delivered' | 'received';
}

interface PageResult {
  data: Message[];
  nextCursor: string | null;
}

const formatter = new Intl.DateTimeFormat(undefined, {
  year: 'numeric',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
  second: '2-digit',
});

const dateGroupFormatter = new Intl.DateTimeFormat(undefined, {
  month: 'short',
  day: 'numeric',
  year: 'numeric',
});

const scrollElement = document.querySelector<HTMLDivElement>('#message-scroll');
const messageList = document.querySelector<HTMLDivElement>('#message-list');
const jumpButton = document.querySelector<HTMLButtonElement>('#jump-latest');
const composer = document.querySelector<HTMLFormElement>('#composer');
const messageInput = document.querySelector<HTMLTextAreaElement>('#message-input');
const sendButton = document.querySelector<HTMLButtonElement>('.send-button');
const characterCount = document.querySelector<HTMLSpanElement>('#character-count');
const toast = document.querySelector<HTMLDivElement>('#toast');
const conversationSearch = document.querySelector<HTMLInputElement>('#conversation-search');
const conversationList = document.querySelector<HTMLDivElement>('#conversation-list');
const tabButtons = document.querySelectorAll<HTMLButtonElement>('.tab');
const mobileMenu = document.querySelector<HTMLButtonElement>('.mobile-menu');
const inboxPanel = document.querySelector<HTMLDivElement>('.inbox-panel');
const detailsToggle = document.querySelector<HTMLButtonElement>('.details-toggle');
const detailsDrawer = document.querySelector<HTMLDivElement>('.details-drawer');
const detailsClose = document.querySelector<HTMLButtonElement>('.details-close');
const detailsBackdrop = document.querySelector<HTMLDivElement>('.details-backdrop');
const railToggle = document.querySelector<HTMLButtonElement>('.rail-toggle');
const rail = document.querySelector<HTMLNavElement>('.rail');
const threadContactName = document.querySelector<HTMLHeadingElement>('#thread-contact-name');
const threadContactNumber = document.querySelector<HTMLParagraphElement>('#thread-contact-number');
const threadContactAvatar = document.querySelector<HTMLSpanElement>('.thread-person .contact-avatar');
const threadContext = document.querySelector<HTMLDivElement>('.thread-context');
const sendingNumberButton = document.querySelector<HTMLButtonElement>('#sending-number');

if (!scrollElement || !messageList || !jumpButton || !composer || !messageInput || !sendButton || !characterCount || !toast || !conversationSearch || !conversationList || !mobileMenu || !inboxPanel || !detailsToggle || !detailsDrawer || !detailsClose || !detailsBackdrop || !railToggle || !rail || !threadContactName || !threadContactNumber || !threadContactAvatar || !threadContext || !sendingNumberButton) {
  throw new Error('Required DOM elements not found');
}

const olderStatus = document.createElement('div');
olderStatus.className = 'loading-older';
olderStatus.textContent = 'Loading earlier messages…';
olderStatus.hidden = true;
olderStatus.setAttribute('aria-live', 'polite');
olderStatus.setAttribute('aria-atomic', 'true');

interface Conversation {
  name: string;
  number: string;
  status: 'open' | 'done';
  avatar: string;
  initials: string;
  preview: string;
  time: string;
  unread?: number;
  sendingNumber: string;
}

const conversations: Conversation[] = [
  { name: 'Olivia Chen', number: '+1 (415) 555-0182', status: 'open', avatar: 'avatar-lilac', initials: 'OC', preview: 'That works perfectly, thank you!', time: '10:42 AM', unread: 1, sendingNumber: 'Studio · (415) 555-0100' },
  { name: 'Marcus Reed', number: '+1 (212) 555-0134', status: 'open', avatar: 'avatar-peach', initials: 'MR', preview: 'Could you send over the updated quote?', time: '9:18 AM', sendingNumber: 'Sales · (212) 555-0198' },
  { name: 'Harbor & Pine', number: '+1 (206) 555-0141', status: 'done', avatar: 'avatar-mint', initials: 'HP', preview: "You: We'll have the first draft ready...", time: 'Yesterday', sendingNumber: 'Studio · (415) 555-0100' },
  { name: 'Nina Patel', number: '+1 (650) 555-0127', status: 'open', avatar: 'avatar-blue', initials: 'NP', preview: "Thanks! I'll check with the team.", time: 'Yesterday', unread: 2, sendingNumber: 'Support · (650) 555-0106' },
  { name: 'Elliot James', number: '+1 (323) 555-0173', status: 'done', avatar: 'avatar-yellow', initials: 'EJ', preview: 'Are we still on for Thursday?', time: 'Tue', sendingNumber: 'Sales · (212) 555-0198' },
  { name: 'Sofia Alvarez', number: '+1 (310) 555-0192', status: 'open', avatar: 'avatar-rose', initials: 'SA', preview: 'Photo attached', time: 'Mon', sendingNumber: 'Studio · (415) 555-0100' },
  { name: 'Theo & Co.', number: '+1 (503) 555-0166', status: 'done', avatar: 'avatar-slate', initials: 'TC', preview: 'You: Absolutely, I\'ll take care of it.', time: 'Mon', sendingNumber: 'Support · (650) 555-0106' },
];

let messages: Message[] = [];
let loadingOlder = false;
let hasOlder = true;
let renderQueued = false;
let toastTimer: ReturnType<typeof setTimeout>;
let scrollRaf: number | null = null;
let isAtBottom = true;
let pullToRefreshActive = false;
let pullStartY = 0;
let currentTab = 'open';
let selectedConversation: Conversation | null = conversations[0];
const measuredHeights = new Map<string, number>();
const observedRows = new ResizeObserver((entries) => {
  let changed = false;
  for (const entry of entries) {
    const id = entry.target.dataset.messageId;
    const height = entry.borderBoxSize?.[0]?.blockSize ?? entry.contentRect.height;
    if (id && Math.abs((measuredHeights.get(id) ?? 0) - height) > 1) {
      measuredHeights.set(id, height);
      changed = true;
    }
  }
  if (changed) queueRender();
});

function filterConversations(): void {
  const cards = conversationList.querySelectorAll<HTMLButtonElement>('.conversation-card');
  cards.forEach((card) => {
    const status = card.dataset.status;
    const matches = currentTab === 'all' || status === currentTab;
    card.hidden = !matches;
    card.setAttribute('aria-hidden', String(!matches));
  });
}

function selectConversation(conversation: Conversation): void {
  selectedConversation = conversation;
  
  // Update conversation list selection
  const cards = conversationList.querySelectorAll<HTMLButtonElement>('.conversation-card');
  cards.forEach((c) => {
    c.classList.remove('is-current');
    c.setAttribute('aria-selected', 'false');
  });
  const selectedCard = conversationList.querySelector<HTMLButtonElement>(`[data-name="${conversation.name}"]`);
  selectedCard?.classList.add('is-current');
  selectedCard?.setAttribute('aria-selected', 'true');

  // Update thread panel
  threadContactName.textContent = conversation.name;
  threadContactNumber.textContent = `${conversation.number} · ${conversation.sendingNumber}`;
  threadContactAvatar.className = `contact-avatar ${conversation.avatar}`;
  threadContactAvatar.textContent = conversation.initials;
  threadContext.innerHTML = `<span class="context-icon">✦</span><span>Conversation with <strong>${conversation.name}</strong></span><span class="context-spacer"></span><span class="context-number">via ${conversation.sendingNumber}</span>`;

  // Update composer sending number
  if (sendingNumberButton) {
    sendingNumberButton.innerHTML = `${conversation.sendingNumber} <span aria-hidden="true">⌄</span>`;
  }

  // Reset messages and reload
  messages = [];
  invalidateOffsetsCache();
  initialize();

  // Close inbox on mobile
  inboxPanel.classList.remove('is-open');
}

function updateTabCounts(): void {
  const openCount = conversations.filter(c => c.status === 'open').length;
  const doneCount = conversations.filter(c => c.status === 'done').length;
  const allCount = conversations.length;
  
  const openTab = document.querySelector<HTMLButtonElement>('#tab-open');
  const doneTab = document.querySelector<HTMLButtonElement>('#tab-done');
  const allTab = document.querySelector<HTMLButtonElement>('#tab-all');
  
  const openSpan = openTab?.querySelector('span');
  const doneSpan = doneTab?.querySelector('span');
  const allSpan = allTab?.querySelector('span');
  if (openSpan) openSpan.textContent = String(openCount);
  if (doneSpan) doneSpan.textContent = String(doneCount);
  if (allSpan) allSpan.textContent = String(allCount);
}

function messageAt(index: number): Message {
  const outgoing = index % 4 === 1 || index % 4 === 2;
  const content = outgoing
    ? [
        "That sounds great. I'll send the updated details over shortly.",
        'Perfect, thanks for confirming! Looking forward to it.',
        "I've got it. Let me check with the team and get back to you.",
        'Absolutely — does Thursday afternoon work on your end?',
      ][index % 4]
    : [
        'Hi! I wanted to check in about the project timeline.',
        'That works perfectly, thank you!',
        'Could you share a little more detail when you have a chance?',
        'Wonderful, I\'ll keep an eye out for your update.',
      ][index % 4];

  const time = Date.now() - (TOTAL_DEMO_MESSAGES - index) * 17 * 60 * 1000;
  return {
    id: `demo-${index}`,
    cursor: index,
    direction: outgoing ? 'outgoing' : 'incoming',
    text: content,
    createdAt: new Date(time).toISOString(),
    status: outgoing ? 'delivered' : 'received',
  };
}

const demoSource = {
  async loadLatest(limit: number): Promise<PageResult> {
    return this.loadBefore(TOTAL_DEMO_MESSAGES, limit);
  },
  async loadBefore(before: number, limit: number): Promise<PageResult> {
    await new Promise((resolve) => setTimeout(resolve, 120));
    const start = Math.max(0, before - limit);
    return {
      data: Array.from({ length: before - start }, (_, offset) => messageAt(start + offset)),
      nextCursor: start > 0 ? String(start) : null,
    };
  },
};

function estimateHeight(message: Message): number {
  const lineHeight = 1.55;
  const fontSize = 11;
  const padding = 20;
  const charWidth = fontSize * 0.6;
  const maxWidth = 570;
  const charsPerLine = Math.max(1, Math.floor(maxWidth / charWidth));
  const lines = Math.max(1, Math.ceil(message.text.length / charsPerLine));
  return padding + lines * fontSize * lineHeight + 22;
}

function rowHeight(message: Message): number {
  return measuredHeights.get(message.id) ?? estimateHeight(message);
}

let offsetsCache: number[] | null = null;
let offsetsCacheVersion = 0;

function getOffsets(): number[] {
  if (offsetsCache && offsetsCacheVersion === messages.length) {
    return offsetsCache;
  }
  const offsets = new Array(messages.length + 1);
  offsets[0] = 0;
  for (let index = 0; index < messages.length; index += 1) {
    offsets[index + 1] = offsets[index] + rowHeight(messages[index]);
  }
  offsetsCache = offsets;
  offsetsCacheVersion = messages.length;
  return offsets;
}

function invalidateOffsetsCache(): void {
  offsetsCache = null;
  offsetsCacheVersion = 0;
}

function findIndexAtOffset(offset: number, offsets: number[]): number {
  let low = 0;
  let high = messages.length;
  while (low < high) {
    const middle = (low + high) >>> 1;
    if (offsets[middle + 1] <= offset) low = middle + 1;
    else high = middle;
  }
  return Math.min(low, messages.length);
}

function queueRender(): void {
  if (renderQueued) return;
  renderQueued = true;
  requestAnimationFrame(() => {
    renderQueued = false;
    renderWindow();
  });
}

function formatDateGroup(date: Date): string {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const msgDate = new Date(date.getFullYear(), date.getMonth(), date.getDate());

  if (msgDate.getTime() === today.getTime()) return 'Today';
  if (msgDate.getTime() === yesterday.getTime()) return 'Yesterday';
  return dateGroupFormatter.format(date);
}

function getDateKey(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function renderWindow(): void {
  const offsets = getOffsets();
  const scrollTop = scrollElement.scrollTop;
  const viewportBottom = scrollTop + scrollElement.clientHeight;
  const start = Math.max(0, findIndexAtOffset(scrollTop, offsets) - OVERSCAN);
  const end = Math.min(messages.length, findIndexAtOffset(viewportBottom, offsets) + OVERSCAN + 1);
  const fragment = document.createDocumentFragment();

  if (loadingOlder) {
    olderStatus.hidden = false;
    fragment.append(olderStatus);
  } else {
    olderStatus.hidden = true;
  }

  const topSpacer = document.createElement('div');
  topSpacer.setAttribute('aria-hidden', 'true');
  topSpacer.style.height = `${offsets[start]}px`;
  fragment.append(topSpacer);

  let lastDateKey: string | null = null;
  for (let index = start; index < end; index += 1) {
    const message = messages[index];
    const msgDate = new Date(message.createdAt);
    const dateKey = getDateKey(msgDate);

    if (dateKey !== lastDateKey) {
      const divider = document.createElement('div');
      divider.className = 'day-divider';
      divider.setAttribute('role', 'separator');
      divider.setAttribute('aria-label', formatDateGroup(msgDate));
      divider.innerHTML = `<span aria-hidden="true"></span><span>${formatDateGroup(msgDate)}</span><span aria-hidden="true"></span>`;
      fragment.append(divider);
      lastDateKey = dateKey;
    }

    const row = document.createElement('article');
    row.className = `message-row ${message.direction === 'outgoing' ? 'is-outgoing' : 'is-incoming'}`;
    row.dataset.messageId = message.id;
    row.setAttribute('aria-label', `${message.direction === 'outgoing' ? 'Sent' : 'Received'} ${formatter.format(new Date(message.createdAt))}`);

    const stack = document.createElement('div');
    stack.className = 'message-stack';
    const bubble = document.createElement('div');
    bubble.className = 'message-bubble';
    bubble.textContent = message.text;

    const meta = document.createElement('div');
    meta.className = 'message-meta';
    const timestamp = document.createElement('time');
    timestamp.dateTime = message.createdAt;
    timestamp.textContent = formatter.format(new Date(message.createdAt));
    meta.append(timestamp);

    if (message.direction === 'outgoing') {
      const status = document.createElement('span');
      status.className = 'message-status';
      status.setAttribute('aria-label', message.status);
      status.textContent = message.status === 'delivered' ? '✓✓' : '✓';
      meta.append(status);
    }

    stack.append(bubble, meta);
    row.append(stack);
    fragment.append(row);
  }

  const bottomSpacer = document.createElement('div');
  bottomSpacer.setAttribute('aria-hidden', 'true');
  bottomSpacer.style.height = `${Math.max(0, offsets[messages.length] - offsets[end])}px`;
  fragment.append(bottomSpacer);

  for (const row of messageList.querySelectorAll('.message-row')) observedRows.unobserve(row);
  messageList.replaceChildren(fragment);
  messageList.prepend(olderStatus);
  for (const row of messageList.querySelectorAll('.message-row')) observedRows.observe(row);

  const distanceFromBottom = scrollElement.scrollHeight - scrollElement.scrollTop - scrollElement.clientHeight;
  jumpButton.hidden = distanceFromBottom < JUMP_THRESHOLD;
  isAtBottom = distanceFromBottom < 100;

  if (messages.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'loading-older';
    empty.textContent = 'No messages in this conversation yet.';
    messageList.append(empty);
  }
}

async function loadOlder(): Promise<void> {
  if (loadingOlder || !hasOlder || messages.length === 0) return;
  loadingOlder = true;
  olderStatus.hidden = false;
  const oldHeight = scrollElement.scrollHeight;
  const oldTop = scrollElement.scrollTop;
  const cursor = messages[0].cursor;
  queueRender();

  try {
    const page = await demoSource.loadBefore(cursor ?? TOTAL_DEMO_MESSAGES, PAGE_SIZE);
    messages = [...page.data, ...messages];
    hasOlder = page.nextCursor !== null;
    invalidateOffsetsCache();
    queueRender();
    requestAnimationFrame(() => {
      scrollElement.scrollTop = oldTop + (scrollElement.scrollHeight - oldHeight);
    });
  } catch (error) {
    showToast('Couldn\'t load earlier messages. Try again.');
    console.error('Failed to load older messages', error);
  } finally {
    loadingOlder = false;
    olderStatus.hidden = true;
    queueRender();
  }
}

function showToast(message: string): void {
  toast.textContent = message;
  toast.classList.add('is-visible');
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('is-visible'), 2600);
}

function updateComposer(): void {
  const value = messageInput.value;
  sendButton.disabled = value.trim().length === 0;
  characterCount.textContent = `${value.length} / 1600`;
  messageInput.style.height = 'auto';
  messageInput.style.height = `${Math.min(messageInput.scrollHeight, 150)}px`;
}

function sendMessage(text: string): void {
  const now = new Date();
  messages.push({
    id: `local-${now.getTime()}-${Math.random().toString(16).slice(2)}`,
    cursor: null,
    direction: 'outgoing',
    text,
    createdAt: now.toISOString(),
    status: 'sent',
  });
  invalidateOffsetsCache();
  queueRender();
  requestAnimationFrame(() => {
    scrollElement.scrollTop = scrollElement.scrollHeight;
  });
  showToast('Demo message added. Connect a backend to send through Quo.');
}

function handleScroll(): void {
  if (scrollRaf) return;
  scrollRaf = requestAnimationFrame(() => {
    scrollRaf = null;
    queueRender();
    if (scrollElement.scrollTop < LOAD_THRESHOLD) loadOlder();
  });
}

scrollElement.addEventListener('scroll', handleScroll, { passive: true });

scrollElement.addEventListener('touchstart', (e: TouchEvent) => {
  if (scrollElement.scrollTop === 0) {
    pullStartY = e.touches[0].clientY;
    pullToRefreshActive = true;
  }
}, { passive: true });

scrollElement.addEventListener('touchmove', (e: TouchEvent) => {
  if (!pullToRefreshActive) return;
  const deltaY = e.touches[0].clientY - pullStartY;
  if (deltaY > 60) {
    pullToRefreshActive = false;
    loadOlder();
  }
}, { passive: true });

scrollElement.addEventListener('touchend', () => {
  pullToRefreshActive = false;
});

let previousViewportWidth = scrollElement.clientWidth;
window.addEventListener('resize', () => {
  if (scrollElement.clientWidth !== previousViewportWidth) {
    previousViewportWidth = scrollElement.clientWidth;
    invalidateOffsetsCache();
    queueRender();
  }
});

jumpButton.addEventListener('click', () => {
  scrollElement.scrollTo({ top: scrollElement.scrollHeight, behavior: 'smooth' });
});

messageInput.addEventListener('input', updateComposer);
messageInput.addEventListener('keydown', (event: KeyboardEvent) => {
  if (event.key === 'Enter' && !event.shiftKey) {
    event.preventDefault();
    composer.requestSubmit();
  }
});

composer.addEventListener('submit', (event: SubmitEvent) => {
  event.preventDefault();
  const text = messageInput.value.trim();
  if (!text) return;
  sendMessage(text);
  messageInput.value = '';
  updateComposer();
  messageInput.focus();
});

conversationSearch.addEventListener('input', (event: Event) => {
  const target = event.target as HTMLInputElement;
  const query = target.value.trim().toLowerCase();
  for (const conversation of conversationList.querySelectorAll<HTMLButtonElement>('.conversation-card')) {
    const haystack = `${conversation.dataset.name} ${conversation.dataset.number} ${conversation.textContent}`.toLowerCase();
    const matches = haystack.includes(query);
    conversation.hidden = !matches;
    conversation.setAttribute('aria-hidden', String(!matches));
  }
});

for (const tab of tabButtons) {
  tab.addEventListener('click', () => {
    document.querySelector('.tab.is-selected')?.classList.remove('is-selected');
    document.querySelectorAll('.tab').forEach((item) => item.setAttribute('aria-selected', 'false'));
    tab.classList.add('is-selected');
    tab.setAttribute('aria-selected', 'true');
  });
  tab.addEventListener('keydown', (e: KeyboardEvent) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const tabs = Array.from(tabButtons);
      const currentIndex = tabs.indexOf(tab);
      let nextIndex = currentIndex + (e.key === 'ArrowRight' ? 1 : -1);
      if (nextIndex >= tabs.length) nextIndex = 0;
      if (nextIndex < 0) nextIndex = tabs.length - 1;
      tabs[nextIndex].focus();
      tabs[nextIndex].click();
    }
  });
}

const detailsPanel = document.querySelector<HTMLDivElement>('.details-panel');

detailsToggle?.addEventListener('click', () => {
  if (!detailsPanel) return;
  const isHidden = detailsPanel.style.display === 'none' || detailsPanel.hidden;
  detailsPanel.hidden = !isHidden;
  detailsToggle.setAttribute('aria-expanded', String(!isHidden));
  showToast(isHidden ? 'Contact details shown' : 'Contact details hidden');
});

document.querySelectorAll<HTMLButtonElement>('.conversation-card').forEach((card) => {
  card.addEventListener('click', () => {
    document.querySelectorAll<HTMLButtonElement>('.conversation-card').forEach((c) => {
      c.classList.remove('is-current');
      c.setAttribute('aria-selected', 'false');
    });
    card.classList.add('is-current');
    card.setAttribute('aria-selected', 'true');
  });
});

document.addEventListener('keydown', (e: KeyboardEvent) => {
  if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
    e.preventDefault();
    conversationSearch.focus();
  }
});

async function initialize(): Promise<void> {
  const latest = await demoSource.loadLatest(PAGE_SIZE);
  messages = latest.data;
  hasOlder = latest.nextCursor !== null;
  renderWindow();
  requestAnimationFrame(() => {
    scrollElement.scrollTop = scrollElement.scrollHeight;
    queueRender();
  });
  messageInput.focus();
}

function setupEventListeners(): void {
  // Tab filtering
  for (const tab of tabButtons) {
    tab.addEventListener('click', () => {
      document.querySelector('.tab.is-selected')?.classList.remove('is-selected');
      document.querySelectorAll('.tab').forEach((item) => item.setAttribute('aria-selected', 'false'));
      tab.classList.add('is-selected');
      tab.setAttribute('aria-selected', 'true');
      currentTab = tab.dataset.tab ?? 'open';
      filterConversations();
    });
    tab.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
        e.preventDefault();
        const tabs = Array.from(tabButtons);
        const currentIndex = tabs.indexOf(tab);
        let nextIndex = currentIndex + (e.key === 'ArrowRight' ? 1 : -1);
        if (nextIndex >= tabs.length) nextIndex = 0;
        if (nextIndex < 0) nextIndex = tabs.length - 1;
        tabs[nextIndex].focus();
        tabs[nextIndex].click();
      }
    });
  }

  // Conversation selection
  conversationList.querySelectorAll<HTMLButtonElement>('.conversation-card').forEach((card) => {
    card.addEventListener('click', () => {
      const name = card.dataset.name;
      const conversation = conversations.find(c => c.name === name);
      if (conversation) selectConversation(conversation);
    });
  });

  // Mobile menu
  mobileMenu?.addEventListener('click', () => {
    inboxPanel.classList.add('is-open');
  });

  // Details drawer toggle
  function openDetailsDrawer(): void {
    detailsDrawer.classList.add('is-open');
    detailsBackdrop.classList.add('is-open');
    detailsToggle.setAttribute('aria-expanded', 'true');
    showToast('Contact details shown');
  }
  function closeDetailsDrawer(): void {
    detailsDrawer.classList.remove('is-open');
    detailsBackdrop.classList.remove('is-open');
    detailsToggle.setAttribute('aria-expanded', 'false');
    showToast('Contact details hidden');
  }

  detailsToggle?.addEventListener('click', () => {
    const isOpen = detailsDrawer.classList.contains('is-open');
    if (isOpen) closeDetailsDrawer();
    else openDetailsDrawer();
  });

  detailsClose?.addEventListener('click', closeDetailsDrawer);
  detailsBackdrop?.addEventListener('click', closeDetailsDrawer);

  // Rail toggle
  railToggle?.addEventListener('click', () => {
    const isCollapsed = rail.classList.toggle('is-collapsed');
    railToggle.setAttribute('aria-expanded', String(!isCollapsed));
    railToggle.setAttribute('aria-label', isCollapsed ? 'Expand navigation' : 'Collapse navigation');
  });

  // Search
  conversationSearch.addEventListener('input', (event: Event) => {
    const target = event.target as HTMLInputElement;
    const query = target.value.trim().toLowerCase();
    for (const conversation of conversationList.querySelectorAll<HTMLButtonElement>('.conversation-card')) {
      const haystack = `${conversation.dataset.name} ${conversation.dataset.number} ${conversation.textContent}`.toLowerCase();
      const matches = haystack.includes(query);
      conversation.hidden = !matches;
      conversation.setAttribute('aria-hidden', String(!matches));
    }
  });

  // Keyboard shortcut: Cmd/Ctrl+K for search
  document.addEventListener('keydown', (e: KeyboardEvent) => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
      e.preventDefault();
      conversationSearch.focus();
    }
  });

  // Close inbox when clicking outside on mobile
  document.addEventListener('click', (e: MouseEvent) => {
    if (window.innerWidth <= 900 && inboxPanel.classList.contains('is-open')) {
      const target = e.target as Node;
      if (!inboxPanel.contains(target) && !mobileMenu?.contains(target)) {
        inboxPanel.classList.remove('is-open');
      }
    }
  });
}

// Initialize everything
updateTabCounts();
setupEventListeners();
initialize().catch((error) => {
  showToast('Couldn\'t load this conversation.');
  console.error('Failed to initialize conversation', error);
});
