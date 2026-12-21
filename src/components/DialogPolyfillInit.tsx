"use client";

import { useEffect } from "react";

/**
 * Progressive-enhancement light-dismiss fallback for browsers
 * without native `<dialog closedby="any">` support (e.g. Safari).
 */
export function DialogPolyfillInit() {
  useEffect(() => {
    if (
      typeof HTMLDialogElement === "undefined" ||
      "closedBy" in HTMLDialogElement.prototype
    ) {
      return;
    }

    const isOutside = (e: PointerEvent, dialog: HTMLDialogElement) => {
      const r = dialog.getBoundingClientRect();
      return (
        e.clientX < r.left ||
        e.clientX > r.right ||
        e.clientY < r.top ||
        e.clientY > r.bottom
      );
    };

    const pressedMap = new WeakMap<HTMLDialogElement, boolean>();

    const onPointerDown = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLDialogElement)) return;
      if (target.getAttribute("closedby") !== "any" || !target.open) return;
      pressedMap.set(target, isOutside(e, target));
    };

    const onPointerUp = (e: PointerEvent) => {
      const target = e.target;
      if (!(target instanceof HTMLDialogElement)) return;
      if (target.getAttribute("closedby") !== "any" || !target.open) return;
      if (pressedMap.get(target) && isOutside(e, target)) {
        target.close();
      }
      pressedMap.set(target, false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("pointerup", onPointerUp);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("pointerup", onPointerUp);
    };
  }, []);

  return null;
}
