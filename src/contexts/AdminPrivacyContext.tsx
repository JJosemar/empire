import { createContext, useContext, useState, ReactNode } from "react";

interface AdminPrivacyContextType {
  isDataHidden: boolean;
  toggleDataVisibility: () => void;
  maskText: (text: string | null | undefined, visibleChars?: number) => string;
  maskEmail: (email: string | null | undefined) => string;
  maskPhone: (phone: string | null | undefined) => string;
}

const AdminPrivacyContext = createContext<AdminPrivacyContextType | undefined>(undefined);

export function AdminPrivacyProvider({ children }: { children: ReactNode }) {
  const [isDataHidden, setIsDataHidden] = useState(() => {
    return localStorage.getItem('adminDataHidden') === 'true';
  });

  const toggleDataVisibility = () => {
    const newState = !isDataHidden;
    setIsDataHidden(newState);
    localStorage.setItem('adminDataHidden', String(newState));
  };

  const maskText = (text: string | null | undefined, visibleChars = 2): string => {
    if (!text) return '-';
    if (!isDataHidden) return text;
    if (text.length <= visibleChars) return '*'.repeat(text.length);
    return text.slice(0, visibleChars) + '*****';
  };

  const maskEmail = (email: string | null | undefined): string => {
    if (!email) return '-';
    if (!isDataHidden) return email;
    const [local, domain] = email.split('@');
    if (!domain) return maskText(email);
    return (local ?? '').slice(0, 2) + '*****@' + domain;
  };

  const maskPhone = (phone: string | null | undefined): string => {
    if (!phone) return '-';
    if (!isDataHidden) return phone;
    if (phone.length <= 4) return '*****';
    return phone.slice(0, 3) + '*****' + phone.slice(-2);
  };

  return (
    <AdminPrivacyContext.Provider value={{ isDataHidden, toggleDataVisibility, maskText, maskEmail, maskPhone }}>
      {children}
    </AdminPrivacyContext.Provider>
  );
}

export function useAdminPrivacy() {
  const context = useContext(AdminPrivacyContext);
  if (!context) {
    throw new Error('useAdminPrivacy must be used within AdminPrivacyProvider');
  }
  return context;
}
