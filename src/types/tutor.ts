export interface StudyDocument {
  id: string;
  filename: string;
  file_type: string;
  file_size: number;
  chunk_count: number;
  status: string;
  created_at: string;
}

export interface Source {
  reference: number;
  source: string;
  document_id?: string;
  page?: number;
  slide?: number;
  sheet?: string;
  chunk_index?: number;
  start_index?: number;
}

export interface Conversation {
  id: string;
  title: string;
  document_ids: string[];
  created_at: string;
  updated_at: string;
}

export interface TutorMessage {
  id: string;
  conversation_id: string;
  role: "user" | "assistant";
  content: string;
  sources: Source[];
  created_at: string;
}

export interface UploadResponse {
  message: string;
  documents: StudyDocument[];
  errors: {
    filename: string;
    error: string;
  }[];
}

export interface TutorChatResponse {
  conversation_id: string;
  document_ids: string[];
  question: string;
  answer: string;
  sources: Source[];
}