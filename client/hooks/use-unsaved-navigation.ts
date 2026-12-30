"use client";

import { useEffect } from "react";

type NavigationGuard = (perform: () => void) => void;

const guards = new Set<NavigationGuard>();

export function requestNavigation(perform: () => void) {
  const guard = Array.from(guards).at(-1);

  if (guard) {
    guard(perform);
  } else {
    perform();
  }
}

let approvedLink: HTMLAnchorElement | undefined;
let approvedEntry: string | undefined;

export function useUnsavedNavigation(
  pending: boolean,
  request: NavigationGuard,
  ignoreLinksWithin?: string,
) {
  useEffect(() => {
    if (!pending) {
      return;
    }

    function preventLeave(event: BeforeUnloadEvent) {
      if (!approvedLink) {
        event.preventDefault();
      }
    }

    function checkLink(event: MouseEvent) {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.ctrlKey ||
        event.metaKey ||
        event.shiftKey ||
        event.altKey ||
        !(event.target instanceof Element)
      ) {
        return;
      }

      const link = event.target.closest<HTMLAnchorElement>("a[href]");

      if (
        !link ||
        approvedLink === link ||
        (ignoreLinksWithin && link.closest(ignoreLinksWithin)) ||
        link.hasAttribute("download") ||
        (link.target && link.target !== "_self")
      ) {
        return;
      }

      const url = new URL(link.href, window.location.href);

      if (
        url.pathname !== location.pathname ||
        url.search !== location.search ||
        url.origin !== location.origin
      ) {
        event.preventDefault();
        event.stopPropagation();
        requestNavigation(() => {
          if (link.isConnected) {
            approvedLink = link;
            link.click();
            window.setTimeout(() => {
              approvedLink = undefined;
            }, 0);
          }
        });
      }
    }

    function checkBack(event: NavigateEvent) {
      if (
        !event.defaultPrevented &&
        event.navigationType === "traverse" &&
        event.destination.sameDocument &&
        event.cancelable &&
        event.destination.key &&
        event.destination.key !== approvedEntry
      ) {
        event.preventDefault();
        const key = event.destination.key;

        requestNavigation(() => {
          approvedEntry = key;
          const clearApproval = () => {
            approvedEntry = undefined;
          };
          void window.navigation
            ?.traverseTo(key)
            .finished?.then(clearApproval, clearApproval);
        });
      }
    }

    guards.add(request);
    window.addEventListener("beforeunload", preventLeave);
    document.addEventListener("click", checkLink, true);
    window.navigation?.addEventListener("navigate", checkBack);

    return () => {
      guards.delete(request);
      window.removeEventListener("beforeunload", preventLeave);
      document.removeEventListener("click", checkLink, true);
      window.navigation?.removeEventListener("navigate", checkBack);
    };
  }, [pending, request, ignoreLinksWithin]);
}
