import { sendSms, type SmsJob } from "@medstore/core/sms";

export async function sendSmsJob(job: SmsJob) {
  await sendSms(job); // throws on provider errors so pg-boss retries (×3)
}
