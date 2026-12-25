"use server";
import { CancelSaleInput, ReturnSaleInput, SaleInput } from "@medstore/contracts";
import { cancelSale, finalizeSale, returnSale } from "@medstore/core";
import { staffAction } from "@/lib/actions";

export async function createSale(raw: unknown) {
  return staffAction("sales.create", (ctx, tx) => finalizeSale(tx, ctx, SaleInput.parse({ ...(raw as object), channel: "POS", onlineOrderId: null })));
}

export async function cancelSaleAction(saleId: string, raw: unknown) {
  return staffAction("sales.create", async (ctx, tx) => {
    const input = CancelSaleInput.parse(raw);
    await cancelSale(tx, ctx, saleId, input.reason, input.overridePin);
    return { ok: true };
  });
}

export async function returnSaleAction(saleId: string, raw: unknown) {
  return staffAction("sales.return", (ctx, tx) => returnSale(tx, ctx, saleId, ReturnSaleInput.parse(raw)));
}
