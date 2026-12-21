import { useEffect, useRef } from "react";

type RedirectUrl = string | null | undefined;

/**
 * BackRedirect trap:
 * - Cria entradas artificiais no histórico para garantir que o botão "voltar" dispare popstate.
 * - Redireciona imediatamente para o URL configurado.
 * - Usa capture:true para interceptar antes de qualquer outro handler.
 * - Não altera o hash da URL (sem conflitos com React Router).
 */
export function useBackRedirectTrap(redirectUrl: RedirectUrl) {
  const redirectRef = useRef<RedirectUrl>(redirectUrl);
  redirectRef.current = redirectUrl;

  useEffect(() => {
    if (!redirectRef.current) return;

    const currentUrl = () => {
      const { pathname, search, hash } = window.location;
      return `${pathname}${search}${hash}`;
    };

    const injectTrap = () => {
      if (!window.history?.pushState) return;
      const url = currentUrl();
      try {
        // Normaliza o estado actual e cria entradas com markers no state (sem alterar URL)
        window.history.replaceState({ __br: "root" }, "", url);
        window.history.pushState({ __br: "trap1" }, "", url);
        window.history.pushState({ __br: "trap2" }, "", url);
      } catch {
        // ignore
      }
    };

    const redirectNow = () => {
      const target = redirectRef.current;
      if (!target) return;
      // replace() evita que o usuário consiga voltar para o checkout via histórico
      window.location.replace(target);
    };

    // Injeta imediatamente
    injectTrap();

    const onPopState = () => {
      // Reinjeta e redireciona
      injectTrap();
      redirectNow();
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) {
        // Página restaurada do bfcache: redirecionar imediatamente
        injectTrap();
        redirectNow();
      }
    };

    const onVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        injectTrap();
      }
    };

    // Reforço periódico: garante que o state marker continua presente
    const interval = window.setInterval(() => {
      const state = window.history.state;
      if (!state || !state.__br) {
        injectTrap();
      }
    }, 800);

    // capture: true para interceptar antes de qualquer outro handler
    window.addEventListener("popstate", onPopState, true);
    window.addEventListener("pageshow", onPageShow, true);
    document.addEventListener("visibilitychange", onVisibilityChange);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("popstate", onPopState, true);
      window.removeEventListener("pageshow", onPageShow, true);
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [redirectUrl]);
}
