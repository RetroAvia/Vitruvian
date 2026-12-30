/**
 * Tipi del database — formato identico a `supabase gen types typescript`.
 *
 * ⚠️  Questo file è una versione scritta a mano allineata alla migrazione 0001,
 *     così il progetto compila subito. Appena possibile rigeneralo con:
 *       SUPABASE_PROJECT_REF=<ref> npm run db:types
 *     I nomi esportati (Database, Json, Tables, TablesInsert, TablesUpdate,
 *     Enums, Constants) restano gli stessi → nessun import da cambiare.
 */

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: {
          target_weight_kg: number | null
          target_fat_pct: number | null
          target_waist_cm: number | null
          target_ffm_kg: number | null
          goals_start_date: string | null
          target_date: string | null
          last_backup_at: string | null
          id: string
          display_name: string | null
          sex: Database["public"]["Enums"]["sex_type"] | null
          birth_date: string | null
          height_cm: number | null
          activity_level: Database["public"]["Enums"]["activity_level"]
          goal: string | null
          training_phase?: "auto" | "bulk" | "cut" | "recomp" | "maintenance" | "deload" | null
          experience_mode?: "guided" | "pro"
          checkin_cadence_days?: number
          cycle_tracking_enabled?: boolean
          cycle_last_start?: string | null
          cycle_length_days?: number
          created_at: string
          updated_at: string
        }
        Insert: {
          target_weight_kg?: number | null
          target_fat_pct?: number | null
          target_waist_cm?: number | null
          target_ffm_kg?: number | null
          goals_start_date?: string | null
          target_date?: string | null
          last_backup_at?: string | null
          id: string
          display_name?: string | null
          sex?: Database["public"]["Enums"]["sex_type"] | null
          birth_date?: string | null
          height_cm?: number | null
          activity_level?: Database["public"]["Enums"]["activity_level"]
          goal?: string | null
          training_phase?: "auto" | "bulk" | "cut" | "recomp" | "maintenance" | "deload" | null
          experience_mode?: "guided" | "pro"
          checkin_cadence_days?: number
          cycle_tracking_enabled?: boolean
          cycle_last_start?: string | null
          cycle_length_days?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          target_weight_kg?: number | null
          target_fat_pct?: number | null
          target_waist_cm?: number | null
          target_ffm_kg?: number | null
          goals_start_date?: string | null
          target_date?: string | null
          last_backup_at?: string | null
          id?: string
          display_name?: string | null
          sex?: Database["public"]["Enums"]["sex_type"] | null
          birth_date?: string | null
          height_cm?: number | null
          activity_level?: Database["public"]["Enums"]["activity_level"]
          goal?: string | null
          training_phase?: "auto" | "bulk" | "cut" | "recomp" | "maintenance" | "deload" | null
          experience_mode?: "guided" | "pro"
          checkin_cadence_days?: number
          cycle_tracking_enabled?: boolean
          cycle_last_start?: string | null
          cycle_length_days?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      bia_protocols: {
        Row: {
          id: string
          user_id: string
          name: string
          device: string | null
          location: string | null
          lean_mass_definition: string | null
          notes: string | null
          active_from: string | null
          active_to: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          device?: string | null
          location?: string | null
          lean_mass_definition?: string | null
          notes?: string | null
          active_from?: string | null
          active_to?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          device?: string | null
          location?: string | null
          lean_mass_definition?: string | null
          notes?: string | null
          active_from?: string | null
          active_to?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      checkups: {
        Row: {
          id: string
          user_id: string
          checkup_date: string
          weight_kg: number | null
          professional: string | null
          notes: string | null
          source: Database["public"]["Enums"]["data_source"]
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          checkup_date: string
          weight_kg?: number | null
          professional?: string | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          checkup_date?: string
          weight_kg?: number | null
          professional?: string | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      bia_readings: {
        Row: {
          checkup_id: string
          user_id: string
          protocol_id: string | null
          bmr_kcal: number | null
          fat_mass_pct: number | null
          lean_mass_kg: number | null
          muscle_mass_kg: number | null
          bone_mass_kg: number | null
          total_body_water_pct: number | null
          visceral_fat: number | null
          phase_angle_deg: number | null
          metabolic_age: number | null
          extra: Json
          created_at: string
          updated_at: string
        }
        Insert: {
          checkup_id: string
          user_id?: string
          protocol_id?: string | null
          bmr_kcal?: number | null
          fat_mass_pct?: number | null
          lean_mass_kg?: number | null
          muscle_mass_kg?: number | null
          bone_mass_kg?: number | null
          total_body_water_pct?: number | null
          visceral_fat?: number | null
          phase_angle_deg?: number | null
          metabolic_age?: number | null
          extra?: Json
          created_at?: string
          updated_at?: string
        }
        Update: {
          checkup_id?: string
          user_id?: string
          protocol_id?: string | null
          bmr_kcal?: number | null
          fat_mass_pct?: number | null
          lean_mass_kg?: number | null
          muscle_mass_kg?: number | null
          bone_mass_kg?: number | null
          total_body_water_pct?: number | null
          visceral_fat?: number | null
          phase_angle_deg?: number | null
          metabolic_age?: number | null
          extra?: Json
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      measurement_sites: {
        Row: {
          id: number
          user_id: string | null
          code: string
          label: string
          description: string | null
          is_bilateral: boolean
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: number
          user_id?: string | null
          code: string
          label: string
          description?: string | null
          is_bilateral?: boolean
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: number
          user_id?: string | null
          code?: string
          label?: string
          description?: string | null
          is_bilateral?: boolean
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      circumferences: {
        Row: {
          id: string
          checkup_id: string
          user_id: string
          site_id: number
          side: Database["public"]["Enums"]["body_side"]
          value_cm: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          checkup_id: string
          user_id?: string
          site_id: number
          side?: Database["public"]["Enums"]["body_side"]
          value_cm: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          checkup_id?: string
          user_id?: string
          site_id?: number
          side?: Database["public"]["Enums"]["body_side"]
          value_cm?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      diet_plans: {
        Row: {
          id: string
          user_id: string
          name: string
          professional: string | null
          valid_from: string | null
          valid_to: string | null
          is_active: boolean
          target_kcal: number | null
          target_protein_g: number | null
          target_carbs_g: number | null
          target_fat_g: number | null
          target_fiber_g: number | null
          notes: string | null
          source: Database["public"]["Enums"]["data_source"]
          raw_payload: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          professional?: string | null
          valid_from?: string | null
          valid_to?: string | null
          is_active?: boolean
          target_kcal?: number | null
          target_protein_g?: number | null
          target_carbs_g?: number | null
          target_fat_g?: number | null
          target_fiber_g?: number | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          professional?: string | null
          valid_from?: string | null
          valid_to?: string | null
          is_active?: boolean
          target_kcal?: number | null
          target_protein_g?: number | null
          target_carbs_g?: number | null
          target_fat_g?: number | null
          target_fiber_g?: number | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      diet_days: {
        Row: {
          id: string
          plan_id: string
          user_id: string
          day_of_week: number | null
          label: string
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          plan_id: string
          user_id?: string
          day_of_week?: number | null
          label: string
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          plan_id?: string
          user_id?: string
          day_of_week?: number | null
          label?: string
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      meals: {
        Row: {
          id: string
          day_id: string
          user_id: string
          slot: Database["public"]["Enums"]["meal_slot"]
          label: string | null
          time_hint: string | null
          notes: string | null
          alternatives?: Json
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          day_id: string
          user_id?: string
          slot: Database["public"]["Enums"]["meal_slot"]
          label?: string | null
          time_hint?: string | null
          notes?: string | null
          alternatives?: Json
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          day_id?: string
          user_id?: string
          slot?: Database["public"]["Enums"]["meal_slot"]
          label?: string | null
          time_hint?: string | null
          notes?: string | null
          alternatives?: Json
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      diet_recipes: {
        Row: {
          id: string
          user_id: string
          plan_id: string
          title: string
          difficulty: "quick" | "elaborate"
          prep_minutes: number | null
          meal_slot: string | null
          kcal: number | null
          protein_g: number | null
          carbs_g: number | null
          fat_g: number | null
          ingredients: Json
          steps: string[]
          tags: string[]
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          plan_id: string
          title: string
          difficulty?: "quick" | "elaborate"
          prep_minutes?: number | null
          meal_slot?: string | null
          kcal?: number | null
          protein_g?: number | null
          carbs_g?: number | null
          fat_g?: number | null
          ingredients?: Json
          steps?: string[]
          tags?: string[]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          plan_id?: string
          title?: string
          difficulty?: "quick" | "elaborate"
          prep_minutes?: number | null
          meal_slot?: string | null
          kcal?: number | null
          protein_g?: number | null
          carbs_g?: number | null
          fat_g?: number | null
          ingredients?: Json
          steps?: string[]
          tags?: string[]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_items: {
        Row: {
          id: string
          meal_id: string
          user_id: string
          food_name: string
          quantity: number | null
          unit: string
          kcal: number | null
          protein_g: number | null
          carbs_g: number | null
          fat_g: number | null
          fiber_g: number | null
          alternative_group: number | null
          notes: string | null
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          meal_id: string
          user_id?: string
          food_name: string
          quantity?: number | null
          unit?: string
          kcal?: number | null
          protein_g?: number | null
          carbs_g?: number | null
          fat_g?: number | null
          fiber_g?: number | null
          alternative_group?: number | null
          notes?: string | null
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          meal_id?: string
          user_id?: string
          food_name?: string
          quantity?: number | null
          unit?: string
          kcal?: number | null
          protein_g?: number | null
          carbs_g?: number | null
          fat_g?: number | null
          fiber_g?: number | null
          alternative_group?: number | null
          notes?: string | null
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      meal_logs: {
        Row: {
          id: string
          user_id: string
          meal_id: string
          log_date: string
          status: Database["public"]["Enums"]["meal_log_status"]
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          meal_id: string
          log_date?: string
          status?: Database["public"]["Enums"]["meal_log_status"]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          meal_id?: string
          log_date?: string
          status?: Database["public"]["Enums"]["meal_log_status"]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      ai_imports: {
        Row: {
          id: string
          user_id: string
          kind: Database["public"]["Enums"]["import_kind"]
          status: Database["public"]["Enums"]["import_status"]
          schema_version: string
          payload: Json
          error: string | null
          target_ids: string[]
          created_at: string
          applied_at: string | null
        }
        Insert: {
          id?: string
          user_id?: string
          kind: Database["public"]["Enums"]["import_kind"]
          status?: Database["public"]["Enums"]["import_status"]
          schema_version?: string
          payload: Json
          error?: string | null
          target_ids?: string[]
          created_at?: string
          applied_at?: string | null
        }
        Update: {
          id?: string
          user_id?: string
          kind?: Database["public"]["Enums"]["import_kind"]
          status?: Database["public"]["Enums"]["import_status"]
          schema_version?: string
          payload?: Json
          error?: string | null
          target_ids?: string[]
          created_at?: string
          applied_at?: string | null
        }
        Relationships: []
      }
      lab_analytes: {
        Row: {
          id: number
          user_id: string | null
          code: string
          name: string
          category: Database["public"]["Enums"]["lab_category"]
          unit: string | null
          ref_low_m: number | null
          ref_high_m: number | null
          ref_low_f: number | null
          ref_high_f: number | null
          digits: number
          description: string | null
          sort_order: number
          created_at: string
        }
        Insert: {
          id?: number
          user_id?: string | null
          code: string
          name: string
          category?: Database["public"]["Enums"]["lab_category"]
          unit?: string | null
          ref_low_m?: number | null
          ref_high_m?: number | null
          ref_low_f?: number | null
          ref_high_f?: number | null
          digits?: number
          description?: string | null
          sort_order?: number
          created_at?: string
        }
        Update: {
          id?: number
          user_id?: string | null
          code?: string
          name?: string
          category?: Database["public"]["Enums"]["lab_category"]
          unit?: string | null
          ref_low_m?: number | null
          ref_high_m?: number | null
          ref_low_f?: number | null
          ref_high_f?: number | null
          digits?: number
          description?: string | null
          sort_order?: number
          created_at?: string
        }
        Relationships: []
      }
      lab_reports: {
        Row: {
          id: string
          user_id: string
          report_date: string
          lab_name: string | null
          fasting: boolean | null
          notes: string | null
          source: Database["public"]["Enums"]["data_source"]
          raw_payload: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          report_date: string
          lab_name?: string | null
          fasting?: boolean | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          report_date?: string
          lab_name?: string | null
          fasting?: boolean | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      lab_results: {
        Row: {
          id: string
          report_id: string
          user_id: string
          analyte_id: number
          value: number | null
          value_text: string | null
          unit: string | null
          ref_low: number | null
          ref_high: number | null
          note: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          report_id: string
          user_id?: string
          analyte_id: number
          value?: number | null
          value_text?: string | null
          unit?: string | null
          ref_low?: number | null
          ref_high?: number | null
          note?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          report_id?: string
          user_id?: string
          analyte_id?: number
          value?: number | null
          value_text?: string | null
          unit?: string | null
          ref_low?: number | null
          ref_high?: number | null
          note?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      medical_reports: {
        Row: {
          id: string
          user_id: string
          report_date: string
          kind: Database["public"]["Enums"]["medical_report_kind"]
          title: string
          facility: string | null
          physician: string | null
          summary: string | null
          conclusion: string | null
          outcome: Database["public"]["Enums"]["medical_outcome"]
          measurements: Json
          findings: string[]
          recommendations: string[]
          next_check_date: string | null
          notes: string | null
          source: Database["public"]["Enums"]["data_source"]
          raw_payload: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          report_date: string
          kind?: Database["public"]["Enums"]["medical_report_kind"]
          title: string
          facility?: string | null
          physician?: string | null
          summary?: string | null
          conclusion?: string | null
          outcome?: Database["public"]["Enums"]["medical_outcome"]
          measurements?: Json
          findings?: string[]
          recommendations?: string[]
          next_check_date?: string | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          report_date?: string
          kind?: Database["public"]["Enums"]["medical_report_kind"]
          title?: string
          facility?: string | null
          physician?: string | null
          summary?: string | null
          conclusion?: string | null
          outcome?: Database["public"]["Enums"]["medical_outcome"]
          measurements?: Json
          findings?: string[]
          recommendations?: string[]
          next_check_date?: string | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      supplements: {
        Row: {
          id: string
          user_id: string
          name: string
          brand: string | null
          form: string
          dose_label: string | null
          servings_per_day: number
          timing: string[]
          frequency: string
          days_per_week: number | null
          ingredients: Json
          purpose: string | null
          notes: string | null
          start_date: string | null
          end_date: string | null
          is_active: boolean
          sort_order: number
          source: Database["public"]["Enums"]["data_source"]
          raw_payload: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          brand?: string | null
          form?: string
          dose_label?: string | null
          servings_per_day?: number
          timing?: string[]
          frequency?: string
          days_per_week?: number | null
          ingredients?: Json
          purpose?: string | null
          notes?: string | null
          start_date?: string | null
          end_date?: string | null
          is_active?: boolean
          sort_order?: number
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          brand?: string | null
          form?: string
          dose_label?: string | null
          servings_per_day?: number
          timing?: string[]
          frequency?: string
          days_per_week?: number | null
          ingredients?: Json
          purpose?: string | null
          notes?: string | null
          start_date?: string | null
          end_date?: string | null
          is_active?: boolean
          sort_order?: number
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          id: string
          user_id: string
          endpoint: string
          p256dh: string
          auth: string
          device: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          endpoint: string
          p256dh: string
          auth: string
          device?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          endpoint?: string
          p256dh?: string
          auth?: string
          device?: string | null
          created_at?: string
        }
        Relationships: []
      }
      rest_timers: {
        Row: {
          id: string
          user_id: string
          fire_at: string
          created_at: string
        }
        Insert: {
          id: string
          user_id?: string
          fire_at: string
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          fire_at?: string
          created_at?: string
        }
        Relationships: []
      }
      health_daily: {
        Row: {
          user_id: string
          day: string
          steps: number | null
          active_kcal: number | null
          resting_hr: number | null
          hrv_ms: number | null
          sleep_min: number | null
          weight_kg: number | null
          source: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          day: string
          steps?: number | null
          active_kcal?: number | null
          resting_hr?: number | null
          hrv_ms?: number | null
          sleep_min?: number | null
          weight_kg?: number | null
          source?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          day?: string
          steps?: number | null
          active_kcal?: number | null
          resting_hr?: number | null
          hrv_ms?: number | null
          sleep_min?: number | null
          weight_kg?: number | null
          source?: string
          updated_at?: string
        }
        Relationships: []
      }
      health_tokens: {
        Row: {
          user_id: string
          token_hash: string
          created_at: string
          last_used_at: string | null
        }
        Insert: {
          user_id?: string
          token_hash: string
          created_at?: string
          last_used_at?: string | null
        }
        Update: {
          user_id?: string
          token_hash?: string
          created_at?: string
          last_used_at?: string | null
        }
        Relationships: []
      }
      supplement_logs: {
        Row: {
          id: string
          user_id: string
          supplement_id: string
          log_date: string
          taken: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          supplement_id: string
          log_date?: string
          taken?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          supplement_id?: string
          log_date?: string
          taken?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      training_plans: {
        Row: {
          id: string
          user_id: string
          name: string
          coach: string | null
          goal: string
          split: string | null
          days_per_week: number | null
          valid_from: string | null
          valid_to: string | null
          is_active: boolean
          notes: string | null
          source: Database["public"]["Enums"]["data_source"]
          raw_payload: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          coach?: string | null
          goal?: string
          split?: string | null
          days_per_week?: number | null
          valid_from?: string | null
          valid_to?: string | null
          is_active?: boolean
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          coach?: string | null
          goal?: string
          split?: string | null
          days_per_week?: number | null
          valid_from?: string | null
          valid_to?: string | null
          is_active?: boolean
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          raw_payload?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      training_days: {
        Row: {
          id: string
          plan_id: string
          user_id: string
          label: string
          day_of_week: number | null
          focus: string | null
          sort_order: number
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          plan_id: string
          user_id?: string
          label: string
          day_of_week?: number | null
          focus?: string | null
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          plan_id?: string
          user_id?: string
          label?: string
          day_of_week?: number | null
          focus?: string | null
          sort_order?: number
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      training_exercises: {
        Row: {
          id: string
          day_id: string
          user_id: string
          exercise_code: string
          name: string
          muscle_primary: string | null
          muscles_secondary: string[]
          pattern: string | null
          sets: number | null
          reps_min: number | null
          reps_max: number | null
          target_rir: number | null
          rest_seconds: number | null
          tempo: string | null
          load_kg: number | null
          duration_min: number | null
          superset_group: number | null
          notes: string | null
          alternatives?: Json
          sort_order: number
          technique: string
          set_scheme: Json | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          day_id: string
          user_id?: string
          exercise_code: string
          name: string
          muscle_primary?: string | null
          muscles_secondary?: string[]
          pattern?: string | null
          sets?: number | null
          reps_min?: number | null
          reps_max?: number | null
          target_rir?: number | null
          rest_seconds?: number | null
          tempo?: string | null
          load_kg?: number | null
          duration_min?: number | null
          superset_group?: number | null
          notes?: string | null
          alternatives?: Json
          sort_order?: number
          technique?: string
          set_scheme?: Json | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          day_id?: string
          user_id?: string
          exercise_code?: string
          name?: string
          muscle_primary?: string | null
          muscles_secondary?: string[]
          pattern?: string | null
          sets?: number | null
          reps_min?: number | null
          reps_max?: number | null
          target_rir?: number | null
          rest_seconds?: number | null
          tempo?: string | null
          load_kg?: number | null
          duration_min?: number | null
          superset_group?: number | null
          notes?: string | null
          alternatives?: Json
          sort_order?: number
          technique?: string
          set_scheme?: Json | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      workouts: {
        Row: {
          id: string
          user_id: string
          workout_date: string
          plan_day_id: string | null
          plan_id?: string | null
          title: string
          duration_min: number | null
          session_rpe: number | null
          notes: string | null
          source: Database["public"]["Enums"]["data_source"]
          exercises: Json
          summary: Json
          total_sets: number
          total_volume: number
          started_at?: string | null
          ended_at?: string | null
          activity_type?: string | null
          est_active_kcal?: number | null
          apple_health_synced_at?: string | null
          is_deload?: boolean | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          workout_date: string
          plan_day_id?: string | null
          plan_id?: string | null
          title?: string
          duration_min?: number | null
          session_rpe?: number | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          exercises?: Json
          summary?: Json
          total_sets?: number
          total_volume?: number
          started_at?: string | null
          ended_at?: string | null
          activity_type?: string | null
          est_active_kcal?: number | null
          apple_health_synced_at?: string | null
          is_deload?: boolean | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          workout_date?: string
          plan_day_id?: string | null
          plan_id?: string | null
          title?: string
          duration_min?: number | null
          session_rpe?: number | null
          notes?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          exercises?: Json
          summary?: Json
          total_sets?: number
          total_volume?: number
          started_at?: string | null
          ended_at?: string | null
          activity_type?: string | null
          est_active_kcal?: number | null
          apple_health_synced_at?: string | null
          is_deload?: boolean | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      wellbeing_checkins: {
        Row: {
          id: string
          user_id: string
          checkin_date: string
          diet_score: number | null
          training_score: number | null
          energy_score: number | null
          stress_score: number | null
          sleep_score: number | null
          mood_trend: "peak" | "good" | "steady" | "tough" | "overwhelmed"
          context_tags: string[]
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          checkin_date?: string
          diet_score?: number | null
          training_score?: number | null
          energy_score?: number | null
          stress_score?: number | null
          sleep_score?: number | null
          mood_trend?: "peak" | "good" | "steady" | "tough" | "overwhelmed"
          context_tags?: string[]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          checkin_date?: string
          diet_score?: number | null
          training_score?: number | null
          energy_score?: number | null
          stress_score?: number | null
          sleep_score?: number | null
          mood_trend?: "peak" | "good" | "steady" | "tough" | "overwhelmed"
          context_tags?: string[]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      calendar_periods: {
        Row: {
          id: string
          user_id: string
          label: string
          kind: "holiday" | "vacation" | "exams" | "high_stress" | "illness" | "deload" | "peak" | "custom"
          start_date: string
          end_date: string
          pause_streaks: boolean
          calorie_mode: "normal" | "flexible" | "maintenance" | "pause"
          training_mode: "normal" | "reduced" | "deload" | "pause"
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          label: string
          kind?: "holiday" | "vacation" | "exams" | "high_stress" | "illness" | "deload" | "peak" | "custom"
          start_date: string
          end_date: string
          pause_streaks?: boolean
          calorie_mode?: "normal" | "flexible" | "maintenance" | "pause"
          training_mode?: "normal" | "reduced" | "deload" | "pause"
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          label?: string
          kind?: "holiday" | "vacation" | "exams" | "high_stress" | "illness" | "deload" | "peak" | "custom"
          start_date?: string
          end_date?: string
          pause_streaks?: boolean
          calorie_mode?: "normal" | "flexible" | "maintenance" | "pause"
          training_mode?: "normal" | "reduced" | "deload" | "pause"
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      skincare_products: {
        Row: {
          id: string
          user_id: string
          name: string
          brand: string | null
          category: "cleanser" | "toner" | "serum" | "treatment" | "moisturizer" | "spf" | "exfoliant" | "mask" | "eye" | "lip" | "hair" | "other"
          actives: string[]
          pao_months: number | null
          opened_at: string | null
          is_active: boolean
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          name: string
          brand?: string | null
          category?: "cleanser" | "toner" | "serum" | "treatment" | "moisturizer" | "spf" | "exfoliant" | "mask" | "eye" | "lip" | "hair" | "other"
          actives?: string[]
          pao_months?: number | null
          opened_at?: string | null
          is_active?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          name?: string
          brand?: string | null
          category?: "cleanser" | "toner" | "serum" | "treatment" | "moisturizer" | "spf" | "exfoliant" | "mask" | "eye" | "lip" | "hair" | "other"
          actives?: string[]
          pao_months?: number | null
          opened_at?: string | null
          is_active?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      skincare_routines: {
        Row: {
          id: string
          user_id: string
          slot: "am" | "pm" | "weekly"
          name: string
          is_active: boolean
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          slot: "am" | "pm" | "weekly"
          name: string
          is_active?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          slot?: "am" | "pm" | "weekly"
          name?: string
          is_active?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      skincare_routine_steps: {
        Row: {
          id: string
          user_id: string
          routine_id: string
          product_id: string | null
          step_order: number
          custom_label: string | null
          frequency: string
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          routine_id: string
          product_id?: string | null
          step_order?: number
          custom_label?: string | null
          frequency?: string
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          routine_id?: string
          product_id?: string | null
          step_order?: number
          custom_label?: string | null
          frequency?: string
          notes?: string | null
          created_at?: string
        }
        Relationships: []
      }
      skincare_logs: {
        Row: {
          id: string
          user_id: string
          log_date: string
          am_done: boolean
          pm_done: boolean
          skin_feel: number | null
          irritation: boolean
          breakout: boolean
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          log_date?: string
          am_done?: boolean
          pm_done?: boolean
          skin_feel?: number | null
          irritation?: boolean
          breakout?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          log_date?: string
          am_done?: boolean
          pm_done?: boolean
          skin_feel?: number | null
          irritation?: boolean
          breakout?: boolean
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      progress_photos: {
        Row: {
          id: string
          user_id: string
          photo_date: string
          category: "physique" | "skincare" | "hair" | "other"
          angle: "front" | "side" | "back" | "face_front" | "face_left" | "face_right" | "crown" | "hairline" | "other"
          storage_path: string
          thumb_path: string | null
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          photo_date?: string
          category: "physique" | "skincare" | "hair" | "other"
          angle?: "front" | "side" | "back" | "face_front" | "face_left" | "face_right" | "crown" | "hairline" | "other"
          storage_path: string
          thumb_path?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          photo_date?: string
          category?: "physique" | "skincare" | "hair" | "other"
          angle?: "front" | "side" | "back" | "face_front" | "face_left" | "face_right" | "crown" | "hairline" | "other"
          storage_path?: string
          thumb_path?: string | null
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      exercise_goals: {
        Row: {
          id: string
          user_id: string
          exercise_code: string
          exercise_name: string
          target_weight_kg: number | null
          target_reps: number | null
          target_e1rm: number | null
          deadline: string | null
          notes: string | null
          achieved_at: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          exercise_code: string
          exercise_name: string
          target_weight_kg?: number | null
          target_reps?: number | null
          target_e1rm?: number | null
          deadline?: string | null
          notes?: string | null
          achieved_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          exercise_code?: string
          exercise_name?: string
          target_weight_kg?: number | null
          target_reps?: number | null
          target_e1rm?: number | null
          deadline?: string | null
          notes?: string | null
          achieved_at?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      extra_meals: {
        Row: {
          id: string
          user_id: string
          log_date: string
          label: string
          est_kcal: number | null
          is_free_meal: boolean
          notes: string | null
          created_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          log_date?: string
          label: string
          est_kcal?: number | null
          is_free_meal?: boolean
          notes?: string | null
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          log_date?: string
          label?: string
          est_kcal?: number | null
          is_free_meal?: boolean
          notes?: string | null
          created_at?: string
        }
        Relationships: []
      }
      reminder_preferences: {
        Row: {
          user_id: string
          supplements_evening: boolean
          supplements_hour: number
          skincare_pm: boolean
          skincare_hour: number
          checkin_due: boolean
          updated_at: string
        }
        Insert: {
          user_id?: string
          supplements_evening?: boolean
          supplements_hour?: number
          skincare_pm?: boolean
          skincare_hour?: number
          checkin_due?: boolean
          updated_at?: string
        }
        Update: {
          user_id?: string
          supplements_evening?: boolean
          supplements_hour?: number
          skincare_pm?: boolean
          skincare_hour?: number
          checkin_due?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      mental_daily_logs: {
        Row: {
          user_id: string
          log_date: string
          mood_score: number | null
          anxiety_score: number | null
          rumination_score: number | null
          mental_clarity: number | null
          energy_score: number | null
          stress_score: number | null
          social_battery: number | null
          caffeine_mg: number | null
          dominant_state: string
          triggers: string[]
          gratitude_or_win: string | null
          evening_unload: string | null
          source_app: string
          created_at: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          log_date?: string
          mood_score?: number | null
          anxiety_score?: number | null
          rumination_score?: number | null
          mental_clarity?: number | null
          energy_score?: number | null
          stress_score?: number | null
          social_battery?: number | null
          caffeine_mg?: number | null
          dominant_state?: string
          triggers?: string[]
          gratitude_or_win?: string | null
          evening_unload?: string | null
          source_app?: string
          created_at?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          log_date?: string
          mood_score?: number | null
          anxiety_score?: number | null
          rumination_score?: number | null
          mental_clarity?: number | null
          energy_score?: number | null
          stress_score?: number | null
          social_battery?: number | null
          caffeine_mg?: number | null
          dominant_state?: string
          triggers?: string[]
          gratitude_or_win?: string | null
          evening_unload?: string | null
          source_app?: string
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      thought_journal_entries: {
        Row: {
          id: string
          user_id: string
          external_id: string | null
          thought_text: string
          category: string
          distortion_tag: string | null
          intensity_before: number | null
          evidence_for: string | null
          evidence_against: string | null
          balanced_reframe: string | null
          next_micro_action: string | null
          intensity_after: number | null
          status: string
          source_app: string
          linked_context: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          external_id?: string | null
          thought_text: string
          category?: string
          distortion_tag?: string | null
          intensity_before?: number | null
          evidence_for?: string | null
          evidence_against?: string | null
          balanced_reframe?: string | null
          next_micro_action?: string | null
          intensity_after?: number | null
          status?: string
          source_app?: string
          linked_context?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          external_id?: string | null
          thought_text?: string
          category?: string
          distortion_tag?: string | null
          intensity_before?: number | null
          evidence_for?: string | null
          evidence_against?: string | null
          balanced_reframe?: string | null
          next_micro_action?: string | null
          intensity_after?: number | null
          status?: string
          source_app?: string
          linked_context?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      mind_regulation_sessions: {
        Row: {
          id: string
          user_id: string
          protocol: string
          duration_sec: number
          anxiety_before: number | null
          anxiety_after: number | null
          notes: string | null
          source_app: string
          completed_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          protocol: string
          duration_sec: number
          anxiety_before?: number | null
          anxiety_after?: number | null
          notes?: string | null
          source_app?: string
          completed_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          protocol?: string
          duration_sec?: number
          anxiety_before?: number | null
          anxiety_after?: number | null
          notes?: string | null
          source_app?: string
          completed_at?: string
        }
        Relationships: []
      }
      cognitive_daily_load: {
        Row: {
          user_id: string
          day: string
          study_minutes: number
          study_sessions: number
          study_target_minutes: number | null
          next_exam_label: string | null
          next_exam_days: number | null
          exam_pressure_index: number | null
          post_study_state: string | null
          recovery_day_active: boolean
          rumination_events: number
          source_app: string
          updated_at: string
        }
        Insert: {
          user_id?: string
          day: string
          study_minutes?: number
          study_sessions?: number
          study_target_minutes?: number | null
          next_exam_label?: string | null
          next_exam_days?: number | null
          exam_pressure_index?: number | null
          post_study_state?: string | null
          recovery_day_active?: boolean
          rumination_events?: number
          source_app?: string
          updated_at?: string
        }
        Update: {
          user_id?: string
          day?: string
          study_minutes?: number
          study_sessions?: number
          study_target_minutes?: number | null
          next_exam_label?: string | null
          next_exam_days?: number | null
          exam_pressure_index?: number | null
          post_study_state?: string | null
          recovery_day_active?: boolean
          rumination_events?: number
          source_app?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      v_checkups: {
        Row: {
          id: string | null
          user_id: string | null
          checkup_date: string | null
          weight_kg: number | null
          professional: string | null
          notes: string | null
          source: Database["public"]["Enums"]["data_source"] | null
          protocol_id: string | null
          protocol_name: string | null
          bmr_kcal: number | null
          fat_mass_pct: number | null
          lean_mass_kg: number | null
          muscle_mass_kg: number | null
          bone_mass_kg: number | null
          total_body_water_pct: number | null
          visceral_fat: number | null
          phase_angle_deg: number | null
          metabolic_age: number | null
          bia_extra: Json | null
          fat_mass_kg: number | null
          ffm_kg: number | null
          tbw_kg: number | null
          lean_mass_pct: number | null
          waist_cm: number | null
          abdomen_cm: number | null
          chest_cm: number | null
          arm_cm: number | null
          thigh_cm: number | null
          hips_cm: number | null
          all_sites: Json | null
          height_cm: number | null
          bmi: number | null
          ffmi: number | null
          ffmi_normalized: number | null
          waist_to_height: number | null
          waist_to_abdomen: number | null
          waist_to_hip: number | null
          visit_number: number | null
          days_since_prev: number | null
        }
        Relationships: []
      }
      v_circumference_series: {
        Row: {
          user_id: string | null
          checkup_date: string | null
          site_code: string | null
          site_label: string | null
          side: Database["public"]["Enums"]["body_side"] | null
          value_cm: number | null
          sort_order: number | null
        }
        Relationships: []
      }
      v_diet_day_totals: {
        Row: {
          user_id: string | null
          plan_id: string | null
          day_id: string | null
          day_of_week: number | null
          day_label: string | null
          kcal: number | null
          protein_g: number | null
          carbs_g: number | null
          fat_g: number | null
          fiber_g: number | null
          meals_count: number | null
        }
        Relationships: []
      }
      v_lab_results: {
        Row: {
          id: string | null
          user_id: string | null
          report_id: string | null
          report_date: string | null
          lab_name: string | null
          fasting: boolean | null
          analyte_id: number | null
          code: string | null
          name: string | null
          category: Database["public"]["Enums"]["lab_category"] | null
          digits: number | null
          sort_order: number | null
          unit: string | null
          value: number | null
          value_text: string | null
          note: string | null
          ref_low: number | null
          ref_high: number | null
          ref_from_lab: boolean | null
          flag: Database["public"]["Enums"]["lab_flag"] | null
        }
        Relationships: []
      }
      training_mesocycles: {
        Row: {
          id: string
          user_id: string
          plan_id: string | null
          name: string
          goal: "hypertrophy" | "strength" | "recomp" | "fat_loss" | "peak"
          weeks_total: number
          deload_week: number | null
          start_date: string
          end_date: string | null
          status: "active" | "completed" | "archived"
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          plan_id?: string | null
          name: string
          goal?: "hypertrophy" | "strength" | "recomp" | "fat_loss" | "peak"
          weeks_total?: number
          deload_week?: number | null
          start_date: string
          end_date?: string | null
          status?: "active" | "completed" | "archived"
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          plan_id?: string | null
          name?: string
          goal?: "hypertrophy" | "strength" | "recomp" | "fat_loss" | "peak"
          weeks_total?: number
          deload_week?: number | null
          start_date?: string
          end_date?: string | null
          status?: "active" | "completed" | "archived"
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      custom_exercises: {
        Row: {
          id: string
          user_id: string
          code: string
          name: string
          muscle_primary: string | null
          muscles_secondary: string[]
          pattern: string
          equipment: string | null
          cues: string[]
          notes: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          user_id?: string
          code: string
          name: string
          muscle_primary?: string | null
          muscles_secondary?: string[]
          pattern?: string
          equipment?: string | null
          cues?: string[]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          code?: string
          name?: string
          muscle_primary?: string | null
          muscles_secondary?: string[]
          pattern?: string
          equipment?: string | null
          cues?: string[]
          notes?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Functions: {
      schedule_rest_timer: {
        Args: { p_id: string; p_fire_at: string }
        Returns: undefined
      }
      generate_health_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      pull_unsynced_workouts: {
        Args: { p_token: string; p_days?: number }
        Returns: Json
      }
      ack_synced_workouts: {
        Args: { p_token: string; p_ids: string[] }
        Returns: number
      }
      mark_workout_apple_synced: {
        Args: { p_id: string }
        Returns: boolean
      }
      upsert_checkup: {
        Args: { p: Json }
        Returns: string
      }
      save_checkup: {
        Args: { p: Json }
        Returns: string
      }
      import_lab_reports: {
        Args: { p: Json }
        Returns: string[]
      }
      import_medical_reports: {
        Args: { p: Json }
        Returns: string[]
      }
      import_supplements: {
        Args: { p: Json }
        Returns: string[]
      }
      import_training: {
        Args: { p: Json }
        Returns: Json
      }
      consume_rest_timer: {
        Args: { p_id: string }
        Returns: boolean
      }
      drop_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      ingest_health: {
        Args: {
          p_token: string
          p_date?: string | null
          p_steps?: string | null
          p_active_kcal?: string | null
          p_resting_hr?: string | null
          p_hrv?: string | null
          p_sleep_hours?: string | null
          p_weight_kg?: string | null
        }
        Returns: Json
      }
      save_workout: {
        Args: { p: Json }
        Returns: string
      }
      save_training_plan: {
        Args: { p: Json }
        Returns: string
      }
      import_checkups: {
        Args: { p: Json }
        Returns: string[]
      }
      import_diet_plan: {
        Args: { p: Json }
        Returns: string
      }
      import_skincare_routine: {
        Args: { p: Json }
        Returns: Json
      }
    }
    Enums: {
      activity_level: "sedentary" | "light" | "moderate" | "active" | "very_active"
      body_side: "none" | "left" | "right"
      data_source: "manual" | "ai_import" | "sheet_import"
      import_kind: "checkup" | "diet" | "lab" | "medical" | "supplement" | "training" | "skincare"
      import_status: "pending" | "applied" | "rejected" | "failed"
      lab_category:
        | "metabolic"
        | "lipids"
        | "liver"
        | "kidney"
        | "blood_count"
        | "iron"
        | "vitamins"
        | "thyroid"
        | "hormones"
        | "inflammation"
        | "electrolytes"
        | "muscle"
        | "other"
      lab_flag: "low" | "normal" | "high" | "unknown"
      medical_outcome: "normal" | "borderline" | "abnormal" | "unknown"
      medical_report_kind:
        | "ecg"
        | "echo"
        | "stress_test"
        | "holter"
        | "blood_pressure"
        | "spirometry"
        | "sports_medical"
        | "dexa"
        | "imaging"
        | "specialist"
        | "other"
      meal_log_status: "done" | "skipped" | "swapped"
      meal_slot:
        | "breakfast"
        | "morning_snack"
        | "lunch"
        | "afternoon_snack"
        | "dinner"
        | "evening_snack"
        | "pre_workout"
        | "post_workout"
        | "other"
      sex_type: "male" | "female"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

/* ---------- Helper (stessa firma d'uso della CLI: Tables<"checkups">) ---------- */

type PublicSchema = Database["public"]
type TablesAndViews = PublicSchema["Tables"] & PublicSchema["Views"]

export type Tables<T extends keyof TablesAndViews> = TablesAndViews[T]["Row"]
export type TablesInsert<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Insert"]
export type TablesUpdate<T extends keyof PublicSchema["Tables"]> = PublicSchema["Tables"][T]["Update"]
export type Enums<T extends keyof PublicSchema["Enums"]> = PublicSchema["Enums"][T]

export const Constants = {
  public: {
    Enums: {
      activity_level: ["sedentary", "light", "moderate", "active", "very_active"],
      body_side: ["none", "left", "right"],
      data_source: ["manual", "ai_import", "sheet_import"],
      import_kind: ["checkup", "diet", "lab", "medical", "supplement", "training", "skincare"],
      import_status: ["pending", "applied", "rejected", "failed"],
      lab_category: [
        "metabolic",
        "lipids",
        "liver",
        "kidney",
        "blood_count",
        "iron",
        "vitamins",
        "thyroid",
        "hormones",
        "inflammation",
        "electrolytes",
        "muscle",
        "other",
      ],
      lab_flag: ["low", "normal", "high", "unknown"],
      medical_outcome: ["normal", "borderline", "abnormal", "unknown"],
      medical_report_kind: [
        "ecg",
        "echo",
        "stress_test",
        "holter",
        "blood_pressure",
        "spirometry",
        "sports_medical",
        "dexa",
        "imaging",
        "specialist",
        "other",
      ],
      meal_log_status: ["done", "skipped", "swapped"],
      meal_slot: [
        "breakfast",
        "morning_snack",
        "lunch",
        "afternoon_snack",
        "dinner",
        "evening_snack",
        "pre_workout",
        "post_workout",
        "other",
      ],
      sex_type: ["male", "female"],
    },
  },
} as const
