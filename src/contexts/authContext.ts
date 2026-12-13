import { createContext, useContext } from 'react';
import type { api } from '../services/api';

export const AuthContext = createContext<ReturnType<typeof api.getSession>>({ status: 'loading', student: null });

export function useAuth() {
  return useContext(AuthContext);
}

export function useStudent() {
  const { student } = useAuth();
  if (!student) throw new Error('A student session is required for this route.');
  return student;
}
