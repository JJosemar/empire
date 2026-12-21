import React, { useImperativeHandle, forwardRef, useRef, useEffect } from 'react';

export type NotificationType = 'help' | 'success' | 'warning' | 'error';

export interface SplashedPushNotificationsHandle {
  createNotification: (type: NotificationType, title: string, content: string) => void;
  createRtlNotification: (type: NotificationType, title: string, content: string) => void;
}

export interface SplashedPushNotificationsProps {
  timerColor?: string;
  timerBgColor?: string;
}

const ICON_SVGS: Record<NotificationType, string> = {
  success: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-check-check-icon lucide-check-check"><path d="M18 6 7 17l-5-5"/><path d="m22 10-7.5 7.5L13 16"/></svg>`,
  help: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-message-circle-question-icon lucide-message-circle-question"><path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/></svg>`,
  warning: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-zap-icon lucide-zap"><path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/></svg>`,
  error: `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-shield-x-icon lucide-shield-x"><path d="M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z"/><path d="m14.5 9.5-5 5"/><path d="m9.5 9.5 5 5"/></svg>`,
};

const CLOSE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" class="lucide lucide-x-icon lucide-x"><path d="M18 6 6 18"/><path d="m6 6 12 12"/></svg>`;

export const SplashedPushNotifications = forwardRef<SplashedPushNotificationsHandle, SplashedPushNotificationsProps>(
  ({ timerColor, timerBgColor }, ref) => {
    const notificationContainerRef = useRef<HTMLDivElement | null>(null);
    const rtlNotificationContainerRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
      if (document.getElementById('splashed-toast-css')) return;
      const style = document.createElement('style');
      style.id = 'splashed-toast-css';
      style.innerHTML = `
        .splashed-notificationContainer {
          display: flex;
          flex-direction: column;
          align-items: flex-start;
          position: fixed;
          bottom: 10px;
          left: 10px;
          max-width: 260px;
          z-index: 999999;
        }
        .splashed-rtlNotifications {
          left: 10px;
          right: auto;
          transform: scale(-1, 1);
        }
        .splashed-toast {
          color: #f5f5f5;
          padding: 0.5rem 1rem 0.8rem 3.2rem;
          text-align: left;
          position: relative;
          font-weight: inherit;
          margin: 1rem 0 0.4rem;
          opacity: 1;
          overflow: visible;
          border-radius: 0.3rem;
        }
        .splashed-timer {
          position: absolute;
          bottom: 0;
          left: 10%;
          right: 10%;
          width: 80%;
          height: 3px;
          background: var(--splashed-toast-timer-bg, rgba(255,255,255,0.3));
          border-radius: 2px;
          overflow: hidden;
        }
        .splashed-timerLeft, .splashed-timerRight {
          position: absolute;
          top: 0;
          height: 100%;
          left: 0;
          background-color: var(--splashed-toast-timer, rgba(255,255,255,0.8));
        }
        .splashed-toast:before {
          content: "";
          position: absolute;
          width: 3.2rem;
          height: 3.8rem;
          --drop: radial-gradient(
            circle at 64% 51%,
            var(--clr) 0.28rem,
            #fff0 calc(0.28rem + 1px)
          ),
          radial-gradient(
            circle at 100% 100%,
            #fff0 0.55rem,
            var(--clr) calc(0.55rem + 1px) 0.8rem,
            #fff0 calc(0.8rem + 1px) 100%
          ),
          radial-gradient(
            circle at 0% 0%,
            #fff0 0.55rem,
            var(--clr) calc(0.55rem + 1px) 0.8rem,
            #fff0 calc(0.8rem + 1px) 100%
          ),
          radial-gradient(circle at 0% 120%, var(--clr) 2.4rem, #fff0 calc(2.4rem + 1px));
          background: radial-gradient(
            circle at 22% 2.4rem,
            var(--clr) 0.45rem,
            #fff0 calc(0.45rem + 1px)
          ),
          radial-gradient(
            circle at 95% 1.1rem,
            var(--clr) 0.04rem,
            #fff0 calc(0.04rem + 1px)
          ),
          radial-gradient(
            circle at 80% 1.4rem,
            var(--clr) 0.11rem,
            #fff0 calc(0.11rem + 1px)
          ),
          radial-gradient(
            circle at 80% 75%,
            var(--clr) 0.2rem,
            #fff0 calc(0.2rem + 1px)
          ),
          radial-gradient(
            circle at 43% 1.4rem,
            var(--clr) 0.04rem,
            #fff0 calc(0.04rem + 1px)
          ),
          radial-gradient(
            circle at 40% 0.6rem,
            var(--clr) 0.07rem,
            #fff0 calc(0.07rem + 1px)
          ),
          radial-gradient(
            circle at 20% 0.9rem,
            var(--clr) 0.15rem,
            #fff0 calc(0.15rem + 1px)
          ),
          var(--drop),
          #f000;
          background-repeat: no-repeat;
          background-size: 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 100% 100%, 1rem 1rem, 1rem 1rem, 100% 100%, 100% 100%;
          background-position: 0 0, 0 0, 0 0, 0 0, 0 0, 0 0, 0 0, 0 0, calc(100% - 1.1rem) 1.7rem, calc(100% - 1.1rem) 1.8rem, 0 0, 0 0;
          bottom: 0rem;
          left: 0rem;
          z-index: 0;
          border-radius: 0.6rem 0 0 0.6rem;
        }
        .splashed-toast:after {
          content: "";
          position: absolute;
          width: 2rem;
          height: 2rem;
          background: var(--clr);
          top: -1rem;
          left: 1.2rem;
          border-radius: 2rem;
          padding-top: 0.1rem;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 1.2rem;
          box-sizing: border-box;
        }
        .splashed-toast h3 {
          font-size: 0.85rem;
          margin: 0;
          line-height: 1rem;
          font-weight: 600;
          position: relative;
        }
        .splashed-toast p {
          position: relative;
          font-size: 0.75rem;
          z-index: 1;
          margin: 0.1rem 0 0;
          font-weight: inherit;
          line-height: 1.15;
        }
        .splashed-toast.help {
          --clr: #05478a;
          background: #0070e0;
        }
        .splashed-toast.success {
          --clr: #005e38;
          background: #03a65a;
        }
        .splashed-toast.warning {
          --clr: #c24914;
          background: #fc8621;
        }
        .splashed-toast.error {
          --clr: #851d41;
          background: #db3056;
        }
        .splashed-closeButton {
          position: absolute;
          top: 0.2rem;
          right: 0.2rem;
          height: 20px;
          width: 20px;
          cursor: pointer;
          border-radius: 0.2rem;
          background: #fff;
          border: 0px solid #fff;
          color: #242424;
          font-size: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 0;
        }
        .splashed-closeButton svg {
          width: 12px;
          height: 12px;
        }
        .splashed-toast .splashed-icon-center {
          position: absolute;
          width: 2rem;
          height: 2rem;
          top: -1rem;
          left: 1.2rem;
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 2;
          pointer-events: none;
        }
        .splashed-toast .splashed-icon-center svg {
          width: 14px;
          height: 14px;
        }
        @keyframes splashedSlideInWithBounce {
          0% {
            transform: translateX(-150%);
            opacity: 0;
          }
          60% {
            transform: translateX(12%);
            opacity: 1;
          }
          100% {
            transform: translateX(0);
            opacity: 1;
          }
        }
        @keyframes splashedSlideOutWithBounce {
          0% {
            transform: translateX(0);
            opacity: 1;
          }
          40% {
            transform: translateX(12%);
            opacity: 1;
          }
          100% {
            transform: translateX(-150%);
            opacity: 0;
          }
        }
      `;
      document.head.appendChild(style);
    }, []);

    useEffect(() => {
      const setVars = (el: HTMLDivElement | null) => {
        if (!el) return;
        if (timerColor) el.style.setProperty('--splashed-toast-timer', timerColor);
        else el.style.removeProperty('--splashed-toast-timer');
        if (timerBgColor) el.style.setProperty('--splashed-toast-timer-bg', timerBgColor);
        else el.style.removeProperty('--splashed-toast-timer-bg');
      };
      setVars(notificationContainerRef.current);
      setVars(rtlNotificationContainerRef.current);
    }, [timerColor, timerBgColor]);

    const setTimerAnimation = (timerLeft: HTMLElement, timerRight: HTMLElement, duration: number, uniqueId: number) => {
      const stylesheet = document.createElement("style");
      stylesheet.type = "text/css";
      stylesheet.innerHTML = `
        @keyframes splashedTimerShrink-${uniqueId} {
          from { width: 100%; }
          to { width: 0; }
        }
      `;
      document.head.appendChild(stylesheet);
      timerLeft.style.animation = `splashedTimerShrink-${uniqueId} ${duration}ms linear forwards`;
      timerRight.style.animation = `splashedTimerShrink-${uniqueId} ${duration}ms linear forwards`;
    };

    const removeNotification = (notif: HTMLElement) => {
      notif.style.animation = 'splashedSlideOutWithBounce 0.6s ease forwards';
      setTimeout(() => {
        notif.remove();
      }, 600);
    };

    const createNotification = (type: NotificationType, notificationTitle: string, notificationContent: string) => {
      if (notificationContainerRef.current) {
        const notif = document.createElement('div');
        notif.classList.add('splashed-toast', type);

        const iconDiv = document.createElement('div');
        iconDiv.className = 'splashed-icon-center';
        iconDiv.innerHTML = ICON_SVGS[type];

        const title = document.createElement('h3');
        title.textContent = notificationTitle;
        title.style.margin = '0';

        const content = document.createElement('p');
        content.textContent = notificationContent;
        content.style.margin = '0.25rem 0';

        const timerContainer = document.createElement('div');
        timerContainer.classList.add('splashed-timer');

        notif.appendChild(iconDiv);
        notif.appendChild(title);
        notif.appendChild(content);
        notif.appendChild(timerContainer);

        const timerLeft = document.createElement('div');
        timerLeft.classList.add('splashed-timerLeft');
        const timerRight = document.createElement('div');
        timerRight.classList.add('splashed-timerRight');
        timerContainer.appendChild(timerRight);
        timerContainer.appendChild(timerLeft);

        notificationContainerRef.current.appendChild(notif);
        notif.style.animation = 'splashedSlideInWithBounce 0.6s ease forwards';

        const duration = 5000;
        const uniqueId = Date.now();
        setTimerAnimation(timerLeft, timerRight, duration, uniqueId);

        let timeoutId: ReturnType<typeof setTimeout>;
        timeoutId = setTimeout(() => removeNotification(notif), duration);

        let remainingTime = duration;

        notif.addEventListener("mouseenter", () => {
          clearTimeout(timeoutId);
          const computedWidth = parseFloat(getComputedStyle(timerLeft).width);
          const totalWidth = parseFloat(getComputedStyle(timerContainer).width);
          const elapsedTime = (computedWidth / totalWidth) * duration;
          remainingTime = duration - elapsedTime;
          (timerLeft as HTMLElement).style.animationPlayState = "paused";
          (timerRight as HTMLElement).style.animationPlayState = "paused";
        });

        notif.addEventListener("mouseleave", () => {
          if (remainingTime > 0) {
            setTimerAnimation(timerLeft, timerRight, duration, uniqueId);
            timeoutId = setTimeout(() => removeNotification(notif), duration - remainingTime);
            (timerLeft as HTMLElement).style.animationPlayState = "running";
            (timerRight as HTMLElement).style.animationPlayState = "running";
          }
        });
      }
    };

    const createRtlNotification = (type: NotificationType, notificationTitle: string, notificationContent: string) => {
      if (rtlNotificationContainerRef.current) {
        const notif = document.createElement('div');
        notif.classList.add('splashed-toast', type, 'rtl');

        const iconDiv = document.createElement('div');
        iconDiv.className = 'splashed-icon-center';
        iconDiv.innerHTML = ICON_SVGS[type];

        const title = document.createElement('h3');
        title.textContent = notificationTitle;
        title.style.margin = '0';
        title.style.transform = 'scale(-1, 1)';
        title.style.textAlign = 'right';
        title.style.direction = 'rtl';

        const content = document.createElement('p');
        content.textContent = notificationContent;
        content.style.margin = '0.25rem 0';
        content.style.transform = 'scale(-1, 1)';
        content.style.textAlign = 'right';
        content.style.direction = 'rtl';

        const timerContainer = document.createElement('div');
        timerContainer.classList.add('splashed-timer');

        notif.appendChild(iconDiv);
        notif.appendChild(title);
        notif.appendChild(content);
        notif.appendChild(timerContainer);

        const timerLeft = document.createElement('div');
        timerLeft.classList.add('splashed-timerLeft');
        const timerRight = document.createElement('div');
        timerRight.classList.add('splashed-timerRight');
        timerContainer.appendChild(timerRight);
        timerContainer.appendChild(timerLeft);

        rtlNotificationContainerRef.current.appendChild(notif);
        notif.style.animation = 'splashedSlideInWithBounce 0.6s ease forwards';

        const duration = 5000;
        const uniqueId = Date.now();
        setTimerAnimation(timerLeft, timerRight, duration, uniqueId);

        let timeoutId: ReturnType<typeof setTimeout>;
        timeoutId = setTimeout(() => removeNotification(notif), duration);

        let remainingTime = duration;

        notif.addEventListener("mouseenter", () => {
          clearTimeout(timeoutId);
          const computedWidth = parseFloat(getComputedStyle(timerLeft).width);
          const totalWidth = parseFloat(getComputedStyle(timerContainer).width);
          const elapsedTime = (computedWidth / totalWidth) * duration;
          remainingTime = duration - elapsedTime;
          (timerLeft as HTMLElement).style.animationPlayState = "paused";
          (timerRight as HTMLElement).style.animationPlayState = "paused";
        });

        notif.addEventListener("mouseleave", () => {
          if (remainingTime > 0) {
            setTimerAnimation(timerLeft, timerRight, duration, uniqueId);
            timeoutId = setTimeout(() => removeNotification(notif), duration - remainingTime);
            (timerLeft as HTMLElement).style.animationPlayState = "running";
            (timerRight as HTMLElement).style.animationPlayState = "running";
          }
        });
      }
    };

    useImperativeHandle(ref, () => ({
      createNotification,
      createRtlNotification,
    }));

    return (
      <>
        <div ref={notificationContainerRef} className="splashed-notificationContainer"></div>
        <div ref={rtlNotificationContainerRef} className="splashed-notificationContainer splashed-rtlNotifications"></div>
      </>
    );
  }
);

SplashedPushNotifications.displayName = 'SplashedPushNotifications';
