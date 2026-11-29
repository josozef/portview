import "server-only";

import { decryptSecret, getEncryptionKey } from "@/lib/crypto/secrets";
import { createSnapTradeProvider } from "@/lib/providers/snaptrade/client";
import type { PortfolioProvider } from "@/lib/providers/types";

export type StoredConnection = { id: string; user_id: string; client_id: string; consumer_key_ciphertext: string };

export function providerForConnection(conn: StoredConnection): PortfolioProvider {
  return createSnapTradeProvider({ clientId: conn.client_id, consumerKey: decryptSecret(conn.consumer_key_ciphertext, getEncryptionKey()) });
}
