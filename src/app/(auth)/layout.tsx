import Link from "next/link";
import { Logo } from "@/components/logo";

/** Centered layout for the auth pages (login / register / …). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b py-4">
        <div className="container">
          <Link href="/" aria-label="VeeBook home">
            <Logo size="sm" />
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        {children}
      </main>
      <footer className="py-6 text-center text-sm text-muted-foreground">
        VeeBook — the social network for your school
      </footer>
    </div>
  );
}
