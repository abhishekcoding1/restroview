"use client";
import { useEffect } from "react";

/** Pauses [data-live] animations off screen, and marks them seen the first time they scroll into view. */
export function LiveRegions() {
  useEffect(() => {
    const view = new IntersectionObserver((entries) => {
      for (const e of entries) {
        e.target.classList.toggle("is-off", !e.isIntersecting);
        if (e.isIntersecting) e.target.classList.add("is-seen");
      }
    }, { threshold: 0.25 });
    document.querySelectorAll("[data-live]").forEach((n) => view.observe(n));
    return () => view.disconnect();
  }, []);
  return null;
}
