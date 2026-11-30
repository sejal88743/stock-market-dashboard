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
  public: {
    Tables: {
      stock_barcode_mappings: {
        Row: {
          barcode: string
          basepack_code: string
          image_data_url: string
          item_id: string
          product_name: string
          saved_at: string
          sku7: string
        }
        Insert: {
          barcode: string
          basepack_code?: string
          image_data_url?: string
          item_id: string
          product_name?: string
          saved_at?: string
          sku7?: string
        }
        Update: {
          barcode?: string
          basepack_code?: string
          image_data_url?: string
          item_id?: string
          product_name?: string
          saved_at?: string
          sku7?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_barcode_mappings_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_items: {
        Row: {
          basepack_code: string
          batch_code: string
          cgst: number
          created_at: string
          cur_stk_value: number
          days_to_expire: string
          division: string
          expiry_date: string
          expiry_month: string
          hsn_description: string
          hsn_number: string
          id: string
          identity_key: string | null
          location: string
          mrp: number
          pkm: string
          product_name: string
          pur_rate: number
          pur_rate_tax: number
          raw_cells: Json
          sgst: number
          sku7: string
          sr_no: string
          stocks_in_days: string
          tonnage: number
          tur: number
          units: number
          upc: number
          updated_at: string
        }
        Insert: {
          basepack_code?: string
          batch_code: string
          cgst?: number
          created_at?: string
          cur_stk_value?: number
          days_to_expire?: string
          division?: string
          expiry_date?: string
          expiry_month?: string
          hsn_description?: string
          hsn_number?: string
          id?: string
          identity_key?: string | null
          location?: string
          mrp?: number
          pkm: string
          product_name: string
          pur_rate?: number
          pur_rate_tax?: number
          raw_cells?: Json
          sgst?: number
          sku7?: string
          sr_no?: string
          stocks_in_days?: string
          tonnage?: number
          tur?: number
          units?: number
          upc?: number
          updated_at?: string
        }
        Update: {
          basepack_code?: string
          batch_code?: string
          cgst?: number
          created_at?: string
          cur_stk_value?: number
          days_to_expire?: string
          division?: string
          expiry_date?: string
          expiry_month?: string
          hsn_description?: string
          hsn_number?: string
          id?: string
          identity_key?: string | null
          location?: string
          mrp?: number
          pkm?: string
          product_name?: string
          pur_rate?: number
          pur_rate_tax?: number
          raw_cells?: Json
          sgst?: number
          sku7?: string
          sr_no?: string
          stocks_in_days?: string
          tonnage?: number
          tur?: number
          units?: number
          upc?: number
          updated_at?: string
        }
        Relationships: []
      }
      stock_live_entries: {
        Row: {
          box_no: number
          item_id: string
          live_case: number
          live_psc: number
          live_units: number
          updated_at: string
        }
        Insert: {
          box_no?: number
          item_id: string
          live_case?: number
          live_psc?: number
          live_units?: number
          updated_at?: string
        }
        Update: {
          box_no?: number
          item_id?: string
          live_case?: number
          live_psc?: number
          live_units?: number
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "stock_live_entries_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "stock_items"
            referencedColumns: ["id"]
          },
        ]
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
    Enums: {},
  },
} as const
