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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      ad_watch_progress: {
        Row: {
          ads_watched: number
          created_at: string | null
          cycle_cooldown_until: string | null
          id: string
          last_watch_at: string | null
          user_id: string
        }
        Insert: {
          ads_watched?: number
          created_at?: string | null
          cycle_cooldown_until?: string | null
          id?: string
          last_watch_at?: string | null
          user_id: string
        }
        Update: {
          ads_watched?: number
          created_at?: string | null
          cycle_cooldown_until?: string | null
          id?: string
          last_watch_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      admin_audit_logs: {
        Row: {
          action_type: string
          admin_id: string
          created_at: string | null
          id: string
          new_value: Json | null
          old_value: Json | null
          target_id: string | null
          target_table: string | null
        }
        Insert: {
          action_type: string
          admin_id: string
          created_at?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          target_id?: string | null
          target_table?: string | null
        }
        Update: {
          action_type?: string
          admin_id?: string
          created_at?: string | null
          id?: string
          new_value?: Json | null
          old_value?: Json | null
          target_id?: string | null
          target_table?: string | null
        }
        Relationships: []
      }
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
      bot_learning_memory: {
        Row: {
          best_hours: Json | null
          bot_id: string
          created_at: string | null
          id: string
          last_entry_amount: number | null
          last_entry_price: number | null
          last_entry_side: string | null
          optimal_conditions: Json | null
          pattern_success: Json | null
          profitable_trades: number | null
          token_id: string | null
          total_pnl: number | null
          total_trades: number | null
          updated_at: string | null
        }
        Insert: {
          best_hours?: Json | null
          bot_id: string
          created_at?: string | null
          id?: string
          last_entry_amount?: number | null
          last_entry_price?: number | null
          last_entry_side?: string | null
          optimal_conditions?: Json | null
          pattern_success?: Json | null
          profitable_trades?: number | null
          token_id?: string | null
          total_pnl?: number | null
          total_trades?: number | null
          updated_at?: string | null
        }
        Update: {
          best_hours?: Json | null
          bot_id?: string
          created_at?: string | null
          id?: string
          last_entry_amount?: number | null
          last_entry_price?: number | null
          last_entry_side?: string | null
          optimal_conditions?: Json | null
          pattern_success?: Json | null
          profitable_trades?: number | null
          token_id?: string | null
          total_pnl?: number | null
          total_trades?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "bot_learning_memory_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_pool_transactions: {
        Row: {
          amount: number
          asset_type: string | null
          bot_id: string | null
          created_at: string | null
          description: string | null
          id: string
          pool_id: string
          transaction_type: string
        }
        Insert: {
          amount: number
          asset_type?: string | null
          bot_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          pool_id: string
          transaction_type: string
        }
        Update: {
          amount?: number
          asset_type?: string | null
          bot_id?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          pool_id?: string
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "bot_pool_transactions_bot_id_fkey"
            columns: ["bot_id"]
            isOneToOne: false
            referencedRelation: "market_maker_bots"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "bot_pool_transactions_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "bot_pools"
            referencedColumns: ["id"]
          },
        ]
      }
      bot_pools: {
        Row: {
          created_at: string | null
          id: string
          max_token_per_trade: number | null
          max_usdt_per_trade: number | null
          token_balance: number | null
          token_id: string
          total_deposited: number
          total_withdrawn: number
          updated_at: string | null
          usdt_balance: number
        }
        Insert: {
          created_at?: string | null
          id?: string
          max_token_per_trade?: number | null
          max_usdt_per_trade?: number | null
          token_balance?: number | null
          token_id: string
          total_deposited?: number
          total_withdrawn?: number
          updated_at?: string | null
          usdt_balance?: number
        }
        Update: {
          created_at?: string | null
          id?: string
          max_token_per_trade?: number | null
          max_usdt_per_trade?: number | null
          token_balance?: number | null
          token_id?: string
          total_deposited?: number
          total_withdrawn?: number
          updated_at?: string | null
          usdt_balance?: number
        }
        Relationships: [
          {
            foreignKeyName: "bot_pools_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: true
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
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
      card_war_entries: {
        Row: {
          card_display: string | null
          card_value: number | null
          created_at: string
          game_id: string | null
          id: string
          payout: number | null
          status: string
          user_id: string
        }
        Insert: {
          card_display?: string | null
          card_value?: number | null
          created_at?: string
          game_id?: string | null
          id?: string
          payout?: number | null
          status?: string
          user_id: string
        }
        Update: {
          card_display?: string | null
          card_value?: number | null
          created_at?: string
          game_id?: string | null
          id?: string
          payout?: number | null
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "card_war_entries_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "card_war_games"
            referencedColumns: ["id"]
          },
        ]
      }
      card_war_games: {
        Row: {
          completed_at: string | null
          created_at: string
          entry_fee: number
          game_deadline: string | null
          id: string
          max_players: number
          min_players: number
          status: string
          total_pot: number
          winner_card: string | null
          winner_id: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          entry_fee?: number
          game_deadline?: string | null
          id?: string
          max_players?: number
          min_players?: number
          status?: string
          total_pot?: number
          winner_card?: string | null
          winner_id?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          entry_fee?: number
          game_deadline?: string | null
          id?: string
          max_players?: number
          min_players?: number
          status?: string
          total_pot?: number
          winner_card?: string | null
          winner_id?: string | null
        }
        Relationships: []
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
      coin_flip_entries: {
        Row: {
          created_at: string
          entry_fee: number
          game_id: string | null
          id: string
          payout: number | null
          side: string
          status: string
          user_id: string
        }
        Insert: {
          created_at?: string
          entry_fee?: number
          game_id?: string | null
          id?: string
          payout?: number | null
          side: string
          status?: string
          user_id: string
        }
        Update: {
          created_at?: string
          entry_fee?: number
          game_id?: string | null
          id?: string
          payout?: number | null
          side?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "coin_flip_entries_game_id_fkey"
            columns: ["game_id"]
            isOneToOne: false
            referencedRelation: "coin_flip_games"
            referencedColumns: ["id"]
          },
        ]
      }
      coin_flip_games: {
        Row: {
          completed_at: string | null
          created_at: string
          entry_fee: number
          game_deadline: string | null
          heads_players: string[] | null
          id: string
          loser_ids: string[] | null
          matching_deadline: string | null
          status: string
          tails_players: string[] | null
          total_pot: number
          winner_ids: string[] | null
          winner_side: string | null
        }
        Insert: {
          completed_at?: string | null
          created_at?: string
          entry_fee?: number
          game_deadline?: string | null
          heads_players?: string[] | null
          id?: string
          loser_ids?: string[] | null
          matching_deadline?: string | null
          status?: string
          tails_players?: string[] | null
          total_pot?: number
          winner_ids?: string[] | null
          winner_side?: string | null
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          entry_fee?: number
          game_deadline?: string | null
          heads_players?: string[] | null
          id?: string
          loser_ids?: string[] | null
          matching_deadline?: string | null
          status?: string
          tails_players?: string[] | null
          total_pot?: number
          winner_ids?: string[] | null
          winner_side?: string | null
        }
        Relationships: []
      }
      collateral_locks: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          loan_id: string | null
          locked_at: string | null
          release_date: string | null
          status: string | null
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string | null
          id?: string
          loan_id?: string | null
          locked_at?: string | null
          release_date?: string | null
          status?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          loan_id?: string | null
          locked_at?: string | null
          release_date?: string | null
          status?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "collateral_locks_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
        ]
      }
      deposit_requests: {
        Row: {
          admin_notes: string | null
          amount: number
          confirmed_at: string | null
          created_at: string
          id: string
          network: string
          status: string
          transaction_id: string | null
          user_id: string
          wallet_address: string
        }
        Insert: {
          admin_notes?: string | null
          amount: number
          confirmed_at?: string | null
          created_at?: string
          id?: string
          network?: string
          status?: string
          transaction_id?: string | null
          user_id: string
          wallet_address: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          confirmed_at?: string | null
          created_at?: string
          id?: string
          network?: string
          status?: string
          transaction_id?: string | null
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
      exchange_rates: {
        Row: {
          buy_rate: number
          currency_pair: string
          id: string
          is_active: boolean | null
          sell_rate: number
          updated_at: string | null
          updated_by: string | null
        }
        Insert: {
          buy_rate: number
          currency_pair: string
          id?: string
          is_active?: boolean | null
          sell_rate: number
          updated_at?: string | null
          updated_by?: string | null
        }
        Update: {
          buy_rate?: number
          currency_pair?: string
          id?: string
          is_active?: boolean | null
          sell_rate?: number
          updated_at?: string | null
          updated_by?: string | null
        }
        Relationships: []
      }
      friendships: {
        Row: {
          addressee_id: string
          created_at: string | null
          id: string
          requester_id: string
          status: string
          updated_at: string | null
        }
        Insert: {
          addressee_id: string
          created_at?: string | null
          id?: string
          requester_id: string
          status?: string
          updated_at?: string | null
        }
        Update: {
          addressee_id?: string
          created_at?: string | null
          id?: string
          requester_id?: string
          status?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      gift_claims: {
        Row: {
          amount_received: number
          claimed_at: string
          claimer_id: string
          gift_drop_id: string
          id: string
        }
        Insert: {
          amount_received: number
          claimed_at?: string
          claimer_id: string
          gift_drop_id: string
          id?: string
        }
        Update: {
          amount_received?: number
          claimed_at?: string
          claimer_id?: string
          gift_drop_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_claims_gift_drop_id_fkey"
            columns: ["gift_drop_id"]
            isOneToOne: false
            referencedRelation: "gift_drops"
            referencedColumns: ["id"]
          },
        ]
      }
      gift_drops: {
        Row: {
          amount_per_person: number
          claimed_count: number
          created_at: string
          expires_at: string
          id: string
          max_claimers: number
          message: string | null
          sender_id: string
          status: string
          total_amount: number
        }
        Insert: {
          amount_per_person: number
          claimed_count?: number
          created_at?: string
          expires_at: string
          id?: string
          max_claimers: number
          message?: string | null
          sender_id: string
          status?: string
          total_amount: number
        }
        Update: {
          amount_per_person?: number
          claimed_count?: number
          created_at?: string
          expires_at?: string
          id?: string
          max_claimers?: number
          message?: string | null
          sender_id?: string
          status?: string
          total_amount?: number
        }
        Relationships: []
      }
      gift_items: {
        Row: {
          commission_percent: number | null
          created_at: string | null
          emoji: string
          id: string
          is_active: boolean | null
          name: string
          price: number
          rarity: string | null
          resale_value: number
          sort_order: number | null
        }
        Insert: {
          commission_percent?: number | null
          created_at?: string | null
          emoji: string
          id?: string
          is_active?: boolean | null
          name: string
          price: number
          rarity?: string | null
          resale_value: number
          sort_order?: number | null
        }
        Update: {
          commission_percent?: number | null
          created_at?: string | null
          emoji?: string
          id?: string
          is_active?: boolean | null
          name?: string
          price?: number
          rarity?: string | null
          resale_value?: number
          sort_order?: number | null
        }
        Relationships: []
      }
      gift_transactions: {
        Row: {
          commission: number | null
          created_at: string | null
          gift_item_id: string
          id: string
          quantity: number | null
          recipient_id: string
          sender_id: string
          total_value: number
          transaction_type: string
        }
        Insert: {
          commission?: number | null
          created_at?: string | null
          gift_item_id: string
          id?: string
          quantity?: number | null
          recipient_id: string
          sender_id: string
          total_value: number
          transaction_type: string
        }
        Update: {
          commission?: number | null
          created_at?: string | null
          gift_item_id?: string
          id?: string
          quantity?: number | null
          recipient_id?: string
          sender_id?: string
          total_value?: number
          transaction_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "gift_transactions_gift_item_id_fkey"
            columns: ["gift_item_id"]
            isOneToOne: false
            referencedRelation: "gift_items"
            referencedColumns: ["id"]
          },
        ]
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
      investment_payouts: {
        Row: {
          amount: number
          created_at: string
          from_investment_id: string | null
          id: string
          investment_id: string
          recipient_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          from_investment_id?: string | null
          id?: string
          investment_id: string
          recipient_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          from_investment_id?: string | null
          id?: string
          investment_id?: string
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "investment_payouts_from_investment_id_fkey"
            columns: ["from_investment_id"]
            isOneToOne: false
            referencedRelation: "investment_queue"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "investment_payouts_investment_id_fkey"
            columns: ["investment_id"]
            isOneToOne: false
            referencedRelation: "investment_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      investment_pool: {
        Row: {
          active_queue_count: number
          global_hash_rate: number
          id: string
          last_distribution_at: string | null
          last_payout_at: string | null
          pending_distribution: number | null
          pool_balance: number
          total_invested: number
          total_paid_out: number
          total_platform_revenue: number | null
          updated_at: string
        }
        Insert: {
          active_queue_count?: number
          global_hash_rate?: number
          id?: string
          last_distribution_at?: string | null
          last_payout_at?: string | null
          pending_distribution?: number | null
          pool_balance?: number
          total_invested?: number
          total_paid_out?: number
          total_platform_revenue?: number | null
          updated_at?: string
        }
        Update: {
          active_queue_count?: number
          global_hash_rate?: number
          id?: string
          last_distribution_at?: string | null
          last_payout_at?: string | null
          pending_distribution?: number | null
          pool_balance?: number
          total_invested?: number
          total_paid_out?: number
          total_platform_revenue?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      investment_queue: {
        Row: {
          amount: number
          amount_paid: number
          completed_at: string | null
          created_at: string
          hash_rate: number
          id: string
          lock_until: string | null
          queue_position: number | null
          status: string
          target_payout: number
          user_id: string
        }
        Insert: {
          amount: number
          amount_paid?: number
          completed_at?: string | null
          created_at?: string
          hash_rate?: number
          id?: string
          lock_until?: string | null
          queue_position?: number | null
          status?: string
          target_payout: number
          user_id: string
        }
        Update: {
          amount?: number
          amount_paid?: number
          completed_at?: string | null
          created_at?: string
          hash_rate?: number
          id?: string
          lock_until?: string | null
          queue_position?: number | null
          status?: string
          target_payout?: number
          user_id?: string
        }
        Relationships: []
      }
      loans: {
        Row: {
          amount: number
          collateral_amount: number | null
          collateral_locked_price: number | null
          collateral_status: string | null
          collateral_token_amount: number | null
          collateral_token_id: string | null
          collateral_type: string | null
          created_at: string
          daily_interest: number
          duration_days: number
          health_factor: number | null
          id: string
          interest_rate: number
          liquidation_price: number | null
          repayment_date: string
          status: string
          total_repayment: number
          user_id: string
        }
        Insert: {
          amount: number
          collateral_amount?: number | null
          collateral_locked_price?: number | null
          collateral_status?: string | null
          collateral_token_amount?: number | null
          collateral_token_id?: string | null
          collateral_type?: string | null
          created_at?: string
          daily_interest?: number
          duration_days?: number
          health_factor?: number | null
          id?: string
          interest_rate?: number
          liquidation_price?: number | null
          repayment_date: string
          status?: string
          total_repayment?: number
          user_id: string
        }
        Update: {
          amount?: number
          collateral_amount?: number | null
          collateral_locked_price?: number | null
          collateral_status?: string | null
          collateral_token_amount?: number | null
          collateral_token_id?: string | null
          collateral_type?: string | null
          created_at?: string
          daily_interest?: number
          duration_days?: number
          health_factor?: number | null
          id?: string
          interest_rate?: number
          liquidation_price?: number | null
          repayment_date?: string
          status?: string
          total_repayment?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "loans_collateral_token_id_fkey"
            columns: ["collateral_token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      lottery_entries: {
        Row: {
          created_at: string | null
          id: string
          round_id: string | null
          ticket_count: number
          total_paid: number
          updated_at: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          round_id?: string | null
          ticket_count?: number
          total_paid?: number
          updated_at?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          round_id?: string | null
          ticket_count?: number
          total_paid?: number
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lottery_entries_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "lottery_rounds"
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
      market_maker_bots: {
        Row: {
          auto_funding_enabled: boolean | null
          bot_index: number
          created_at: string | null
          defensive_mode: boolean | null
          id: string
          inventory_ratio: number | null
          is_paused: boolean | null
          last_trade_at: string | null
          max_funding_request: number | null
          min_usdt_threshold: number | null
          pool_id: string | null
          status: string | null
          token_balance: number | null
          token_id: string | null
          trades_last_minute: number | null
          trading_frequency_seconds: number | null
          usdt_balance: number | null
        }
        Insert: {
          auto_funding_enabled?: boolean | null
          bot_index: number
          created_at?: string | null
          defensive_mode?: boolean | null
          id?: string
          inventory_ratio?: number | null
          is_paused?: boolean | null
          last_trade_at?: string | null
          max_funding_request?: number | null
          min_usdt_threshold?: number | null
          pool_id?: string | null
          status?: string | null
          token_balance?: number | null
          token_id?: string | null
          trades_last_minute?: number | null
          trading_frequency_seconds?: number | null
          usdt_balance?: number | null
        }
        Update: {
          auto_funding_enabled?: boolean | null
          bot_index?: number
          created_at?: string | null
          defensive_mode?: boolean | null
          id?: string
          inventory_ratio?: number | null
          is_paused?: boolean | null
          last_trade_at?: string | null
          max_funding_request?: number | null
          min_usdt_threshold?: number | null
          pool_id?: string | null
          status?: string | null
          token_balance?: number | null
          token_id?: string | null
          trades_last_minute?: number | null
          trading_frequency_seconds?: number | null
          usdt_balance?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "market_maker_bots_pool_id_fkey"
            columns: ["pool_id"]
            isOneToOne: false
            referencedRelation: "bot_pools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "market_maker_bots_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      mineable_tokens: {
        Row: {
          created_at: string | null
          difficulty_multiplier: number | null
          id: string
          is_active: boolean | null
          min_hash_rate: number | null
          reward_rate: number
          token_id: string
        }
        Insert: {
          created_at?: string | null
          difficulty_multiplier?: number | null
          id?: string
          is_active?: boolean | null
          min_hash_rate?: number | null
          reward_rate?: number
          token_id: string
        }
        Update: {
          created_at?: string | null
          difficulty_multiplier?: number | null
          id?: string
          is_active?: boolean | null
          min_hash_rate?: number | null
          reward_rate?: number
          token_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mineable_tokens_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      mining_earnings: {
        Row: {
          amount: number
          created_at: string
          id: string
          session_id: string | null
          source: string
          user_id: string
        }
        Insert: {
          amount: number
          created_at?: string
          id?: string
          session_id?: string | null
          source?: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          session_id?: string | null
          source?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mining_earnings_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "mining_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      mining_pool_config: {
        Row: {
          id: string
          max_daily_apy: number | null
          min_daily_apy: number | null
          min_lock_hours: number | null
          platform_fee_percent: number | null
          pool_allocation_percent: number | null
          updated_at: string | null
        }
        Insert: {
          id?: string
          max_daily_apy?: number | null
          min_daily_apy?: number | null
          min_lock_hours?: number | null
          platform_fee_percent?: number | null
          pool_allocation_percent?: number | null
          updated_at?: string | null
        }
        Update: {
          id?: string
          max_daily_apy?: number | null
          min_daily_apy?: number | null
          min_lock_hours?: number | null
          platform_fee_percent?: number | null
          pool_allocation_percent?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      mining_sessions: {
        Row: {
          boosts_used: number
          created_at: string
          ends_at: string | null
          hash_rate: number
          id: string
          is_active: boolean
          mining_token_id: string | null
          purchased_hash_rate: number | null
          started_at: string | null
          total_invested: number | null
          total_mined: number
          updated_at: string
          user_id: string
        }
        Insert: {
          boosts_used?: number
          created_at?: string
          ends_at?: string | null
          hash_rate?: number
          id?: string
          is_active?: boolean
          mining_token_id?: string | null
          purchased_hash_rate?: number | null
          started_at?: string | null
          total_invested?: number | null
          total_mined?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          boosts_used?: number
          created_at?: string
          ends_at?: string | null
          hash_rate?: number
          id?: string
          is_active?: boolean
          mining_token_id?: string | null
          purchased_hash_rate?: number | null
          started_at?: string | null
          total_invested?: number | null
          total_mined?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "mining_sessions_mining_token_id_fkey"
            columns: ["mining_token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      mining_upgrades: {
        Row: {
          created_at: string | null
          duration_days: number | null
          hash_rate_boost: number
          icon: string | null
          id: string
          name: string
          price: number
          tier: number | null
        }
        Insert: {
          created_at?: string | null
          duration_days?: number | null
          hash_rate_boost: number
          icon?: string | null
          id?: string
          name: string
          price: number
          tier?: number | null
        }
        Update: {
          created_at?: string | null
          duration_days?: number | null
          hash_rate_boost?: number
          icon?: string | null
          id?: string
          name?: string
          price?: number
          tier?: number | null
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          data: Json | null
          id: string
          is_read: boolean
          message: string
          title: string
          type: string
          user_id: string
        }
        Insert: {
          created_at?: string
          data?: Json | null
          id?: string
          is_read?: boolean
          message: string
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: Json | null
          id?: string
          is_read?: boolean
          message?: string
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      orders: {
        Row: {
          amount: number
          created_at: string | null
          filled_amount: number | null
          id: number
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
          id?: never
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
          id?: never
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
      payment_gateways: {
        Row: {
          account_name: string | null
          account_number: string | null
          created_at: string | null
          daily_limit: number | null
          daily_used: number | null
          gateway_type: string
          id: string
          is_active: boolean | null
          name: string
          sort_order: number | null
          updated_at: string | null
        }
        Insert: {
          account_name?: string | null
          account_number?: string | null
          created_at?: string | null
          daily_limit?: number | null
          daily_used?: number | null
          gateway_type: string
          id?: string
          is_active?: boolean | null
          name: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Update: {
          account_name?: string | null
          account_number?: string | null
          created_at?: string | null
          daily_limit?: number | null
          daily_used?: number | null
          gateway_type?: string
          id?: string
          is_active?: boolean | null
          name?: string
          sort_order?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      platform_revenue: {
        Row: {
          amount: number
          created_at: string | null
          id: string
          mining_pool_allocation: number
          source: string
        }
        Insert: {
          amount?: number
          created_at?: string | null
          id?: string
          mining_pool_allocation?: number
          source: string
        }
        Update: {
          amount?: number
          created_at?: string | null
          id?: string
          mining_pool_allocation?: number
          source?: string
        }
        Relationships: []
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
      private_messages: {
        Row: {
          created_at: string | null
          id: string
          is_read: boolean | null
          message: string
          receiver_id: string
          sender_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          message: string
          receiver_id: string
          sender_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          is_read?: boolean | null
          message?: string
          receiver_id?: string
          sender_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          balance: number | null
          bio: string | null
          created_at: string | null
          email: string
          full_name: string | null
          id: string
          last_active_at: string | null
          level: number | null
          referral_code: string | null
          referral_earnings: number | null
          referred_by: string | null
          total_referrals: number | null
          username: string | null
          xp: number | null
        }
        Insert: {
          avatar_url?: string | null
          balance?: number | null
          bio?: string | null
          created_at?: string | null
          email: string
          full_name?: string | null
          id: string
          last_active_at?: string | null
          level?: number | null
          referral_code?: string | null
          referral_earnings?: number | null
          referred_by?: string | null
          total_referrals?: number | null
          username?: string | null
          xp?: number | null
        }
        Update: {
          avatar_url?: string | null
          balance?: number | null
          bio?: string | null
          created_at?: string | null
          email?: string
          full_name?: string | null
          id?: string
          last_active_at?: string | null
          level?: number | null
          referral_code?: string | null
          referral_earnings?: number | null
          referred_by?: string | null
          total_referrals?: number | null
          username?: string | null
          xp?: number | null
        }
        Relationships: []
      }
      referrals: {
        Row: {
          bonus_amount: number | null
          completed_at: string | null
          created_at: string | null
          id: string
          referral_code: string
          referred_id: string
          referrer_id: string
          status: string | null
        }
        Insert: {
          bonus_amount?: number | null
          completed_at?: string | null
          created_at?: string | null
          id?: string
          referral_code: string
          referred_id: string
          referrer_id: string
          status?: string | null
        }
        Update: {
          bonus_amount?: number | null
          completed_at?: string | null
          created_at?: string | null
          id?: string
          referral_code?: string
          referred_id?: string
          referrer_id?: string
          status?: string | null
        }
        Relationships: []
      }
      savings_deposits: {
        Row: {
          amount: number
          created_at: string
          duration_days: number
          end_date: string
          expected_profit: number
          id: string
          interest_rate: number
          start_date: string
          status: string
          user_id: string
          withdrawal_penalty: number | null
          withdrawn_early: boolean | null
        }
        Insert: {
          amount: number
          created_at?: string
          duration_days: number
          end_date: string
          expected_profit?: number
          id?: string
          interest_rate?: number
          start_date?: string
          status?: string
          user_id: string
          withdrawal_penalty?: number | null
          withdrawn_early?: boolean | null
        }
        Update: {
          amount?: number
          created_at?: string
          duration_days?: number
          end_date?: string
          expected_profit?: number
          id?: string
          interest_rate?: number
          start_date?: string
          status?: string
          user_id?: string
          withdrawal_penalty?: number | null
          withdrawn_early?: boolean | null
        }
        Relationships: []
      }
      savings_pool: {
        Row: {
          admin_share_percent: number | null
          id: string
          loan_interest_rate: number
          min_pool_threshold: number
          saver_share_percent: number | null
          saving_interest_rate: number
          total_deposits: number
          total_interest_earned: number | null
          total_loans: number
          updated_at: string
        }
        Insert: {
          admin_share_percent?: number | null
          id?: string
          loan_interest_rate?: number
          min_pool_threshold?: number
          saver_share_percent?: number | null
          saving_interest_rate?: number
          total_deposits?: number
          total_interest_earned?: number | null
          total_loans?: number
          updated_at?: string
        }
        Update: {
          admin_share_percent?: number | null
          id?: string
          loan_interest_rate?: number
          min_pool_threshold?: number
          saver_share_percent?: number | null
          saving_interest_rate?: number
          total_deposits?: number
          total_interest_earned?: number | null
          total_loans?: number
          updated_at?: string
        }
        Relationships: []
      }
      token_collateral_locks: {
        Row: {
          created_at: string | null
          current_value: number
          id: string
          loan_id: string | null
          locked_price: number
          status: string
          token_amount: number
          token_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          current_value?: number
          id?: string
          loan_id?: string | null
          locked_price?: number
          status?: string
          token_amount?: number
          token_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          current_value?: number
          id?: string
          loan_id?: string | null
          locked_price?: number
          status?: string
          token_amount?: number
          token_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "token_collateral_locks_loan_id_fkey"
            columns: ["loan_id"]
            isOneToOne: false
            referencedRelation: "loans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "token_collateral_locks_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      token_requests: {
        Row: {
          admin_notes: string | null
          algorithm_config: Json | null
          bot_percent: number | null
          created_at: string
          id: string
          logo_url: string | null
          market_cap: number
          name: string
          owner_reserve_percent: number | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          symbol: string
          total_cost: number
          total_supply: number
          user_email: string | null
          user_id: string
        }
        Insert: {
          admin_notes?: string | null
          algorithm_config?: Json | null
          bot_percent?: number | null
          created_at?: string
          id?: string
          logo_url?: string | null
          market_cap: number
          name: string
          owner_reserve_percent?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          symbol: string
          total_cost: number
          total_supply: number
          user_email?: string | null
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          algorithm_config?: Json | null
          bot_percent?: number | null
          created_at?: string
          id?: string
          logo_url?: string | null
          market_cap?: number
          name?: string
          owner_reserve_percent?: number | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          symbol?: string
          total_cost?: number
          total_supply?: number
          user_email?: string | null
          user_id?: string
        }
        Relationships: []
      }
      tokens: {
        Row: {
          algorithm_config: Json | null
          bot_initial_liquidity_usdt: number | null
          bot_token_allocation_percent: number | null
          circulating_supply: number
          created_at: string | null
          creator_id: string | null
          current_price: number | null
          high_24h: number | null
          id: string
          liquidity: number | null
          logo_url: string | null
          low_24h: number | null
          market_cap: number | null
          market_price: number | null
          name: string
          open_24h: number | null
          owner_reserve: number | null
          premarket_amount: number | null
          premarket_end_date: string | null
          premarket_price: number | null
          premarket_sold: number | null
          price_change_24h: number | null
          status: string | null
          symbol: string
          total_supply: number
          volume_24h: number | null
        }
        Insert: {
          algorithm_config?: Json | null
          bot_initial_liquidity_usdt?: number | null
          bot_token_allocation_percent?: number | null
          circulating_supply: number
          created_at?: string | null
          creator_id?: string | null
          current_price?: number | null
          high_24h?: number | null
          id?: string
          liquidity?: number | null
          logo_url?: string | null
          low_24h?: number | null
          market_cap?: number | null
          market_price?: number | null
          name: string
          open_24h?: number | null
          owner_reserve?: number | null
          premarket_amount?: number | null
          premarket_end_date?: string | null
          premarket_price?: number | null
          premarket_sold?: number | null
          price_change_24h?: number | null
          status?: string | null
          symbol: string
          total_supply: number
          volume_24h?: number | null
        }
        Update: {
          algorithm_config?: Json | null
          bot_initial_liquidity_usdt?: number | null
          bot_token_allocation_percent?: number | null
          circulating_supply?: number
          created_at?: string | null
          creator_id?: string | null
          current_price?: number | null
          high_24h?: number | null
          id?: string
          liquidity?: number | null
          logo_url?: string | null
          low_24h?: number | null
          market_cap?: number | null
          market_price?: number | null
          name?: string
          open_24h?: number | null
          owner_reserve?: number | null
          premarket_amount?: number | null
          premarket_end_date?: string | null
          premarket_price?: number | null
          premarket_sold?: number | null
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
          id: number
          price: number
          seller_id: string | null
          token_id: string | null
          total: number
        }
        Insert: {
          amount: number
          buyer_id?: string | null
          created_at?: string | null
          id?: never
          price: number
          seller_id?: string | null
          token_id?: string | null
          total: number
        }
        Update: {
          amount?: number
          buyer_id?: string | null
          created_at?: string | null
          id?: never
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
      transfers: {
        Row: {
          amount: number
          created_at: string
          fee: number
          fee_type: string
          id: string
          net_amount: number
          recipient_id: string
          sender_id: string
          status: string
        }
        Insert: {
          amount: number
          created_at?: string
          fee?: number
          fee_type?: string
          id?: string
          net_amount: number
          recipient_id: string
          sender_id: string
          status?: string
        }
        Update: {
          amount?: number
          created_at?: string
          fee?: number
          fee_type?: string
          id?: string
          net_amount?: number
          recipient_id?: string
          sender_id?: string
          status?: string
        }
        Relationships: []
      }
      user_gifts: {
        Row: {
          created_at: string | null
          gift_item_id: string
          id: string
          quantity: number | null
          received_at: string | null
          sender_email: string | null
          sender_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string | null
          gift_item_id: string
          id?: string
          quantity?: number | null
          received_at?: string | null
          sender_email?: string | null
          sender_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string | null
          gift_item_id?: string
          id?: string
          quantity?: number | null
          received_at?: string | null
          sender_email?: string | null
          sender_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_gifts_gift_item_id_fkey"
            columns: ["gift_item_id"]
            isOneToOne: false
            referencedRelation: "gift_items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_mining_upgrades: {
        Row: {
          expires_at: string | null
          id: string
          is_active: boolean | null
          purchased_at: string | null
          upgrade_id: string
          user_id: string
        }
        Insert: {
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          purchased_at?: string | null
          upgrade_id: string
          user_id: string
        }
        Update: {
          expires_at?: string | null
          id?: string
          is_active?: boolean | null
          purchased_at?: string | null
          upgrade_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_mining_upgrades_upgrade_id_fkey"
            columns: ["upgrade_id"]
            isOneToOne: false
            referencedRelation: "mining_upgrades"
            referencedColumns: ["id"]
          },
        ]
      }
      user_restrictions: {
        Row: {
          created_at: string | null
          expires_at: string | null
          fake_txid_count: number | null
          id: string
          is_active: boolean | null
          reason: string | null
          restricted_at: string | null
          restricted_by: string | null
          restriction_type: string
          user_id: string
        }
        Insert: {
          created_at?: string | null
          expires_at?: string | null
          fake_txid_count?: number | null
          id?: string
          is_active?: boolean | null
          reason?: string | null
          restricted_at?: string | null
          restricted_by?: string | null
          restriction_type: string
          user_id: string
        }
        Update: {
          created_at?: string | null
          expires_at?: string | null
          fake_txid_count?: number | null
          id?: string
          is_active?: boolean | null
          reason?: string | null
          restricted_at?: string | null
          restricted_by?: string | null
          restriction_type?: string
          user_id?: string
        }
        Relationships: []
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
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string | null
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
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
      withdraw_requests: {
        Row: {
          admin_notes: string | null
          amount: number
          created_at: string
          fee: number
          id: string
          net_amount: number
          network: string
          processed_at: string | null
          status: string
          user_id: string
          wallet_address: string
        }
        Insert: {
          admin_notes?: string | null
          amount: number
          created_at?: string
          fee?: number
          id?: string
          net_amount: number
          network?: string
          processed_at?: string | null
          status?: string
          user_id: string
          wallet_address: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          created_at?: string
          fee?: number
          id?: string
          net_amount?: number
          network?: string
          processed_at?: string | null
          status?: string
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
      withdrawal_requests: {
        Row: {
          admin_notes: string | null
          amount: number
          confirmed_at: string | null
          created_at: string
          id: string
          network: string
          status: string
          user_id: string
          wallet_address: string
        }
        Insert: {
          admin_notes?: string | null
          amount: number
          confirmed_at?: string | null
          created_at?: string
          id?: string
          network?: string
          status?: string
          user_id: string
          wallet_address: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          confirmed_at?: string | null
          created_at?: string
          id?: string
          network?: string
          status?: string
          user_id?: string
          wallet_address?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      adjust_user_balance: {
        Args: {
          p_admin_id: string
          p_amount: number
          p_reason?: string
          p_user_id: string
        }
        Returns: Json
      }
      apply_slippage_protection: {
        Args: {
          p_amount: number
          p_max_impact_percent?: number
          p_price: number
          p_side: string
          p_token_id: string
          p_user_id: string
        }
        Returns: Json
      }
      atomic_match_order: {
        Args: {
          p_amount: number
          p_order_type: string
          p_price: number
          p_side: string
          p_token_id: string
          p_user_id: string
        }
        Returns: Json
      }
      buy_lottery_tickets: {
        Args: {
          p_amount_paid: number
          p_round_id: string
          p_ticket_count: number
          p_user_id: string
        }
        Returns: Json
      }
      check_user_deposit_restriction: {
        Args: { p_user_id: string }
        Returns: Json
      }
      claim_staking_earnings: {
        Args: { p_investment_id: string; p_user_id: string }
        Returns: Json
      }
      distribute_staking_earnings: { Args: never; Returns: Json }
      find_user_by_email: {
        Args: { target_email: string }
        Returns: {
          balance: number
          email: string
          id: string
        }[]
      }
      get_next_queue_position: { Args: never; Returns: number }
      get_profile_stats: { Args: { p_user_id: string }; Returns: Json }
      get_user_stats: { Args: { p_user_id: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      increment_fake_txid_count: {
        Args: { p_admin_id: string; p_reason: string; p_user_id: string }
        Returns: Json
      }
      initialize_market_makers: {
        Args: {
          p_initial_price: number
          p_token_allocation: number
          p_token_id: string
          p_usdt_allocation: number
        }
        Returns: Json
      }
      inject_flash_liquidity: {
        Args: {
          p_amount: number
          p_max_impact_percent?: number
          p_side: string
          p_target_price: number
          p_token_id: string
        }
        Returns: Json
      }
      process_investment: {
        Args: {
          p_amount: number
          p_hash_rate: number
          p_target_payout: number
          p_user_id: string
        }
        Returns: Json
      }
      record_platform_revenue: {
        Args: { p_amount: number; p_source: string }
        Returns: undefined
      }
      stake_investment: {
        Args: { p_amount: number; p_user_id: string }
        Returns: Json
      }
      withdraw_investment_earnings: {
        Args: { p_investment_id: string; p_user_id: string }
        Returns: Json
      }
      withdraw_stake: {
        Args: { p_investment_id: string; p_user_id: string }
        Returns: Json
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
    Enums: {
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
