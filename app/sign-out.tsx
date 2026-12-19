import { LogOut } from "lucide-react";

/** Sign-out works without JavaScript: a plain form POST to the logout endpoint. */
export default function SignOutButton({ className = "", iconOnly = false, withIcon = false }: { className?: string; iconOnly?: boolean; withIcon?: boolean }) {
  return (
    <form method="post" action="/api/auth/logout" className="signout-form">
      <button type="submit" className={className} aria-label="Sign out" title="Sign out">
        {(iconOnly || withIcon) && <LogOut size={iconOnly ? 18 : 17} />}
        {!iconOnly && "Sign out"}
      </button>
    </form>
  );
}
