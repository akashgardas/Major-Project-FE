import { api } from './api';
import type {
  StudyDocument,
  Conversation,
  TutorMessage,
  UploadResponse,
  TutorChatResponse
} from "../types/tutor";

function request<T>(endpoint: string, options: RequestInit = {}) {
  return api.request<T>(`/api/v1/tutor${endpoint}`, options);
}


export function uploadDocuments(
  files: File[]
): Promise<UploadResponse> {

  const formData = new FormData();

  files.forEach(file => {
    formData.append("files", file);
  });

  return request("/documents/upload", {
    method: "POST",
    body: formData
  });
}


export function getDocuments(signal?: AbortSignal):
  Promise<StudyDocument[]> {

  return request("/documents", { signal });
}


export function getDocument(
  documentId: string
): Promise<StudyDocument> {

  return request(`/documents/${documentId}`);
}


export function deleteDocument(
  documentId: string
): Promise<{ message: string }> {

  return request(`/documents/${documentId}`, {
    method: "DELETE"
  });
}

export function createConversation(
  documentIds: string[],
  title = "New Conversation"
): Promise<Conversation> {

  return request("/conversations", {
    method: "POST",
    body: JSON.stringify({
      document_ids: documentIds,
      title
    })
  });
}


export function getConversations(signal?: AbortSignal):
  Promise<Conversation[]> {

  return request("/conversations", { signal });
}


export function getConversationMessages(
  conversationId: string,
  signal?: AbortSignal
): Promise<TutorMessage[]> {

  return request(
    `/conversations/${encodeURIComponent(conversationId)}/messages`, { signal }
  );
}


export function deleteConversation(
  conversationId: string
): Promise<{ message: string }> {

  return request(
    `/conversations/${conversationId}`,
    {
      method: "DELETE"
    }
  );
}


export function sendMessage(
  conversationId: string,
  question: string
): Promise<TutorChatResponse> {

  return request("/chat", {
    method: "POST",
    body: JSON.stringify({
      conversation_id: conversationId,
      question
    })
  });
}
