import Link from "next/link";

/** Centered layout for the auth pages (login / register / verify / …). */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b py-4">
        <div className="container">
          <Link href="/" className="text-lg font-bold tracking-tight">
            VBook
          </Link>
        </div>
      </header>
      <main className="flex flex-1 items-center justify-center px-4 py-10">
        {children}
      </main>
      <footer className="py-6 text-center text-sm text-muted-foreground">
        VBook — the social network for your school
      </footer>
    </div>
  );
}
