import { siteUrl } from "@medstore/core";
import { requireStaff } from "@/lib/session";
import { PrintButton } from "@/app/(staff)/h1/PrintButton";

export const metadata = { title: "QR poster" };

export default async function Poster({ searchParams }: { searchParams: Promise<{ branch?: string }> }) {
  const ctx = await requireStaff("website.manage");
  const code = (await searchParams).branch;
  const branch = ctx.branches.find((b) => b.code === code);
  const url = siteUrl(ctx.tenantSlug, branch ? `/b/${branch.code}` : "/");
  return (
    <div className="mx-auto flex min-h-screen max-w-[210mm] flex-col items-center justify-center bg-white p-10 text-center">
      <style>{`@page { size: A4; margin: 10mm; }`}</style>
      <div className="no-print mb-6">
        <PrintButton label="Print poster" />
      </div>
      <h1 className="text-5xl font-bold text-brand-800">{ctx.tenantName}</h1>
      {branch && ctx.branches.length > 1 ? <div className="mt-2 text-2xl text-slate-600">{branch.name}</div> : null}
      <p className="mt-8 text-3xl font-semibold">Scan to order medicines online</p>
      <p className="mt-2 text-xl text-slate-600">Check stock · Upload prescription · Pick up or get it delivered</p>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/api/qr?format=svg${branch ? `&branch=${branch.code}` : ""}`} alt="QR code" className="mt-10 w-[110mm]" />
      <p className="mt-6 text-xl break-all">{url.replace(/^https?:\/\//, "")}</p>
      <p className="mt-10 text-lg text-slate-500">दवाइयाँ ऑनलाइन ऑर्डर करने के लिए स्कैन करें</p>
    </div>
  );
}
