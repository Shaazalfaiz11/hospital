import { getCustomer, getStore } from "@/lib/customer";
import { Checkout } from "./Checkout";

export const metadata = { title: "Cart" };

export default async function CartPage({ params }: { params: Promise<{ tenant: string }> }) {
  const { tenant } = await params;
  const store = await getStore(tenant);
  const customer = await getCustomer(store.tenantId);
  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <Checkout
        slug={tenant}
        storeName={store.name}
        whatsapp={store.site.whatsapp}
        phone={store.site.phone}
        branchCode={store.branch.code}
        branchName={store.branch.name}
        ordersOpen={store.settings.onlineOrdersEnabled}
        pincodes={store.settings.deliveryPincodes}
        customer={customer ? { name: customer.name, mobile: customer.mobile, address: customer.address } : null}
      />
    </div>
  );
}
