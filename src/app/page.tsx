import { InjeraLogo } from "@/components/InjeraLogo";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function Home() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <ThemeToggle />
      <InjeraLogo />
    </main>
  );
}
