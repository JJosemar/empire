import { useEffect, useRef, useState } from "react";

export interface ExitPopupConfig {
  id: string;
  checkout_id: string;
  active: boolean;
  title: string;
  message: string;
  button_text: string;
  discount_type: "percentage" | "fixed";
  discount_value: number;
  background_color: string;
  text_color: string;
  button_color: string;
  image_url: string | null;
  trigger_after_seconds: number;
  redirect_after_decline: boolean;
}

interface UseExitIntentPopupOptions {
  config: ExitPopupConfig | null;
  enabled: boolean;
  /**
   * Callback chamado quando o utilizador recusa o desconto (fecha o popup).
   * Útil para encadear com o BackRedirect.
   */
  onDecline?: () => void;
}

/**
 * Pop-up de Exit Intent:
 * - Dispara ao clicar em "voltar" (popstate) — funciona em mobile e desktop.
 * - Dispara em mouseleave no topo do ecrã (apenas desktop).
 * - Dispara após X segundos de inactividade (configurável).
 * - Aparece apenas uma vez por sessão (sessionStorage).
 * - Quando aceite, retorna `discountAccepted = true`.
 * - Quando recusado, executa `onDecline()` (que tipicamente activa o BackRedirect).
 */
export function useExitIntentPopup({ config, enabled, onDecline }: UseExitIntentPopupOptions) {
  const [isOpen, setIsOpen] = useState(false);
  const [discountAccepted, setDiscountAccepted] = useState(false);
  const shownRef = useRef(false);
  const trapInjectedRef = useRef(false);
  const declinedRef = useRef(false);

  const sessionKey = config ? `exit_popup_shown_${config.checkout_id}` : null;
  const acceptedKey = config ? `exit_popup_accepted_${config.checkout_id}` : null;

  // Restaura estado de aceitação em refresh
  useEffect(() => {
    if (!acceptedKey) return;
    const stored = sessionStorage.getItem(acceptedKey);
    if (stored === "true") {
      setDiscountAccepted(true);
    }
  }, [acceptedKey]);

  useEffect(() => {
    if (!enabled || !config || !sessionKey) return;

    // Já mostrado nesta sessão? Não voltar a mostrar
    if (sessionStorage.getItem(sessionKey) === "true") {
      shownRef.current = true;
      return;
    }

    const showPopup = () => {
      if (shownRef.current) return;
      shownRef.current = true;
      sessionStorage.setItem(sessionKey, "true");
      setIsOpen(true);
    };

    // ===== Estratégia 1: Trap de histórico (botão voltar) =====
    // Injecta múltiplas entradas para sobreviver a cliques rápidos / gestos de back
    const injectHistoryTrap = (count = 1) => {
      try {
        const url = `${window.location.pathname}${window.location.search}${window.location.hash}`;
        for (let i = 0; i < count; i++) {
          window.history.pushState({ __exitTrap: true, i }, "", url);
        }
        trapInjectedRef.current = true;
      } catch {
        // ignore
      }
    };

    const onPopState = () => {
      if (declinedRef.current) return;
      if (shownRef.current) return;
      // Reinjecta IMEDIATAMENTE para evitar que o utilizador escape com 2º clique
      injectHistoryTrap(2);
      showPopup();
    };

    // ===== Estratégia 2: Mouse leave (desktop) =====
    const onMouseLeave = (e: MouseEvent) => {
      if (e.clientY <= 0 && !shownRef.current) {
        showPopup();
      }
    };

    // ===== Estratégia 3: Timer de inactividade =====
    let inactivityTimer: number | null = null;
    if (config.trigger_after_seconds > 0) {
      inactivityTimer = window.setTimeout(() => {
        if (!shownRef.current) showPopup();
      }, config.trigger_after_seconds * 1000);
    }

    // ===== Estratégia 4 (fallback mobile): visibilitychange =====
    // Em mobile, ao trocar de separador / minimizar / iniciar gesto de back,
    // o documento fica "hidden". É um sinal forte de abandono.
    let visibilityTimer: number | null = null;
    const onVisibilityChange = () => {
      if (document.visibilityState === "hidden" && !shownRef.current && !declinedRef.current) {
        // Pequeno atraso: se voltar rápido (multitasking), não dispara
        visibilityTimer = window.setTimeout(() => {
          if (document.visibilityState === "visible" && !shownRef.current) {
            // Voltou ao separador — mostra o popup como retenção
            showPopup();
          }
        }, 400);
      } else if (document.visibilityState === "visible" && visibilityTimer !== null) {
        // Voltou rapidamente; verifica se já passou tempo suficiente para mostrar
        // (mantemos o timer — se já disparou, showPopup está protegido por shownRef)
      }
    };

    // ===== Estratégia 5 (fallback): pagehide =====
    // Dispara em iOS Safari quando o utilizador faz swipe-back ou fecha tab.
    // Marca a sessão para mostrar o popup ao voltar via bfcache.
    const onPageHide = () => {
      if (!shownRef.current && !declinedRef.current && sessionKey) {
        // Marca pendente — se a página for restaurada do bfcache, mostramos
        sessionStorage.setItem(`${sessionKey}_pending`, "true");
      }
    };

    const onPageShow = (e: PageTransitionEvent) => {
      if (!sessionKey) return;
      const pending = sessionStorage.getItem(`${sessionKey}_pending`) === "true";
      if ((e.persisted || pending) && !shownRef.current && !declinedRef.current) {
        sessionStorage.removeItem(`${sessionKey}_pending`);
        showPopup();
      }
    };

    // Injecta 2 entradas para tolerar duplo-back rápido
    injectHistoryTrap(2);
    window.addEventListener("popstate", onPopState);
    document.addEventListener("visibilitychange", onVisibilityChange);
    window.addEventListener("pagehide", onPageHide);
    window.addEventListener("pageshow", onPageShow);

    const isDesktop = window.matchMedia("(min-width: 768px)").matches;
    if (isDesktop) {
      document.addEventListener("mouseleave", onMouseLeave);
    }

    return () => {
      window.removeEventListener("popstate", onPopState);
      document.removeEventListener("mouseleave", onMouseLeave);
      document.removeEventListener("visibilitychange", onVisibilityChange);
      window.removeEventListener("pagehide", onPageHide);
      window.removeEventListener("pageshow", onPageShow);
      if (inactivityTimer !== null) window.clearTimeout(inactivityTimer);
      if (visibilityTimer !== null) window.clearTimeout(visibilityTimer);
    };
  }, [enabled, config, sessionKey]);

  const acceptDiscount = () => {
    setDiscountAccepted(true);
    setIsOpen(false);
    if (acceptedKey) sessionStorage.setItem(acceptedKey, "true");
  };

  const declinePopup = () => {
    declinedRef.current = true;
    setIsOpen(false);
    onDecline?.();
  };

  return {
    isOpen,
    discountAccepted,
    acceptDiscount,
    declinePopup,
  };
}

/**
 * Calcula o preço final aplicando o desconto.
 */
export function applyDiscount(
  basePrice: number,
  type: "percentage" | "fixed",
  value: number,
): number {
  if (type === "percentage") {
    const discounted = basePrice * (1 - value / 100);
    return Math.max(0, Math.round(discounted * 100) / 100);
  }
  return Math.max(0, Math.round((basePrice - value) * 100) / 100);
}
