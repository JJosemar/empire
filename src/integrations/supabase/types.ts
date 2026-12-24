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
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      ab_test_conversions: {
        Row: {
          amount: number
          created_at: string
          gateway_error_message: string | null
          gateway_success: boolean | null
          id: string
          impression_id: string | null
          main_conversion: boolean | null
          orderbump_accepted: boolean | null
          orderbump_revenue: number | null
          receipt_id: string | null
          test_id: string
          time_to_payment_seconds: number | null
          upsell_accepted: boolean | null
          upsell_revenue: number | null
          variation_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          created_at?: string
          gateway_error_message?: string | null
          gateway_success?: boolean | null
          id?: string
          impression_id?: string | null
          main_conversion?: boolean | null
          orderbump_accepted?: boolean | null
          orderbump_revenue?: number | null
          receipt_id?: string | null
          test_id: string
          time_to_payment_seconds?: number | null
          upsell_accepted?: boolean | null
          upsell_revenue?: number | null
          variation_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          gateway_error_message?: string | null
          gateway_success?: boolean | null
          id?: string
          impression_id?: string | null
          main_conversion?: boolean | null
          orderbump_accepted?: boolean | null
          orderbump_revenue?: number | null
          receipt_id?: string | null
          test_id?: string
          time_to_payment_seconds?: number | null
          upsell_accepted?: boolean | null
          upsell_revenue?: number | null
          variation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ab_test_conversions_impression_id_fkey"
            columns: ["impression_id"]
            isOneToOne: false
            referencedRelation: "ab_test_impressions"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ab_test_conversions_receipt_id_fkey"
            columns: ["receipt_id"]
            isOneToOne: false
            referencedRelation: "receipts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ab_test_conversions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "ab_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ab_test_conversions_variation_id_fkey"
            columns: ["variation_id"]
            isOneToOne: false
            referencedRelation: "ab_test_variations"
            referencedColumns: ["id"]
          },
        ]
      }
      ab_test_impressions: {
        Row: {
          checkout_id: string
          created_at: string
          id: string
          ip_address: string | null
          test_id: string
          user_agent: string | null
          variation_id: string
          visitor_id: string
        }
        ComputedFields: never
        Insert: {
          checkout_id: string
          created_at?: string
          id?: string
          ip_address?: string | null
          test_id: string
          user_agent?: string | null
          variation_id: string
          visitor_id: string
        }
        Update: {
          checkout_id?: string
          created_at?: string
          id?: string
          ip_address?: string | null
          test_id?: string
          user_agent?: string | null
          variation_id?: string
          visitor_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ab_test_impressions_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ab_test_impressions_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ab_test_impressions_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "ab_tests"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ab_test_impressions_variation_id_fkey"
            columns: ["variation_id"]
            isOneToOne: false
            referencedRelation: "ab_test_variations"
            referencedColumns: ["id"]
          },
        ]
      }
      ab_test_variations: {
        Row: {
          config: NonNullable<Json>
          created_at: string
          id: string
          is_control: boolean
          name: string
          test_id: string
        }
        ComputedFields: never
        Insert: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          is_control?: boolean
          name: string
          test_id: string
        }
        Update: {
          config?: NonNullable<Json>
          created_at?: string
          id?: string
          is_control?: boolean
          name?: string
          test_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "ab_test_variations_test_id_fkey"
            columns: ["test_id"]
            isOneToOne: false
            referencedRelation: "ab_tests"
            referencedColumns: ["id"]
          },
        ]
      }
      ab_tests: {
        Row: {
          auto_apply: boolean | null
          checkout_id: string
          confidence_level: number
          created_at: string
          decision_mode: string
          ended_at: string | null
          id: string
          metric_primary: string
          min_sample_size: number
          name: string
          started_at: string | null
          status: string
          test_type: string
          traffic_split: NonNullable<Json>
          updated_at: string
          user_id: string
          winner_variation: string | null
        }
        ComputedFields: never
        Insert: {
          auto_apply?: boolean | null
          checkout_id: string
          confidence_level?: number
          created_at?: string
          decision_mode?: string
          ended_at?: string | null
          id?: string
          metric_primary?: string
          min_sample_size?: number
          name: string
          started_at?: string | null
          status?: string
          test_type: string
          traffic_split?: NonNullable<Json>
          updated_at?: string
          user_id: string
          winner_variation?: string | null
        }
        Update: {
          auto_apply?: boolean | null
          checkout_id?: string
          confidence_level?: number
          created_at?: string
          decision_mode?: string
          ended_at?: string | null
          id?: string
          metric_primary?: string
          min_sample_size?: number
          name?: string
          started_at?: string | null
          status?: string
          test_type?: string
          traffic_split?: NonNullable<Json>
          updated_at?: string
          user_id?: string
          winner_variation?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ab_tests_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "ab_tests_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_audit_log: {
        Row: {
          action: string
          actor_id: string
          created_at: string
          details: Json | null
          id: string
          ip_address: string | null
          new_values: Json | null
          old_values: Json | null
          target_table: string | null
          target_user_id: string | null
          user_agent: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: string | null
          new_values?: Json | null
          old_values?: Json | null
          target_table?: string | null
          target_user_id?: string | null
          user_agent?: string | null
        }
        Update: {
          action?: string
          actor_id?: string
          created_at?: string
          details?: Json | null
          id?: string
          ip_address?: string | null
          new_values?: Json | null
          old_values?: Json | null
          target_table?: string | null
          target_user_id?: string | null
          user_agent?: string | null
        }
        Relationships: []
      }
      api_credentials: {
        Row: {
          client_id: string
          client_secret: string
          created_at: string | null
          credential_name: string
          id: string
          is_active: boolean | null
          is_primary: boolean | null
          monthly_quota: number
          organization_id: string | null
          quota_reset_at: string
          quota_used: number
          service_type: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          client_id: string
          client_secret: string
          created_at?: string | null
          credential_name: string
          id?: string
          is_active?: boolean | null
          is_primary?: boolean | null
          monthly_quota?: number
          organization_id?: string | null
          quota_reset_at?: string
          quota_used?: number
          service_type: string
          updated_at?: string | null
        }
        Update: {
          client_id?: string
          client_secret?: string
          created_at?: string | null
          credential_name?: string
          id?: string
          is_active?: boolean | null
          is_primary?: boolean | null
          monthly_quota?: number
          organization_id?: string | null
          quota_reset_at?: string
          quota_used?: number
          service_type?: string
          updated_at?: string | null
        }
        Relationships: []
      }
      api_integrations: {
        Row: {
          active: boolean | null
          api_body_template: Json | null
          api_headers: Json | null
          api_method: string
          api_url: string
          created_at: string | null
          description: string | null
          id: string
          last_status: string | null
          last_triggered_at: string | null
          name: string
          trigger_event: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          api_body_template?: Json | null
          api_headers?: Json | null
          api_method?: string
          api_url: string
          created_at?: string | null
          description?: string | null
          id?: string
          last_status?: string | null
          last_triggered_at?: string | null
          name: string
          trigger_event?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          api_body_template?: Json | null
          api_headers?: Json | null
          api_method?: string
          api_url?: string
          created_at?: string | null
          description?: string | null
          id?: string
          last_status?: string | null
          last_triggered_at?: string | null
          name?: string
          trigger_event?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      backredirects: {
        Row: {
          active: boolean | null
          checkout_id: string
          created_at: string | null
          id: string
          redirect_url: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          checkout_id: string
          created_at?: string | null
          id?: string
          redirect_url: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          checkout_id?: string
          created_at?: string | null
          id?: string
          redirect_url?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "backredirects_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "backredirects_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_accesses: {
        Row: {
          accessed_at: string
          checkout_id: string
          id: string
          ip_address: string | null
          referrer: string | null
          user_agent: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          accessed_at?: string
          checkout_id: string
          id?: string
          ip_address?: string | null
          referrer?: string | null
          user_agent?: string | null
          utm_source?: string | null
        }
        Update: {
          accessed_at?: string
          checkout_id?: string
          id?: string
          ip_address?: string | null
          referrer?: string | null
          user_agent?: string | null
          utm_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkout_accesses_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_accesses_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_account_rotation: {
        Row: {
          active: boolean | null
          checkout_id: string
          created_at: string | null
          id: string
          trigger_count: number
          trigger_status: string
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          checkout_id: string
          created_at?: string | null
          id?: string
          trigger_count?: number
          trigger_status?: string
          updated_at?: string | null
        }
        Update: {
          active?: boolean | null
          checkout_id?: string
          created_at?: string | null
          id?: string
          trigger_count?: number
          trigger_status?: string
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkout_account_rotation_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: true
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_account_rotation_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: true
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      checkout_rotation_accounts: {
        Row: {
          created_at: string | null
          gateway_config_id: string
          id: string
          priority: number
          rotation_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          gateway_config_id: string
          id?: string
          priority?: number
          rotation_id: string
        }
        Update: {
          created_at?: string | null
          gateway_config_id?: string
          id?: string
          priority?: number
          rotation_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "checkout_rotation_accounts_gateway_config_id_fkey"
            columns: ["gateway_config_id"]
            isOneToOne: false
            referencedRelation: "gateway_configs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkout_rotation_accounts_rotation_id_fkey"
            columns: ["rotation_id"]
            isOneToOne: false
            referencedRelation: "checkout_account_rotation"
            referencedColumns: ["id"]
          },
        ]
      }
      checkouts: {
        Row: {
          accepted_file_types: string
          auto_currency_conversion: boolean
          auto_payment_enabled: boolean | null
          autocheckout_enabled: boolean | null
          back_redirect_url: string | null
          banner_url: string | null
          button_text: string | null
          checkout_language: string
          checkout_theme: string | null
          color_background: string | null
          color_button: string | null
          color_highlight: string | null
          color_primary: string | null
          color_secondary: string | null
          color_text: string | null
          created_at: string | null
          cronometro_segundos: number | null
          current_rotation_index: number | null
          delay_botao_ms: number | null
          delivery_link: string | null
          fallback_gateway: string | null
          guarantee: string | null
          id: string
          is_international: boolean
          logo_url: string | null
          name: string
          payment_entity: string | null
          payment_gateway: string | null
          payment_method: string | null
          payment_reference: string | null
          pixel_id_principal: string | null
          pixel_id_secundario: string | null
          price: number
          product_category: string | null
          product_image_url: string | null
          product_type: string | null
          security_badge_active: boolean | null
          security_badge_color: string | null
          security_badge_icon: string | null
          security_badge_text: string | null
          show_email_field: boolean | null
          show_phone_field: boolean | null
          stripe_account_id: string | null
          stripe_currency: string
          stripe_enabled: boolean
          stripe_price: number | null
          updated_at: string | null
          urgency_active: boolean | null
          urgency_message: string | null
          urgency_minutes: number | null
          url_slug: string | null
          use_empire_pay: boolean | null
          user_id: string
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_file_types?: string
          auto_currency_conversion?: boolean
          auto_payment_enabled?: boolean | null
          autocheckout_enabled?: boolean | null
          back_redirect_url?: string | null
          banner_url?: string | null
          button_text?: string | null
          checkout_language?: string
          checkout_theme?: string | null
          color_background?: string | null
          color_button?: string | null
          color_highlight?: string | null
          color_primary?: string | null
          color_secondary?: string | null
          color_text?: string | null
          created_at?: string | null
          cronometro_segundos?: number | null
          current_rotation_index?: number | null
          delay_botao_ms?: number | null
          delivery_link?: string | null
          fallback_gateway?: string | null
          guarantee?: string | null
          id?: string
          is_international?: boolean
          logo_url?: string | null
          name: string
          payment_entity?: string | null
          payment_gateway?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          pixel_id_principal?: string | null
          pixel_id_secundario?: string | null
          price: number
          product_category?: string | null
          product_image_url?: string | null
          product_type?: string | null
          security_badge_active?: boolean | null
          security_badge_color?: string | null
          security_badge_icon?: string | null
          security_badge_text?: string | null
          show_email_field?: boolean | null
          show_phone_field?: boolean | null
          stripe_account_id?: string | null
          stripe_currency?: string
          stripe_enabled?: boolean
          stripe_price?: number | null
          updated_at?: string | null
          urgency_active?: boolean | null
          urgency_message?: string | null
          urgency_minutes?: number | null
          url_slug?: string | null
          use_empire_pay?: boolean | null
          user_id: string
          whatsapp?: string | null
        }
        Update: {
          accepted_file_types?: string
          auto_currency_conversion?: boolean
          auto_payment_enabled?: boolean | null
          autocheckout_enabled?: boolean | null
          back_redirect_url?: string | null
          banner_url?: string | null
          button_text?: string | null
          checkout_language?: string
          checkout_theme?: string | null
          color_background?: string | null
          color_button?: string | null
          color_highlight?: string | null
          color_primary?: string | null
          color_secondary?: string | null
          color_text?: string | null
          created_at?: string | null
          cronometro_segundos?: number | null
          current_rotation_index?: number | null
          delay_botao_ms?: number | null
          delivery_link?: string | null
          fallback_gateway?: string | null
          guarantee?: string | null
          id?: string
          is_international?: boolean
          logo_url?: string | null
          name?: string
          payment_entity?: string | null
          payment_gateway?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          pixel_id_principal?: string | null
          pixel_id_secundario?: string | null
          price?: number
          product_category?: string | null
          product_image_url?: string | null
          product_type?: string | null
          security_badge_active?: boolean | null
          security_badge_color?: string | null
          security_badge_icon?: string | null
          security_badge_text?: string | null
          show_email_field?: boolean | null
          show_phone_field?: boolean | null
          stripe_account_id?: string | null
          stripe_currency?: string
          stripe_enabled?: boolean
          stripe_price?: number | null
          updated_at?: string | null
          urgency_active?: boolean | null
          urgency_message?: string | null
          urgency_minutes?: number | null
          url_slug?: string | null
          use_empire_pay?: boolean | null
          user_id?: string
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkouts_stripe_account_id_fkey"
            columns: ["stripe_account_id"]
            isOneToOne: false
            referencedRelation: "stripe_config"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "checkouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      clickpay_config: {
        Row: {
          active: boolean | null
          api_key: string
          created_at: string | null
          id: string
          last_sync: string | null
          public_key: string | null
          updated_at: string | null
          user_id: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          api_key: string
          created_at?: string | null
          id?: string
          last_sync?: string | null
          public_key?: string | null
          updated_at?: string | null
          user_id: string
          webhook_secret?: string | null
        }
        Update: {
          active?: boolean | null
          api_key?: string
          created_at?: string | null
          id?: string
          last_sync?: string | null
          public_key?: string | null
          updated_at?: string | null
          user_id?: string
          webhook_secret?: string | null
        }
        Relationships: []
      }
      emola_config: {
        Row: {
          active: boolean
          client_id: string
          client_secret: string
          created_at: string
          id: string
          is_default: boolean
          label: string | null
          last_sync: string | null
          updated_at: string
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          client_secret: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          updated_at?: string
          user_id: string
          wallet_id: string
        }
        Update: {
          active?: boolean
          client_id?: string
          client_secret?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          updated_at?: string
          user_id?: string
          wallet_id?: string
        }
        Relationships: []
      }
      exit_popups: {
        Row: {
          active: boolean
          background_color: string
          button_color: string
          button_text: string
          checkout_id: string
          created_at: string
          discount_type: string
          discount_value: number
          id: string
          image_url: string | null
          message: string
          redirect_after_decline: boolean
          text_color: string
          title: string
          trigger_after_seconds: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          background_color?: string
          button_color?: string
          button_text?: string
          checkout_id: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          id?: string
          image_url?: string | null
          message?: string
          redirect_after_decline?: boolean
          text_color?: string
          title?: string
          trigger_after_seconds?: number
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          background_color?: string
          button_color?: string
          button_text?: string
          checkout_id?: string
          created_at?: string
          discount_type?: string
          discount_value?: number
          id?: string
          image_url?: string | null
          message?: string
          redirect_after_decline?: boolean
          text_color?: string
          title?: string
          trigger_after_seconds?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exit_popups_checkout_fk"
            columns: ["checkout_id"]
            isOneToOne: true
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exit_popups_checkout_fk"
            columns: ["checkout_id"]
            isOneToOne: true
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      facebook_pixels: {
        Row: {
          access_token: string | null
          active: boolean | null
          checkout_id: string | null
          created_at: string | null
          id: string
          last_sync: string | null
          name: string | null
          pixel_id: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          access_token?: string | null
          active?: boolean | null
          checkout_id?: string | null
          created_at?: string | null
          id?: string
          last_sync?: string | null
          name?: string | null
          pixel_id: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          access_token?: string | null
          active?: boolean | null
          checkout_id?: string | null
          created_at?: string | null
          id?: string
          last_sync?: string | null
          name?: string | null
          pixel_id?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "facebook_pixels_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facebook_pixels_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      gateway_configs: {
        Row: {
          account_name: string
          active: boolean | null
          created_at: string | null
          entity: string
          gateway_id: string
          id: string
          is_default: boolean
          reference: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          account_name?: string
          active?: boolean | null
          created_at?: string | null
          entity: string
          gateway_id: string
          id?: string
          is_default?: boolean
          reference: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          account_name?: string
          active?: boolean | null
          created_at?: string | null
          entity?: string
          gateway_id?: string
          id?: string
          is_default?: boolean
          reference?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      login_attempts: {
        Row: {
          attempted_at: string | null
          email: string
          id: string
          ip_address: string
          success: boolean | null
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string | null
          email: string
          id?: string
          ip_address: string
          success?: boolean | null
        }
        Update: {
          attempted_at?: string | null
          email?: string
          id?: string
          ip_address?: string
          success?: boolean | null
        }
        Relationships: []
      }
      mpesa_config: {
        Row: {
          active: boolean
          client_id: string
          client_secret: string
          created_at: string
          id: string
          is_default: boolean
          label: string | null
          last_sync: string | null
          updated_at: string
          user_id: string
          wallet_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          client_id: string
          client_secret: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          updated_at?: string
          user_id: string
          wallet_id: string
        }
        Update: {
          active?: boolean
          client_id?: string
          client_secret?: string
          created_at?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          updated_at?: string
          user_id?: string
          wallet_id?: string
        }
        Relationships: []
      }
      notifications: {
        Row: {
          created_at: string
          data: Json | null
          expires_at: string | null
          id: string
          message: string
          priority: string
          read: boolean
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          data?: Json | null
          expires_at?: string | null
          id?: string
          message: string
          priority?: string
          read?: boolean
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          data?: Json | null
          expires_at?: string | null
          id?: string
          message?: string
          priority?: string
          read?: boolean
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      offers: {
        Row: {
          checkout_id: string
          created_at: string | null
          description: string | null
          id: string
          name: string
          price: number
        }
        ComputedFields: never
        Insert: {
          checkout_id: string
          created_at?: string | null
          description?: string | null
          id?: string
          name: string
          price: number
        }
        Update: {
          checkout_id?: string
          created_at?: string | null
          description?: string | null
          id?: string
          name?: string
          price?: number
        }
        Relationships: [
          {
            foreignKeyName: "offers_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "offers_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      orderbumps: {
        Row: {
          active: boolean | null
          anchor_price: number | null
          checkout_id: string
          created_at: string | null
          description: string | null
          display_order: number | null
          icon: string | null
          id: string
          name: string
          price_trigger_active: boolean | null
          updated_at: string | null
          user_id: string
          value: number
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          anchor_price?: number | null
          checkout_id: string
          created_at?: string | null
          description?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string
          name: string
          price_trigger_active?: boolean | null
          updated_at?: string | null
          user_id: string
          value: number
        }
        Update: {
          active?: boolean | null
          anchor_price?: number | null
          checkout_id?: string
          created_at?: string | null
          description?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string
          name?: string
          price_trigger_active?: boolean | null
          updated_at?: string | null
          user_id?: string
          value?: number
        }
        Relationships: [
          {
            foreignKeyName: "orderbumps_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orderbumps_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      paystack_config: {
        Row: {
          active: boolean
          created_at: string
          default_currency: string
          id: string
          is_default: boolean
          label: string | null
          last_sync: string | null
          public_key: string | null
          secret_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          default_currency?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          public_key?: string | null
          secret_key: string
          updated_at?: string
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          default_currency?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          public_key?: string | null
          secret_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      platform_integrations: {
        Row: {
          active: boolean | null
          api_key: string
          created_at: string | null
          endpoint_url: string | null
          id: string
          last_sync: string | null
          platform: string
          public_key: string | null
          updated_at: string | null
          user_id: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          api_key: string
          created_at?: string | null
          endpoint_url?: string | null
          id?: string
          last_sync?: string | null
          platform: string
          public_key?: string | null
          updated_at?: string | null
          user_id: string
          webhook_secret?: string | null
        }
        Update: {
          active?: boolean | null
          api_key?: string
          created_at?: string | null
          endpoint_url?: string | null
          id?: string
          last_sync?: string | null
          platform?: string
          public_key?: string | null
          updated_at?: string | null
          user_id?: string
          webhook_secret?: string | null
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string | null
          email: string | null
          entity: string | null
          full_name: string | null
          id: string
          is_approved: boolean | null
          monthly_goal: number | null
          notif_exit_popup_aceito: boolean
          notif_venda_aprovada: boolean
          notif_venda_pendente: boolean
          reference: string | null
          trial_ends_at: string | null
          updated_at: string | null
          webhook_url: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          entity?: string | null
          full_name?: string | null
          id: string
          is_approved?: boolean | null
          monthly_goal?: number | null
          notif_exit_popup_aceito?: boolean
          notif_venda_aprovada?: boolean
          notif_venda_pendente?: boolean
          reference?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
          webhook_url?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string | null
          email?: string | null
          entity?: string | null
          full_name?: string | null
          id?: string
          is_approved?: boolean | null
          monthly_goal?: number | null
          notif_exit_popup_aceito?: boolean
          notif_venda_aprovada?: boolean
          notif_venda_pendente?: boolean
          reference?: string | null
          trial_ends_at?: string | null
          updated_at?: string | null
          webhook_url?: string | null
        }
        Relationships: []
      }
      purchase_notifications: {
        Row: {
          active: boolean | null
          checkout_id: string
          created_at: string | null
          customer_name: string
          display_duration_seconds: number
          id: string
          interval_seconds: number
          notification_text: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          checkout_id: string
          created_at?: string | null
          customer_name: string
          display_duration_seconds?: number
          id?: string
          interval_seconds?: number
          notification_text: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          checkout_id?: string
          created_at?: string | null
          customer_name?: string
          display_duration_seconds?: number
          id?: string
          interval_seconds?: number
          notification_text?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_notifications_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_notifications_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_agent?: string | null
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "push_subscriptions_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      receipts: {
        Row: {
          amount: number
          analysis_confidence: number | null
          analysis_data: Json | null
          analysis_reason: string | null
          analysis_status: string
          checkout_id: string
          created_at: string | null
          customer_email: string | null
          customer_name: string
          customer_phone: string
          decision_source: string | null
          file_hash: string | null
          file_name: string | null
          file_path: string | null
          file_url: string | null
          id: string
          integrations_triggered_at: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          selected_offers: Json | null
          status: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          analysis_confidence?: number | null
          analysis_data?: Json | null
          analysis_reason?: string | null
          analysis_status?: string
          checkout_id: string
          created_at?: string | null
          customer_email?: string | null
          customer_name: string
          customer_phone: string
          decision_source?: string | null
          file_hash?: string | null
          file_name?: string | null
          file_path?: string | null
          file_url?: string | null
          id?: string
          integrations_triggered_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          selected_offers?: Json | null
          status?: string | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          analysis_confidence?: number | null
          analysis_data?: Json | null
          analysis_reason?: string | null
          analysis_status?: string
          checkout_id?: string
          created_at?: string | null
          customer_email?: string | null
          customer_name?: string
          customer_phone?: string
          decision_source?: string | null
          file_hash?: string | null
          file_name?: string | null
          file_path?: string | null
          file_url?: string | null
          id?: string
          integrations_triggered_at?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          selected_offers?: Json | null
          status?: string | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "receipts_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "receipts_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_config: {
        Row: {
          active: boolean
          created_at: string
          default_currency: string
          id: string
          is_default: boolean
          label: string | null
          last_sync: string | null
          publishable_key: string
          secret_key: string
          updated_at: string
          user_id: string
          webhook_secret: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean
          created_at?: string
          default_currency?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          publishable_key: string
          secret_key: string
          updated_at?: string
          user_id: string
          webhook_secret?: string | null
        }
        Update: {
          active?: boolean
          created_at?: string
          default_currency?: string
          id?: string
          is_default?: boolean
          label?: string | null
          last_sync?: string | null
          publishable_key?: string
          secret_key?: string
          updated_at?: string
          user_id?: string
          webhook_secret?: string | null
        }
        Relationships: []
      }
      stripe_webhook_events: {
        Row: {
          event_id: string
          payload: Json | null
          received_at: string
          type: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          event_id: string
          payload?: Json | null
          received_at?: string
          type: string
          user_id?: string | null
        }
        Update: {
          event_id?: string
          payload?: Json | null
          received_at?: string
          type?: string
          user_id?: string | null
        }
        Relationships: []
      }
      subscription_plans: {
        Row: {
          active: boolean | null
          created_at: string
          description: string | null
          duration_days: number
          features: Json | null
          id: string
          name: string
          payment_entity: string | null
          payment_reference: string | null
          price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string
          description?: string | null
          duration_days?: number
          features?: Json | null
          id?: string
          name: string
          payment_entity?: string | null
          payment_reference?: string | null
          price: number
          updated_at?: string
        }
        Update: {
          active?: boolean | null
          created_at?: string
          description?: string | null
          duration_days?: number
          features?: Json | null
          id?: string
          name?: string
          payment_entity?: string | null
          payment_reference?: string | null
          price?: number
          updated_at?: string
        }
        Relationships: []
      }
      system_config: {
        Row: {
          is_sensitive: boolean | null
          key: string
          updated_at: string | null
          value: string
        }
        ComputedFields: never
        Insert: {
          is_sensitive?: boolean | null
          key: string
          updated_at?: string | null
          value: string
        }
        Update: {
          is_sensitive?: boolean | null
          key?: string
          updated_at?: string | null
          value?: string
        }
        Relationships: []
      }
      testimonials: {
        Row: {
          active: boolean | null
          checkout_id: string
          created_at: string | null
          display_order: number | null
          id: string
          name: string
          photo: string | null
          profession: string | null
          rating: number
          text: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          checkout_id: string
          created_at?: string | null
          display_order?: number | null
          id?: string
          name: string
          photo?: string | null
          profession?: string | null
          rating?: number
          text: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          checkout_id?: string
          created_at?: string | null
          display_order?: number | null
          id?: string
          name?: string
          photo?: string | null
          profession?: string | null
          rating?: number
          text?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "testimonials_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "testimonials_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      transactions: {
        Row: {
          amount: number
          checkout_id: string
          created_at: string | null
          currency: string
          customer_email: string | null
          customer_ip: string | null
          customer_name: string
          customer_phone: string
          dispute_status: string | null
          id: string
          method: string
          payment_provider: string
          receipt_url: string | null
          refunded_at: string | null
          selected_offers: Json | null
          source: string | null
          status: string
          stripe_customer_id: string | null
          stripe_payment_intent_id: string | null
          stripe_session_id: string | null
          tracking_params: Json | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          checkout_id: string
          created_at?: string | null
          currency?: string
          customer_email?: string | null
          customer_ip?: string | null
          customer_name: string
          customer_phone: string
          dispute_status?: string | null
          id?: string
          method?: string
          payment_provider?: string
          receipt_url?: string | null
          refunded_at?: string | null
          selected_offers?: Json | null
          source?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          tracking_params?: Json | null
          updated_at?: string | null
        }
        Update: {
          amount?: number
          checkout_id?: string
          created_at?: string | null
          currency?: string
          customer_email?: string | null
          customer_ip?: string | null
          customer_name?: string
          customer_phone?: string
          dispute_status?: string | null
          id?: string
          method?: string
          payment_provider?: string
          receipt_url?: string | null
          refunded_at?: string | null
          selected_offers?: Json | null
          source?: string | null
          status?: string
          stripe_customer_id?: string | null
          stripe_payment_intent_id?: string | null
          stripe_session_id?: string | null
          tracking_params?: Json | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "transactions_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "transactions_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      upsells: {
        Row: {
          active: boolean | null
          checkout_id: string
          condition: string | null
          created_at: string | null
          delay_seconds: number | null
          display_order: number | null
          id: string
          product_url: string
          title: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          checkout_id: string
          condition?: string | null
          created_at?: string | null
          delay_seconds?: number | null
          display_order?: number | null
          id?: string
          product_url: string
          title: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          active?: boolean | null
          checkout_id?: string
          condition?: string | null
          created_at?: string | null
          delay_seconds?: number | null
          display_order?: number | null
          id?: string
          product_url?: string
          title?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "upsells_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "upsells_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string | null
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          role: Database["public"]["Enums"]["app_role"]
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
      user_subscriptions: {
        Row: {
          admin_notes: string | null
          created_at: string
          expires_at: string | null
          id: string
          payment_proof_url: string | null
          plan_id: string | null
          starts_at: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          payment_proof_url?: string | null
          plan_id?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          created_at?: string
          expires_at?: string | null
          id?: string
          payment_proof_url?: string | null
          plan_id?: string | null
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "user_subscriptions_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "subscription_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      utmify_integration: {
        Row: {
          connected: boolean | null
          created_at: string | null
          currency_mode: string
          exchange_rate_brl: number | null
          exchange_rate_usd: number | null
          id: string
          last_sync: string | null
          updated_at: string | null
          user_id: string
          utmify_id: string
        }
        ComputedFields: never
        Insert: {
          connected?: boolean | null
          created_at?: string | null
          currency_mode?: string
          exchange_rate_brl?: number | null
          exchange_rate_usd?: number | null
          id?: string
          last_sync?: string | null
          updated_at?: string | null
          user_id: string
          utmify_id: string
        }
        Update: {
          connected?: boolean | null
          created_at?: string | null
          currency_mode?: string
          exchange_rate_brl?: number | null
          exchange_rate_usd?: number | null
          id?: string
          last_sync?: string | null
          updated_at?: string | null
          user_id?: string
          utmify_id?: string
        }
        Relationships: []
      }
      webhook_logs: {
        Row: {
          created_at: string | null
          error_message: string | null
          event_type: string
          id: string
          payload: NonNullable<Json>
          response_body: string | null
          response_status: number | null
          retry_count: number | null
          success: boolean | null
          user_id: string
          webhook_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          error_message?: string | null
          event_type: string
          id?: string
          payload: NonNullable<Json>
          response_body?: string | null
          response_status?: number | null
          retry_count?: number | null
          success?: boolean | null
          user_id: string
          webhook_id?: string | null
        }
        Update: {
          created_at?: string | null
          error_message?: string | null
          event_type?: string
          id?: string
          payload?: NonNullable<Json>
          response_body?: string | null
          response_status?: number | null
          retry_count?: number | null
          success?: boolean | null
          user_id?: string
          webhook_id?: string | null
        }
        Relationships: []
      }
      webhooks: {
        Row: {
          active: boolean | null
          created_at: string | null
          event_type: string
          id: string
          last_triggered: string | null
          updated_at: string | null
          url: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          created_at?: string | null
          event_type: string
          id?: string
          last_triggered?: string | null
          updated_at?: string | null
          url: string
          user_id: string
        }
        Update: {
          active?: boolean | null
          created_at?: string | null
          event_type?: string
          id?: string
          last_triggered?: string | null
          updated_at?: string | null
          url?: string
          user_id?: string
        }
        Relationships: []
      }
      withdrawals: {
        Row: {
          admin_notes: string | null
          amount: number
          created_at: string | null
          id: string
          method: string
          processed_at: string | null
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          amount: number
          created_at?: string | null
          id?: string
          method?: string
          processed_at?: string | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          amount?: number
          created_at?: string | null
          id?: string
          method?: string
          processed_at?: string | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      public_checkout_view: {
        Row: {
          accepted_file_types: string | null
          auto_currency_conversion: boolean | null
          auto_payment_enabled: boolean | null
          autocheckout_enabled: boolean | null
          banner_url: string | null
          button_text: string | null
          checkout_language: string | null
          checkout_theme: string | null
          color_background: string | null
          color_button: string | null
          color_highlight: string | null
          color_primary: string | null
          color_secondary: string | null
          color_text: string | null
          created_at: string | null
          cronometro_segundos: number | null
          current_rotation_index: number | null
          delay_botao_ms: number | null
          delivery_link: string | null
          fallback_gateway: string | null
          guarantee: string | null
          id: string | null
          is_international: boolean | null
          logo_url: string | null
          name: string | null
          payment_entity: string | null
          payment_gateway: string | null
          payment_method: string | null
          payment_reference: string | null
          price: number | null
          product_category: string | null
          product_image_url: string | null
          product_type: string | null
          security_badge_active: boolean | null
          security_badge_color: string | null
          security_badge_icon: string | null
          security_badge_text: string | null
          show_email_field: boolean | null
          show_phone_field: boolean | null
          stripe_currency: string | null
          stripe_enabled: boolean | null
          stripe_price: number | null
          updated_at: string | null
          urgency_active: boolean | null
          urgency_message: string | null
          urgency_minutes: number | null
          url_slug: string | null
          use_empire_pay: boolean | null
          user_id: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_file_types?: string | null
          auto_currency_conversion?: boolean | null
          auto_payment_enabled?: boolean | null
          autocheckout_enabled?: boolean | null
          banner_url?: string | null
          button_text?: string | null
          checkout_language?: string | null
          checkout_theme?: string | null
          color_background?: string | null
          color_button?: string | null
          color_highlight?: string | null
          color_primary?: string | null
          color_secondary?: string | null
          color_text?: string | null
          created_at?: string | null
          cronometro_segundos?: number | null
          current_rotation_index?: number | null
          delay_botao_ms?: number | null
          delivery_link?: string | null
          fallback_gateway?: string | null
          guarantee?: string | null
          id?: string | null
          is_international?: boolean | null
          logo_url?: string | null
          name?: string | null
          payment_entity?: string | null
          payment_gateway?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          price?: number | null
          product_category?: string | null
          product_image_url?: string | null
          product_type?: string | null
          security_badge_active?: boolean | null
          security_badge_color?: string | null
          security_badge_icon?: string | null
          security_badge_text?: string | null
          show_email_field?: boolean | null
          show_phone_field?: boolean | null
          stripe_currency?: string | null
          stripe_enabled?: boolean | null
          stripe_price?: number | null
          updated_at?: string | null
          urgency_active?: boolean | null
          urgency_message?: string | null
          urgency_minutes?: number | null
          url_slug?: string | null
          use_empire_pay?: boolean | null
          user_id?: string | null
          whatsapp?: string | null
        }
        Update: {
          accepted_file_types?: string | null
          auto_currency_conversion?: boolean | null
          auto_payment_enabled?: boolean | null
          autocheckout_enabled?: boolean | null
          banner_url?: string | null
          button_text?: string | null
          checkout_language?: string | null
          checkout_theme?: string | null
          color_background?: string | null
          color_button?: string | null
          color_highlight?: string | null
          color_primary?: string | null
          color_secondary?: string | null
          color_text?: string | null
          created_at?: string | null
          cronometro_segundos?: number | null
          current_rotation_index?: number | null
          delay_botao_ms?: number | null
          delivery_link?: string | null
          fallback_gateway?: string | null
          guarantee?: string | null
          id?: string | null
          is_international?: boolean | null
          logo_url?: string | null
          name?: string | null
          payment_entity?: string | null
          payment_gateway?: string | null
          payment_method?: string | null
          payment_reference?: string | null
          price?: number | null
          product_category?: string | null
          product_image_url?: string | null
          product_type?: string | null
          security_badge_active?: boolean | null
          security_badge_color?: string | null
          security_badge_icon?: string | null
          security_badge_text?: string | null
          show_email_field?: boolean | null
          show_phone_field?: boolean | null
          stripe_currency?: string | null
          stripe_enabled?: boolean | null
          stripe_price?: number | null
          updated_at?: string | null
          urgency_active?: boolean | null
          urgency_message?: string | null
          urgency_minutes?: number | null
          url_slug?: string | null
          use_empire_pay?: boolean | null
          user_id?: string | null
          whatsapp?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "checkouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      public_exit_popups: {
        Row: {
          active: boolean | null
          background_color: string | null
          button_color: string | null
          button_text: string | null
          checkout_id: string | null
          discount_type: string | null
          discount_value: number | null
          id: string | null
          image_url: string | null
          message: string | null
          redirect_after_decline: boolean | null
          text_color: string | null
          title: string | null
          trigger_after_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          background_color?: string | null
          button_color?: string | null
          button_text?: string | null
          checkout_id?: string | null
          discount_type?: string | null
          discount_value?: number | null
          id?: string | null
          image_url?: string | null
          message?: string | null
          redirect_after_decline?: boolean | null
          text_color?: string | null
          title?: string | null
          trigger_after_seconds?: number | null
        }
        Update: {
          active?: boolean | null
          background_color?: string | null
          button_color?: string | null
          button_text?: string | null
          checkout_id?: string | null
          discount_type?: string | null
          discount_value?: number | null
          id?: string | null
          image_url?: string | null
          message?: string | null
          redirect_after_decline?: boolean | null
          text_color?: string | null
          title?: string | null
          trigger_after_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "exit_popups_checkout_fk"
            columns: ["checkout_id"]
            isOneToOne: true
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exit_popups_checkout_fk"
            columns: ["checkout_id"]
            isOneToOne: true
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      public_facebook_pixels: {
        Row: {
          active: boolean | null
          checkout_id: string | null
          id: string | null
          pixel_id: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          checkout_id?: string | null
          id?: string | null
          pixel_id?: string | null
          user_id?: string | null
        }
        Update: {
          active?: boolean | null
          checkout_id?: string | null
          id?: string | null
          pixel_id?: string | null
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "facebook_pixels_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "facebook_pixels_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      public_orderbumps: {
        Row: {
          active: boolean | null
          anchor_price: number | null
          checkout_id: string | null
          description: string | null
          display_order: number | null
          icon: string | null
          id: string | null
          name: string | null
          price_trigger_active: boolean | null
          value: number | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          anchor_price?: number | null
          checkout_id?: string | null
          description?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string | null
          name?: string | null
          price_trigger_active?: boolean | null
          value?: number | null
        }
        Update: {
          active?: boolean | null
          anchor_price?: number | null
          checkout_id?: string | null
          description?: string | null
          display_order?: number | null
          icon?: string | null
          id?: string | null
          name?: string | null
          price_trigger_active?: boolean | null
          value?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "orderbumps_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orderbumps_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
      public_purchase_notifications: {
        Row: {
          active: boolean | null
          checkout_id: string | null
          customer_name: string | null
          display_duration_seconds: number | null
          id: string | null
          interval_seconds: number | null
          notification_text: string | null
        }
        ComputedFields: never
        Insert: {
          active?: boolean | null
          checkout_id?: string | null
          customer_name?: string | null
          display_duration_seconds?: number | null
          id?: string | null
          interval_seconds?: number | null
          notification_text?: string | null
        }
        Update: {
          active?: boolean | null
          checkout_id?: string | null
          customer_name?: string | null
          display_duration_seconds?: number | null
          id?: string | null
          interval_seconds?: number | null
          notification_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "purchase_notifications_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "checkouts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "purchase_notifications_checkout_id_fkey"
            columns: ["checkout_id"]
            isOneToOne: false
            referencedRelation: "public_checkout_view"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      check_rate_limit: { Args: { _email: string; _ip: string }; Returns: Json }
      get_user_access_status: { Args: { _user_id: string }; Returns: Json }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_super_admin: { Args: { _user_id: string }; Returns: boolean }
      record_login_attempt: {
        Args: { _email: string; _ip: string; _success: boolean }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "user"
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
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
      app_role: ["admin", "user"],
    },
  },
} as const
