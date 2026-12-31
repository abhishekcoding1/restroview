"use client";
import { useEffect, useRef, useState } from "react";
import { ArrowRight, BadgeIndianRupee, ChevronRight, House, LayoutGrid, LogIn, Menu, ScanLine, ShieldCheck, Store, X } from "lucide-react";
import { BrandIcon } from "@/components/brand/brand-mark";
import "@/styles/base/mobile-nav.css";

const LINKS = [
  { label: "Home", href: "/", detail: "Back to the start", icon: House, key: "home" },
  { label: "Features", href: "/#features", detail: "Everything in one workspace", icon: LayoutGrid, key: "features" },
  { label: "How it works", href: "/#how-it-works", detail: "From table to kitchen", icon: ScanLine, key: "how" },
  { label: "For restaurants", href: "/#your-brand", detail: "Your logo, your colours", icon: Store, key: "brand" },
  { label: "Pricing", href: "/pricing", detail: "Plans for every restaurant", icon: BadgeIndianRupee, key: "pricing" },
];

/** Off-canvas navigation for phones and small tablets: a native modal dialog, so focus and Esc just work. */
export default function MobileNav({ signedIn = false, superAdmin = false, current = "home" }: { signedIn?: boolean; superAdmin?: boolean; current?: string }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);

  const show = () => { dialog.current?.showModal(); setOpen(true); };
  const hide = () => {
    const d = dialog.current;
    if (!d?.open) return;
    // Let the panel slide out before the dialog leaves the top layer.
    d.dataset.closing = "";
    const done = () => { delete d.dataset.closing; d.close(); };
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) done();
    else setTimeout(done, 240);
  };

  useEffect(() => {
    const d = dialog.current;
    if (!d) return;
    const onClose = () => setOpen(false);
    const onCancel = (e: Event) => { e.preventDefault(); hide(); };
    d.addEventListener("close", onClose);
    d.addEventListener("cancel", onCancel);
    return () => { d.removeEventListener("close", onClose); d.removeEventListener("cancel", onCancel); };
  }, []);

  // Keep the page behind still while the menu is open.
  useEffect(() => {
    document.documentElement.classList.toggle("rv-menu-open", open);
    return () => document.documentElement.classList.remove("rv-menu-open");
  }, [open]);

  const dashboard = superAdmin ? "/admin" : "/dashboard";
  return (
    <>
      <button type="button" className="mnav-toggle" aria-label="Open menu" aria-expanded={open} aria-controls="rv-mobile-menu" onClick={show}><Menu size={21} /></button>
      <dialog id="rv-mobile-menu" ref={dialog} className="mnav" aria-label="Menu" onClick={(e) => { if (e.target === e.currentTarget) hide(); }}>
        <div className="mnav-panel">
          <div className="mnav-head">
            <a href="/" className="mnav-brand" onClick={hide}><BrandIcon size={38} /><b>Restro<span>View</span></b></a>
            <button type="button" className="mnav-close" autoFocus aria-label="Close menu" onClick={hide}><X size={20} /></button>
          </div>
          <nav className="mnav-links" aria-label="Mobile navigation">
            {LINKS.map(({ label, href, detail, icon: Icon, key }, i) => (
              <a key={key} href={href} onClick={hide} aria-current={key === current ? "page" : undefined} style={{ "--i": i } as React.CSSProperties}>
                <span className="mnav-icon"><Icon size={19} /></span>
                <span className="mnav-text"><b>{label}</b><small>{detail}</small></span>
                <ChevronRight size={17} className="mnav-chev" />
              </a>
            ))}
          </nav>
          <div className="mnav-foot">
            {signedIn ? (
              <a href={dashboard} className="mnav-cta">{superAdmin ? "Open Super Admin" : "Open your dashboard"}<ArrowRight size={18} /></a>
            ) : (
              <>
                <a href="/signup" className="mnav-cta">Create your restaurant<ArrowRight size={18} /></a>
                <a href="/login" className="mnav-login"><LogIn size={17} /> Log in</a>
              </>
            )}
            <p className="mnav-note"><ShieldCheck size={15} /> Guests pay you directly. No commission on your bills.</p>
          </div>
        </div>
      </dialog>
    </>
  );
}
