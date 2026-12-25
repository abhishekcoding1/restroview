"use client";
import { useEffect, useRef } from "react";

/** Design size of the hero stage. The whole scene scales from this, so the mock UI keeps its proportions. */
const STAGE_W = 740; // 680 of scene plus room for the 3D overhang on each side

/**
 * The hero's 3D stage: scales the scene to its container, tilts it toward the pointer on
 * desktop, and pauses its loops while it is off screen.
 */
export function HeroStage({ children }: { children: React.ReactNode }) {
  const fit = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = fit.current;
    if (!el) return;
    const size = new ResizeObserver(([entry]) => el.style.setProperty("--s", String(Math.min(1.05, entry.contentRect.width / STAGE_W))));
    size.observe(el);
    const view = new IntersectionObserver(([entry]) => el.classList.toggle("is-off", !entry.isIntersecting));
    view.observe(el);
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const host = el.closest("section") ?? el;
    let frame = 0;
    const move = (e: PointerEvent) => {
      const r = el.getBoundingClientRect();
      const x = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
      const y = Math.max(-1, Math.min(1, ((e.clientY - r.top) / r.height - 0.5) * 2));
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => { el.style.setProperty("--tx", x.toFixed(3)); el.style.setProperty("--ty", y.toFixed(3)); });
    };
    const leave = () => { cancelAnimationFrame(frame); el.style.setProperty("--tx", "0"); el.style.setProperty("--ty", "0"); };
    if (fine && !calm) { host.addEventListener("pointermove", move as EventListener); host.addEventListener("pointerleave", leave); }
    return () => {
      size.disconnect(); view.disconnect(); cancelAnimationFrame(frame);
      host.removeEventListener("pointermove", move as EventListener); host.removeEventListener("pointerleave", leave);
    };
  }, []);
  return <div className="lx-fit" ref={fit}><div className="lx-stage">{children}</div></div>;
}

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
