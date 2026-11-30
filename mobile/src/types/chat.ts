export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  referenced_products?: string[];
  suggested_followups?: string[];
}

export interface ChatResponse {
  role: 'assistant';
  content: string;
  model: string;
  key_index_used: number;
  referenced_products: string[];
}

export interface OcrScanResponse {
  raw_text: string;
  matched_product?: {
    id: string;
    brand_id: string;
    brand_name: string;
    title: string;
    category: string;
    description: string;
    usage_instructions: string;
    precautions: string;
    dosage_guide?: string;
    reorder_url?: string;
  } | null;
  confidence_score: number;
  is_catalogue_verified: boolean;
  uncertainty_warning?: string | null;
}
