import { createContext, useContext, ReactNode } from 'react';
import type { Contact } from '../api/client';

interface ContactsContextValue {
  contacts: Contact[];
  isLoading: boolean;
  resolveName: (phone: string) => string;
}

const ContactsContext = createContext<ContactsContextValue>({
  contacts: [],
  isLoading: false,
  resolveName: (phone) => formatPhoneFallback(phone),
});

export const ContactsProvider: React.FC<{ children: ReactNode }> = ({
  children,
}) => {
  return (
    <ContactsContext.Provider value={{
      contacts: [],
      isLoading: false,
      resolveName: formatPhoneFallback,
    }}>
      {children}
    </ContactsContext.Provider>
  );
};

export function useContactName(): (phone: string) => string {
  return useContext(ContactsContext).resolveName;
}

export function useContactsContext(): ContactsContextValue {
  return useContext(ContactsContext);
}

function formatPhoneFallback(phone: string): string {
  const digits = phone.replace(/\D/g, '');
  if (digits.length >= 4) return `(${digits.slice(-3)}) ${digits.slice(-4)}`;
  return phone;
}