// File ini DIHASILKAN dari skema database Supabase — jangan diedit manual.
// Buat ulang setiap kali ada migrasi baru (lihat README: "Tipe database"), untuk semua schema:
// pengguna, kontak, pesan, kampanye, sistem, public.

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
    PostgrestVersion: "17.1"
  }
  pengguna: {
    Tables: {
      profiles: {
        Row: {
          created_at: string
          email: string
          id: string
          is_active: boolean
          name: string
          role: string
        }
        Insert: {
          created_at?: string
          email?: string
          id: string
          is_active?: boolean
          name?: string
          role?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          is_active?: boolean
          name?: string
          role?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      staff_names: {
        Args: { p_ids: string[] }
        Returns: { id: string; name: string }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  kontak: {
    Tables: {
      consent_events: {
        Row: {
          consent_at: string | null
          contact_id: string
          created_at: string
          id: number
          previous_status: string | null
          recorded_by: string | null
          recorded_by_name: string
          source: string | null
          status: string
        }
        Insert: {
          consent_at?: string | null
          contact_id: string
          created_at?: string
          id?: never
          previous_status?: string | null
          recorded_by?: string | null
          recorded_by_name?: string
          source?: string | null
          status: string
        }
        Update: {
          consent_at?: string | null
          contact_id?: string
          created_at?: string
          id?: never
          previous_status?: string | null
          recorded_by?: string | null
          recorded_by_name?: string
          source?: string | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "consent_events_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_labels: {
        Row: {
          contact_id: string
          created_at: string
          label_id: string
        }
        Insert: {
          contact_id: string
          created_at?: string
          label_id: string
        }
        Update: {
          contact_id?: string
          created_at?: string
          label_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "contact_labels_contact_id_fkey"
            columns: ["contact_id"]
            isOneToOne: false
            referencedRelation: "contacts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "contact_labels_label_id_fkey"
            columns: ["label_id"]
            isOneToOne: false
            referencedRelation: "labels"
            referencedColumns: ["id"]
          },
        ]
      }
      contacts: {
        Row: {
          cohort_year: number | null
          consent_at: string | null
          consent_source: string | null
          consent_status: string
          contact_type: string
          created_at: string
          id: string
          last_inbound_at: string | null
          name: string
          phone_e164: string
          source: string
          study_program_id: string | null
          updated_at: string
        }
        Insert: {
          cohort_year?: number | null
          consent_at?: string | null
          consent_source?: string | null
          consent_status?: string
          contact_type?: string
          created_at?: string
          id?: string
          last_inbound_at?: string | null
          name?: string
          phone_e164: string
          source?: string
          study_program_id?: string | null
          updated_at?: string
        }
        Update: {
          cohort_year?: number | null
          consent_at?: string | null
          consent_source?: string | null
          consent_status?: string
          contact_type?: string
          created_at?: string
          id?: string
          last_inbound_at?: string | null
          name?: string
          phone_e164?: string
          source?: string
          study_program_id?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "contacts_study_program_id_fkey"
            columns: ["study_program_id"]
            isOneToOne: false
            referencedRelation: "study_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      labels: {
        Row: {
          created_at: string
          id: string
          name: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
        }
        Relationships: []
      }
      study_programs: {
        Row: {
          ai_description: string
          created_at: string
          faculty: string
          id: string
          is_active: boolean
          level: string
          name: string
          updated_at: string
        }
        Insert: {
          ai_description?: string
          created_at?: string
          faculty?: string
          id?: string
          is_active?: boolean
          level: string
          name: string
          updated_at?: string
        }
        Update: {
          ai_description?: string
          created_at?: string
          faculty?: string
          id?: string
          is_active?: boolean
          level?: string
          name?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_contact_permanently: {
        Args: { p_confirm_phone: string; p_contact_id: string }
        Returns: undefined
      }
      import_contacts: {
        Args: { p_rows: Json; p_update_existing?: boolean }
        Returns: Json
      }
      search_contacts: {
        Args: {
          p_cohort_year?: number
          p_consent_status?: string
          p_contact_type?: string
          p_label_id?: string
          p_limit?: number
          p_offset?: number
          p_query?: string
          p_study_program_id?: string
        }
        Returns: {
          cohort_year: number
          consent_at: string
          consent_status: string
          contact_type: string
          created_at: string
          id: string
          label_ids: string[]
          name: string
          phone_e164: string
          study_program_id: string
          study_program_level: string
          study_program_name: string
          total_count: number
        }[]
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  pesan: {
    Tables: {
      conversations: {
        Row: {
          assigned_to: string | null
          attributed_campaign_id: string | null
          contact_id: string
          created_at: string
          handover_reason: string | null
          id: string
          last_message_at: string
          mode: string
          status: string
          whatsapp_account_id: string
          unanswered_since: string | null
        }
        Insert: {
          assigned_to?: string | null
          attributed_campaign_id?: string | null
          contact_id: string
          created_at?: string
          handover_reason?: string | null
          id?: string
          last_message_at?: string
          mode?: string
          status?: string
          whatsapp_account_id: string
          unanswered_since?: string | null
        }
        Update: {
          assigned_to?: string | null
          attributed_campaign_id?: string | null
          contact_id?: string
          created_at?: string
          handover_reason?: string | null
          id?: string
          last_message_at?: string
          mode?: string
          status?: string
          whatsapp_account_id?: string
          unanswered_since?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "conversations_whatsapp_account_id_fkey"
            columns: ["whatsapp_account_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      messages: {
        Row: {
          provider_message_id: string | null
          body: string | null
          conversation_id: string
          created_at: string
          direction: string
          error_code: string | null
          id: string
          idempotency_key: string | null
          provider_timestamp: string | null
          raw: Json | null
          sender: string
          sent_by_user_id: string | null
          status: string | null
          type: string
          wamid: string | null
          outbound_payload: Json | null
        }
        Insert: {
          provider_message_id?: string | null
          body?: string | null
          conversation_id: string
          created_at?: string
          direction: string
          error_code?: string | null
          id?: string
          idempotency_key?: string | null
          provider_timestamp?: string | null
          raw?: Json | null
          sender: string
          sent_by_user_id?: string | null
          status?: string | null
          type: string
          wamid?: string | null
          outbound_payload?: Json | null
        }
        Update: {
          provider_message_id?: string | null
          body?: string | null
          conversation_id?: string
          created_at?: string
          direction?: string
          error_code?: string | null
          id?: string
          idempotency_key?: string | null
          provider_timestamp?: string | null
          raw?: Json | null
          sender?: string
          sent_by_user_id?: string | null
          status?: string | null
          type?: string
          wamid?: string | null
          outbound_payload?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "messages_conversation_id_fkey"
            columns: ["conversation_id"]
            isOneToOne: false
            referencedRelation: "conversations"
            referencedColumns: ["id"]
          },
        ]
      }
      template_drafts: {
        Row: {
          body_examples: string[]
          body_text: string
          category: string
          created_at: string
          footer_text: string | null
          id: string
          language: string
          name: string
          note: string
          status: string
          submit_error: string | null
          submitted_at: string | null
          updated_at: string
          whatsapp_account_id: string | null
        }
        Insert: {
          body_examples?: string[]
          body_text: string
          category: string
          created_at?: string
          footer_text?: string | null
          id?: string
          language?: string
          name: string
          note?: string
          status?: string
          submit_error?: string | null
          submitted_at?: string | null
          updated_at?: string
          whatsapp_account_id?: string | null
        }
        Update: {
          body_examples?: string[]
          body_text?: string
          category?: string
          created_at?: string
          footer_text?: string | null
          id?: string
          language?: string
          name?: string
          note?: string
          status?: string
          submit_error?: string | null
          submitted_at?: string | null
          updated_at?: string
          whatsapp_account_id?: string | null
        }
        Relationships: []
      }
      templates: {
        Row: {
          available: boolean
          body_text: string | null
          category: string | null
          components: Json | null
          created_at: string
          id: string
          language: string
          name: string
          status: string
          synced_at: string
          variable_count: number
          whatsapp_account_id: string
        }
        Insert: {
          available?: boolean
          body_text?: string | null
          category?: string | null
          components?: Json | null
          created_at?: string
          id?: string
          language: string
          name: string
          status: string
          synced_at?: string
          variable_count?: number
          whatsapp_account_id: string
        }
        Update: {
          available?: boolean
          body_text?: string | null
          category?: string | null
          components?: Json | null
          created_at?: string
          id?: string
          language?: string
          name?: string
          status?: string
          synced_at?: string
          variable_count?: number
          whatsapp_account_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "templates_whatsapp_account_id_fkey"
            columns: ["whatsapp_account_id"]
            isOneToOne: false
            referencedRelation: "whatsapp_accounts"
            referencedColumns: ["id"]
          },
        ]
      }
      whatsapp_accounts: {
        Row: {
          created_at: string
          display_number: string
          id: string
          name: string
          phone_number_id: string
        }
        Insert: {
          created_at?: string
          display_number?: string
          id?: string
          name?: string
          phone_number_id: string
        }
        Update: {
          created_at?: string
          display_number?: string
          id?: string
          name?: string
          phone_number_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      attribute_reply: {
        Args: { p_at: string; p_conversation_id: string }
        Returns: string | null
      }
      apply_ai_outcome: {
        Args: {
          p_action: string
          p_conversation_id: string
          p_cutoff: string | null
          p_kind: string
          p_now?: string
          p_reason: string | null
          p_text: string | null
        }
        Returns: Json
      }
      schedule_ai_reply: {
        Args: { p_conversation_id: string; p_now?: string }
        Returns: boolean
      }
      link_provider_message: {
        Args: { p_provider_id: string; p_wamid: string }
        Returns: boolean
      }
      apply_message_status: {
        Args: { p_error_code: string | null; p_status: string; p_wamid: string }
        Returns: boolean
      }
      apply_stop_keyword: {
        Args: { p_wamid: string }
        Returns: Json
      }
      apply_template_sync: {
        Args: { p_account_id: string; p_synced_at: string; p_templates: Json }
        Returns: undefined
      }
      claim_conversation: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      handover_to_staff: {
        Args: { p_conversation_id: string; p_reason: string }
        Returns: undefined
      }
      ingest_inbound_message: {
        Args: {
          p_body: string | null
          p_phone_e164: string
          p_phone_number_id: string
          p_profile_name: string | null
          p_provider_timestamp: string
          p_raw: Json
          p_type: string
          p_wamid: string
        }
        Returns: Json
      }
      prepare_resend: {
        Args: { p_message_id: string }
        Returns: undefined
      }
      queue_outbound_message: {
        Args: { p_body: string; p_conversation_id: string; p_payload: Json; p_type: string }
        Returns: Json
      }
      resolve_conversation: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
      return_to_ai: {
        Args: { p_conversation_id: string }
        Returns: undefined
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  kampanye: {
    Tables: {
      campaign_recipients: {
        Row: {
          message_id: string | null
          provider_message_id: string | null
          campaign_id: string
          contact_id: string
          created_at: string
          delivered_at: string | null
          error_code: string | null
          error_message: string | null
          failed_at: string | null
          id: string
          idempotency_key: string
          queued_at: string | null
          read_at: string | null
          replied_at: string | null
          resolved_params: Json
          retryable: boolean
          sent_at: string | null
          status: string
          wamid: string | null
        }
        Insert: {
          message_id?: string | null
          provider_message_id?: string | null
          campaign_id: string
          contact_id: string
          created_at?: string
          delivered_at?: string | null
          error_code?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          idempotency_key?: string
          queued_at?: string | null
          read_at?: string | null
          replied_at?: string | null
          resolved_params?: Json
          retryable?: boolean
          sent_at?: string | null
          status?: string
          wamid?: string | null
        }
        Update: {
          message_id?: string | null
          provider_message_id?: string | null
          campaign_id?: string
          contact_id?: string
          created_at?: string
          delivered_at?: string | null
          error_code?: string | null
          error_message?: string | null
          failed_at?: string | null
          id?: string
          idempotency_key?: string
          queued_at?: string | null
          read_at?: string | null
          replied_at?: string | null
          resolved_params?: Json
          retryable?: boolean
          sent_at?: string | null
          status?: string
          wamid?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "campaign_recipients_campaign_id_fkey"
            columns: ["campaign_id"]
            isOneToOne: false
            referencedRelation: "campaigns"
            referencedColumns: ["id"]
          },
        ]
      }
      campaigns: {
        Row: {
          ai_brief: string
          audience_filter: Json
          completed_at: string | null
          created_at: string
          created_by: string | null
          id: string
          kind: string
          name: string
          paused_reason: string | null
          scheduled_at: string | null
          started_at: string | null
          stats: Json | null
          status: string
          template_id: string | null
          test_numbers: string[]
          updated_at: string
          variable_mapping: Json
        }
        Insert: {
          ai_brief?: string
          audience_filter?: Json
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind: string
          name: string
          paused_reason?: string | null
          scheduled_at?: string | null
          started_at?: string | null
          stats?: Json | null
          status?: string
          template_id?: string | null
          test_numbers?: string[]
          updated_at?: string
          variable_mapping?: Json
        }
        Update: {
          ai_brief?: string
          audience_filter?: Json
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          kind?: string
          name?: string
          paused_reason?: string | null
          scheduled_at?: string | null
          started_at?: string | null
          stats?: Json | null
          status?: string
          template_id?: string | null
          test_numbers?: string[]
          updated_at?: string
          variable_mapping?: Json
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      begin_scheduled_campaign: {
        Args: { p_campaign_id: string; p_now: string }
        Returns: string
      }
      campaign_progress: {
        Args: { p_campaign_id: string }
        Returns: Json
      }
      cancel_campaign: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      claim_recipients: {
        Args: { p_campaign_id: string; p_limit: number; p_now: string }
        Returns: { contact_id: string; idempotency_key: string; params: Json; phone_e164: string; recipient_id: string }[]
      }
      contact_campaigns: {
        Args: { p_contact_id: string }
        Returns: { kind: string; name: string; replied_at: string | null; sent_at: string | null; status: string }[]
      }
      finish_campaign_if_done: {
        Args: { p_campaign_id: string; p_now: string }
        Returns: boolean
      }
      pause_campaign: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      pause_campaign_system: {
        Args: { p_campaign_id: string; p_reason: string }
        Returns: undefined
      }
      record_recipient_failed: {
        Args: { p_code: string; p_message: string; p_now: string; p_opt_out: boolean; p_recipient_id: string; p_retryable: boolean }
        Returns: undefined
      }
      record_recipient_sent: {
        Args: { p_body: string; p_now: string; p_provider_id: string | null; p_recipient_id: string; p_wamid: string | null }
        Returns: undefined
      }
      release_recipients: {
        Args: { p_recipient_ids: string[] }
        Returns: undefined
      }
      resume_campaign: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      retry_failed_recipients: {
        Args: { p_campaign_id: string }
        Returns: number
      }
      start_campaign: {
        Args: { p_campaign_id: string; p_scheduled_at?: string | null }
        Returns: Json
      }
      unschedule_campaign: {
        Args: { p_campaign_id: string }
        Returns: undefined
      }
      campaign_audience_preview: {
        Args: { p_filter: Json; p_kind: string; p_sample_limit?: number }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  sistem: {
    Tables: {
      ai_runs: {
        Row: {
          completion_tokens: number
          confidence: number | null
          conversation_id: string | null
          cost: number | null
          created_at: string
          created_by: string | null
          error: string | null
          handover_reason: string | null
          id: string
          intent: string | null
          is_playground: boolean
          latency_ms: number
          model: string
          outcome: string
          prompt_tokens: number
        }
        Insert: {
          completion_tokens?: number
          confidence?: number | null
          conversation_id?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          handover_reason?: string | null
          id?: string
          intent?: string | null
          is_playground?: boolean
          latency_ms?: number
          model: string
          outcome: string
          prompt_tokens?: number
        }
        Update: {
          completion_tokens?: number
          confidence?: number | null
          conversation_id?: string | null
          cost?: number | null
          created_at?: string
          created_by?: string | null
          error?: string | null
          handover_reason?: string | null
          id?: string
          intent?: string | null
          is_playground?: boolean
          latency_ms?: number
          model?: string
          outcome?: string
          prompt_tokens?: number
        }
        Relationships: []
      }
      ai_settings: {
        Row: {
          attribution_days: number
          auto_reply_enabled: boolean
          confidence_threshold: number
          daily_recipient_warning: number
          debounce_seconds: number
          webhook_alert_hours: number
          runner_paused_until: string | null
          id: boolean
          model: string
          registration_url: string | null
          send_rate_per_minute: number
          stop_confirmation_text: string
          stop_keywords: string[]
          style_instructions: string
          updated_at: string
        }
        Insert: {
          attribution_days?: number
          auto_reply_enabled?: boolean
          confidence_threshold?: number
          daily_recipient_warning?: number
          debounce_seconds?: number
          webhook_alert_hours?: number
          runner_paused_until?: string | null
          id?: boolean
          model?: string
          registration_url?: string | null
          send_rate_per_minute?: number
          stop_confirmation_text?: string
          stop_keywords?: string[]
          style_instructions?: string
          updated_at?: string
        }
        Update: {
          attribution_days?: number
          auto_reply_enabled?: boolean
          confidence_threshold?: number
          daily_recipient_warning?: number
          debounce_seconds?: number
          webhook_alert_hours?: number
          runner_paused_until?: string | null
          id?: boolean
          model?: string
          registration_url?: string | null
          send_rate_per_minute?: number
          stop_confirmation_text?: string
          stop_keywords?: string[]
          style_instructions?: string
          updated_at?: string
        }
        Relationships: []
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          entity_id: string | null
          entity_type: string
          id: number
          note: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type: string
          id?: never
          note?: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          id?: never
          note?: string
        }
        Relationships: []
      }
      faqs: {
        Row: {
          answer: string
          category: string
          created_at: string
          id: string
          is_active: boolean
          question: string
          updated_at: string
        }
        Insert: {
          answer: string
          category: string
          created_at?: string
          id?: string
          is_active?: boolean
          question: string
          updated_at?: string
        }
        Update: {
          answer?: string
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          question?: string
          updated_at?: string
        }
        Relationships: []
      }
      jobs: {
        Row: {
          attempts: number
          created_at: string
          dedupe_key: string | null
          id: number
          last_error: string | null
          locked_until: string | null
          max_attempts: number
          payload: Json
          run_at: string
          status: string
          type: string
          updated_at: string
        }
        Insert: {
          attempts?: number
          created_at?: string
          dedupe_key?: string | null
          id?: never
          last_error?: string | null
          locked_until?: string | null
          max_attempts?: number
          payload?: Json
          run_at?: string
          status?: string
          type: string
          updated_at?: string
        }
        Update: {
          attempts?: number
          created_at?: string
          dedupe_key?: string | null
          id?: never
          last_error?: string | null
          locked_until?: string | null
          max_attempts?: number
          payload?: Json
          run_at?: string
          status?: string
          type?: string
          updated_at?: string
        }
        Relationships: []
      }
      knowledge_notes: {
        Row: {
          body: string
          created_at: string
          id: string
          is_active: boolean
          title: string
          updated_at: string
        }
        Insert: {
          body: string
          created_at?: string
          id?: string
          is_active?: boolean
          title: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          is_active?: boolean
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      rate_buckets: {
        Row: {
          refilled_at: string
          tokens: number
          whatsapp_account_id: string
        }
        Insert: {
          refilled_at: string
          tokens?: number
          whatsapp_account_id: string
        }
        Update: {
          refilled_at?: string
          tokens?: number
          whatsapp_account_id?: string
        }
        Relationships: []
      }
      runner_heartbeats: {
        Row: {
          finished_at: string | null
          id: number
          jobs_done: number
          started_at: string
        }
        Insert: {
          finished_at?: string | null
          id?: never
          jobs_done?: number
          started_at?: string
        }
        Update: {
          finished_at?: string | null
          id?: never
          jobs_done?: number
          started_at?: string
        }
        Relationships: []
      }
      webhook_events: {
        Row: {
          error: string | null
          event_id: string
          event_type: string
          id: number
          payload: Json
          processed_at: string | null
          received_at: string
          source: string
          status: string
        }
        Insert: {
          error?: string | null
          event_id: string
          event_type: string
          id?: never
          payload: Json
          processed_at?: string | null
          received_at?: string
          source: string
          status?: string
        }
        Update: {
          error?: string | null
          event_id?: string
          event_type?: string
          id?: never
          payload?: Json
          processed_at?: string | null
          received_at?: string
          source?: string
          status?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      dashboard_admin: {
        Args: { p_from: string; p_month_start: string; p_stuck_before: string }
        Returns: Json
      }
      integration_health: { Args: never; Returns: Json }
      list_webhook_events: {
        Args: { p_before?: number | null; p_limit?: number; p_status?: string | null }
        Returns: { error: string | null; event_type: string; id: number; processed_at: string | null; received_at: string; status: string }[]
      }
      reprocess_webhook_event: { Args: { p_id: number }; Returns: boolean }
      take_send_tokens: {
        Args: { p_account_id: string; p_now: string; p_rate_per_minute: number; p_wanted: number }
        Returns: Json
      }
      claim_jobs: {
        Args: {
          p_limit: number
          p_lock_seconds: number
          p_now?: string
          p_types?: string[]
        }
        Returns: {
          attempts: number
          created_at: string
          dedupe_key: string | null
          id: number
          last_error: string | null
          locked_until: string | null
          max_attempts: number
          payload: Json
          run_at: string
          status: string
          type: string
          updated_at: string
        }[]
        SetofOptions: {
          from: "*"
          to: "jobs"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      record_webhook_event: {
        Args: {
          p_event_id: string
          p_event_type: string
          p_payload: Json
          p_source: string
        }
        Returns: boolean
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      [_ in never]: never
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
  pengguna: {
    Enums: {},
  },
  kontak: {
    Enums: {},
  },
  pesan: {
    Enums: {},
  },
  kampanye: {
    Enums: {},
  },
  sistem: {
    Enums: {},
  },
  public: {
    Enums: {},
  },
} as const
