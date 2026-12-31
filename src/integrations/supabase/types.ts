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
      account_requests: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          id: string
          kind: string
          reason: string | null
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          kind?: string
          reason?: string | null
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          id?: string
          kind?: string
          reason?: string | null
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "account_requests_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "account_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          booking_cutoff_minutes: number
          booking_window_days: number
          credit_rollover_enabled: boolean
          credit_rollover_max: number
          dunning_grace_days: number
          id: number
          late_cancel_enabled: boolean
          late_cancel_hours: number
          marketing_daily_cap: number
          member_communications_locked: boolean
          online_class_capacity: number
          pilot_mode: boolean
          public_schedule_source: string
          self_checkin_opens_minutes: number
          session_generation_weeks: number
          sms_registration_verified: boolean
          sms_sender_number: string
          sms_sending_enabled: boolean
          studio_class_capacity: number
          timezone: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          booking_cutoff_minutes?: number
          booking_window_days?: number
          credit_rollover_enabled?: boolean
          credit_rollover_max?: number
          dunning_grace_days?: number
          id?: number
          late_cancel_enabled?: boolean
          late_cancel_hours?: number
          marketing_daily_cap?: number
          member_communications_locked?: boolean
          online_class_capacity?: number
          pilot_mode?: boolean
          public_schedule_source?: string
          self_checkin_opens_minutes?: number
          session_generation_weeks?: number
          sms_registration_verified?: boolean
          sms_sender_number?: string
          sms_sending_enabled?: boolean
          studio_class_capacity?: number
          timezone?: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          booking_cutoff_minutes?: number
          booking_window_days?: number
          credit_rollover_enabled?: boolean
          credit_rollover_max?: number
          dunning_grace_days?: number
          id?: number
          late_cancel_enabled?: boolean
          late_cancel_hours?: number
          marketing_daily_cap?: number
          member_communications_locked?: boolean
          online_class_capacity?: number
          pilot_mode?: boolean
          public_schedule_source?: string
          self_checkin_opens_minutes?: number
          session_generation_weeks?: number
          sms_registration_verified?: boolean
          sms_sender_number?: string
          sms_sending_enabled?: boolean
          studio_class_capacity?: number
          timezone?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      audit_log: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          id: string
          metadata: NonNullable<Json>
          reason: string | null
          target_id: string | null
          target_type: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          target_id?: string | null
          target_type: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          id?: string
          metadata?: NonNullable<Json>
          reason?: string | null
          target_id?: string | null
          target_type?: string
        }
        Relationships: [
          {
            foreignKeyName: "audit_log_actor_id_fkey"
            columns: ["actor_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      billing_checkouts: {
        Row: {
          environment: string
          expires_at: string
          price_key: string
          request_id: string
          session_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          environment: string
          expires_at?: string
          price_key: string
          request_id?: string
          session_id?: string | null
          user_id: string
        }
        Update: {
          environment?: string
          expires_at?: string
          price_key?: string
          request_id?: string
          session_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "billing_checkouts_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      blog_posts: {
        Row: {
          author: string
          category: string
          content: string | null
          created_at: string | null
          excerpt: string
          featured: boolean | null
          id: string
          is_active: boolean | null
          og_image: string | null
          published_at: string
          read_time: number
          seo_title: string | null
          slug: string
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          updated_at: string | null
          video_id: string | null
        }
        ComputedFields: never
        Insert: {
          author: string
          category: string
          content?: string | null
          created_at?: string | null
          excerpt: string
          featured?: boolean | null
          id?: string
          is_active?: boolean | null
          og_image?: string | null
          published_at: string
          read_time?: number
          seo_title?: string | null
          slug: string
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string | null
          video_id?: string | null
        }
        Update: {
          author?: string
          category?: string
          content?: string | null
          created_at?: string | null
          excerpt?: string
          featured?: boolean | null
          id?: string
          is_active?: boolean | null
          og_image?: string | null
          published_at?: string
          read_time?: number
          seo_title?: string | null
          slug?: string
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string | null
          video_id?: string | null
        }
        Relationships: []
      }
      bookings: {
        Row: {
          attendance_marked_at: string | null
          attendance_marked_by: string | null
          booked_at: string
          cancellation_reason: string | null
          cancelled_at: string | null
          checked_in: boolean | null
          checked_in_at: string | null
          checkin_method: string | null
          credits_used: number | null
          environment: string | null
          id: string
          schedule_id: string
          status: Database["public"]["Enums"]["booking_status"] | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          attendance_marked_at?: string | null
          attendance_marked_by?: string | null
          booked_at?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          checked_in?: boolean | null
          checked_in_at?: string | null
          checkin_method?: string | null
          credits_used?: number | null
          environment?: string | null
          id?: string
          schedule_id: string
          status?: Database["public"]["Enums"]["booking_status"] | null
          user_id: string
        }
        Update: {
          attendance_marked_at?: string | null
          attendance_marked_by?: string | null
          booked_at?: string
          cancellation_reason?: string | null
          cancelled_at?: string | null
          checked_in?: boolean | null
          checked_in_at?: string | null
          checkin_method?: string | null
          credits_used?: number | null
          environment?: string | null
          id?: string
          schedule_id?: string
          status?: Database["public"]["Enums"]["booking_status"] | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "bookings_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "class_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_enrollments: {
        Row: {
          challenge_id: string
          completed_at: string | null
          id: string
          joined_at: string
          last_logged_at: string | null
          on_board: boolean
          total: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          challenge_id: string
          completed_at?: string | null
          id?: string
          joined_at?: string
          last_logged_at?: string | null
          on_board?: boolean
          total?: number
          user_id: string
        }
        Update: {
          challenge_id?: string
          completed_at?: string | null
          id?: string
          joined_at?: string
          last_logged_at?: string | null
          on_board?: boolean
          total?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_enrollments_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "challenges"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "challenge_enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      challenge_logs: {
        Row: {
          amount: number
          challenge_id: string
          created_at: string
          enrollment_id: string
          id: string
          logged_for: string
          note: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          challenge_id: string
          created_at?: string
          enrollment_id: string
          id?: string
          logged_for: string
          note?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          challenge_id?: string
          created_at?: string
          enrollment_id?: string
          id?: string
          logged_for?: string
          note?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_logs_enrollment_id_fkey"
            columns: ["enrollment_id"]
            isOneToOne: false
            referencedRelation: "challenge_enrollments"
            referencedColumns: ["id"]
          },
        ]
      }
      challenges: {
        Row: {
          created_at: string
          created_by: string | null
          decimals: number
          description: string
          ends_on: string
          id: string
          kind: string
          max_per_day: number
          quick_add: number[]
          reward: string
          show_board: boolean
          starts_on: string
          status: string
          tagline: string
          target: number
          title: string
          unit_many: string
          unit_one: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          decimals?: number
          description?: string
          ends_on: string
          id?: string
          kind?: string
          max_per_day: number
          quick_add?: number[]
          reward?: string
          show_board?: boolean
          starts_on: string
          status?: string
          tagline?: string
          target: number
          title: string
          unit_many: string
          unit_one: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          decimals?: number
          description?: string
          ends_on?: string
          id?: string
          kind?: string
          max_per_day?: number
          quick_add?: number[]
          reward?: string
          show_board?: boolean
          starts_on?: string
          status?: string
          tagline?: string
          target?: number
          title?: string
          unit_many?: string
          unit_one?: string
          updated_at?: string
        }
        Relationships: []
      }
      chatbot_knowledge: {
        Row: {
          category: string
          content: string
          id: string
          key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category: string
          content: string
          id?: string
          key: string
          updated_at?: string
        }
        Update: {
          category?: string
          content?: string
          id?: string
          key?: string
          updated_at?: string
        }
        Relationships: []
      }
      class_join_links: {
        Row: {
          class_id: string
          join_url: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          class_id: string
          join_url: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          class_id?: string
          join_url?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_join_links_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: true
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      class_schedules: {
        Row: {
          booked_count: number | null
          cancellation_reason: string | null
          cancelled_at: string | null
          capacity: number
          class_id: string
          coach_id: string | null
          created_at: string
          end_time: string
          id: string
          instructor_name: string | null
          is_recurring: boolean | null
          notes: string | null
          original_instructor_name: string | null
          parent_schedule_id: string | null
          punchpass_source_key: string | null
          recurrence_rule: string | null
          source_spots_remaining: number | null
          source_synced_at: string | null
          start_time: string
          status: string | null
          template_id: string | null
          zoom_link: string | null
        }
        ComputedFields: never
        Insert: {
          booked_count?: number | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          capacity?: number
          class_id: string
          coach_id?: string | null
          created_at?: string
          end_time: string
          id?: string
          instructor_name?: string | null
          is_recurring?: boolean | null
          notes?: string | null
          original_instructor_name?: string | null
          parent_schedule_id?: string | null
          punchpass_source_key?: string | null
          recurrence_rule?: string | null
          source_spots_remaining?: number | null
          source_synced_at?: string | null
          start_time: string
          status?: string | null
          template_id?: string | null
          zoom_link?: string | null
        }
        Update: {
          booked_count?: number | null
          cancellation_reason?: string | null
          cancelled_at?: string | null
          capacity?: number
          class_id?: string
          coach_id?: string | null
          created_at?: string
          end_time?: string
          id?: string
          instructor_name?: string | null
          is_recurring?: boolean | null
          notes?: string | null
          original_instructor_name?: string | null
          parent_schedule_id?: string | null
          punchpass_source_key?: string | null
          recurrence_rule?: string | null
          source_spots_remaining?: number | null
          source_synced_at?: string | null
          start_time?: string
          status?: string | null
          template_id?: string | null
          zoom_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "class_schedules_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_schedules_parent_schedule_id_fkey"
            columns: ["parent_schedule_id"]
            isOneToOne: false
            referencedRelation: "class_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_schedules_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "class_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      class_templates: {
        Row: {
          capacity: number
          class_id: string
          coach_id: string | null
          created_at: string
          duration_minutes: number
          ends_on: string | null
          id: string
          instructor_name: string | null
          is_active: boolean
          month_week: number | null
          notes: string | null
          start_time: string
          starts_on: string
          updated_at: string
          weekday: number
        }
        ComputedFields: never
        Insert: {
          capacity: number
          class_id: string
          coach_id?: string | null
          created_at?: string
          duration_minutes?: number
          ends_on?: string | null
          id?: string
          instructor_name?: string | null
          is_active?: boolean
          month_week?: number | null
          notes?: string | null
          start_time: string
          starts_on?: string
          updated_at?: string
          weekday: number
        }
        Update: {
          capacity?: number
          class_id?: string
          coach_id?: string | null
          created_at?: string
          duration_minutes?: number
          ends_on?: string | null
          id?: string
          instructor_name?: string | null
          is_active?: boolean
          month_week?: number | null
          notes?: string | null
          start_time?: string
          starts_on?: string
          updated_at?: string
          weekday?: number
        }
        Relationships: [
          {
            foreignKeyName: "class_templates_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_templates_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      class_types: {
        Row: {
          badge_label: string | null
          badge_variant: string | null
          created_at: string
          default_capacity: number | null
          default_duration: number | null
          description: string | null
          difficulty_level:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          id: string
          is_active: boolean | null
          name: string
          punchpass_type_key: string | null
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          badge_label?: string | null
          badge_variant?: string | null
          created_at?: string
          default_capacity?: number | null
          default_duration?: number | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          id?: string
          is_active?: boolean | null
          name: string
          punchpass_type_key?: string | null
          sort_order?: number | null
        }
        Update: {
          badge_label?: string | null
          badge_variant?: string | null
          created_at?: string
          default_capacity?: number | null
          default_duration?: number | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          id?: string
          is_active?: boolean | null
          name?: string
          punchpass_type_key?: string | null
          sort_order?: number | null
        }
        Relationships: []
      }
      class_workout_plans: {
        Row: {
          created_at: string
          handoff_note: string | null
          minutes: number | null
          planned_by: string
          schedule_id: string
          template_id: string
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          handoff_note?: string | null
          minutes?: number | null
          planned_by: string
          schedule_id: string
          template_id: string
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          handoff_note?: string | null
          minutes?: number | null
          planned_by?: string
          schedule_id?: string
          template_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_workout_plans_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: true
            referencedRelation: "class_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_workout_plans_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          class_type_id: string
          coach_id: string | null
          created_at: string
          id: string
          is_online: boolean | null
          location: string | null
          punchpass_template_key: string | null
          zoom_link: string | null
        }
        ComputedFields: never
        Insert: {
          class_type_id: string
          coach_id?: string | null
          created_at?: string
          id?: string
          is_online?: boolean | null
          location?: string | null
          punchpass_template_key?: string | null
          zoom_link?: string | null
        }
        Update: {
          class_type_id?: string
          coach_id?: string | null
          created_at?: string
          id?: string
          is_online?: boolean | null
          location?: string | null
          punchpass_template_key?: string | null
          zoom_link?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_class_type_id_fkey"
            columns: ["class_type_id"]
            isOneToOne: false
            referencedRelation: "class_types"
            referencedColumns: ["id"]
          },
        ]
      }
      client_intakes: {
        Row: {
          answers: NonNullable<Json>
          client_email_sent: boolean
          content_hash: string
          created_at: string
          email: string
          id: string
          identity_verified: boolean
          name: string
          pdf_path: string
          pdf_ready: boolean
          phone: string
          schema_version: number
          studio_email_sent: boolean
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          client_email_sent?: boolean
          content_hash: string
          created_at?: string
          email: string
          id: string
          identity_verified?: boolean
          name: string
          pdf_path: string
          pdf_ready?: boolean
          phone?: string
          schema_version?: number
          studio_email_sent?: boolean
          user_id?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          client_email_sent?: boolean
          content_hash?: string
          created_at?: string
          email?: string
          id?: string
          identity_verified?: boolean
          name?: string
          pdf_path?: string
          pdf_ready?: boolean
          phone?: string
          schema_version?: number
          studio_email_sent?: boolean
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "client_intakes_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      communication_preferences: {
        Row: {
          consent_version: string | null
          email_marketing: boolean
          email_opt_in: boolean
          quiet_hours_end: string
          quiet_hours_start: string
          sms_opt_in: boolean
          sms_opted_in_at: string | null
          sms_opted_out_at: string | null
          sms_phone: string | null
          unsubscribe_token: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          consent_version?: string | null
          email_marketing?: boolean
          email_opt_in?: boolean
          quiet_hours_end?: string
          quiet_hours_start?: string
          sms_opt_in?: boolean
          sms_opted_in_at?: string | null
          sms_opted_out_at?: string | null
          sms_phone?: string | null
          unsubscribe_token?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          consent_version?: string | null
          email_marketing?: boolean
          email_opt_in?: boolean
          quiet_hours_end?: string
          quiet_hours_start?: string
          sms_opt_in?: boolean
          sms_opted_in_at?: string | null
          sms_opted_out_at?: string | null
          sms_phone?: string | null
          unsubscribe_token?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "communication_preferences_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      consultation_requests: {
        Row: {
          admin_notes: string | null
          availability: string | null
          created_at: string
          goals: string
          handled_by: string | null
          id: string
          status: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          availability?: string | null
          created_at?: string
          goals: string
          handled_by?: string | null
          id?: string
          status?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          availability?: string | null
          created_at?: string
          goals?: string
          handled_by?: string | null
          id?: string
          status?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "consultation_requests_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      contact_submissions: {
        Row: {
          created_at: string | null
          email: string
          first_name: string
          id: string
          interest: string | null
          last_name: string
          message: string
          phone: string | null
          sms_consent_text: string | null
          sms_consented_at: string | null
          sms_inquiry_consent: boolean
          sms_marketing_consent: boolean
          status: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          email: string
          first_name: string
          id?: string
          interest?: string | null
          last_name: string
          message: string
          phone?: string | null
          sms_consent_text?: string | null
          sms_consented_at?: string | null
          sms_inquiry_consent?: boolean
          sms_marketing_consent?: boolean
          status?: string | null
        }
        Update: {
          created_at?: string | null
          email?: string
          first_name?: string
          id?: string
          interest?: string | null
          last_name?: string
          message?: string
          phone?: string | null
          sms_consent_text?: string | null
          sms_consented_at?: string | null
          sms_inquiry_consent?: boolean
          sms_marketing_consent?: boolean
          status?: string | null
        }
        Relationships: []
      }
      contract_templates: {
        Row: {
          content: string
          contract_type: Database["public"]["Enums"]["contract_type"]
          created_at: string
          id: string
          is_active: boolean | null
          is_required_for_booking: boolean | null
          name: string
          requires_signature: boolean | null
          slug: string
          updated_at: string
          version: number | null
        }
        ComputedFields: never
        Insert: {
          content: string
          contract_type?: Database["public"]["Enums"]["contract_type"]
          created_at?: string
          id?: string
          is_active?: boolean | null
          is_required_for_booking?: boolean | null
          name: string
          requires_signature?: boolean | null
          slug: string
          updated_at?: string
          version?: number | null
        }
        Update: {
          content?: string
          contract_type?: Database["public"]["Enums"]["contract_type"]
          created_at?: string
          id?: string
          is_active?: boolean | null
          is_required_for_booking?: boolean | null
          name?: string
          requires_signature?: boolean | null
          slug?: string
          updated_at?: string
          version?: number | null
        }
        Relationships: []
      }
      credit_ledger: {
        Row: {
          created_at: string
          created_by: string | null
          delta: number
          entry_type: string
          environment: string
          id: string
          membership_id: string | null
          pack_id: string | null
          reason: string | null
          reference_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          delta: number
          entry_type: string
          environment?: string
          id?: string
          membership_id?: string | null
          pack_id?: string | null
          reason?: string | null
          reference_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          delta?: number
          entry_type?: string
          environment?: string
          id?: string
          membership_id?: string | null
          pack_id?: string | null
          reason?: string | null
          reference_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_ledger_created_by_fkey"
            columns: ["created_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "credit_packs"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "credit_ledger_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_packs: {
        Row: {
          created_at: string
          credits_total: number
          environment: string
          expires_at: string
          id: string
          product_key: string
          source_reference: string
          stripe_payment_intent_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits_total: number
          environment: string
          expires_at: string
          id?: string
          product_key: string
          source_reference: string
          stripe_payment_intent_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          credits_total?: number
          environment?: string
          expires_at?: string
          id?: string
          product_key?: string
          source_reference?: string
          stripe_payment_intent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "credit_packs_product_key_fkey"
            columns: ["product_key"]
            isOneToOne: false
            referencedRelation: "credit_products"
            referencedColumns: ["product_key"]
          },
          {
            foreignKeyName: "credit_packs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      credit_products: {
        Row: {
          created_at: string
          credits: number
          description: string | null
          is_active: boolean
          name: string
          price_cents: number
          product_key: string
          sort_order: number
          updated_at: string
          valid_days: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          credits: number
          description?: string | null
          is_active?: boolean
          name: string
          price_cents: number
          product_key: string
          sort_order?: number
          updated_at?: string
          valid_days: number
        }
        Update: {
          created_at?: string
          credits?: number
          description?: string | null
          is_active?: boolean
          name?: string
          price_cents?: number
          product_key?: string
          sort_order?: number
          updated_at?: string
          valid_days?: number
        }
        Relationships: []
      }
      cron_keys: {
        Row: {
          created_at: string
          key: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          name: string
        }
        Update: {
          created_at?: string
          key?: string
          name?: string
        }
        Relationships: []
      }
      display_commands: {
        Row: {
          actor_id: string | null
          command: string
          created_at: string
          id: number
          segment_index: number | null
          seq: number
          session_id: string
        }
        ComputedFields: never
        Insert: {
          actor_id?: string | null
          command: string
          created_at?: string
          id?: never
          segment_index?: number | null
          seq: number
          session_id: string
        }
        Update: {
          actor_id?: string | null
          command?: string
          created_at?: string
          id?: never
          segment_index?: number | null
          seq?: number
          session_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_commands_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "display_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      display_session_logs: {
        Row: {
          author_id: string
          created_at: string
          feel: string | null
          note: string | null
          session_id: string
          set_log: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          author_id: string
          created_at?: string
          feel?: string | null
          note?: string | null
          session_id: string
          set_log?: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          author_id?: string
          created_at?: string
          feel?: string | null
          note?: string | null
          session_id?: string
          set_log?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_session_logs_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: true
            referencedRelation: "display_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      display_sessions: {
        Row: {
          anchor_at: string | null
          content: NonNullable<Json>
          created_at: string
          display_seen_at: string | null
          elapsed_ms: number
          ended_at: string | null
          id: string
          last_actor: string | null
          owner_id: string
          schedule_id: string | null
          segment_index: number
          seq: number
          sound: boolean
          started_at: string | null
          status: string
          template_id: string
          title: string
          updated_at: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          anchor_at?: string | null
          content: NonNullable<Json>
          created_at?: string
          display_seen_at?: string | null
          elapsed_ms?: number
          ended_at?: string | null
          id?: string
          last_actor?: string | null
          owner_id: string
          schedule_id?: string | null
          segment_index?: number
          seq?: number
          sound?: boolean
          started_at?: string | null
          status?: string
          template_id: string
          title: string
          updated_at?: string
          version_id: string
        }
        Update: {
          anchor_at?: string | null
          content?: NonNullable<Json>
          created_at?: string
          display_seen_at?: string | null
          elapsed_ms?: number
          ended_at?: string | null
          id?: string
          last_actor?: string | null
          owner_id?: string
          schedule_id?: string | null
          segment_index?: number
          seq?: number
          sound?: boolean
          started_at?: string | null
          status?: string
          template_id?: string
          title?: string
          updated_at?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "display_sessions_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "class_schedules"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "display_sessions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "display_sessions_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "workout_template_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      domain_events: {
        Row: {
          attempts: number
          created_at: string
          entity_id: string | null
          entity_type: string
          event_type: string
          id: string
          idempotency_key: string
          last_error: string | null
          locked_at: string | null
          max_attempts: number
          next_attempt_at: string
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          created_at?: string
          entity_id?: string | null
          entity_type: string
          event_type: string
          id?: string
          idempotency_key: string
          last_error?: string | null
          locked_at?: string | null
          max_attempts?: number
          next_attempt_at?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          attempts?: number
          created_at?: string
          entity_id?: string | null
          entity_type?: string
          event_type?: string
          id?: string
          idempotency_key?: string
          last_error?: string | null
          locked_at?: string | null
          max_attempts?: number
          next_attempt_at?: string
          payload?: NonNullable<Json>
          processed_at?: string | null
          status?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "domain_events_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      editorial_editions: {
        Row: {
          blog_post_id: string | null
          created_at: string
          created_by: string | null
          decided_at: string | null
          edition: NonNullable<Json>
          id: string
          owner_note: string | null
          reviewer_email: string | null
          scheduled_for: string | null
          sent_for_approval_at: string | null
          source: string
          status: string
          title: string
          token_expires_at: string | null
          token_hash: string | null
          topic: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          blog_post_id?: string | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          edition: NonNullable<Json>
          id?: string
          owner_note?: string | null
          reviewer_email?: string | null
          scheduled_for?: string | null
          sent_for_approval_at?: string | null
          source?: string
          status?: string
          title: string
          token_expires_at?: string | null
          token_hash?: string | null
          topic: string
          updated_at?: string
        }
        Update: {
          blog_post_id?: string | null
          created_at?: string
          created_by?: string | null
          decided_at?: string | null
          edition?: NonNullable<Json>
          id?: string
          owner_note?: string | null
          reviewer_email?: string | null
          scheduled_for?: string | null
          sent_for_approval_at?: string | null
          source?: string
          status?: string
          title?: string
          token_expires_at?: string | null
          token_hash?: string | null
          topic?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "editorial_editions_blog_post_id_fkey"
            columns: ["blog_post_id"]
            isOneToOne: false
            referencedRelation: "blog_posts"
            referencedColumns: ["id"]
          },
        ]
      }
      editorial_pitches: {
        Row: {
          created_at: string
          decided_at: string | null
          edition_id: string | null
          id: string
          last_error: string | null
          note: string | null
          picked_index: number | null
          pitches: NonNullable<Json>
          reviewer_email: string
          status: string
          taste_note: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          edition_id?: string | null
          id?: string
          last_error?: string | null
          note?: string | null
          picked_index?: number | null
          pitches: NonNullable<Json>
          reviewer_email: string
          status?: string
          taste_note?: string
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          edition_id?: string | null
          id?: string
          last_error?: string | null
          note?: string | null
          picked_index?: number | null
          pitches?: NonNullable<Json>
          reviewer_email?: string
          status?: string
          taste_note?: string
        }
        Relationships: [
          {
            foreignKeyName: "editorial_pitches_edition_id_fkey"
            columns: ["edition_id"]
            isOneToOne: false
            referencedRelation: "editorial_editions"
            referencedColumns: ["id"]
          },
        ]
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      exercises: {
        Row: {
          archived_at: string | null
          contraindications: string | null
          created_at: string
          cues: string[] | null
          description: string | null
          difficulty_level:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          equipment: string[] | null
          family: string
          id: string
          instructions: string | null
          is_active: boolean | null
          is_unilateral: boolean
          muscle_groups: string[] | null
          name: string
          progression: string | null
          regression: string | null
          sort_order: number | null
          thumbnail_url: string | null
          updated_at: string
          video_id: string | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          contraindications?: string | null
          created_at?: string
          cues?: string[] | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          equipment?: string[] | null
          family?: string
          id?: string
          instructions?: string | null
          is_active?: boolean | null
          is_unilateral?: boolean
          muscle_groups?: string[] | null
          name: string
          progression?: string | null
          regression?: string | null
          sort_order?: number | null
          thumbnail_url?: string | null
          updated_at?: string
          video_id?: string | null
        }
        Update: {
          archived_at?: string | null
          contraindications?: string | null
          created_at?: string
          cues?: string[] | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          equipment?: string[] | null
          family?: string
          id?: string
          instructions?: string | null
          is_active?: boolean | null
          is_unilateral?: boolean
          muscle_groups?: string[] | null
          name?: string
          progression?: string | null
          regression?: string | null
          sort_order?: number | null
          thumbnail_url?: string | null
          updated_at?: string
          video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exercises_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      faqs: {
        Row: {
          answer: string
          category: string
          created_at: string
          id: string
          is_active: boolean | null
          question: string
          sort_order: number | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          answer: string
          category: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          question: string
          sort_order?: number | null
          updated_at?: string
        }
        Update: {
          answer?: string
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean | null
          question?: string
          sort_order?: number | null
          updated_at?: string
        }
        Relationships: []
      }
      historical_attendance: {
        Row: {
          classes: number
          email: string
          first_attended: string | null
          full_name: string | null
          imported_at: string
          last_attended: string | null
          source: string
        }
        ComputedFields: never
        Insert: {
          classes?: number
          email: string
          first_attended?: string | null
          full_name?: string | null
          imported_at?: string
          last_attended?: string | null
          source?: string
        }
        Update: {
          classes?: number
          email?: string
          first_attended?: string | null
          full_name?: string | null
          imported_at?: string
          last_attended?: string | null
          source?: string
        }
        Relationships: []
      }
      instructor_assignments: {
        Row: {
          coach_id: string
          created_at: string
          created_by: string | null
          instructor_key: string
          instructor_name: string
        }
        ComputedFields: never
        Insert: {
          coach_id: string
          created_at?: string
          created_by?: string | null
          instructor_key: string
          instructor_name: string
        }
        Update: {
          coach_id?: string
          created_at?: string
          created_by?: string | null
          instructor_key?: string
          instructor_name?: string
        }
        Relationships: [
          {
            foreignKeyName: "instructor_assignments_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      invoices: {
        Row: {
          amount_due: number
          amount_paid: number
          created_at: string
          currency: string
          description: string | null
          environment: string
          hosted_invoice_url: string | null
          id: string
          invoice_pdf: string | null
          membership_id: string | null
          paid_at: string | null
          period_end: string | null
          period_start: string | null
          receipt_url: string | null
          refunded_amount: number
          status: string
          stripe_invoice_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount_due?: number
          amount_paid?: number
          created_at?: string
          currency?: string
          description?: string | null
          environment?: string
          hosted_invoice_url?: string | null
          id?: string
          invoice_pdf?: string | null
          membership_id?: string | null
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          receipt_url?: string | null
          refunded_amount?: number
          status: string
          stripe_invoice_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          amount_due?: number
          amount_paid?: number
          created_at?: string
          currency?: string
          description?: string | null
          environment?: string
          hosted_invoice_url?: string | null
          id?: string
          invoice_pdf?: string | null
          membership_id?: string | null
          paid_at?: string | null
          period_end?: string | null
          period_start?: string | null
          receipt_url?: string | null
          refunded_amount?: number
          status?: string
          stripe_invoice_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "invoices_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "invoices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          conversation_summary: string | null
          created_at: string
          email: string
          id: string
          interest: string | null
          name: string | null
          phone: string | null
          source: string | null
          status: string | null
        }
        ComputedFields: never
        Insert: {
          conversation_summary?: string | null
          created_at?: string
          email: string
          id?: string
          interest?: string | null
          name?: string | null
          phone?: string | null
          source?: string | null
          status?: string | null
        }
        Update: {
          conversation_summary?: string | null
          created_at?: string
          email?: string
          id?: string
          interest?: string | null
          name?: string | null
          phone?: string | null
          source?: string | null
          status?: string | null
        }
        Relationships: []
      }
      member_contracts: {
        Row: {
          created_at: string
          id: string
          ip_address: string | null
          metadata: Json | null
          minor_name: string | null
          signature_data: string | null
          signed_at: string
          signed_content: string | null
          signer_capacity: string | null
          template_id: string
          template_version: number
          user_agent: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          minor_name?: string | null
          signature_data?: string | null
          signed_at?: string
          signed_content?: string | null
          signer_capacity?: string | null
          template_id: string
          template_version: number
          user_agent?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          ip_address?: string | null
          metadata?: Json | null
          minor_name?: string | null
          signature_data?: string | null
          signed_at?: string
          signed_content?: string | null
          signer_capacity?: string | null
          template_id?: string
          template_version?: number
          user_agent?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_contracts_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "contract_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      member_imports: {
        Row: {
          batch_id: string
          billing_started_at: string | null
          claimed_at: string | null
          claimed_by: string | null
          created_at: string
          created_by: string | null
          credits: number
          credits_expire_on: string | null
          email: string
          environment: string
          first_name: string | null
          id: string
          invite_count: number
          invited_at: string | null
          last_name: string | null
          next_billing_date: string | null
          pack_id: string | null
          phone: string | null
          plan_key: string | null
          prior_classes: number
          source_pass: string | null
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          billing_started_at?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          credits?: number
          credits_expire_on?: string | null
          email: string
          environment: string
          first_name?: string | null
          id?: string
          invite_count?: number
          invited_at?: string | null
          last_name?: string | null
          next_billing_date?: string | null
          pack_id?: string | null
          phone?: string | null
          plan_key?: string | null
          prior_classes?: number
          source_pass?: string | null
          status?: string
          updated_at?: string
        }
        Update: {
          batch_id?: string
          billing_started_at?: string | null
          claimed_at?: string | null
          claimed_by?: string | null
          created_at?: string
          created_by?: string | null
          credits?: number
          credits_expire_on?: string | null
          email?: string
          environment?: string
          first_name?: string | null
          id?: string
          invite_count?: number
          invited_at?: string | null
          last_name?: string | null
          next_billing_date?: string | null
          pack_id?: string | null
          phone?: string | null
          plan_key?: string | null
          prior_classes?: number
          source_pass?: string | null
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_imports_claimed_by_fkey"
            columns: ["claimed_by"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_imports_pack_id_fkey"
            columns: ["pack_id"]
            isOneToOne: false
            referencedRelation: "credit_packs"
            referencedColumns: ["id"]
          },
        ]
      }
      member_workout_plans: {
        Row: {
          archived_at: string | null
          assigned_at: string
          coach_id: string | null
          created_at: string
          custom_notes: string | null
          day_assignments: Json | null
          end_date: string | null
          frequency_per_week: number | null
          id: string
          start_date: string
          status: Database["public"]["Enums"]["workout_status"] | null
          template_id: string
          updated_at: string
          user_id: string
          version_id: string
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          assigned_at?: string
          coach_id?: string | null
          created_at?: string
          custom_notes?: string | null
          day_assignments?: Json | null
          end_date?: string | null
          frequency_per_week?: number | null
          id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["workout_status"] | null
          template_id: string
          updated_at?: string
          user_id: string
          version_id: string
        }
        Update: {
          archived_at?: string | null
          assigned_at?: string
          coach_id?: string | null
          created_at?: string
          custom_notes?: string | null
          day_assignments?: Json | null
          end_date?: string | null
          frequency_per_week?: number | null
          id?: string
          start_date?: string
          status?: Database["public"]["Enums"]["workout_status"] | null
          template_id?: string
          updated_at?: string
          user_id?: string
          version_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "member_workout_plans_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_workout_plans_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_workout_plans_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "member_workout_plans_version_id_fkey"
            columns: ["version_id"]
            isOneToOne: false
            referencedRelation: "workout_template_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_events: {
        Row: {
          environment: string
          event: string
          from_plan_id: string | null
          id: string
          membership_id: string
          occurred_at: string
          recurring_delta_cents: number
          to_plan_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          environment: string
          event: string
          from_plan_id?: string | null
          id?: string
          membership_id: string
          occurred_at?: string
          recurring_delta_cents?: number
          to_plan_id?: string | null
          user_id: string
        }
        Update: {
          environment?: string
          event?: string
          from_plan_id?: string | null
          id?: string
          membership_id?: string
          occurred_at?: string
          recurring_delta_cents?: number
          to_plan_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "membership_events_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_holds: {
        Row: {
          created_at: string
          decided_at: string | null
          decided_by: string | null
          decision_note: string | null
          ends_at: string | null
          environment: string
          id: string
          membership_id: string
          reason: string
          starts_at: string | null
          status: string
          updated_at: string
          user_id: string
          weeks: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          ends_at?: string | null
          environment: string
          id?: string
          membership_id: string
          reason: string
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id: string
          weeks: number
        }
        Update: {
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          decision_note?: string | null
          ends_at?: string | null
          environment?: string
          id?: string
          membership_id?: string
          reason?: string
          starts_at?: string | null
          status?: string
          updated_at?: string
          user_id?: string
          weeks?: number
        }
        Relationships: [
          {
            foreignKeyName: "membership_holds_membership_id_fkey"
            columns: ["membership_id"]
            isOneToOne: false
            referencedRelation: "memberships"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "membership_holds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      membership_plans: {
        Row: {
          billing_interval: string
          billing_price_key: string | null
          class_credits: number | null
          created_at: string
          description: string | null
          features: Json | null
          id: string
          is_active: boolean | null
          name: string
          price: number
          sort_order: number | null
          stripe_price_id: string | null
          stripe_product_id: string | null
          unlimited_classes: boolean | null
          updated_at: string
          vip_access: boolean
        }
        ComputedFields: never
        Insert: {
          billing_interval?: string
          billing_price_key?: string | null
          class_credits?: number | null
          created_at?: string
          description?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          name: string
          price: number
          sort_order?: number | null
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          unlimited_classes?: boolean | null
          updated_at?: string
          vip_access?: boolean
        }
        Update: {
          billing_interval?: string
          billing_price_key?: string | null
          class_credits?: number | null
          created_at?: string
          description?: string | null
          features?: Json | null
          id?: string
          is_active?: boolean | null
          name?: string
          price?: number
          sort_order?: number | null
          stripe_price_id?: string | null
          stripe_product_id?: string | null
          unlimited_classes?: boolean | null
          updated_at?: string
          vip_access?: boolean
        }
        Relationships: []
      }
      memberships: {
        Row: {
          billing_period_end: string | null
          cancel_at_period_end: boolean | null
          cancelled_at: string | null
          created_at: string
          current_period_end: string | null
          current_period_start: string | null
          environment: string | null
          id: string
          notes: string | null
          past_due_since: string | null
          pause_reason: string | null
          paused_until: string | null
          pending_change_at: string | null
          pending_plan_id: string | null
          plan_id: string
          remaining_credits: number | null
          status: Database["public"]["Enums"]["membership_status"] | null
          stripe_customer_id: string | null
          stripe_subscription_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          billing_period_end?: string | null
          cancel_at_period_end?: boolean | null
          cancelled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string | null
          id?: string
          notes?: string | null
          past_due_since?: string | null
          pause_reason?: string | null
          paused_until?: string | null
          pending_change_at?: string | null
          pending_plan_id?: string | null
          plan_id: string
          remaining_credits?: number | null
          status?: Database["public"]["Enums"]["membership_status"] | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          billing_period_end?: string | null
          cancel_at_period_end?: boolean | null
          cancelled_at?: string | null
          created_at?: string
          current_period_end?: string | null
          current_period_start?: string | null
          environment?: string | null
          id?: string
          notes?: string | null
          past_due_since?: string | null
          pause_reason?: string | null
          paused_until?: string | null
          pending_change_at?: string | null
          pending_plan_id?: string | null
          plan_id?: string
          remaining_credits?: number | null
          status?: Database["public"]["Enums"]["membership_status"] | null
          stripe_customer_id?: string | null
          stripe_subscription_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "membership_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      message_deliveries: {
        Row: {
          category: string | null
          channel: string
          created_at: string
          domain_event_id: string | null
          error_message: string | null
          id: string
          provider: string
          provider_message_id: string | null
          recipient: string
          status: string
          subject: string | null
          suppression_reason: string | null
          template_key: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          channel: string
          created_at?: string
          domain_event_id?: string | null
          error_message?: string | null
          id?: string
          provider: string
          provider_message_id?: string | null
          recipient: string
          status: string
          subject?: string | null
          suppression_reason?: string | null
          template_key: string
          user_id?: string | null
        }
        Update: {
          category?: string | null
          channel?: string
          created_at?: string
          domain_event_id?: string | null
          error_message?: string | null
          id?: string
          provider?: string
          provider_message_id?: string | null
          recipient?: string
          status?: string
          subject?: string | null
          suppression_reason?: string | null
          template_key?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "message_deliveries_domain_event_id_fkey"
            columns: ["domain_event_id"]
            isOneToOne: false
            referencedRelation: "domain_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "message_deliveries_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      message_sequences: {
        Row: {
          created_at: string
          description: string | null
          id: string
          is_active: boolean
          name: string
          slug: string
          steps: NonNullable<Json>
          stop_condition: string
          trigger_label: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name: string
          slug: string
          steps?: NonNullable<Json>
          stop_condition?: string
          trigger_label?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          is_active?: boolean
          name?: string
          slug?: string
          steps?: NonNullable<Json>
          stop_condition?: string
          trigger_label?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      message_templates: {
        Row: {
          body: string
          category: string
          cta_label: string | null
          cta_path: string | null
          heading: string
          is_active: boolean
          key: string
          name: string
          sms_body: string | null
          subject: string
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          body: string
          category: string
          cta_label?: string | null
          cta_path?: string | null
          heading: string
          is_active?: boolean
          key: string
          name: string
          sms_body?: string | null
          subject: string
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          body?: string
          category?: string
          cta_label?: string | null
          cta_path?: string | null
          heading?: string
          is_active?: boolean
          key?: string
          name?: string
          sms_body?: string | null
          subject?: string
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: []
      }
      notification_log: {
        Row: {
          content: string
          created_at: string
          error_message: string | null
          id: string
          recipient_email: string
          sent_at: string | null
          status: string
          subject: string
          template_id: string | null
          user_id: string | null
          variables: Json | null
        }
        ComputedFields: never
        Insert: {
          content: string
          created_at?: string
          error_message?: string | null
          id?: string
          recipient_email: string
          sent_at?: string | null
          status?: string
          subject: string
          template_id?: string | null
          user_id?: string | null
          variables?: Json | null
        }
        Update: {
          content?: string
          created_at?: string
          error_message?: string | null
          id?: string
          recipient_email?: string
          sent_at?: string | null
          status?: string
          subject?: string
          template_id?: string | null
          user_id?: string | null
          variables?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "notification_log_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "notification_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      notification_templates: {
        Row: {
          created_at: string
          description: string | null
          html_content: string
          id: string
          is_active: boolean | null
          name: string
          slug: string
          subject: string
          text_content: string | null
          updated_at: string
          variables: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          html_content: string
          id?: string
          is_active?: boolean | null
          name: string
          slug: string
          subject: string
          text_content?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Update: {
          created_at?: string
          description?: string | null
          html_content?: string
          id?: string
          is_active?: boolean | null
          name?: string
          slug?: string
          subject?: string
          text_content?: string | null
          updated_at?: string
          variables?: Json | null
        }
        Relationships: []
      }
      ops_settings: {
        Row: {
          alert_email: string
          checkin_code: string
          id: number
          lead_alert_cc: string
          lead_alert_email: string
          owner_digest_email: string
          updated_at: string
          updated_by: string | null
          weekly_digest_enabled: boolean
        }
        ComputedFields: never
        Insert: {
          alert_email?: string
          checkin_code?: string
          id?: number
          lead_alert_cc?: string
          lead_alert_email?: string
          owner_digest_email?: string
          updated_at?: string
          updated_by?: string | null
          weekly_digest_enabled?: boolean
        }
        Update: {
          alert_email?: string
          checkin_code?: string
          id?: number
          lead_alert_cc?: string
          lead_alert_email?: string
          owner_digest_email?: string
          updated_at?: string
          updated_by?: string | null
          weekly_digest_enabled?: boolean
        }
        Relationships: []
      }
      owner_checklist_answers: {
        Row: {
          checklist_id: string
          choice: string | null
          done: boolean
          item_key: string
          note: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          checklist_id: string
          choice?: string | null
          done?: boolean
          item_key: string
          note?: string | null
          updated_at?: string
        }
        Update: {
          checklist_id?: string
          choice?: string | null
          done?: boolean
          item_key?: string
          note?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "owner_checklist_answers_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "owner_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_checklist_questions: {
        Row: {
          checklist_id: string
          created_at: string
          id: string
          item_key: string | null
          question: string
          resolved_at: string | null
        }
        ComputedFields: never
        Insert: {
          checklist_id: string
          created_at?: string
          id?: string
          item_key?: string | null
          question: string
          resolved_at?: string | null
        }
        Update: {
          checklist_id?: string
          created_at?: string
          id?: string
          item_key?: string | null
          question?: string
          resolved_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "owner_checklist_questions_checklist_id_fkey"
            columns: ["checklist_id"]
            isOneToOne: false
            referencedRelation: "owner_checklists"
            referencedColumns: ["id"]
          },
        ]
      }
      owner_checklists: {
        Row: {
          completed_at: string | null
          completion_notified_at: string | null
          created_at: string
          created_by: string | null
          id: string
          last_opened_at: string | null
          link_created_at: string | null
          link_sent_at: string | null
          notified_phase: number
          recipient_email: string | null
          short_code_hash: string | null
          slug: string
          token_expires_at: string | null
          token_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          completion_notified_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_opened_at?: string | null
          link_created_at?: string | null
          link_sent_at?: string | null
          notified_phase?: number
          recipient_email?: string | null
          short_code_hash?: string | null
          slug: string
          token_expires_at?: string | null
          token_hash?: string | null
          updated_at?: string
        }
        Update: {
          completed_at?: string | null
          completion_notified_at?: string | null
          created_at?: string
          created_by?: string | null
          id?: string
          last_opened_at?: string | null
          link_created_at?: string | null
          link_sent_at?: string | null
          notified_phase?: number
          recipient_email?: string | null
          short_code_hash?: string | null
          slug?: string
          token_expires_at?: string | null
          token_hash?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      page_og_images: {
        Row: {
          created_at: string | null
          id: string
          image_filename: string
          path: string
          source_description: string | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          id?: string
          image_filename: string
          path: string
          source_description?: string | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          id?: string
          image_filename?: string
          path?: string
          source_description?: string | null
          updated_at?: string | null
        }
        Relationships: []
      }
      payments: {
        Row: {
          amount: number
          created_at: string
          currency: string
          environment: string
          failure_message: string | null
          id: string
          invoice_id: string | null
          status: string
          stripe_payment_intent_id: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          currency?: string
          environment?: string
          failure_message?: string | null
          id?: string
          invoice_id?: string | null
          status: string
          stripe_payment_intent_id?: string | null
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          currency?: string
          environment?: string
          failure_message?: string | null
          id?: string
          invoice_id?: string | null
          status?: string
          stripe_payment_intent_id?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "payments_invoice_id_fkey"
            columns: ["invoice_id"]
            isOneToOne: false
            referencedRelation: "invoices"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "payments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      pilot_members: {
        Row: {
          added_by: string | null
          created_at: string
          email: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          email: string
          note?: string | null
        }
        Update: {
          added_by?: string | null
          created_at?: string
          email?: string
          note?: string | null
        }
        Relationships: []
      }
      policy_acceptances: {
        Row: {
          accepted_at: string
          policy_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string
          policy_id: string
          user_id: string
        }
        Update: {
          accepted_at?: string
          policy_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "policy_acceptances_policy_id_fkey"
            columns: ["policy_id"]
            isOneToOne: false
            referencedRelation: "studio_policies"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "policy_acceptances_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          date_of_birth: string | null
          email: string
          emergency_contact_name: string | null
          emergency_contact_phone: string | null
          first_name: string | null
          health_notes: string | null
          id: string
          last_name: string | null
          phone: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          email: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string | null
          health_notes?: string | null
          id: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          date_of_birth?: string | null
          email?: string
          emergency_contact_name?: string | null
          emergency_contact_phone?: string | null
          first_name?: string | null
          health_notes?: string | null
          id?: string
          last_name?: string | null
          phone?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      promotions: {
        Row: {
          accent_color: string | null
          archived_at: string | null
          background_color: string | null
          created_at: string
          cta_link: string | null
          cta_text: string | null
          description: string | null
          dismissible: boolean
          display_type: string
          end_date: string | null
          id: string
          is_active: boolean
          priority: number
          start_date: string
          target_pages: string[] | null
          text_color: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accent_color?: string | null
          archived_at?: string | null
          background_color?: string | null
          created_at?: string
          cta_link?: string | null
          cta_text?: string | null
          description?: string | null
          dismissible?: boolean
          display_type?: string
          end_date?: string | null
          id?: string
          is_active?: boolean
          priority?: number
          start_date?: string
          target_pages?: string[] | null
          text_color?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          accent_color?: string | null
          archived_at?: string | null
          background_color?: string | null
          created_at?: string
          cta_link?: string | null
          cta_text?: string | null
          description?: string | null
          dismissible?: boolean
          display_type?: string
          end_date?: string | null
          id?: string
          is_active?: boolean
          priority?: number
          start_date?: string
          target_pages?: string[] | null
          text_color?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      pulse_snapshot: {
        Row: {
          id: number
          payload: NonNullable<Json>
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id?: number
          payload: NonNullable<Json>
          updated_at?: string
        }
        Update: {
          id?: number
          payload?: NonNullable<Json>
          updated_at?: string
        }
        Relationships: []
      }
      punchpass_schedule: {
        Row: {
          class_date: string
          class_name: string
          created_at: string | null
          duration_minutes: number | null
          end_time: string | null
          id: string
          instructor: string | null
          is_online: boolean | null
          last_synced_at: string | null
          location: string | null
          punchpass_url: string | null
          raw_time_string: string | null
          spots_remaining: number | null
          spots_total: number | null
          start_time: string
        }
        ComputedFields: never
        Insert: {
          class_date: string
          class_name: string
          created_at?: string | null
          duration_minutes?: number | null
          end_time?: string | null
          id?: string
          instructor?: string | null
          is_online?: boolean | null
          last_synced_at?: string | null
          location?: string | null
          punchpass_url?: string | null
          raw_time_string?: string | null
          spots_remaining?: number | null
          spots_total?: number | null
          start_time: string
        }
        Update: {
          class_date?: string
          class_name?: string
          created_at?: string | null
          duration_minutes?: number | null
          end_time?: string | null
          id?: string
          instructor?: string | null
          is_online?: boolean | null
          last_synced_at?: string | null
          location?: string | null
          punchpass_url?: string | null
          raw_time_string?: string | null
          spots_remaining?: number | null
          spots_total?: number | null
          start_time?: string
        }
        Relationships: []
      }
      sequence_enrollments: {
        Row: {
          completed_at: string | null
          context: NonNullable<Json>
          current_step: number
          enrolled_at: string
          id: string
          next_send_at: string
          sequence_id: string
          status: string
          stop_reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          context?: NonNullable<Json>
          current_step?: number
          enrolled_at?: string
          id?: string
          next_send_at?: string
          sequence_id: string
          status?: string
          stop_reason?: string | null
          user_id: string
        }
        Update: {
          completed_at?: string | null
          context?: NonNullable<Json>
          current_step?: number
          enrolled_at?: string
          id?: string
          next_send_at?: string
          sequence_id?: string
          status?: string
          stop_reason?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sequence_enrollments_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "message_sequences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sequence_enrollments_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      sequence_steps: {
        Row: {
          delay_hours: number
          id: string
          sequence_id: string
          step_order: number
          template_key: string
        }
        ComputedFields: never
        Insert: {
          delay_hours: number
          id?: string
          sequence_id: string
          step_order: number
          template_key: string
        }
        Update: {
          delay_hours?: number
          id?: string
          sequence_id?: string
          step_order?: number
          template_key?: string
        }
        Relationships: [
          {
            foreignKeyName: "sequence_steps_sequence_id_fkey"
            columns: ["sequence_id"]
            isOneToOne: false
            referencedRelation: "message_sequences"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sequence_steps_template_key_fkey"
            columns: ["template_key"]
            isOneToOne: false
            referencedRelation: "message_templates"
            referencedColumns: ["key"]
          },
        ]
      }
      signup_attribution: {
        Row: {
          created_at: string
          landing_path: string | null
          referrer: string | null
          user_id: string
          utm_campaign: string | null
          utm_content: string | null
          utm_medium: string | null
          utm_source: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          landing_path?: string | null
          referrer?: string | null
          user_id: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Update: {
          created_at?: string
          landing_path?: string | null
          referrer?: string | null
          user_id?: string
          utm_campaign?: string | null
          utm_content?: string | null
          utm_medium?: string | null
          utm_source?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "signup_attribution_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: true
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      stripe_events: {
        Row: {
          environment: string
          event_created: number | null
          event_type: string
          id: string
          payload: Json | null
          processed_at: string
          processing_result: string | null
        }
        ComputedFields: never
        Insert: {
          environment?: string
          event_created?: number | null
          event_type: string
          id: string
          payload?: Json | null
          processed_at?: string
          processing_result?: string | null
        }
        Update: {
          environment?: string
          event_created?: number | null
          event_type?: string
          id?: string
          payload?: Json | null
          processed_at?: string
          processing_result?: string | null
        }
        Relationships: []
      }
      studio_policies: {
        Row: {
          body: string
          id: string
          published_at: string
          published_by: string | null
          title: string
          version: number
        }
        ComputedFields: never
        Insert: {
          body: string
          id?: string
          published_at?: string
          published_by?: string | null
          title: string
          version: number
        }
        Update: {
          body?: string
          id?: string
          published_at?: string
          published_by?: string | null
          title?: string
          version?: number
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      sync_status: {
        Row: {
          alerted: boolean
          created_at: string
          last_alert_at: string | null
          last_attempt_at: string | null
          last_error: string | null
          last_success_at: string | null
          name: string
          rows_expected: number
          rows_written: number
          source: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          alerted?: boolean
          created_at?: string
          last_alert_at?: string | null
          last_attempt_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          name: string
          rows_expected?: number
          rows_written?: number
          source?: string | null
          updated_at?: string
        }
        Update: {
          alerted?: boolean
          created_at?: string
          last_alert_at?: string | null
          last_attempt_at?: string | null
          last_error?: string | null
          last_success_at?: string | null
          name?: string
          rows_expected?: number
          rows_written?: number
          source?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      test_accounts: {
        Row: {
          added_by: string | null
          created_at: string
          email: string
          note: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          email: string
          note?: string | null
        }
        Update: {
          added_by?: string | null
          created_at?: string
          email?: string
          note?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      video_categories: {
        Row: {
          archived_at: string | null
          created_at: string | null
          description: string | null
          icon: string | null
          id: string
          is_active: boolean | null
          name: string
          slug: string
          sort_order: number | null
        }
        ComputedFields: never
        Insert: {
          archived_at?: string | null
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name: string
          slug: string
          sort_order?: number | null
        }
        Update: {
          archived_at?: string | null
          created_at?: string | null
          description?: string | null
          icon?: string | null
          id?: string
          is_active?: boolean | null
          name?: string
          slug?: string
          sort_order?: number | null
        }
        Relationships: []
      }
      video_progress: {
        Row: {
          completed: boolean | null
          id: string
          last_watched_at: string | null
          user_id: string
          video_id: string
          watched_seconds: number | null
        }
        ComputedFields: never
        Insert: {
          completed?: boolean | null
          id?: string
          last_watched_at?: string | null
          user_id: string
          video_id: string
          watched_seconds?: number | null
        }
        Update: {
          completed?: boolean | null
          id?: string
          last_watched_at?: string | null
          user_id?: string
          video_id?: string
          watched_seconds?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "video_progress_video_id_fkey"
            columns: ["video_id"]
            isOneToOne: false
            referencedRelation: "videos"
            referencedColumns: ["id"]
          },
        ]
      }
      videos: {
        Row: {
          access_level: Database["public"]["Enums"]["video_access_level"] | null
          archived_at: string | null
          category_id: string | null
          coach_id: string | null
          created_at: string | null
          description: string | null
          difficulty_level:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          duration_minutes: number | null
          id: string
          is_active: boolean | null
          is_featured: boolean | null
          sort_order: number | null
          tags: string[] | null
          thumbnail_url: string | null
          title: string
          updated_at: string | null
          view_count: number | null
          youtube_video_id: string
        }
        ComputedFields: never
        Insert: {
          access_level?:
            | Database["public"]["Enums"]["video_access_level"]
            | null
          archived_at?: string | null
          category_id?: string | null
          coach_id?: string | null
          created_at?: string | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          duration_minutes?: number | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          sort_order?: number | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title: string
          updated_at?: string | null
          view_count?: number | null
          youtube_video_id: string
        }
        Update: {
          access_level?:
            | Database["public"]["Enums"]["video_access_level"]
            | null
          archived_at?: string | null
          category_id?: string | null
          coach_id?: string | null
          created_at?: string | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          duration_minutes?: number | null
          id?: string
          is_active?: boolean | null
          is_featured?: boolean | null
          sort_order?: number | null
          tags?: string[] | null
          thumbnail_url?: string | null
          title?: string
          updated_at?: string | null
          view_count?: number | null
          youtube_video_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "videos_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "video_categories"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "videos_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      waitlist: {
        Row: {
          created_at: string
          environment: string | null
          id: string
          notified_at: string | null
          position: number
          schedule_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          environment?: string | null
          id?: string
          notified_at?: string | null
          position: number
          schedule_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          environment?: string | null
          id?: string
          notified_at?: string | null
          position?: number
          schedule_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_schedule_id_fkey"
            columns: ["schedule_id"]
            isOneToOne: false
            referencedRelation: "class_schedules"
            referencedColumns: ["id"]
          },
        ]
      }
      winback_contacts: {
        Row: {
          classes: number
          contact_key: string
          email: string | null
          full_name: string
          imported_at: string
          last_attended: string | null
          phone: string | null
          review_status: string
          segment: string
          source: string
        }
        ComputedFields: never
        Insert: {
          classes?: number
          contact_key: string
          email?: string | null
          full_name?: string
          imported_at?: string
          last_attended?: string | null
          phone?: string | null
          review_status?: string
          segment: string
          source: string
        }
        Update: {
          classes?: number
          contact_key?: string
          email?: string | null
          full_name?: string
          imported_at?: string
          last_attended?: string | null
          phone?: string | null
          review_status?: string
          segment?: string
          source?: string
        }
        Relationships: []
      }
      workout_favorites: {
        Row: {
          created_at: string
          template_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          template_id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          template_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_favorites_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_logs: {
        Row: {
          completed_at: string | null
          created_at: string
          duration_minutes: number | null
          exercises_completed: Json | null
          id: string
          notes: string | null
          plan_id: string | null
          rating: number | null
          started_at: string | null
          template_id: string | null
          user_id: string
          workout_date: string
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          duration_minutes?: number | null
          exercises_completed?: Json | null
          id?: string
          notes?: string | null
          plan_id?: string | null
          rating?: number | null
          started_at?: string | null
          template_id?: string | null
          user_id: string
          workout_date?: string
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          duration_minutes?: number | null
          exercises_completed?: Json | null
          id?: string
          notes?: string | null
          plan_id?: string | null
          rating?: number | null
          started_at?: string | null
          template_id?: string | null
          user_id?: string
          workout_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_logs_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "member_workout_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_logs_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_logs_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_template_exercises: {
        Row: {
          created_at: string
          duration_seconds: number | null
          exercise_id: string
          id: string
          notes: string | null
          order_index: number
          reps: string | null
          rest_seconds: number | null
          sets: number | null
          superset_group: number | null
          template_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_seconds?: number | null
          exercise_id: string
          id?: string
          notes?: string | null
          order_index?: number
          reps?: string | null
          rest_seconds?: number | null
          sets?: number | null
          superset_group?: number | null
          template_id: string
        }
        Update: {
          created_at?: string
          duration_seconds?: number | null
          exercise_id?: string
          id?: string
          notes?: string | null
          order_index?: number
          reps?: string | null
          rest_seconds?: number | null
          sets?: number | null
          superset_group?: number | null
          template_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_template_exercises_exercise_id_fkey"
            columns: ["exercise_id"]
            isOneToOne: false
            referencedRelation: "exercises"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_template_exercises_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_template_versions: {
        Row: {
          class_type: string | null
          content: NonNullable<Json>
          description: string | null
          difficulty_level:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          estimated_duration_minutes: number | null
          focus_area: Database["public"]["Enums"]["focus_area"] | null
          id: string
          name: string
          published_at: string
          published_by: string | null
          template_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          class_type?: string | null
          content: NonNullable<Json>
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          estimated_duration_minutes?: number | null
          focus_area?: Database["public"]["Enums"]["focus_area"] | null
          id?: string
          name: string
          published_at?: string
          published_by?: string | null
          template_id: string
          version: number
        }
        Update: {
          class_type?: string | null
          content?: NonNullable<Json>
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          estimated_duration_minutes?: number | null
          focus_area?: Database["public"]["Enums"]["focus_area"] | null
          id?: string
          name?: string
          published_at?: string
          published_by?: string | null
          template_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "workout_template_versions_template_id_fkey"
            columns: ["template_id"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
      workout_templates: {
        Row: {
          class_type: string | null
          coach_id: string | null
          coach_notes: string | null
          content: NonNullable<Json>
          created_at: string
          current_version_id: string | null
          description: string | null
          difficulty_level:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          draft_dirty: boolean
          duplicated_from: string | null
          equipment: string[]
          estimated_duration_minutes: number | null
          focus_area: Database["public"]["Enums"]["focus_area"] | null
          id: string
          is_active: boolean | null
          is_public: boolean | null
          name: string
          status: string
          tags: string[] | null
          updated_at: string
          updated_by: string | null
          visibility: string
        }
        ComputedFields: never
        Insert: {
          class_type?: string | null
          coach_id?: string | null
          coach_notes?: string | null
          content?: NonNullable<Json>
          created_at?: string
          current_version_id?: string | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          draft_dirty?: boolean
          duplicated_from?: string | null
          equipment?: string[]
          estimated_duration_minutes?: number | null
          focus_area?: Database["public"]["Enums"]["focus_area"] | null
          id?: string
          is_active?: boolean | null
          is_public?: boolean | null
          name: string
          status?: string
          tags?: string[] | null
          updated_at?: string
          updated_by?: string | null
          visibility?: string
        }
        Update: {
          class_type?: string | null
          coach_id?: string | null
          coach_notes?: string | null
          content?: NonNullable<Json>
          created_at?: string
          current_version_id?: string | null
          description?: string | null
          difficulty_level?:
            | Database["public"]["Enums"]["difficulty_level"]
            | null
          draft_dirty?: boolean
          duplicated_from?: string | null
          equipment?: string[]
          estimated_duration_minutes?: number | null
          focus_area?: Database["public"]["Enums"]["focus_area"] | null
          id?: string
          is_active?: boolean | null
          is_public?: boolean | null
          name?: string
          status?: string
          tags?: string[] | null
          updated_at?: string
          updated_by?: string | null
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "workout_templates_coach_id_fkey"
            columns: ["coach_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "workout_templates_duplicated_from_fkey"
            columns: ["duplicated_from"]
            isOneToOne: false
            referencedRelation: "workout_templates"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      member_balances: {
        Row: {
          balance_due_cents: number | null
          environment: string | null
          oldest_due_at: string | null
          open_invoices: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "invoices_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Functions: {
      accept_studio_policy: { Args: { _policy_id: string }; Returns: undefined }
      add_custom_sequence_step_internal: {
        Args: { _actor: string; _sequence_id: string; _step: Json }
        Returns: string
      }
      adjust_billing_credits: {
        Args: {
          _delta: number
          _environment: string
          _reason: string
          _request_id: string
          _user_id: string
        }
        Returns: number
      }
      admin_add_sequence_step: {
        Args: { _sequence_id: string; _step: Json }
        Returns: string
      }
      admin_challenge_participants: {
        Args: { _challenge: string }
        Returns: Json
      }
      admin_challenges: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_create_sequence: {
        Args: {
          _description: string
          _name: string
          _steps: Json
          _stop_condition: string
        }
        Returns: string
      }
      admin_delete_sequence: {
        Args: { _sequence_id: string }
        Returns: undefined
      }
      admin_enroll_member: {
        Args: { _sequence_id: string; _user_id: string }
        Returns: boolean
      }
      admin_import_members: {
        Args: { _environment: string; _rows: Json }
        Returns: Json
      }
      admin_queue_import_invites: {
        Args: { _environment: string; _ids?: string[] }
        Returns: number
      }
      admin_remove_member_import: { Args: { _id: string }; Returns: undefined }
      admin_remove_sequence_step: {
        Args: { _step_id: string }
        Returns: undefined
      }
      admin_replace_pulse_snapshot: {
        Args: { _payload: Json }
        Returns: undefined
      }
      admin_report: {
        Args: {
          _environment: string
          _from?: string
          _kind: string
          _to?: string
        }
        Returns: Json
      }
      admin_stage_return_contacts: { Args: { _rows: Json }; Returns: number }
      advance_sequences_internal: {
        Args: Record<PropertyKey, never>
        Returns: number
      }
      anonymize_member_internal: {
        Args: { _actor: string; _request_id: string; _user_id: string }
        Returns: Json
      }
      apply_unsubscribe: {
        Args: { _scope: string; _token: string }
        Returns: string
      }
      assert_workout_content: { Args: { _content: Json }; Returns: undefined }
      billing_wallet_balance: {
        Args: { _environment: string; _user_id: string }
        Returns: number
      }
      billing_wallet_breakdown: {
        Args: { _environment: string; _user_id: string }
        Returns: Json
      }
      book_class_atomic: {
        Args: { _environment?: string; _schedule_id: string }
        Returns: Json
      }
      booking_entitlement_internal: {
        Args: { _at?: string; _environment: string; _user_id: string }
        Returns: {
          blocked: string
          membership_id: string
          unlimited: boolean
        }[]
      }
      can_access_video: {
        Args: {
          _access_level: Database["public"]["Enums"]["video_access_level"]
          _user_id: string
        }
        Returns: boolean
      }
      can_control_display: { Args: { _session_id: string }; Returns: boolean }
      can_listen_display: { Args: { _topic: string }; Returns: boolean }
      can_run_class: { Args: { _schedule_id: string }; Returns: boolean }
      cancel_account_deletion: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      cancel_booking_atomic: {
        Args: { _booking_id: string; _environment?: string; _reason?: string }
        Returns: Json
      }
      cancel_class_session: {
        Args: { _reason: string; _schedule_id: string }
        Returns: Json
      }
      cancel_hold_request: { Args: { _hold_id: string }; Returns: undefined }
      challenge_amount_internal: { Args: { _value: number }; Returns: string }
      challenge_card_internal: {
        Args: { _challenge: string; _user: string }
        Returns: Json
      }
      challenge_detail: { Args: { _challenge: string }; Returns: Json }
      challenge_member_internal: { Args: { _user: string }; Returns: boolean }
      challenge_overview: { Args: Record<PropertyKey, never>; Returns: Json }
      checkin_booking_atomic: {
        Args: { _booking_id: string; _checked_in?: boolean }
        Returns: Json
      }
      claim_domain_events: {
        Args: { _limit?: number; _user_id?: string }
        Returns: {
          attempts: number
          created_at: string
          entity_id: string | null
          entity_type: string
          event_type: string
          id: string
          idempotency_key: string
          last_error: string | null
          locked_at: string | null
          max_attempts: number
          next_attempt_at: string
          payload: NonNullable<Json>
          processed_at: string | null
          status: string
          user_id: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "domain_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      claim_member_import: { Args: { _environment: string }; Returns: Json }
      class_effective_bookings: {
        Args: {
          _capacity: number
          _native_bookings: number
          _source_spots_remaining: number
        }
        Returns: number
      }
      class_join_link: { Args: { _schedule_id: string }; Returns: string }
      coach_class_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      decline_account_deletion_internal: {
        Args: { _actor: string; _note: string; _request_id: string }
        Returns: undefined
      }
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      display_command: {
        Args: {
          _command: string
          _elapsed_ms?: number
          _index?: number
          _seq: number
          _session_id: string
        }
        Returns: Json
      }
      display_heartbeat: { Args: { _session_id: string }; Returns: undefined }
      display_override_step: {
        Args: {
          _cues: string[]
          _dose: string
          _name: string
          _seq: number
          _session_id: string
          _step_id: string
        }
        Returns: Json
      }
      display_session_payload: { Args: { _session_id: string }; Returns: Json }
      display_set_pacing: {
        Args: {
          _cap_seconds: number
          _index: number
          _seq: number
          _session_id: string
          _step_id: string
        }
        Returns: Json
      }
      display_tune_step: {
        Args: {
          _field: string
          _seq: number
          _session_id: string
          _step_id: string
          _value: number
        }
        Returns: Json
      }
      duplicate_workout_template: {
        Args: { _template_id: string }
        Returns: string
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      enroll_in_sequence_internal: {
        Args: {
          _context?: Json
          _restart?: boolean
          _slug: string
          _user_id: string
        }
        Returns: boolean
      }
      environment_access_internal: {
        Args: { _environment: string; _user_id: string }
        Returns: boolean
      }
      export_member_data: { Args: { _user_id?: string }; Returns: Json }
      generate_class_sessions: { Args: { _weeks?: number }; Returns: number }
      get_display_session: {
        Args: { _known_seq?: number; _session_id: string }
        Returns: Json
      }
      get_member_credit_balance: { Args: { _user_id: string }; Returns: number }
      get_user_role: {
        Args: { _user_id: string }
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      has_signed_required_contracts: {
        Args: { _user_id: string }
        Returns: boolean
      }
      join_challenge: {
        Args: { _challenge: string; _on_board?: boolean }
        Returns: Json
      }
      kiosk_roster: {
        Args: Record<PropertyKey, never>
        Returns: {
          booking_id: string
          booking_status: string
          capacity: number
          checked_in: boolean
          class_name: string
          display_name: string
          end_time: string
          instructor_name: string
          is_online: boolean
          schedule_id: string
          start_time: string
        }[]
      }
      leave_challenge: { Args: { _challenge: string }; Returns: boolean }
      log_challenge_progress: {
        Args: {
          _amount: number
          _challenge: string
          _day?: string
          _note?: string
        }
        Returns: Json
      }
      member_attendance_summary: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      membership_pool_balance_internal: {
        Args: { _environment: string; _user_id: string }
        Returns: number
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      pilot_access_internal: { Args: { _user_id: string }; Returns: boolean }
      plan_class_workout: {
        Args: { _note?: string; _schedule_id: string; _template_id: string }
        Returns: undefined
      }
      prior_classes_internal: { Args: { _user_id: string }; Returns: number }
      process_billing_event: {
        Args: {
          _environment: string
          _event_created: number
          _event_id: string
          _event_type: string
          _intro_reference?: string
          _invoice?: Json
          _purchase?: Json
          _refund?: Json
          _subscription?: Json
          _user_id: string
        }
        Returns: string
      }
      promote_waitlist_internal: {
        Args: { _schedule_id: string }
        Returns: number
      }
      public_schedule_source: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      publish_studio_policy: {
        Args: { _body: string; _title: string }
        Returns: number
      }
      publish_workout_template: {
        Args: { _template_id: string }
        Returns: string
      }
      pulse_class_label_internal: { Args: { _name: string }; Returns: string }
      pulse_snapshot_metrics_internal: {
        Args: { _from: string; _payload: Json; _to: string }
        Returns: Json
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
      record_admin_refund_internal: {
        Args: {
          _actor: string
          _invoice_id: string
          _reason: string
          _refunded_total: number
          _remove_credits: number
        }
        Returns: number
      }
      refresh_class_occupancy_internal: {
        Args: { _schedule_id: string }
        Returns: undefined
      }
      refresh_native_punchpass_schedule: {
        Args: { _prune?: boolean }
        Returns: number
      }
      register_signup: { Args: { _attribution?: Json }; Returns: Json }
      remove_challenge_log: { Args: { _log: string }; Returns: Json }
      report_attendance_internal: {
        Args: { _env: string; _from: string; _to: string }
        Returns: Json
      }
      report_executive_internal: {
        Args: { _env: string; _from: string; _to: string }
        Returns: Json
      }
      report_intro_funnel_internal: {
        Args: { _env: string; _from: string; _to: string }
        Returns: Json
      }
      report_memberships_internal: { Args: { _env: string }; Returns: Json }
      report_payroll_internal: {
        Args: { _env: string; _from: string; _to: string }
        Returns: Json
      }
      report_punchpass_internal: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      report_punchpass_period_internal: {
        Args: { _from: string; _to: string }
        Returns: Json
      }
      report_retention_internal: { Args: { _env: string }; Returns: Json }
      report_revenue_internal: {
        Args: { _env: string; _from: string; _to: string }
        Returns: Json
      }
      report_today_internal: { Args: { _env: string }; Returns: Json }
      request_account_deletion_internal: {
        Args: { _actor?: string; _reason: string; _user_id: string }
        Returns: string
      }
      request_membership_hold_internal: {
        Args: {
          _environment: string
          _reason: string
          _user_id: string
          _weeks: number
        }
        Returns: string
      }
      reserve_billing_checkout: {
        Args: { _environment: string; _price_key: string; _user_id: string }
        Returns: {
          environment: string
          expires_at: string
          price_key: string
          request_id: string
          session_id: string | null
          user_id: string
        }
        SetofOptions: {
          from: "*"
          to: "billing_checkouts"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      roster_intel_internal: {
        Args: { _schedule_ids: string[] }
        Returns: {
          attended_before: number
          booking_id: string
          health_note: string
          schedule_id: string
          user_id: string
        }[]
      }
      run_messaging_sweep: { Args: Record<PropertyKey, never>; Returns: Json }
      save_client_intake_internal: {
        Args: {
          _answers: Json
          _email: string
          _hash: string
          _id: string
          _name: string
          _phone: string
          _verified_user?: string
        }
        Returns: string
      }
      save_display_session_log: {
        Args: { _feel: string; _note: string; _session_id: string }
        Returns: undefined
      }
      save_display_set_log: {
        Args: { _entries: Json; _session_id: string }
        Returns: undefined
      }
      self_checkin: { Args: { _code: string }; Returns: Json }
      sequence_stop_reason_internal: {
        Args: { _condition: string; _enrolled_at: string; _user_id: string }
        Returns: string
      }
      set_booking_attendance: {
        Args: { _booking_id: string; _method?: string; _state: string }
        Returns: Json
      }
      set_challenge_board: {
        Args: { _challenge: string; _on_board: boolean }
        Returns: boolean
      }
      set_membership_hold_internal: {
        Args: {
          _actor: string
          _ends: string
          _hold_id: string
          _note: string
          _starts: string
          _status: string
          _weeks: number
        }
        Returns: undefined
      }
      set_workout_template_archived: {
        Args: { _archived: boolean; _template_id: string }
        Returns: undefined
      }
      staff_class_roster: { Args: { _schedule_id: string }; Returns: Json }
      staff_roster_flags: {
        Args: { _schedule_ids: string[] }
        Returns: {
          class_numbers: number[]
          first_timers: number
          health_notes: number
          schedule_id: string
        }[]
      }
      start_display_session: {
        Args: { _schedule_id?: string; _template_id: string }
        Returns: string
      }
      studio_overview_baseline_internal: {
        Args: { _snapshot: Json; _source: string }
        Returns: Json
      }
      sync_credit_cache_internal: {
        Args: { _environment: string; _user_id: string }
        Returns: undefined
      }
      update_class_session: {
        Args: {
          _capacity?: number
          _clear_coach?: boolean
          _coach_id?: string
          _end_time?: string
          _instructor_name?: string
          _notes?: string
          _schedule_id: string
          _start_time?: string
          _zoom_link?: string
        }
        Returns: Json
      }
      usable_pack_internal: {
        Args: { _environment: string; _user_id: string }
        Returns: string
      }
      wallet_balance_internal: {
        Args: { _environment: string; _user_id: string }
        Returns: number
      }
    }
    Enums: {
      app_role: "admin" | "coach" | "member" | "front_desk"
      booking_status: "confirmed" | "cancelled" | "completed" | "no_show"
      contract_type: "waiver" | "agreement" | "terms" | "other"
      difficulty_level: "beginner" | "intermediate" | "advanced" | "all_levels"
      focus_area: "strength" | "mobility" | "cardio" | "hybrid"
      membership_status:
        | "active"
        | "paused"
        | "cancelled"
        | "expired"
        | "pending"
        | "past_due"
      video_access_level: "public" | "member" | "vip"
      workout_status: "active" | "completed" | "paused"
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
      app_role: ["admin", "coach", "member", "front_desk"],
      booking_status: ["confirmed", "cancelled", "completed", "no_show"],
      contract_type: ["waiver", "agreement", "terms", "other"],
      difficulty_level: ["beginner", "intermediate", "advanced", "all_levels"],
      focus_area: ["strength", "mobility", "cardio", "hybrid"],
      membership_status: [
        "active",
        "paused",
        "cancelled",
        "expired",
        "pending",
        "past_due",
      ],
      video_access_level: ["public", "member", "vip"],
      workout_status: ["active", "completed", "paused"],
    },
  },
} as const
