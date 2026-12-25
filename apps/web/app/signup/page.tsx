import Link from "next/link";
import { config, isPathSiteMode } from "@medstore/core";
import { IconCross } from "@/components/icons";
import { SignupForm } from "./SignupForm";

export const metadata = { title: "Create your pharmacy" };
export const dynamic = "force-dynamic";

export default function SignupPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-background p-4">
      <div className="w-full max-w-lg">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#003032] text-accent shadow-sm">
            <IconCross className="h-6 w-6" />
          </div>
          <div className="text-2xl font-bold tracking-tight text-foreground">MedStore</div>
          <p className="mt-1 text-sm text-muted-foreground">Set up your medical store, personal website & QR code in two minutes</p>
        </div>
        <div className="card p-6 shadow-xs">
          <SignupForm siteRoot={config.siteRoot()} appHost={config.appHost()} pathMode={isPathSiteMode()} />
        </div>
        <p className="mt-4 text-center text-sm text-muted-foreground">
          Already have an account?{" "}
          <Link href="/login" className="link font-semibold">
            Log in
          </Link>
        </p>
      </div>
    </main>
  );
}
