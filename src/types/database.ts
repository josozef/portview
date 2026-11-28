/**
 * Database types for supabase-js.
 *
 * Hand-written to match supabase/migrations for now. Once the Supabase project
 * exists, regenerate with:
 *   npx supabase gen types typescript --project-id <project-ref> > src/types/database.ts
 */

export type AssetClass = "stock" | "etf" | "mutual_fund" | "bond" | "crypto" | "cash" | "other";

export type TransactionType =
  | "buy"
  | "sell"
  | "dividend"
  | "interest"
  | "deposit"
  | "withdrawal"
  | "fee"
  | "split";

export type Database = {
  public: {
    Tables: {
      portfolios: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          base_currency: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id?: string;
          name: string;
          base_currency?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["portfolios"]["Insert"]>;
        Relationships: [];
      };
      transactions: {
        Row: {
          id: string;
          portfolio_id: string;
          type: TransactionType;
          symbol: string | null;
          asset_class: AssetClass | null;
          quantity: number;
          price: number;
          fees: number;
          currency: string;
          executed_at: string;
          notes: string | null;
          created_at: string;
        };
        Insert: {
          id?: string;
          portfolio_id: string;
          type: TransactionType;
          symbol?: string | null;
          asset_class?: AssetClass | null;
          quantity?: number;
          price?: number;
          fees?: number;
          currency?: string;
          executed_at?: string;
          notes?: string | null;
          created_at?: string;
        };
        Update: Partial<Database["public"]["Tables"]["transactions"]["Insert"]>;
        Relationships: [
          {
            foreignKeyName: "transactions_portfolio_id_fkey";
            columns: ["portfolio_id"];
            isOneToOne: false;
            referencedRelation: "portfolios";
            referencedColumns: ["id"];
          },
        ];
      };
      asset_prices: {
        Row: { symbol: string; price: number; currency: string; as_of: string };
        Insert: { symbol: string; price: number; currency?: string; as_of?: string };
        Update: Partial<Database["public"]["Tables"]["asset_prices"]["Insert"]>;
        Relationships: [];
      };
    };
    Views: {
      holdings: {
        Row: {
          portfolio_id: string;
          symbol: string;
          asset_class: AssetClass | null;
          quantity: number;
          average_cost: number;
          last_price: number | null;
          price_as_of: string | null;
        };
        Relationships: [];
      };
    };
    Functions: Record<string, never>;
    Enums: {
      asset_class: AssetClass;
      transaction_type: TransactionType;
    };
    CompositeTypes: Record<string, never>;
  };
};

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type Views<T extends keyof Database["public"]["Views"]> =
  Database["public"]["Views"][T]["Row"];
