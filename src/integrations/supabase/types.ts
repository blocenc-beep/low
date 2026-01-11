export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      admin_settings: {
        Row: {
          description: string | null
          id: string
          setting_key: string
          setting_value: Json
          updated_at: string | null
        }
        Insert: {
          description?: string | null
          id?: string
          setting_key: string
          setting_value: Json
          updated_at?: string | null
        }
        Update: {
          description?: string | null
          id?: string
          setting_key?: string
          setting_value?: Json
          updated_at?: string | null
        }
        Relationships: []
      }
      candles: {
        Row: {
          close_price: number
          created_at: string | null
          high_price: number
          id: string
          low_price: number
          open_price: number
          timeframe: string
          timestamp: string
          token_id: string | null
          volume: number
        }
        Insert: {
          close_price: number
          created_at?: string | null
          high_price: number
          id?: string
          low_price: number
          open_price: number
          timeframe: string
          timestamp: string
          token_id?: string | null
          volume: number
        }
        Update: {
          close_price?: number
          created_at?: string | null
          high_price?: number
          id?: string
          low_price?: number
          open_price?: number
          timeframe?: string
          timestamp?: string
          token_id?: string | null
          volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "candles_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      chat_messages: {
        Row: {
          created_at: string | null
          gift_amount: number | null
          gift_recipient_id: string | null
          id: string
          message: string
          sender_id: string
        }
        Insert: {
          created_at?: string | null
          gift_amount?: number | null
          gift_recipient_id?: string | null
          id?: string
          message: string
          sender_id: string
        }
        Update: {
          created_at?: string | null
          gift_amount?: number | null
          gift_recipient_id?: string | null
          id?: string
          message?: string
          sender_id?: string
        }
        Relationships: []
      }
      chat_messages_archive: {
        Row: {
          created_at: string | null
          gift_amount: number | null
          gift_recipient_id: string | null
          id: string
          message: string
          sender_id: string
        }
        Insert: {
          created_at?: string | null
          gift_amount?: number | null
          gift_recipient_id?: string | null
          id: string
          message: string
          sender_id: string
        }
        Update: {
          created_at?: string | null
          gift_amount?: number | null
          gift_recipient_id?: string | null
          id?: string
          message?: string
          sender_id?: string
        }
        Relationships: []
      }
      holdings: {
        Row: {
          amount: number
          buy_price: number | null
          created_at: string | null
          id: string
          token_id: string
          updated_at: string | null
          user_id: string
        }
        Insert: {
          amount?: number
          buy_price?: number | null
          created_at?: string | null
          id?: string
          token_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          buy_price?: number | null
          created_at?: string | null
          id?: string
          token_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "holdings_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      lottery_rounds: {
        Row: {
          created_at: string | null
          end_time: string | null
          id: string
          pot_amount: number | null
          prize_amount: number | null
          prize_claimed: boolean | null
          round_number: number
          start_time: string | null
          status: string | null
          ticket_price: number | null
          total_tickets: number | null
          winner_id: string | null
          winner_ticket_number: number | null
        }
        Insert: {
          created_at?: string | null
          end_time?: string | null
          id?: string
          pot_amount?: number | null
          prize_amount?: number | null
          prize_claimed?: boolean | null
          round_number: number
          start_time?: string | null
          status?: string | null
          ticket_price?: number | null
          total_tickets?: number | null
          winner_id?: string | null
          winner_ticket_number?: number | null
        }
        Update: {
          created_at?: string | null
          end_time?: string | null
          id?: string
          pot_amount?: number | null
          prize_amount?: number | null
          prize_claimed?: boolean | null
          round_number?: number
          start_time?: string | null
          status?: string | null
          ticket_price?: number | null
          total_tickets?: number | null
          winner_id?: string | null
          winner_ticket_number?: number | null
        }
        Relationships: []
      }
      lottery_tickets: {
        Row: {
          created_at: string | null
          id: string
          round_id: string | null
          ticket_number: number
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          round_id?: string | null
          ticket_number: number
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          round_id?: string | null
          ticket_number?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lottery_tickets_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "lottery_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          amount: number
          created_at: string | null
          filled_amount: number | null
          id: string
          is_bot: boolean | null
          order_type: string
          price: number | null
          side: string
          status: string | null
          token_id: string | null
          user_id: string | null
        }
        Insert: {
          amount: number
          created_at?: string | null
          filled_amount?: number | null
          id?: string
          is_bot?: boolean | null
          order_type: string
          price?: number | null
          side: string
          status?: string | null
          token_id?: string | null
          user_id?: string | null
        }
        Update: {
          amount?: number
          created_at?: string | null
          filled_amount?: number | null
          id?: string
          is_bot?: boolean | null
          order_type?: string
          price?: number | null
          side?: string
          status?: string | null
          token_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      prediction_bets: {
        Row: {
          amount: number
          claimed: boolean | null
          created_at: string | null
          id: string
          payout: number | null
          prediction: string
          round_id: string | null
          user_id: string
        }
        Insert: {
          amount: number
          claimed?: boolean | null
          created_at?: string | null
          id?: string
          payout?: number | null
          prediction: string
          round_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          claimed?: boolean | null
          created_at?: string | null
          id?: string
          payout?: number | null
          prediction?: string
          round_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "prediction_bets_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "prediction_rounds"
            referencedColumns: ["id"]
          },
        ]
      }
      prediction_rounds: {
        Row: {
          created_at: string | null
          down_pot: number | null
          end_time: string
          ending_price: number | null
          id: string
          result: string | null
          start_time: string
          starting_price: number
          status: string | null
          token_id: string | null
          total_pot: number | null
          up_pot: number | null
        }
        Insert: {
          created_at?: string | null
          down_pot?: number | null
          end_time?: string
          ending_price?: number | null
          id?: string
          result?: string | null
          start_time?: string
          starting_price: number
          status?: string | null
          token_id?: string | null
          total_pot?: number | null
          up_pot?: number | null
        }
        Update: {
          created_at?: string | null
          down_pot?: number | null
          end_time?: string
          ending_price?: number | null
          id?: string
          result?: string | null
          start_time?: string
          starting_price?: number
          status?: string | null
          token_id?: string | null
          total_pot?: number | null
          up_pot?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "prediction_rounds_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          balance: number | null
          created_at: string | null
          email: string
          id: string
        }
        Insert: {
          balance?: number | null
          created_at?: string | null
          email: string
          id: string
        }
        Update: {
          balance?: number | null
          created_at?: string | null
          email?: string
          id?: string
        }
        Relationships: []
      }
      tokens: {
        Row: {
          circulating_supply: number
          created_at: string | null
          creator_id: string | null
          current_price: number | null
          id: string
          liquidity: number | null
          market_cap: number | null
          market_price: number | null
          name: string
          owner_reserve: number | null
          price_change_24h: number | null
          status: string | null
          symbol: string
          total_supply: number
          volume_24h: number | null
        }
        Insert: {
          circulating_supply: number
          created_at?: string | null
          creator_id?: string | null
          current_price?: number | null
          id?: string
          liquidity?: number | null
          market_cap?: number | null
          market_price?: number | null
          name: string
          owner_reserve?: number | null
          price_change_24h?: number | null
          status?: string | null
          symbol: string
          total_supply: number
          volume_24h?: number | null
        }
        Update: {
          circulating_supply?: number
          created_at?: string | null
          creator_id?: string | null
          current_price?: number | null
          id?: string
          liquidity?: number | null
          market_cap?: number | null
          market_price?: number | null
          name?: string
          owner_reserve?: number | null
          price_change_24h?: number | null
          status?: string | null
          symbol?: string
          total_supply?: number
          volume_24h?: number | null
        }
        Relationships: []
      }
      trades: {
        Row: {
          amount: number
          buyer_id: string | null
          created_at: string | null
          id: string
          price: number
          seller_id: string | null
          token_id: string | null
          total: number
        }
        Insert: {
          amount: number
          buyer_id?: string | null
          created_at?: string | null
          id?: string
          price: number
          seller_id?: string | null
          token_id?: string | null
          total: number
        }
        Update: {
          amount?: number
          buyer_id?: string | null
          created_at?: string | null
          id?: string
          price?: number
          seller_id?: string | null
          token_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "trades_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      user_rewards: {
        Row: {
          amount: number
          claimed: boolean | null
          created_at: string | null
          expires_at: string | null
          id: string
          reward_type: string
          user_id: string
        }
        Insert: {
          amount: number
          claimed?: boolean | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          reward_type: string
          user_id: string
        }
        Update: {
          amount?: number
          claimed?: boolean | null
          created_at?: string | null
          expires_at?: string | null
          id?: string
          reward_type?: string
          user_id?: string
        }
        Relationships: []
      }
      users: {
        Row: {
          balance: number | null
          created_at: string | null
          id: string
          wallet_address: string
        }
        Insert: {
          balance?: number | null
          created_at?: string | null
          id?: string
          wallet_address: string
        }
        Update: {
          balance?: number | null
          created_at?: string | null
          id?: string
          wallet_address?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
