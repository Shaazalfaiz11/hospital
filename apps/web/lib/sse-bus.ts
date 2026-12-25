import "server-only";
import pg from "pg";
import type { AppEvent } from "@medstore/contracts";

type Listener = (e: AppEvent) => void;

/**
 * One LISTEN connection per web instance on the direct (non-pooled) endpoint.
 * Uses exponential backoff and a single reconnect timer to prevent leaks on DB restarts.
 */
class EventBus {
  private client: pg.Client | null = null;
  private connecting: Promise<void> | null = null;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private backoffMs = 2_000;
  private listeners = new Set<Listener>();

  subscribe(l: Listener) {
    this.listeners.add(l);
    void this.ensure();
    return () => {
      this.listeners.delete(l);
    };
  }

  private scheduleReconnect() {
    if (this.reconnectTimer || this.listeners.size === 0) return;
    const wait = this.backoffMs;
    this.backoffMs = Math.min(this.backoffMs * 2, 30_000);
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      void this.ensure();
    }, wait);
  }

  private ensure(): Promise<void> {
    if (this.client) return Promise.resolve();
    this.connecting ??= (async () => {
      const client = new pg.Client({
        connectionString: process.env.DATABASE_URL_DIRECT ?? process.env.DATABASE_URL,
        keepAlive: true,
        connectionTimeoutMillis: 10_000,
        application_name: "medstore-web-listen",
      });
      client.on("notification", (msg) => {
        if (!msg.payload) return;
        let ev: AppEvent;
        try {
          ev = JSON.parse(msg.payload);
        } catch {
          return;
        }
        for (const l of this.listeners) {
          try {
            l(ev);
          } catch (e) {
            console.error("[sse-bus] listener failed", e);
          }
        }
      });
      const reset = (why: unknown) => {
        console.warn("[sse-bus] LISTEN connection lost, reconnecting", why);
        if (this.client === client) this.client = null;
        client.end().catch(() => {});
        this.scheduleReconnect();
      };
      client.on("error", reset);
      client.on("end", () => this.client === client && reset("end"));
      await client.connect();
      await client.query("LISTEN app_events");
      this.client = client;
      this.backoffMs = 2_000;
    })()
      .catch((e) => {
        console.error("[sse-bus] connect failed", e);
        this.scheduleReconnect();
      })
      .finally(() => {
        this.connecting = null;
      });
    return this.connecting;
  }
}

const g = globalThis as unknown as { __medstoreBus?: EventBus };
export const bus: EventBus = (g.__medstoreBus ??= new EventBus());
