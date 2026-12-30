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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ai_imports: {
        Row: {
          applied_at: string | null
          created_at: string
          error: string | null
          id: string
          kind: Database["public"]["Enums"]["import_kind"]
          payload: NonNullable<Json>
          schema_version: string
          status: Database["public"]["Enums"]["import_status"]
          target_ids: string[]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          applied_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind: Database["public"]["Enums"]["import_kind"]
          payload: NonNullable<Json>
          schema_version?: string
          status?: Database["public"]["Enums"]["import_status"]
          target_ids?: string[]
          user_id?: string
        }
        Update: {
          applied_at?: string | null
          created_at?: string
          error?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["import_kind"]
          payload?: NonNullable<Json>
          schema_version?: string
          status?: Database["public"]["Enums"]["import_status"]
          target_ids?: string[]
          user_id?: string
        }
        Relationships: []
      }
      bia_protocols: {
        Row: {
          active_from: string | null
          active_to: string | null
          created_at: string
          device: string | null
          id: string
          lean_mass_definition: string | null
          location: string | null
          name: string
          notes: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          active_from?: string | null
          active_to?: string | null
          created_at?: string
          device?: string | null
          id?: string
          lean_mass_definition?: string | null
          location?: string | null
          name: string
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          active_from?: string | null
          active_to?: string | null
          created_at?: string
          device?: string | null
          id?: string
          lean_mass_definition?: string | null
          location?: string | null
          name?: string
          notes?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      bia_readings: {
        Row: {
          bmr_kcal: number | null
          bone_mass_kg: number | null
          checkup_id: string
          created_at: string
          extra: NonNullable<Json>
          fat_mass_pct: number | null
          lean_mass_kg: number | null
          metabolic_age: number | null
          muscle_mass_kg: number | null
          phase_angle_deg: number | null
          protocol_id: string | null
          total_body_water_pct: number | null
          updated_at: string
          user_id: string
          visceral_fat: number | null
        }
        ComputedFields: never
        Insert: {
          bmr_kcal?: number | null
          bone_mass_kg?: number | null
          checkup_id: string
          created_at?: string
          extra?: NonNullable<Json>
          fat_mass_pct?: number | null
          lean_mass_kg?: number | null
          metabolic_age?: number | null
          muscle_mass_kg?: number | null
          phase_angle_deg?: number | null
          protocol_id?: string | null
          total_body_water_pct?: number | null
          updated_at?: string
          user_id?: string
          visceral_fat?: number | null
        }
        Update: {
          bmr_kcal?: number | null
          bone_mass_kg?: number | null
          checkup_id?: string
          created_at?: string
          extra?: NonNullable<Json>
          fat_mass_pct?: number | null
          lean_mass_kg?: number | null
          metabolic_age?: number | null
          muscle_mass_kg?: number | null
          phase_angle_deg?: number | null
          protocol_id?: string | null
          total_body_water_pct?: number | null
          updated_at?: string
          user_id?: string
          visceral_fat?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "bia_readings_checkup_id_user_id_fkey"
            columns: ["checkup_id", "user_id"]
            isOneToOne: false
            referencedRelation: "checkups"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "bia_readings_checkup_id_user_id_fkey"
            columns: ["checkup_id", "user_id"]
            isOneToOne: false
            referencedRelation: "v_checkups"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "bia_readings_protocol_id_user_id_fkey"
            columns: ["protocol_id", "user_id"]
            isOneToOne: false
            referencedRelation: "bia_protocols"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      calendar_periods: {
        Row: {
          calorie_mode: string
          created_at: string
          end_date: string
          id: string
          kind: string
          label: string
          notes: string | null
          pause_streaks: boolean
          start_date: string
          training_mode: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          calorie_mode?: string
          created_at?: string
          end_date: string
          id?: string
          kind?: string
          label: string
          notes?: string | null
          pause_streaks?: boolean
          start_date: string
          training_mode?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          calorie_mode?: string
          created_at?: string
          end_date?: string
          id?: string
          kind?: string
          label?: string
          notes?: string | null
          pause_streaks?: boolean
          start_date?: string
          training_mode?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      checkups: {
        Row: {
          checkup_date: string
          created_at: string
          id: string
          notes: string | null
          professional: string | null
          source: Database["public"]["Enums"]["data_source"]
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          checkup_date: string
          created_at?: string
          id?: string
          notes?: string | null
          professional?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Update: {
          checkup_date?: string
          created_at?: string
          id?: string
          notes?: string | null
          professional?: string | null
          source?: Database["public"]["Enums"]["data_source"]
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: []
      }
      circumferences: {
        Row: {
          checkup_id: string
          created_at: string
          id: string
          side: Database["public"]["Enums"]["body_side"]
          site_id: number
          updated_at: string
          user_id: string
          value_cm: number
        }
        ComputedFields: never
        Insert: {
          checkup_id: string
          created_at?: string
          id?: string
          side?: Database["public"]["Enums"]["body_side"]
          site_id: number
          updated_at?: string
          user_id?: string
          value_cm: number
        }
        Update: {
          checkup_id?: string
          created_at?: string
          id?: string
          side?: Database["public"]["Enums"]["body_side"]
          site_id?: number
          updated_at?: string
          user_id?: string
          value_cm?: number
        }
        Relationships: [
          {
            foreignKeyName: "circumferences_checkup_id_user_id_fkey"
            columns: ["checkup_id", "user_id"]
            isOneToOne: false
            referencedRelation: "checkups"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "circumferences_checkup_id_user_id_fkey"
            columns: ["checkup_id", "user_id"]
            isOneToOne: false
            referencedRelation: "v_checkups"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "circumferences_site_id_fkey"
            columns: ["site_id"]
            isOneToOne: false
            referencedRelation: "measurement_sites"
            referencedColumns: ["id"]
          },
        ]
      }
      cognitive_daily_load: {
        Row: {
          day: string
          exam_pressure_index: number | null
          next_exam_days: number | null
          next_exam_label: string | null
          post_study_state: string | null
          recovery_day_active: boolean
          rumination_events: number
          source_app: string
          study_minutes: number
          study_sessions: number
          study_target_minutes: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          day: string
          exam_pressure_index?: number | null
          next_exam_days?: number | null
          next_exam_label?: string | null
          post_study_state?: string | null
          recovery_day_active?: boolean
          rumination_events?: number
          source_app?: string
          study_minutes?: number
          study_sessions?: number
          study_target_minutes?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          day?: string
          exam_pressure_index?: number | null
          next_exam_days?: number | null
          next_exam_label?: string | null
          post_study_state?: string | null
          recovery_day_active?: boolean
          rumination_events?: number
          source_app?: string
          study_minutes?: number
          study_sessions?: number
          study_target_minutes?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      custom_exercises: {
        Row: {
          code: string
          created_at: string
          cues: string[]
          equipment: string | null
          id: string
          muscle_primary: string | null
          muscles_secondary: string[]
          name: string
          notes: string | null
          pattern: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          cues?: string[]
          equipment?: string | null
          id?: string
          muscle_primary?: string | null
          muscles_secondary?: string[]
          name: string
          notes?: string | null
          pattern?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          code?: string
          created_at?: string
          cues?: string[]
          equipment?: string | null
          id?: string
          muscle_primary?: string | null
          muscles_secondary?: string[]
          name?: string
          notes?: string | null
          pattern?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      diet_days: {
        Row: {
          created_at: string
          day_of_week: number | null
          id: string
          label: string
          plan_id: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_of_week?: number | null
          id?: string
          label: string
          plan_id: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          day_of_week?: number | null
          id?: string
          label?: string
          plan_id?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diet_days_plan_id_user_id_fkey"
            columns: ["plan_id", "user_id"]
            isOneToOne: false
            referencedRelation: "diet_plans"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      diet_plans: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          professional: string | null
          raw_payload: Json | null
          source: Database["public"]["Enums"]["data_source"]
          target_carbs_g: number | null
          target_fat_g: number | null
          target_fiber_g: number | null
          target_kcal: number | null
          target_protein_g: number | null
          updated_at: string
          user_id: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          professional?: string | null
          raw_payload?: Json | null
          source?: Database["public"]["Enums"]["data_source"]
          target_carbs_g?: number | null
          target_fat_g?: number | null
          target_fiber_g?: number | null
          target_kcal?: number | null
          target_protein_g?: number | null
          updated_at?: string
          user_id?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          professional?: string | null
          raw_payload?: Json | null
          source?: Database["public"]["Enums"]["data_source"]
          target_carbs_g?: number | null
          target_fat_g?: number | null
          target_fiber_g?: number | null
          target_kcal?: number | null
          target_protein_g?: number | null
          updated_at?: string
          user_id?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: []
      }
      diet_recipes: {
        Row: {
          carbs_g: number | null
          created_at: string
          difficulty: string
          fat_g: number | null
          id: string
          ingredients: NonNullable<Json>
          kcal: number | null
          meal_slot: string | null
          notes: string | null
          plan_id: string
          prep_minutes: number | null
          protein_g: number | null
          steps: string[]
          tags: string[]
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carbs_g?: number | null
          created_at?: string
          difficulty?: string
          fat_g?: number | null
          id?: string
          ingredients?: NonNullable<Json>
          kcal?: number | null
          meal_slot?: string | null
          notes?: string | null
          plan_id: string
          prep_minutes?: number | null
          protein_g?: number | null
          steps?: string[]
          tags?: string[]
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          carbs_g?: number | null
          created_at?: string
          difficulty?: string
          fat_g?: number | null
          id?: string
          ingredients?: NonNullable<Json>
          kcal?: number | null
          meal_slot?: string | null
          notes?: string | null
          plan_id?: string
          prep_minutes?: number | null
          protein_g?: number | null
          steps?: string[]
          tags?: string[]
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "diet_recipes_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "diet_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      dream_journal_entries: {
        Row: {
          action_items: string[]
          ai_analysis: string | null
          content: string
          created_at: string
          dream_date: string
          emotion_intensity: number
          has_multiple_awakenings: boolean
          id: string
          is_lucid: boolean
          is_nightmare: boolean
          is_recurring: boolean
          linked_thought_id: string | null
          recorded_at: string
          tags: string[]
          title: string | null
          updated_at: string
          user_id: string
          waking_emotion: string
        }
        ComputedFields: never
        Insert: {
          action_items?: string[]
          ai_analysis?: string | null
          content: string
          created_at?: string
          dream_date?: string
          emotion_intensity?: number
          has_multiple_awakenings?: boolean
          id?: string
          is_lucid?: boolean
          is_nightmare?: boolean
          is_recurring?: boolean
          linked_thought_id?: string | null
          recorded_at?: string
          tags?: string[]
          title?: string | null
          updated_at?: string
          user_id?: string
          waking_emotion: string
        }
        Update: {
          action_items?: string[]
          ai_analysis?: string | null
          content?: string
          created_at?: string
          dream_date?: string
          emotion_intensity?: number
          has_multiple_awakenings?: boolean
          id?: string
          is_lucid?: boolean
          is_nightmare?: boolean
          is_recurring?: boolean
          linked_thought_id?: string | null
          recorded_at?: string
          tags?: string[]
          title?: string | null
          updated_at?: string
          user_id?: string
          waking_emotion?: string
        }
        Relationships: [
          {
            foreignKeyName: "dream_journal_entries_linked_thought_id_fkey"
            columns: ["linked_thought_id"]
            isOneToOne: false
            referencedRelation: "thought_journal_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      exercise_goals: {
        Row: {
          achieved_at: string | null
          created_at: string
          deadline: string | null
          exercise_code: string
          exercise_name: string
          id: string
          notes: string | null
          target_e1rm: number | null
          target_reps: number | null
          target_weight_kg: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          created_at?: string
          deadline?: string | null
          exercise_code: string
          exercise_name: string
          id?: string
          notes?: string | null
          target_e1rm?: number | null
          target_reps?: number | null
          target_weight_kg?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          achieved_at?: string | null
          created_at?: string
          deadline?: string | null
          exercise_code?: string
          exercise_name?: string
          id?: string
          notes?: string | null
          target_e1rm?: number | null
          target_reps?: number | null
          target_weight_kg?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      extra_meals: {
        Row: {
          created_at: string
          est_kcal: number | null
          id: string
          is_free_meal: boolean
          label: string
          log_date: string
          notes: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          est_kcal?: number | null
          id?: string
          is_free_meal?: boolean
          label: string
          log_date?: string
          notes?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          est_kcal?: number | null
          id?: string
          is_free_meal?: boolean
          label?: string
          log_date?: string
          notes?: string | null
          user_id?: string
        }
        Relationships: []
      }
      health_daily: {
        Row: {
          active_kcal: number | null
          day: string
          hrv_ms: number | null
          resting_hr: number | null
          sleep_min: number | null
          source: string
          steps: number | null
          updated_at: string
          user_id: string
          weight_kg: number | null
        }
        ComputedFields: never
        Insert: {
          active_kcal?: number | null
          day: string
          hrv_ms?: number | null
          resting_hr?: number | null
          sleep_min?: number | null
          source?: string
          steps?: number | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Update: {
          active_kcal?: number | null
          day?: string
          hrv_ms?: number | null
          resting_hr?: number | null
          sleep_min?: number | null
          source?: string
          steps?: number | null
          updated_at?: string
          user_id?: string
          weight_kg?: number | null
        }
        Relationships: []
      }
      health_tokens: {
        Row: {
          created_at: string
          last_used_at: string | null
          token_hash: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          last_used_at?: string | null
          token_hash: string
          user_id?: string
        }
        Update: {
          created_at?: string
          last_used_at?: string | null
          token_hash?: string
          user_id?: string
        }
        Relationships: []
      }
      lab_analytes: {
        Row: {
          category: Database["public"]["Enums"]["lab_category"]
          code: string
          created_at: string
          description: string | null
          digits: number
          id: number
          name: string
          ref_high_f: number | null
          ref_high_m: number | null
          ref_low_f: number | null
          ref_low_m: number | null
          sort_order: number
          unit: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: Database["public"]["Enums"]["lab_category"]
          code: string
          created_at?: string
          description?: string | null
          digits?: number
          id?: number
          name: string
          ref_high_f?: number | null
          ref_high_m?: number | null
          ref_low_f?: number | null
          ref_low_m?: number | null
          sort_order?: number
          unit?: string | null
          user_id?: string | null
        }
        Update: {
          category?: Database["public"]["Enums"]["lab_category"]
          code?: string
          created_at?: string
          description?: string | null
          digits?: number
          id?: number
          name?: string
          ref_high_f?: number | null
          ref_high_m?: number | null
          ref_low_f?: number | null
          ref_low_m?: number | null
          sort_order?: number
          unit?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
      lab_reports: {
        Row: {
          created_at: string
          fasting: boolean | null
          id: string
          lab_name: string | null
          notes: string | null
          raw_payload: Json | null
          report_date: string
          source: Database["public"]["Enums"]["data_source"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fasting?: boolean | null
          id?: string
          lab_name?: string | null
          notes?: string | null
          raw_payload?: Json | null
          report_date: string
          source?: Database["public"]["Enums"]["data_source"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          fasting?: boolean | null
          id?: string
          lab_name?: string | null
          notes?: string | null
          raw_payload?: Json | null
          report_date?: string
          source?: Database["public"]["Enums"]["data_source"]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      lab_results: {
        Row: {
          analyte_id: number
          created_at: string
          id: string
          note: string | null
          ref_high: number | null
          ref_low: number | null
          report_id: string
          unit: string | null
          updated_at: string
          user_id: string
          value: number | null
          value_text: string | null
        }
        ComputedFields: never
        Insert: {
          analyte_id: number
          created_at?: string
          id?: string
          note?: string | null
          ref_high?: number | null
          ref_low?: number | null
          report_id: string
          unit?: string | null
          updated_at?: string
          user_id?: string
          value?: number | null
          value_text?: string | null
        }
        Update: {
          analyte_id?: number
          created_at?: string
          id?: string
          note?: string | null
          ref_high?: number | null
          ref_low?: number | null
          report_id?: string
          unit?: string | null
          updated_at?: string
          user_id?: string
          value?: number | null
          value_text?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lab_results_analyte_id_fkey"
            columns: ["analyte_id"]
            isOneToOne: false
            referencedRelation: "lab_analytes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "lab_results_analyte_id_fkey"
            columns: ["analyte_id"]
            isOneToOne: false
            referencedRelation: "v_lab_results"
            referencedColumns: ["analyte_id"]
          },
          {
            foreignKeyName: "lab_results_report_id_user_id_fkey"
            columns: ["report_id", "user_id"]
            isOneToOne: false
            referencedRelation: "lab_reports"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      meal_items: {
        Row: {
          alternative_group: number | null
          carbs_g: number | null
          created_at: string
          fat_g: number | null
          fiber_g: number | null
          food_name: string
          id: string
          kcal: number | null
          meal_id: string
          notes: string | null
          protein_g: number | null
          quantity: number | null
          sort_order: number
          unit: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alternative_group?: number | null
          carbs_g?: number | null
          created_at?: string
          fat_g?: number | null
          fiber_g?: number | null
          food_name: string
          id?: string
          kcal?: number | null
          meal_id: string
          notes?: string | null
          protein_g?: number | null
          quantity?: number | null
          sort_order?: number
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          alternative_group?: number | null
          carbs_g?: number | null
          created_at?: string
          fat_g?: number | null
          fiber_g?: number | null
          food_name?: string
          id?: string
          kcal?: number | null
          meal_id?: string
          notes?: string | null
          protein_g?: number | null
          quantity?: number | null
          sort_order?: number
          unit?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_items_meal_id_user_id_fkey"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      meal_logs: {
        Row: {
          created_at: string
          id: string
          log_date: string
          meal_id: string
          notes: string | null
          status: Database["public"]["Enums"]["meal_log_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          log_date?: string
          meal_id: string
          notes?: string | null
          status?: Database["public"]["Enums"]["meal_log_status"]
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          log_date?: string
          meal_id?: string
          notes?: string | null
          status?: Database["public"]["Enums"]["meal_log_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_logs_meal_id_user_id_fkey"
            columns: ["meal_id", "user_id"]
            isOneToOne: false
            referencedRelation: "meals"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      meals: {
        Row: {
          alternatives: NonNullable<Json>
          created_at: string
          day_id: string
          id: string
          label: string | null
          notes: string | null
          slot: Database["public"]["Enums"]["meal_slot"]
          sort_order: number
          time_hint: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alternatives?: NonNullable<Json>
          created_at?: string
          day_id: string
          id?: string
          label?: string | null
          notes?: string | null
          slot: Database["public"]["Enums"]["meal_slot"]
          sort_order?: number
          time_hint?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          alternatives?: NonNullable<Json>
          created_at?: string
          day_id?: string
          id?: string
          label?: string | null
          notes?: string | null
          slot?: Database["public"]["Enums"]["meal_slot"]
          sort_order?: number
          time_hint?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meals_day_id_user_id_fkey"
            columns: ["day_id", "user_id"]
            isOneToOne: false
            referencedRelation: "diet_days"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "meals_day_id_user_id_fkey"
            columns: ["day_id", "user_id"]
            isOneToOne: false
            referencedRelation: "v_diet_day_totals"
            referencedColumns: ["day_id", "user_id"]
          },
        ]
      }
      measurement_sites: {
        Row: {
          code: string
          created_at: string
          description: string | null
          id: number
          is_bilateral: boolean
          label: string
          sort_order: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          description?: string | null
          id?: number
          is_bilateral?: boolean
          label: string
          sort_order?: number
          user_id?: string | null
        }
        Update: {
          code?: string
          created_at?: string
          description?: string | null
          id?: number
          is_bilateral?: boolean
          label?: string
          sort_order?: number
          user_id?: string | null
        }
        Relationships: []
      }
      medical_reports: {
        Row: {
          conclusion: string | null
          created_at: string
          facility: string | null
          findings: string[]
          id: string
          kind: Database["public"]["Enums"]["medical_report_kind"]
          measurements: NonNullable<Json>
          next_check_date: string | null
          notes: string | null
          outcome: Database["public"]["Enums"]["medical_outcome"]
          physician: string | null
          raw_payload: Json | null
          recommendations: string[]
          report_date: string
          source: Database["public"]["Enums"]["data_source"]
          summary: string | null
          title: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          conclusion?: string | null
          created_at?: string
          facility?: string | null
          findings?: string[]
          id?: string
          kind?: Database["public"]["Enums"]["medical_report_kind"]
          measurements?: NonNullable<Json>
          next_check_date?: string | null
          notes?: string | null
          outcome?: Database["public"]["Enums"]["medical_outcome"]
          physician?: string | null
          raw_payload?: Json | null
          recommendations?: string[]
          report_date: string
          source?: Database["public"]["Enums"]["data_source"]
          summary?: string | null
          title: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          conclusion?: string | null
          created_at?: string
          facility?: string | null
          findings?: string[]
          id?: string
          kind?: Database["public"]["Enums"]["medical_report_kind"]
          measurements?: NonNullable<Json>
          next_check_date?: string | null
          notes?: string | null
          outcome?: Database["public"]["Enums"]["medical_outcome"]
          physician?: string | null
          raw_payload?: Json | null
          recommendations?: string[]
          report_date?: string
          source?: Database["public"]["Enums"]["data_source"]
          summary?: string | null
          title?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mental_daily_logs: {
        Row: {
          anxiety_score: number | null
          caffeine_mg: number | null
          created_at: string
          dominant_state: string
          energy_score: number | null
          evening_unload: string | null
          gratitude_or_win: string | null
          log_date: string
          mental_clarity: number | null
          mood_score: number | null
          rumination_score: number | null
          social_battery: number | null
          source_app: string
          stress_score: number | null
          triggers: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anxiety_score?: number | null
          caffeine_mg?: number | null
          created_at?: string
          dominant_state?: string
          energy_score?: number | null
          evening_unload?: string | null
          gratitude_or_win?: string | null
          log_date?: string
          mental_clarity?: number | null
          mood_score?: number | null
          rumination_score?: number | null
          social_battery?: number | null
          source_app?: string
          stress_score?: number | null
          triggers?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          anxiety_score?: number | null
          caffeine_mg?: number | null
          created_at?: string
          dominant_state?: string
          energy_score?: number | null
          evening_unload?: string | null
          gratitude_or_win?: string | null
          log_date?: string
          mental_clarity?: number | null
          mood_score?: number | null
          rumination_score?: number | null
          social_battery?: number | null
          source_app?: string
          stress_score?: number | null
          triggers?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      mind_regulation_sessions: {
        Row: {
          anxiety_after: number | null
          anxiety_before: number | null
          completed_at: string
          duration_sec: number
          id: string
          notes: string | null
          protocol: string
          source_app: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          anxiety_after?: number | null
          anxiety_before?: number | null
          completed_at?: string
          duration_sec: number
          id?: string
          notes?: string | null
          protocol: string
          source_app?: string
          user_id?: string
        }
        Update: {
          anxiety_after?: number | null
          anxiety_before?: number | null
          completed_at?: string
          duration_sec?: number
          id?: string
          notes?: string | null
          protocol?: string
          source_app?: string
          user_id?: string
        }
        Relationships: []
      }
      nutrition_custom_foods: {
        Row: {
          barcode: string | null
          brand: string | null
          carbs_100g: number
          created_at: string
          fat_100g: number
          fiber_100g: number
          id: string
          kcal_100g: number
          name: string
          protein_100g: number
          serving_g: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          barcode?: string | null
          brand?: string | null
          carbs_100g?: number
          created_at?: string
          fat_100g?: number
          fiber_100g?: number
          id?: string
          kcal_100g?: number
          name: string
          protein_100g?: number
          serving_g?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          barcode?: string | null
          brand?: string | null
          carbs_100g?: number
          created_at?: string
          fat_100g?: number
          fiber_100g?: number
          id?: string
          kcal_100g?: number
          name?: string
          protein_100g?: number
          serving_g?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      nutrition_hydration_logs: {
        Row: {
          caffeine_mg: number
          electrolytes_taken: boolean
          last_caffeine_hour: number | null
          log_date: string
          updated_at: string
          user_id: string
          water_ml: number
        }
        ComputedFields: never
        Insert: {
          caffeine_mg?: number
          electrolytes_taken?: boolean
          last_caffeine_hour?: number | null
          log_date: string
          updated_at?: string
          user_id?: string
          water_ml?: number
        }
        Update: {
          caffeine_mg?: number
          electrolytes_taken?: boolean
          last_caffeine_hour?: number | null
          log_date?: string
          updated_at?: string
          user_id?: string
          water_ml?: number
        }
        Relationships: []
      }
      nutrition_saved_meals: {
        Row: {
          created_at: string
          id: string
          items: NonNullable<Json>
          title: string
          total_kcal: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          title: string
          total_kcal?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          items?: NonNullable<Json>
          title?: string
          total_kcal?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          activity_level: Database["public"]["Enums"]["activity_level"]
          birth_date: string | null
          checkin_cadence_days: number
          created_at: string
          cycle_last_start: string | null
          cycle_length_days: number
          cycle_tracking_enabled: boolean
          display_name: string | null
          experience_mode: string
          goal: string | null
          goals_start_date: string | null
          height_cm: number | null
          id: string
          last_backup_at: string | null
          sex: Database["public"]["Enums"]["sex_type"] | null
          target_date: string | null
          target_fat_pct: number | null
          target_ffm_kg: number | null
          target_waist_cm: number | null
          target_weight_kg: number | null
          training_phase: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          activity_level?: Database["public"]["Enums"]["activity_level"]
          birth_date?: string | null
          checkin_cadence_days?: number
          created_at?: string
          cycle_last_start?: string | null
          cycle_length_days?: number
          cycle_tracking_enabled?: boolean
          display_name?: string | null
          experience_mode?: string
          goal?: string | null
          goals_start_date?: string | null
          height_cm?: number | null
          id: string
          last_backup_at?: string | null
          sex?: Database["public"]["Enums"]["sex_type"] | null
          target_date?: string | null
          target_fat_pct?: number | null
          target_ffm_kg?: number | null
          target_waist_cm?: number | null
          target_weight_kg?: number | null
          training_phase?: string
          updated_at?: string
        }
        Update: {
          activity_level?: Database["public"]["Enums"]["activity_level"]
          birth_date?: string | null
          checkin_cadence_days?: number
          created_at?: string
          cycle_last_start?: string | null
          cycle_length_days?: number
          cycle_tracking_enabled?: boolean
          display_name?: string | null
          experience_mode?: string
          goal?: string | null
          goals_start_date?: string | null
          height_cm?: number | null
          id?: string
          last_backup_at?: string | null
          sex?: Database["public"]["Enums"]["sex_type"] | null
          target_date?: string | null
          target_fat_pct?: number | null
          target_ffm_kg?: number | null
          target_waist_cm?: number | null
          target_weight_kg?: number | null
          training_phase?: string
          updated_at?: string
        }
        Relationships: []
      }
      progress_photos: {
        Row: {
          angle: string
          category: string
          created_at: string
          id: string
          notes: string | null
          photo_date: string
          storage_path: string
          thumb_path: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          angle?: string
          category: string
          created_at?: string
          id?: string
          notes?: string | null
          photo_date?: string
          storage_path: string
          thumb_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          angle?: string
          category?: string
          created_at?: string
          id?: string
          notes?: string | null
          photo_date?: string
          storage_path?: string
          thumb_path?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          device: string | null
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          device?: string | null
          endpoint: string
          id?: string
          p256dh: string
          user_id?: string
        }
        Update: {
          auth?: string
          created_at?: string
          device?: string | null
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      reminder_preferences: {
        Row: {
          checkin_due: boolean
          skincare_hour: number
          skincare_pm: boolean
          supplements_evening: boolean
          supplements_hour: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checkin_due?: boolean
          skincare_hour?: number
          skincare_pm?: boolean
          supplements_evening?: boolean
          supplements_hour?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          checkin_due?: boolean
          skincare_hour?: number
          skincare_pm?: boolean
          supplements_evening?: boolean
          supplements_hour?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      rest_timers: {
        Row: {
          created_at: string
          fire_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          fire_at: string
          id: string
          user_id?: string
        }
        Update: {
          created_at?: string
          fire_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      skincare_logs: {
        Row: {
          am_done: boolean
          breakout: boolean
          created_at: string
          id: string
          irritation: boolean
          log_date: string
          notes: string | null
          pm_done: boolean
          skin_feel: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          am_done?: boolean
          breakout?: boolean
          created_at?: string
          id?: string
          irritation?: boolean
          log_date?: string
          notes?: string | null
          pm_done?: boolean
          skin_feel?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          am_done?: boolean
          breakout?: boolean
          created_at?: string
          id?: string
          irritation?: boolean
          log_date?: string
          notes?: string | null
          pm_done?: boolean
          skin_feel?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      skincare_products: {
        Row: {
          actives: string[]
          brand: string | null
          category: string
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          opened_at: string | null
          pao_months: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          actives?: string[]
          brand?: string | null
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          opened_at?: string | null
          pao_months?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          actives?: string[]
          brand?: string | null
          category?: string
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          opened_at?: string | null
          pao_months?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      skincare_routine_steps: {
        Row: {
          created_at: string
          custom_label: string | null
          frequency: string
          id: string
          notes: string | null
          product_id: string | null
          routine_id: string
          step_order: number
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_label?: string | null
          frequency?: string
          id?: string
          notes?: string | null
          product_id?: string | null
          routine_id: string
          step_order?: number
          user_id?: string
        }
        Update: {
          created_at?: string
          custom_label?: string | null
          frequency?: string
          id?: string
          notes?: string | null
          product_id?: string | null
          routine_id?: string
          step_order?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "skincare_routine_steps_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "skincare_products"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "skincare_routine_steps_routine_id_fkey"
            columns: ["routine_id"]
            isOneToOne: false
            referencedRelation: "skincare_routines"
            referencedColumns: ["id"]
          },
        ]
      }
      skincare_routines: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          slot: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          slot: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          slot?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      supplement_logs: {
        Row: {
          created_at: string
          id: string
          log_date: string
          supplement_id: string
          taken: boolean
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          log_date?: string
          supplement_id: string
          taken?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          id?: string
          log_date?: string
          supplement_id?: string
          taken?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "supplement_logs_supplement_id_user_id_fkey"
            columns: ["supplement_id", "user_id"]
            isOneToOne: false
            referencedRelation: "supplements"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      supplements: {
        Row: {
          brand: string | null
          created_at: string
          days_per_week: number | null
          dose_label: string | null
          end_date: string | null
          form: string
          frequency: string
          id: string
          ingredients: NonNullable<Json>
          is_active: boolean
          name: string
          notes: string | null
          purpose: string | null
          raw_payload: Json | null
          servings_per_day: number
          servings_per_pack: number | null
          servings_remaining: number | null
          sort_order: number
          source: Database["public"]["Enums"]["data_source"]
          start_date: string | null
          timing: string[]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          brand?: string | null
          created_at?: string
          days_per_week?: number | null
          dose_label?: string | null
          end_date?: string | null
          form?: string
          frequency?: string
          id?: string
          ingredients?: NonNullable<Json>
          is_active?: boolean
          name: string
          notes?: string | null
          purpose?: string | null
          raw_payload?: Json | null
          servings_per_day?: number
          servings_per_pack?: number | null
          servings_remaining?: number | null
          sort_order?: number
          source?: Database["public"]["Enums"]["data_source"]
          start_date?: string | null
          timing?: string[]
          updated_at?: string
          user_id?: string
        }
        Update: {
          brand?: string | null
          created_at?: string
          days_per_week?: number | null
          dose_label?: string | null
          end_date?: string | null
          form?: string
          frequency?: string
          id?: string
          ingredients?: NonNullable<Json>
          is_active?: boolean
          name?: string
          notes?: string | null
          purpose?: string | null
          raw_payload?: Json | null
          servings_per_day?: number
          servings_per_pack?: number | null
          servings_remaining?: number | null
          sort_order?: number
          source?: Database["public"]["Enums"]["data_source"]
          start_date?: string | null
          timing?: string[]
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      thought_journal_entries: {
        Row: {
          balanced_reframe: string | null
          category: string
          created_at: string
          distortion_tag: string | null
          evidence_against: string | null
          evidence_for: string | null
          external_id: string | null
          id: string
          intensity_after: number | null
          intensity_before: number | null
          linked_context: string | null
          next_micro_action: string | null
          source_app: string
          status: string
          thought_text: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          balanced_reframe?: string | null
          category?: string
          created_at?: string
          distortion_tag?: string | null
          evidence_against?: string | null
          evidence_for?: string | null
          external_id?: string | null
          id?: string
          intensity_after?: number | null
          intensity_before?: number | null
          linked_context?: string | null
          next_micro_action?: string | null
          source_app?: string
          status?: string
          thought_text: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          balanced_reframe?: string | null
          category?: string
          created_at?: string
          distortion_tag?: string | null
          evidence_against?: string | null
          evidence_for?: string | null
          external_id?: string | null
          id?: string
          intensity_after?: number | null
          intensity_before?: number | null
          linked_context?: string | null
          next_micro_action?: string | null
          source_app?: string
          status?: string
          thought_text?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      training_days: {
        Row: {
          created_at: string
          day_of_week: number | null
          focus: string | null
          id: string
          label: string
          plan_id: string
          sort_order: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          day_of_week?: number | null
          focus?: string | null
          id?: string
          label: string
          plan_id: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          day_of_week?: number | null
          focus?: string | null
          id?: string
          label?: string
          plan_id?: string
          sort_order?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_days_plan_id_user_id_fkey"
            columns: ["plan_id", "user_id"]
            isOneToOne: false
            referencedRelation: "training_plans"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      training_exercises: {
        Row: {
          alternatives: NonNullable<Json>
          created_at: string
          day_id: string
          duration_min: number | null
          exercise_code: string
          id: string
          load_kg: number | null
          muscle_primary: string | null
          muscles_secondary: string[]
          name: string
          notes: string | null
          pattern: string | null
          reps_max: number | null
          reps_min: number | null
          rest_seconds: number | null
          set_scheme: Json | null
          sets: number | null
          sort_order: number
          superset_group: number | null
          target_rir: number | null
          technique: string
          tempo: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          alternatives?: NonNullable<Json>
          created_at?: string
          day_id: string
          duration_min?: number | null
          exercise_code: string
          id?: string
          load_kg?: number | null
          muscle_primary?: string | null
          muscles_secondary?: string[]
          name: string
          notes?: string | null
          pattern?: string | null
          reps_max?: number | null
          reps_min?: number | null
          rest_seconds?: number | null
          set_scheme?: Json | null
          sets?: number | null
          sort_order?: number
          superset_group?: number | null
          target_rir?: number | null
          technique?: string
          tempo?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          alternatives?: NonNullable<Json>
          created_at?: string
          day_id?: string
          duration_min?: number | null
          exercise_code?: string
          id?: string
          load_kg?: number | null
          muscle_primary?: string | null
          muscles_secondary?: string[]
          name?: string
          notes?: string | null
          pattern?: string | null
          reps_max?: number | null
          reps_min?: number | null
          rest_seconds?: number | null
          set_scheme?: Json | null
          sets?: number | null
          sort_order?: number
          superset_group?: number | null
          target_rir?: number | null
          technique?: string
          tempo?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "training_exercises_day_id_user_id_fkey"
            columns: ["day_id", "user_id"]
            isOneToOne: false
            referencedRelation: "training_days"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      training_mesocycles: {
        Row: {
          created_at: string
          deload_week: number | null
          end_date: string | null
          goal: string
          id: string
          name: string
          notes: string | null
          plan_id: string | null
          start_date: string
          status: string
          updated_at: string
          user_id: string
          weeks_total: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          deload_week?: number | null
          end_date?: string | null
          goal?: string
          id?: string
          name: string
          notes?: string | null
          plan_id?: string | null
          start_date: string
          status?: string
          updated_at?: string
          user_id?: string
          weeks_total?: number
        }
        Update: {
          created_at?: string
          deload_week?: number | null
          end_date?: string | null
          goal?: string
          id?: string
          name?: string
          notes?: string | null
          plan_id?: string | null
          start_date?: string
          status?: string
          updated_at?: string
          user_id?: string
          weeks_total?: number
        }
        Relationships: [
          {
            foreignKeyName: "training_mesocycles_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "training_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      training_plans: {
        Row: {
          coach: string | null
          created_at: string
          days_per_week: number | null
          goal: string
          id: string
          is_active: boolean
          name: string
          notes: string | null
          raw_payload: Json | null
          source: Database["public"]["Enums"]["data_source"]
          split: string | null
          updated_at: string
          user_id: string
          valid_from: string | null
          valid_to: string | null
        }
        ComputedFields: never
        Insert: {
          coach?: string | null
          created_at?: string
          days_per_week?: number | null
          goal?: string
          id?: string
          is_active?: boolean
          name: string
          notes?: string | null
          raw_payload?: Json | null
          source?: Database["public"]["Enums"]["data_source"]
          split?: string | null
          updated_at?: string
          user_id?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Update: {
          coach?: string | null
          created_at?: string
          days_per_week?: number | null
          goal?: string
          id?: string
          is_active?: boolean
          name?: string
          notes?: string | null
          raw_payload?: Json | null
          source?: Database["public"]["Enums"]["data_source"]
          split?: string | null
          updated_at?: string
          user_id?: string
          valid_from?: string | null
          valid_to?: string | null
        }
        Relationships: []
      }
      wellbeing_checkins: {
        Row: {
          checkin_date: string
          context_tags: string[]
          created_at: string
          diet_score: number | null
          energy_score: number | null
          id: string
          mood_trend: string
          notes: string | null
          sleep_score: number | null
          stress_score: number | null
          training_score: number | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          checkin_date?: string
          context_tags?: string[]
          created_at?: string
          diet_score?: number | null
          energy_score?: number | null
          id?: string
          mood_trend?: string
          notes?: string | null
          sleep_score?: number | null
          stress_score?: number | null
          training_score?: number | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          checkin_date?: string
          context_tags?: string[]
          created_at?: string
          diet_score?: number | null
          energy_score?: number | null
          id?: string
          mood_trend?: string
          notes?: string | null
          sleep_score?: number | null
          stress_score?: number | null
          training_score?: number | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      workouts: {
        Row: {
          activity_type: string
          apple_health_synced_at: string | null
          created_at: string
          duration_min: number | null
          ended_at: string | null
          est_active_kcal: number | null
          exercises: NonNullable<Json>
          id: string
          is_deload: boolean
          notes: string | null
          plan_day_id: string | null
          plan_id: string | null
          session_rpe: number | null
          source: Database["public"]["Enums"]["data_source"]
          started_at: string | null
          summary: NonNullable<Json>
          title: string
          total_sets: number
          total_volume: number
          updated_at: string
          user_id: string
          workout_date: string
        }
        ComputedFields: never
        Insert: {
          activity_type?: string
          apple_health_synced_at?: string | null
          created_at?: string
          duration_min?: number | null
          ended_at?: string | null
          est_active_kcal?: number | null
          exercises?: NonNullable<Json>
          id?: string
          is_deload?: boolean
          notes?: string | null
          plan_day_id?: string | null
          plan_id?: string | null
          session_rpe?: number | null
          source?: Database["public"]["Enums"]["data_source"]
          started_at?: string | null
          summary?: NonNullable<Json>
          title?: string
          total_sets?: number
          total_volume?: number
          updated_at?: string
          user_id?: string
          workout_date: string
        }
        Update: {
          activity_type?: string
          apple_health_synced_at?: string | null
          created_at?: string
          duration_min?: number | null
          ended_at?: string | null
          est_active_kcal?: number | null
          exercises?: NonNullable<Json>
          id?: string
          is_deload?: boolean
          notes?: string | null
          plan_day_id?: string | null
          plan_id?: string | null
          session_rpe?: number | null
          source?: Database["public"]["Enums"]["data_source"]
          started_at?: string | null
          summary?: NonNullable<Json>
          title?: string
          total_sets?: number
          total_volume?: number
          updated_at?: string
          user_id?: string
          workout_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "workouts_plan_day_id_user_id_fkey"
            columns: ["plan_day_id", "user_id"]
            isOneToOne: false
            referencedRelation: "training_days"
            referencedColumns: ["id", "user_id"]
          },
          {
            foreignKeyName: "workouts_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "training_plans"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      v_checkups: {
        Row: {
          abdomen_cm: number | null
          all_sites: Json | null
          arm_cm: number | null
          bia_extra: Json | null
          bmi: number | null
          bmr_kcal: number | null
          bone_mass_kg: number | null
          checkup_date: string | null
          chest_cm: number | null
          days_since_prev: number | null
          fat_mass_kg: number | null
          fat_mass_pct: number | null
          ffm_kg: number | null
          ffmi: number | null
          ffmi_normalized: number | null
          height_cm: number | null
          hips_cm: number | null
          id: string | null
          lean_mass_kg: number | null
          lean_mass_pct: number | null
          metabolic_age: number | null
          muscle_mass_kg: number | null
          notes: string | null
          phase_angle_deg: number | null
          professional: string | null
          protocol_id: string | null
          protocol_name: string | null
          source: Database["public"]["Enums"]["data_source"] | null
          tbw_kg: number | null
          thigh_cm: number | null
          total_body_water_pct: number | null
          user_id: string | null
          visceral_fat: number | null
          visit_number: number | null
          waist_cm: number | null
          waist_to_abdomen: number | null
          waist_to_height: number | null
          waist_to_hip: number | null
          weight_kg: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_circumference_series: {
        Row: {
          checkup_date: string | null
          side: Database["public"]["Enums"]["body_side"] | null
          site_code: string | null
          site_label: string | null
          sort_order: number | null
          user_id: string | null
          value_cm: number | null
        }
        ComputedFields: never
        Relationships: []
      }
      v_diet_day_totals: {
        Row: {
          carbs_g: number | null
          day_id: string | null
          day_label: string | null
          day_of_week: number | null
          fat_g: number | null
          fiber_g: number | null
          kcal: number | null
          meals_count: number | null
          plan_id: string | null
          protein_g: number | null
          user_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "diet_days_plan_id_user_id_fkey"
            columns: ["plan_id", "user_id"]
            isOneToOne: false
            referencedRelation: "diet_plans"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
      v_lab_results: {
        Row: {
          analyte_id: number | null
          category: Database["public"]["Enums"]["lab_category"] | null
          code: string | null
          digits: number | null
          fasting: boolean | null
          flag: Database["public"]["Enums"]["lab_flag"] | null
          id: string | null
          lab_name: string | null
          name: string | null
          note: string | null
          ref_from_lab: boolean | null
          ref_high: number | null
          ref_low: number | null
          report_date: string | null
          report_id: string | null
          sort_order: number | null
          unit: string | null
          user_id: string | null
          value: number | null
          value_text: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "lab_results_report_id_user_id_fkey"
            columns: ["report_id", "user_id"]
            isOneToOne: false
            referencedRelation: "lab_reports"
            referencedColumns: ["id", "user_id"]
          },
        ]
      }
    }
    Functions: {
      _health_num: { Args: { t: string }; Returns: number }
      _health_sleep_min: { Args: { t: string }; Returns: number }
      ack_synced_workouts: {
        Args: { p_ids: string[]; p_token: string }
        Returns: number
      }
      compact_exercises: { Args: { p: Json }; Returns: Json }
      consume_rest_timer: { Args: { p_id: string }; Returns: boolean }
      drop_push_subscription: {
        Args: { p_endpoint: string }
        Returns: undefined
      }
      generate_health_token: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      import_checkups: { Args: { p: Json }; Returns: string[] }
      import_diet_plan: { Args: { p: Json }; Returns: string }
      import_lab_reports: { Args: { p: Json }; Returns: string[] }
      import_medical_reports: { Args: { p: Json }; Returns: string[] }
      import_skincare_routine: { Args: { p: Json }; Returns: Json }
      import_supplements: { Args: { p: Json }; Returns: string[] }
      import_training: { Args: { p: Json }; Returns: Json }
      ingest_health: {
        Args: {
          p_active_kcal?: string
          p_date?: string
          p_hrv?: string
          p_resting_hr?: string
          p_sleep_hours?: string
          p_steps?: string
          p_token: string
          p_weight_kg?: string
        }
        Returns: Json
      }
      jsonb_text_array: { Args: { j: Json }; Returns: string[] }
      mark_workout_apple_synced: { Args: { p_id: string }; Returns: boolean }
      mfa_satisfied: { Args: Record<PropertyKey, never>; Returns: boolean }
      normalize_code: { Args: { t: string }; Returns: string }
      pull_unsynced_workouts: {
        Args: { p_days?: number; p_token: string }
        Returns: Json
      }
      save_checkup: { Args: { p: Json }; Returns: string }
      save_training_plan: { Args: { p: Json }; Returns: string }
      save_workout: { Args: { p: Json }; Returns: string }
      schedule_rest_timer: {
        Args: { p_fire_at: string; p_id: string }
        Returns: undefined
      }
      upsert_checkup: { Args: { p: Json }; Returns: string }
      workout_summary: { Args: { p: Json }; Returns: Json }
    }
    Enums: {
      activity_level:
        | "sedentary"
        | "light"
        | "moderate"
        | "active"
        | "very_active"
      body_side: "none" | "left" | "right"
      data_source: "manual" | "ai_import" | "sheet_import"
      import_kind:
        | "checkup"
        | "diet"
        | "lab"
        | "medical"
        | "supplement"
        | "training"
        | "skincare"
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
      sex_type: "male" | "female"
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
      activity_level: [
        "sedentary",
        "light",
        "moderate",
        "active",
        "very_active",
      ],
      body_side: ["none", "left", "right"],
      data_source: ["manual", "ai_import", "sheet_import"],
      import_kind: [
        "checkup",
        "diet",
        "lab",
        "medical",
        "supplement",
        "training",
        "skincare",
      ],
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
      sex_type: ["male", "female"],
    },
  },
} as const
