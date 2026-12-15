export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5";
  };
  public: {
    Tables: {
      achievements: {
        Row: {
          code: string;
          description: string;
          icon: string;
          sort: number;
          title: string;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          description: string;
          icon: string;
          sort?: number;
          title: string;
          xp?: number;
        };
        Update: {
          code?: string;
          description?: string;
          icon?: string;
          sort?: number;
          title?: string;
          xp?: number;
        };
        Relationships: [];
      };
      ai_study_logs: {
        Row: {
          answer: string;
          conversation_id: string | null;
          created_at: string;
          crisis_level: string;
          id: string;
          model: string;
          question: string;
          retrieved_refs: NonNullable<Json>;
          stripped_refs: NonNullable<Json>;
          tradition: Database["public"]["Enums"]["tradition"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: string;
          conversation_id?: string | null;
          created_at?: string;
          crisis_level: string;
          id?: string;
          model: string;
          question: string;
          retrieved_refs?: NonNullable<Json>;
          stripped_refs?: NonNullable<Json>;
          tradition: Database["public"]["Enums"]["tradition"];
          user_id: string;
        };
        Update: {
          answer?: string;
          conversation_id?: string | null;
          created_at?: string;
          crisis_level?: string;
          id?: string;
          model?: string;
          question?: string;
          retrieved_refs?: NonNullable<Json>;
          stripped_refs?: NonNullable<Json>;
          tradition?: Database["public"]["Enums"]["tradition"];
          user_id?: string;
        };
        Relationships: [];
      };
      ai_usage: {
        Row: {
          count: number;
          kind: string;
          usage_date: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          count?: number;
          kind: string;
          usage_date: string;
          user_id: string;
        };
        Update: {
          count?: number;
          kind?: string;
          usage_date?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      analytics_events: {
        Row: {
          created_at: string;
          event: string;
          id: string;
          props: NonNullable<Json>;
          user_id: string;
          variant_screen1: string | null;
          variant_screen10: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          event: string;
          id?: string;
          props?: NonNullable<Json>;
          user_id: string;
          variant_screen1?: string | null;
          variant_screen10?: string | null;
        };
        Update: {
          created_at?: string;
          event?: string;
          id?: string;
          props?: NonNullable<Json>;
          user_id?: string;
          variant_screen1?: string | null;
          variant_screen10?: string | null;
        };
        Relationships: [];
      };
      apple_sign_in_tokens: {
        Row: {
          created_at: string;
          refresh_token: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          refresh_token: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          refresh_token?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      audio_progress: {
        Row: {
          completed: boolean;
          position_seconds: number;
          track_id: string;
          updated_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed?: boolean;
          position_seconds?: number;
          track_id: string;
          updated_at?: string;
          user_id: string;
        };
        Update: {
          completed?: boolean;
          position_seconds?: number;
          track_id?: string;
          updated_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audio_progress_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: false;
            referencedRelation: "audio_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      audio_track_media: {
        Row: {
          external_url: string | null;
          storage_path: string | null;
          track_id: string;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          external_url?: string | null;
          storage_path?: string | null;
          track_id: string;
          updated_at?: string;
        };
        Update: {
          external_url?: string | null;
          storage_path?: string | null;
          track_id?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "audio_track_media_track_id_fkey";
            columns: ["track_id"];
            isOneToOne: true;
            referencedRelation: "audio_tracks";
            referencedColumns: ["id"];
          },
        ];
      };
      audio_tracks: {
        Row: {
          ai_voice: boolean;
          category: string;
          created_at: string;
          duration_seconds: number;
          id: string;
          is_premium: boolean;
          narrator: string | null;
          published: boolean;
          sort: number;
          subtitle: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          ai_voice?: boolean;
          category: string;
          created_at?: string;
          duration_seconds?: number;
          id?: string;
          is_premium?: boolean;
          narrator?: string | null;
          published?: boolean;
          sort?: number;
          subtitle?: string | null;
          title: string;
        };
        Update: {
          ai_voice?: boolean;
          category?: string;
          created_at?: string;
          duration_seconds?: number;
          id?: string;
          is_premium?: boolean;
          narrator?: string | null;
          published?: boolean;
          sort?: number;
          subtitle?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      bible_versions: {
        Row: {
          abbreviation: string;
          api_bible_id: string | null;
          created_at: string;
          id: string;
          is_public_domain: boolean;
          language: string;
          license_notes: string;
          name: string;
        };
        ComputedFields: never;
        Insert: {
          abbreviation: string;
          api_bible_id?: string | null;
          created_at?: string;
          id?: string;
          is_public_domain?: boolean;
          language?: string;
          license_notes: string;
          name: string;
        };
        Update: {
          abbreviation?: string;
          api_bible_id?: string | null;
          created_at?: string;
          id?: string;
          is_public_domain?: boolean;
          language?: string;
          license_notes?: string;
          name?: string;
        };
        Relationships: [];
      };
      bookmarks: {
        Row: {
          collection: string;
          created_at: string;
          id: string;
          note: string | null;
          user_id: string;
          verse_id: number;
        };
        ComputedFields: never;
        Insert: {
          collection?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          user_id: string;
          verse_id: number;
        };
        Update: {
          collection?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          user_id?: string;
          verse_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "bookmarks_verse_id_fkey";
            columns: ["verse_id"];
            isOneToOne: false;
            referencedRelation: "verses";
            referencedColumns: ["id"];
          },
        ];
      };
      challenge_days: {
        Row: {
          challenge_id: string;
          day_number: number;
          id: string;
          prayer: string | null;
          prompt: string | null;
          scripture_ref: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          day_number: number;
          id?: string;
          prayer?: string | null;
          prompt?: string | null;
          scripture_ref?: string | null;
          title: string;
        };
        Update: {
          challenge_id?: string;
          day_number?: number;
          id?: string;
          prayer?: string | null;
          prompt?: string | null;
          scripture_ref?: string | null;
          title?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenge_days_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
        ];
      };
      challenge_participants: {
        Row: {
          challenge_id: string;
          completed_at: string | null;
          joined_at: string;
          last_completed_day: number;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          challenge_id: string;
          completed_at?: string | null;
          joined_at?: string;
          last_completed_day?: number;
          user_id: string;
        };
        Update: {
          challenge_id?: string;
          completed_at?: string | null;
          joined_at?: string;
          last_completed_day?: number;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "challenge_participants_challenge_id_fkey";
            columns: ["challenge_id"];
            isOneToOne: false;
            referencedRelation: "challenges";
            referencedColumns: ["id"];
          },
        ];
      };
      challenges: {
        Row: {
          accent: string | null;
          created_at: string;
          day_count: number;
          description: string | null;
          id: string;
          is_active: boolean;
          slug: string;
          sort: number;
          subtitle: string | null;
          title: string;
        };
        ComputedFields: never;
        Insert: {
          accent?: string | null;
          created_at?: string;
          day_count?: number;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          slug: string;
          sort?: number;
          subtitle?: string | null;
          title: string;
        };
        Update: {
          accent?: string | null;
          created_at?: string;
          day_count?: number;
          description?: string | null;
          id?: string;
          is_active?: boolean;
          slug?: string;
          sort?: number;
          subtitle?: string | null;
          title?: string;
        };
        Relationships: [];
      };
      chapter_summaries: {
        Row: {
          book: string;
          chapter: number;
          created_at: string;
          summary: string;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          book: string;
          chapter: number;
          created_at?: string;
          summary: string;
          version_id: string;
        };
        Update: {
          book?: string;
          chapter?: number;
          created_at?: string;
          summary?: string;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "chapter_summaries_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "bible_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      churches: {
        Row: {
          created_at: string;
          id: string;
          name: string;
          region: string | null;
          verified: boolean;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          name: string;
          region?: string | null;
          verified?: boolean;
        };
        Update: {
          created_at?: string;
          id?: string;
          name?: string;
          region?: string | null;
          verified?: boolean;
        };
        Relationships: [];
      };
      content_removals: {
        Row: {
          item_id: string;
          kind: Database["public"]["Enums"]["reportable_kind"];
          removed_at: string;
          removed_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          item_id: string;
          kind: Database["public"]["Enums"]["reportable_kind"];
          removed_at?: string;
          removed_by?: string | null;
        };
        Update: {
          item_id?: string;
          kind?: Database["public"]["Enums"]["reportable_kind"];
          removed_at?: string;
          removed_by?: string | null;
        };
        Relationships: [];
      };
      content_reports: {
        Row: {
          created_at: string;
          id: string;
          item_id: string;
          kind: Database["public"]["Enums"]["reportable_kind"];
          note: string | null;
          reason: Database["public"]["Enums"]["report_reason"];
          reporter_id: string;
          resolution: Database["public"]["Enums"]["report_resolution"] | null;
          resolved_at: string | null;
          resolved_by: string | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          item_id: string;
          kind: Database["public"]["Enums"]["reportable_kind"];
          note?: string | null;
          reason: Database["public"]["Enums"]["report_reason"];
          reporter_id: string;
          resolution?: Database["public"]["Enums"]["report_resolution"] | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Update: {
          created_at?: string;
          id?: string;
          item_id?: string;
          kind?: Database["public"]["Enums"]["reportable_kind"];
          note?: string | null;
          reason?: Database["public"]["Enums"]["report_reason"];
          reporter_id?: string;
          resolution?: Database["public"]["Enums"]["report_resolution"] | null;
          resolved_at?: string | null;
          resolved_by?: string | null;
        };
        Relationships: [];
      };
      daily_activity: {
        Row: {
          activity_date: string;
          created_at: string;
          source: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          activity_date: string;
          created_at?: string;
          source?: string;
          user_id: string;
        };
        Update: {
          activity_date?: string;
          created_at?: string;
          source?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      daily_devotionals: {
        Row: {
          created_at: string;
          devo_date: string;
          prayer: string;
          reflection: string;
          user_id: string;
          verse_ref: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          devo_date: string;
          prayer: string;
          reflection: string;
          user_id: string;
          verse_ref: string;
        };
        Update: {
          created_at?: string;
          devo_date?: string;
          prayer?: string;
          reflection?: string;
          user_id?: string;
          verse_ref?: string;
        };
        Relationships: [];
      };
      entitlement_grants: {
        Row: {
          active: boolean;
          created_at: string;
          environment: string | null;
          expires_at: string | null;
          id: number;
          last_event_at: string;
          last_event_id: string | null;
          note: string | null;
          product_id: string | null;
          source: string;
          source_ref: string;
          store: string | null;
          trial_ends_at: string | null;
          updated_at: string;
          user_id: string;
          will_renew: boolean | null;
        };
        ComputedFields: never;
        Insert: {
          active: boolean;
          created_at?: string;
          environment?: string | null;
          expires_at?: string | null;
          id?: never;
          last_event_at?: string;
          last_event_id?: string | null;
          note?: string | null;
          product_id?: string | null;
          source: string;
          source_ref: string;
          store?: string | null;
          trial_ends_at?: string | null;
          updated_at?: string;
          user_id: string;
          will_renew?: boolean | null;
        };
        Update: {
          active?: boolean;
          created_at?: string;
          environment?: string | null;
          expires_at?: string | null;
          id?: never;
          last_event_at?: string;
          last_event_id?: string | null;
          note?: string | null;
          product_id?: string | null;
          source?: string;
          source_ref?: string;
          store?: string | null;
          trial_ends_at?: string | null;
          updated_at?: string;
          user_id?: string;
          will_renew?: boolean | null;
        };
        Relationships: [];
      };
      flagged_answers: {
        Row: {
          answer: string;
          created_at: string;
          id: string;
          log_id: string | null;
          question: string;
          reason: string | null;
          refs: NonNullable<Json>;
          resolved: boolean;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answer: string;
          created_at?: string;
          id?: string;
          log_id?: string | null;
          question: string;
          reason?: string | null;
          refs?: NonNullable<Json>;
          resolved?: boolean;
          user_id: string;
        };
        Update: {
          answer?: string;
          created_at?: string;
          id?: string;
          log_id?: string | null;
          question?: string;
          reason?: string | null;
          refs?: NonNullable<Json>;
          resolved?: boolean;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "flagged_answers_log_id_fkey";
            columns: ["log_id"];
            isOneToOne: false;
            referencedRelation: "ai_study_logs";
            referencedColumns: ["id"];
          },
        ];
      };
      global_prayer_prayed: {
        Row: {
          created_at: string;
          prayer_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          prayer_id: string;
          user_id: string;
        };
        Update: {
          created_at?: string;
          prayer_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "global_prayer_prayed_prayer_id_fkey";
            columns: ["prayer_id"];
            isOneToOne: false;
            referencedRelation: "global_prayers";
            referencedColumns: ["id"];
          },
        ];
      };
      global_prayers: {
        Row: {
          author_id: string;
          author_name: string;
          body: string;
          created_at: string;
          id: string;
          prayed_count: number;
          status: string;
        };
        ComputedFields: never;
        Insert: {
          author_id: string;
          author_name?: string;
          body: string;
          created_at?: string;
          id?: string;
          prayed_count?: number;
          status?: string;
        };
        Update: {
          author_id?: string;
          author_name?: string;
          body?: string;
          created_at?: string;
          id?: string;
          prayed_count?: number;
          status?: string;
        };
        Relationships: [];
      };
      group_members: {
        Row: {
          group_id: string;
          id: string;
          joined_at: string;
          role: Database["public"]["Enums"]["group_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          group_id: string;
          id?: string;
          joined_at?: string;
          role?: Database["public"]["Enums"]["group_role"];
          user_id: string;
        };
        Update: {
          group_id?: string;
          id?: string;
          joined_at?: string;
          role?: Database["public"]["Enums"]["group_role"];
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "group_members_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "groups";
            referencedColumns: ["id"];
          },
        ];
      };
      groups: {
        Row: {
          active_plan_id: string | null;
          church_id: string | null;
          created_at: string;
          id: string;
          join_code: string;
          name: string;
          owner_id: string;
        };
        ComputedFields: never;
        Insert: {
          active_plan_id?: string | null;
          church_id?: string | null;
          created_at?: string;
          id?: string;
          join_code?: string;
          name: string;
          owner_id: string;
        };
        Update: {
          active_plan_id?: string | null;
          church_id?: string | null;
          created_at?: string;
          id?: string;
          join_code?: string;
          name?: string;
          owner_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "groups_active_plan_id_fkey";
            columns: ["active_plan_id"];
            isOneToOne: false;
            referencedRelation: "reading_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "groups_church_id_fkey";
            columns: ["church_id"];
            isOneToOne: false;
            referencedRelation: "churches";
            referencedColumns: ["id"];
          },
        ];
      };
      memory_verses: {
        Row: {
          created_at: string;
          due_at: string;
          id: string;
          reviewed_at: string | null;
          stage: number;
          user_id: string;
          verse_ref: string;
          verse_text: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          due_at?: string;
          id?: string;
          reviewed_at?: string | null;
          stage?: number;
          user_id: string;
          verse_ref: string;
          verse_text: string;
        };
        Update: {
          created_at?: string;
          due_at?: string;
          id?: string;
          reviewed_at?: string | null;
          stage?: number;
          user_id?: string;
          verse_ref?: string;
          verse_text?: string;
        };
        Relationships: [];
      };
      onboarding_answers: {
        Row: {
          completed_at: string | null;
          daily_minutes: number | null;
          goal: string | null;
          join_code: string | null;
          journey_stage: string | null;
          reminder_time: string | null;
          struggles: string[];
          updated_at: string;
          user_id: string;
          variant_screen1: string | null;
          variant_screen10: string | null;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string | null;
          daily_minutes?: number | null;
          goal?: string | null;
          join_code?: string | null;
          journey_stage?: string | null;
          reminder_time?: string | null;
          struggles?: string[];
          updated_at?: string;
          user_id: string;
          variant_screen1?: string | null;
          variant_screen10?: string | null;
        };
        Update: {
          completed_at?: string | null;
          daily_minutes?: number | null;
          goal?: string | null;
          join_code?: string | null;
          journey_stage?: string | null;
          reminder_time?: string | null;
          struggles?: string[];
          updated_at?: string;
          user_id?: string;
          variant_screen1?: string | null;
          variant_screen10?: string | null;
        };
        Relationships: [];
      };
      personal_prayers: {
        Row: {
          answered: boolean;
          answered_at: string | null;
          answered_note: string | null;
          body: string;
          created_at: string;
          id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          answered?: boolean;
          answered_at?: string | null;
          answered_note?: string | null;
          body: string;
          created_at?: string;
          id?: string;
          user_id: string;
        };
        Update: {
          answered?: boolean;
          answered_at?: string | null;
          answered_note?: string | null;
          body?: string;
          created_at?: string;
          id?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      plan_days: {
        Row: {
          day_number: number;
          id: string;
          passage_ref: string;
          plan_id: string;
          prayer_md: string | null;
          reflection_md: string | null;
        };
        ComputedFields: never;
        Insert: {
          day_number: number;
          id?: string;
          passage_ref: string;
          plan_id: string;
          prayer_md?: string | null;
          reflection_md?: string | null;
        };
        Update: {
          day_number?: number;
          id?: string;
          passage_ref?: string;
          plan_id?: string;
          prayer_md?: string | null;
          reflection_md?: string | null;
        };
        Relationships: [
          {
            foreignKeyName: "plan_days_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "reading_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      prayer_requests: {
        Row: {
          answered_at: string | null;
          author_id: string;
          body: string;
          created_at: string;
          group_id: string;
          id: string;
          status: Database["public"]["Enums"]["prayer_status"];
          testimony: string | null;
          updated_at: string;
        };
        ComputedFields: never;
        Insert: {
          answered_at?: string | null;
          author_id: string;
          body: string;
          created_at?: string;
          group_id: string;
          id?: string;
          status?: Database["public"]["Enums"]["prayer_status"];
          testimony?: string | null;
          updated_at?: string;
        };
        Update: {
          answered_at?: string | null;
          author_id?: string;
          body?: string;
          created_at?: string;
          group_id?: string;
          id?: string;
          status?: Database["public"]["Enums"]["prayer_status"];
          testimony?: string | null;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prayer_requests_group_id_fkey";
            columns: ["group_id"];
            isOneToOne: false;
            referencedRelation: "groups";
            referencedColumns: ["id"];
          },
        ];
      };
      prayer_responses: {
        Row: {
          created_at: string;
          id: string;
          note: string | null;
          prayed: boolean;
          request_id: string;
          responder_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          note?: string | null;
          prayed?: boolean;
          request_id: string;
          responder_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          note?: string | null;
          prayed?: boolean;
          request_id?: string;
          responder_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "prayer_responses_request_id_fkey";
            columns: ["request_id"];
            isOneToOne: false;
            referencedRelation: "prayer_requests";
            referencedColumns: ["id"];
          },
        ];
      };
      profiles: {
        Row: {
          active_plan_id: string | null;
          ai_enabled: boolean;
          ai_provider: Database["public"]["Enums"]["ai_provider"] | null;
          created_at: string;
          daily_minutes: number | null;
          default_version_id: string | null;
          display_name: string | null;
          id: string;
          reminder_time: string | null;
          share_progress: boolean;
          tradition: Database["public"]["Enums"]["tradition"];
          updated_at: string;
          welcome_progress: NonNullable<Json>;
        };
        ComputedFields: never;
        Insert: {
          active_plan_id?: string | null;
          ai_enabled?: boolean;
          ai_provider?: Database["public"]["Enums"]["ai_provider"] | null;
          created_at?: string;
          daily_minutes?: number | null;
          default_version_id?: string | null;
          display_name?: string | null;
          id: string;
          reminder_time?: string | null;
          share_progress?: boolean;
          tradition?: Database["public"]["Enums"]["tradition"];
          updated_at?: string;
          welcome_progress?: NonNullable<Json>;
        };
        Update: {
          active_plan_id?: string | null;
          ai_enabled?: boolean;
          ai_provider?: Database["public"]["Enums"]["ai_provider"] | null;
          created_at?: string;
          daily_minutes?: number | null;
          default_version_id?: string | null;
          display_name?: string | null;
          id?: string;
          reminder_time?: string | null;
          share_progress?: boolean;
          tradition?: Database["public"]["Enums"]["tradition"];
          updated_at?: string;
          welcome_progress?: NonNullable<Json>;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_active_plan_id_fkey";
            columns: ["active_plan_id"];
            isOneToOne: false;
            referencedRelation: "reading_plans";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "profiles_default_version_id_fkey";
            columns: ["default_version_id"];
            isOneToOne: false;
            referencedRelation: "bible_versions";
            referencedColumns: ["id"];
          },
        ];
      };
      reading_plans: {
        Row: {
          created_at: string;
          day_count: number;
          description: string | null;
          id: string;
          is_premium: boolean;
          title: string;
          tradition: Database["public"]["Enums"]["tradition"] | null;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          day_count: number;
          description?: string | null;
          id?: string;
          is_premium?: boolean;
          title: string;
          tradition?: Database["public"]["Enums"]["tradition"] | null;
        };
        Update: {
          created_at?: string;
          day_count?: number;
          description?: string | null;
          id?: string;
          is_premium?: boolean;
          title?: string;
          tradition?: Database["public"]["Enums"]["tradition"] | null;
        };
        Relationships: [];
      };
      reminders: {
        Row: {
          at_time: string;
          created_at: string;
          days: number[];
          enabled: boolean;
          id: string;
          kind: string;
          label: string;
          last_pushed_on: string | null;
          tz: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          at_time: string;
          created_at?: string;
          days?: number[];
          enabled?: boolean;
          id?: string;
          kind?: string;
          label?: string;
          last_pushed_on?: string | null;
          tz?: string;
          user_id: string;
        };
        Update: {
          at_time?: string;
          created_at?: string;
          days?: number[];
          enabled?: boolean;
          id?: string;
          kind?: string;
          label?: string;
          last_pushed_on?: string | null;
          tz?: string;
          user_id?: string;
        };
        Relationships: [];
      };
      revenuecat_events: {
        Row: {
          app_user_id: string | null;
          decision: string;
          environment: string | null;
          event_at: string;
          event_id: string;
          event_type: string;
          received_at: string;
          store: string | null;
          user_id: string | null;
        };
        ComputedFields: never;
        Insert: {
          app_user_id?: string | null;
          decision: string;
          environment?: string | null;
          event_at: string;
          event_id: string;
          event_type: string;
          received_at?: string;
          store?: string | null;
          user_id?: string | null;
        };
        Update: {
          app_user_id?: string | null;
          decision?: string;
          environment?: string | null;
          event_at?: string;
          event_id?: string;
          event_type?: string;
          received_at?: string;
          store?: string | null;
          user_id?: string | null;
        };
        Relationships: [];
      };
      user_achievements: {
        Row: {
          code: string;
          earned_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          code: string;
          earned_at?: string;
          user_id: string;
        };
        Update: {
          code?: string;
          earned_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_achievements_code_fkey";
            columns: ["code"];
            isOneToOne: false;
            referencedRelation: "achievements";
            referencedColumns: ["code"];
          },
        ];
      };
      user_active_plans: {
        Row: {
          plan_id: string;
          started_at: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          plan_id: string;
          started_at?: string;
          user_id: string;
        };
        Update: {
          plan_id?: string;
          started_at?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_active_plans_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "reading_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      user_blocks: {
        Row: {
          blocked_id: string;
          blocker_id: string;
          created_at: string;
          id: string;
          shown_name: string;
          shown_where: string;
        };
        ComputedFields: never;
        Insert: {
          blocked_id: string;
          blocker_id: string;
          created_at?: string;
          id?: string;
          shown_name: string;
          shown_where: string;
        };
        Update: {
          blocked_id?: string;
          blocker_id?: string;
          created_at?: string;
          id?: string;
          shown_name?: string;
          shown_where?: string;
        };
        Relationships: [];
      };
      user_highlights: {
        Row: {
          color: string;
          created_at: string;
          id: string;
          note: string | null;
          user_id: string;
          verse_id: number;
        };
        ComputedFields: never;
        Insert: {
          color?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          user_id: string;
          verse_id: number;
        };
        Update: {
          color?: string;
          created_at?: string;
          id?: string;
          note?: string | null;
          user_id?: string;
          verse_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "user_highlights_verse_id_fkey";
            columns: ["verse_id"];
            isOneToOne: false;
            referencedRelation: "verses";
            referencedColumns: ["id"];
          },
        ];
      };
      user_notes: {
        Row: {
          body: string;
          created_at: string;
          id: string;
          updated_at: string;
          user_id: string;
          verse_id: number;
        };
        ComputedFields: never;
        Insert: {
          body: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          user_id: string;
          verse_id: number;
        };
        Update: {
          body?: string;
          created_at?: string;
          id?: string;
          updated_at?: string;
          user_id?: string;
          verse_id?: number;
        };
        Relationships: [
          {
            foreignKeyName: "user_notes_verse_id_fkey";
            columns: ["verse_id"];
            isOneToOne: false;
            referencedRelation: "verses";
            referencedColumns: ["id"];
          },
        ];
      };
      user_plan_progress: {
        Row: {
          completed_at: string;
          day_completed: number;
          id: string;
          plan_id: string;
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          completed_at?: string;
          day_completed: number;
          id?: string;
          plan_id: string;
          user_id: string;
        };
        Update: {
          completed_at?: string;
          day_completed?: number;
          id?: string;
          plan_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "user_plan_progress_plan_id_fkey";
            columns: ["plan_id"];
            isOneToOne: false;
            referencedRelation: "reading_plans";
            referencedColumns: ["id"];
          },
        ];
      };
      user_roles: {
        Row: {
          created_at: string;
          id: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        ComputedFields: never;
        Insert: {
          created_at?: string;
          id?: string;
          role: Database["public"]["Enums"]["app_role"];
          user_id: string;
        };
        Update: {
          created_at?: string;
          id?: string;
          role?: Database["public"]["Enums"]["app_role"];
          user_id?: string;
        };
        Relationships: [];
      };
      user_stats: {
        Row: {
          streak_freezes: number;
          updated_at: string;
          user_id: string;
          xp: number;
        };
        ComputedFields: never;
        Insert: {
          streak_freezes?: number;
          updated_at?: string;
          user_id: string;
          xp?: number;
        };
        Update: {
          streak_freezes?: number;
          updated_at?: string;
          user_id?: string;
          xp?: number;
        };
        Relationships: [];
      };
      verses: {
        Row: {
          book: string;
          chapter: number;
          embedded_at: string | null;
          embedding: string | null;
          id: number;
          text: string;
          verse: number;
          version_id: string;
        };
        ComputedFields: never;
        Insert: {
          book: string;
          chapter: number;
          embedded_at?: string | null;
          embedding?: string | null;
          id?: number;
          text: string;
          verse: number;
          version_id: string;
        };
        Update: {
          book?: string;
          chapter?: number;
          embedded_at?: string | null;
          embedding?: string | null;
          id?: number;
          text?: string;
          verse?: number;
          version_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "verses_version_id_fkey";
            columns: ["version_id"];
            isOneToOne: false;
            referencedRelation: "bible_versions";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      [_ in never]: never;
    };
    Functions: {
      add_xp: { Args: { _amount: number }; Returns: number };
      admin_list_reports: {
        Args: Record<PropertyKey, never>;
        Returns: {
          author_name: string;
          body: string;
          first_reported_at: string;
          hidden_for_everyone: boolean;
          item_id: string;
          kind: Database["public"]["Enums"]["reportable_kind"];
          last_reported_at: string;
          report_count: number;
          reports: Json;
          shown_where: string;
        }[];
      };
      admin_resolve_reports: {
        Args: {
          _item_id: string;
          _kind: Database["public"]["Enums"]["reportable_kind"];
          _resolution: Database["public"]["Enums"]["report_resolution"];
        };
        Returns: number;
      };
      apply_revenuecat_event: {
        Args: {
          _action: string;
          _allow_sandbox: boolean;
          _app_user_id: string;
          _environment: string;
          _event_at: string;
          _event_id: string;
          _event_type: string;
          _expires_at: string;
          _from_user_ids: string[];
          _product_id: string;
          _reason: string;
          _source_ref: string;
          _store: string;
          _trial_ends_at: string;
          _user_ids: string[];
          _will_renew: boolean;
        };
        Returns: {
          decision: string;
          user_id: string;
        }[];
      };
      bible_books: {
        Args: { p_version_id: string };
        Returns: {
          book: string;
          chapters: number;
        }[];
      };
      block_author: {
        Args: { _item_id: string; _kind: Database["public"]["Enums"]["reportable_kind"] };
        Returns: undefined;
      };
      challenge_participant_count: { Args: { _challenge_id: string }; Returns: number };
      consume_ai_quota: {
        Args: { _companion_limit: number; _free_limit: number; _kind: string; _user_id: string };
        Returns: {
          allowed: boolean;
          companion: boolean;
          day_limit: number;
          used: number;
        }[];
      };
      get_my_entitlement: {
        Args: Record<PropertyKey, never>;
        Returns: {
          expires_at: string;
          is_companion: boolean;
          store_subscriptions: string[];
          tier: string;
          trial_ends_at: string;
          will_renew: boolean;
        }[];
      };
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean };
      join_group_by_code: { Args: { _code: string }; Returns: string };
      list_group_people: {
        Args: { _group_id: string };
        Returns: {
          display_name: string;
          share_progress: boolean;
          user_id: string;
        }[];
      };
      list_my_blocks: {
        Args: Record<PropertyKey, never>;
        Returns: {
          created_at: string;
          id: string;
          shown_name: string;
          shown_where: string;
        }[];
      };
      match_verses: {
        Args: {
          match_count?: number;
          p_version_id: string;
          query_embedding: string;
          query_text: string;
        };
        Returns: {
          book: string;
          chapter: number;
          id: number;
          score: number;
          text: string;
          verse: number;
        }[];
      };
      my_wall_post_ids: { Args: Record<PropertyKey, never>; Returns: string[] };
      post_global_prayer: { Args: { _anonymous?: boolean; _body: string }; Returns: string };
      pray_for_global: { Args: { _prayer_id: string }; Returns: number };
      report_content: {
        Args: {
          _item_id: string;
          _kind: Database["public"]["Enums"]["reportable_kind"];
          _note?: string;
          _reason: Database["public"]["Enums"]["report_reason"];
        };
        Returns: undefined;
      };
      start_reading_plan: { Args: { _plan_id: string }; Returns: undefined };
      unblock: { Args: { _block_id: string }; Returns: undefined };
      unlock_achievement: { Args: { _code: string }; Returns: boolean };
      verse_of_the_day: {
        Args: { p_date?: string; p_version_id: string };
        Returns: {
          book: string;
          chapter: number;
          id: number;
          text: string;
          verse: number;
        }[];
      };
      versions_with_content: {
        Args: Record<PropertyKey, never>;
        Returns: {
          abbreviation: string;
          id: string;
          language: string;
          name: string;
        }[];
      };
    };
    Enums: {
      ai_provider: "openai" | "anthropic" | "api_bible";
      app_role: "admin" | "moderator" | "user";
      group_role: "owner" | "member";
      prayer_status: "open" | "answered" | "archived";
      report_reason: "spam" | "harassment" | "sexual_or_violent" | "other";
      report_resolution: "removed" | "kept";
      reportable_kind: "wall_post" | "group_request" | "group_response";
      tradition:
        | "catholic"
        | "orthodox"
        | "reformed"
        | "baptist"
        | "methodist"
        | "lutheran"
        | "pentecostal"
        | "anglican"
        | "non_denominational"
        | "other"
        | "unspecified";
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {
      ai_provider: ["openai", "anthropic", "api_bible"],
      app_role: ["admin", "moderator", "user"],
      group_role: ["owner", "member"],
      prayer_status: ["open", "answered", "archived"],
      report_reason: ["spam", "harassment", "sexual_or_violent", "other"],
      report_resolution: ["removed", "kept"],
      reportable_kind: ["wall_post", "group_request", "group_response"],
      tradition: [
        "catholic",
        "orthodox",
        "reformed",
        "baptist",
        "methodist",
        "lutheran",
        "pentecostal",
        "anglican",
        "non_denominational",
        "other",
        "unspecified",
      ],
    },
  },
} as const;
