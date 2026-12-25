/**
 * SMS through MSG91 (DLT-registered templates). Without MSG91_AUTH_KEY the
 * message is printed to the server log so OTP login works in development.
 */
export interface SmsJob {
  mobile: string;
  kind: "OTP" | "STATUS";
  otp?: string;
  text?: string;
  vars?: Record<string, string>;
}

export const smsConfigured = () => Boolean(process.env.MSG91_AUTH_KEY);

export async function sendSms(job: SmsJob): Promise<void> {
  const mobile = "91" + job.mobile.replace(/\D/g, "").slice(-10);
  if (!smsConfigured()) {
    console.log(`[sms:dev] to ${mobile}: ${job.kind === "OTP" ? `OTP ${job.otp}` : job.text}`);
    return;
  }
  const authkey = process.env.MSG91_AUTH_KEY!;
  if (job.kind === "OTP") {
    const res = await fetch(`https://control.msg91.com/api/v5/otp?template_id=${process.env.MSG91_OTP_TEMPLATE_ID}&mobile=${mobile}&otp=${job.otp}`, {
      method: "POST",
      headers: { authkey, "content-type": "application/json" },
      body: JSON.stringify({}),
    });
    if (!res.ok) throw new Error(`MSG91 OTP failed: ${res.status} ${await res.text()}`);
    return;
  }
  const res = await fetch("https://control.msg91.com/api/v5/flow", {
    method: "POST",
    headers: { authkey, "content-type": "application/json" },
    body: JSON.stringify({
      template_id: process.env.MSG91_STATUS_TEMPLATE_ID,
      short_url: "0",
      recipients: [{ mobiles: mobile, ...(job.vars ?? { message: job.text ?? "" }) }],
    }),
  });
  if (!res.ok) throw new Error(`MSG91 flow failed: ${res.status} ${await res.text()}`);
}
