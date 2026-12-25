import { PageHeader } from "@/components/ui";
import { requireStaff } from "@/lib/session";
import { OpeningImport } from "./OpeningImport";

export const metadata = { title: "Import opening stock" };

export default async function OpeningPage() {
  await requireStaff("stock.adjust");
  return (
    <>
      <PageHeader
        title="Import opening stock"
        sub="For a new store: paste rows from Excel (or a CSV file). Missing medicines are created. Every row or none is saved."
      />
      <OpeningImport />
    </>
  );
}
