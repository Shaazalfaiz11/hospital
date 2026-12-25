import Link from "next/link";
import { redirect } from "next/navigation";
import { IconCross } from "@/components/icons";
import { getStaff } from "@/lib/session";
import { LoginForm } from "./LoginForm";

export const metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ admin?: string }> }) {
  const sp = await searchParams;
  if (!sp.admin && (await getStaff())) redirect("/");
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#003032] text-accent shadow-sm">
            <IconCross className="h-6 w-6" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">MedStore</div>
          <p className="mt-1 text-sm text-muted-foreground">Billing, stock and online orders for your medical store</p>
        </div>
        <div className="card p-6 shadow-xs">
          {sp.admin === "denied" ? (
            <p className="mb-4 rounded-lg border border-warning/30 bg-warning/10 p-2.5 text-sm text-warning">
              This account is not a platform admin.
            </p>
          ) : null}
          <LoginForm />
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          New pharmacy?{" "}
          <Link href="/signup" className="link font-semibold">
            Create your store & QR link
          </Link>
        </p>
      </div>
    </main>
  );
}
