import AsyncStorage from '@react-native-async-storage/async-storage';
import type { ChatMessage } from '../types/chat';

const CHAT_SESSION_KEY = '@mosaic_chat_history_v1';

export const INITIAL_WELCOME_MESSAGE: ChatMessage = {
  id: 'welcome-1',
  role: 'assistant',
  content: "Hello! I'm Mosi, your persistent Mosaic wellness companion. I understand your biological profile, routine consistency, and verified brand products. How can I guide you today?",
  timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
};

export async function getStoredChatHistory(): Promise<ChatMessage[]> {
  try {
    const raw = await AsyncStorage.getItem(CHAT_SESSION_KEY);
    if (!raw) return [INITIAL_WELCOME_MESSAGE];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0 ? parsed : [INITIAL_WELCOME_MESSAGE];
  } catch {
    return [INITIAL_WELCOME_MESSAGE];
  }
}

export async function saveStoredChatHistory(messages: ChatMessage[]): Promise<void> {
  try {
    // Keep up to 50 most recent turns to maintain high responsiveness
    const trimmed = messages.slice(-50);
    await AsyncStorage.setItem(CHAT_SESSION_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota failure
  }
}

export async function clearStoredChatHistory(): Promise<void> {
  try {
    await AsyncStorage.removeItem(CHAT_SESSION_KEY);
  } catch {
    // Ignore
  }
}
