import { IntroSplash } from "@/components/IntroSplash";
import { ThemeToggle } from "@/components/ThemeToggle";

export default function IntroPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6">
      <ThemeToggle />
      <IntroSplash />
    </main>
  );
}
