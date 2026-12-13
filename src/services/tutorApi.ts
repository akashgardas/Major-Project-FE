import { API_BASE_URL } from './api';
import type {
  StudyDocument,
  Conversation,
  TutorMessage,
  UploadResponse,
  TutorChatResponse
} from "../types/tutor";

const API_URL = `${API_BASE_URL}/api/v1/tutor`;


async function request<T>(
  endpoint: string,
  options: RequestInit = {}
): Promise<T> {

  const token = localStorage.getItem("access_token");

  if (!token) {
    throw new Error("Please log in first.");
  }

  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${token}`);

  if (
    options.body &&
    !(options.body instanceof FormData)
  ) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(
    `${API_URL}${endpoint}`,
    {
      ...options,
      headers
    }
  );

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));

    throw new Error(
      typeof error.detail === "string"
        ? error.detail
        : `Request failed (${response.status})`
    );
  }

  return response.json();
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


export function getDocuments():
  Promise<StudyDocument[]> {

  return request("/documents");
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


export function getConversations():
  Promise<Conversation[]> {

  return request("/conversations");
}


export function getConversationMessages(
  conversationId: string
): Promise<TutorMessage[]> {

  return request(
    `/conversations/${conversationId}/messages`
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
