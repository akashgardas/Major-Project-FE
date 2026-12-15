import type { ProfileUpdate, Student, StudentProfile } from '../types/student';

const AUTH = '/api/v1/auth';
const PROFILE = '/api/v1/students/me';
const SESSION_EVENT = 'learnsphere:session';

type Session =
  | { status: 'loading' | 'anonymous' | 'error'; student: null }
  | { status: 'authenticated'; student: StudentProfile };

interface AuthResponse {
  access_token: string;
  student: Student;
}

interface MessageResponse {
  message: string;
}

class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export class SessionApi {
  private token: string | null = null;
  private session: Session = { status: 'loading', student: null };
  private listeners = new Set<() => void>();
  private generation = 0;
  private cookieOperation: Promise<unknown> = Promise.resolve();
  private refreshing?: Promise<StudentProfile>;
  private initialized = false;
  private signedOut = false;
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  getSession = () => this.session;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => { this.listeners.delete(listener); };
  };

  private publish(session: Session) {
    this.session = session;
    this.listeners.forEach(listener => listener());
  }

  private clear(status: 'loading' | 'anonymous' | 'error') {
    this.generation += 1;
    this.token = null;
    this.refreshing = undefined;
    this.publish({ status, student: null });
    return this.generation;
  }

  private requireGeneration(generation: number) {
    if (generation !== this.generation) throw new DOMException('The session changed.', 'AbortError');
  }

  private announce(event: 'signed-in' | 'signed-out') {
    localStorage.setItem(SESSION_EVENT, `${event}:${Date.now()}:${Math.random()}`);
  }

  initialize() {
    if (this.initialized) return;
    this.initialized = true;
    const url = new URL(window.location.href);
    const googleReturn = url.searchParams.get('auth') === 'google';
    if (googleReturn || url.searchParams.has('token')) {
      url.searchParams.delete('token');
      if (googleReturn) url.searchParams.delete('auth');
      window.history.replaceState(window.history.state, '', url);
    }
    localStorage.removeItem('access_token');
    localStorage.removeItem('student');
    this.signedOut = localStorage.getItem(SESSION_EVENT)?.startsWith('signed-out:') ?? false;
    window.addEventListener('storage', event => {
      if (event.key !== SESSION_EVENT || !event.newValue) return;
      this.signedOut = event.newValue.startsWith('signed-out:');
      this.clear('anonymous');
      if (!this.signedOut) void this.restoreSession();
    });
    if (googleReturn) {
      this.signedOut = false;
      void this.restoreSession().then(() => {
        if (this.session.status === 'authenticated') this.announce('signed-in');
      });
    } else {
      void this.restoreSession();
    }
  }

  private async send<T>(endpoint: string, options: RequestInit = {}, token: string | null = null): Promise<T> {
    const headers = new Headers(options.headers);
    headers.set('Accept', 'application/json');
    if (options.body && !(options.body instanceof FormData)) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);

    const response = await fetch(`${this.baseUrl}${endpoint}`, { ...options, headers, credentials: 'include', cache: options.cache ?? 'no-store' });
    if (!response.ok) {
      const data = await response.json().catch(() => null);
      const message = data?.error?.message ?? data?.detail ?? data?.message;
      throw new ApiError(typeof message === 'string' ? message : `Request failed (${response.status}).`, response.status);
    }
    return response.json() as Promise<T>;
  }

  private withCookieOperation<T>(operation: () => Promise<T>): Promise<T> {
    const run = () => navigator.locks ? navigator.locks.request(SESSION_EVENT, operation) : operation();
    const result = this.cookieOperation.then(run, run);
    this.cookieOperation = result;
    return result;
  }

  private refresh(generation: number): Promise<StudentProfile> {
    if (this.refreshing) return this.refreshing;
    const previousStudent = this.session.student;
    const pending = this.withCookieOperation(async () => {
      this.requireGeneration(generation);
      const { access_token } = await this.send<{ access_token: string }>(`${AUTH}/refresh`, { method: 'POST' });
      this.requireGeneration(generation);
      const profile = await this.send<StudentProfile>(PROFILE, {}, access_token);
      this.requireGeneration(generation);
      if (previousStudent && previousStudent.id !== profile.id) {
        // The refresh cookie can belong to a different account after a sign-in in another tab.
        this.clear('loading');
      }
      this.token = access_token;
      if (this.session.status !== 'authenticated') this.publish({ status: 'authenticated', student: profile });
      return profile;
    });
    this.refreshing = pending;
    const clearRefresh = () => {
      if (this.refreshing === pending) this.refreshing = undefined;
    };
    void pending.then(clearRefresh, clearRefresh);
    return pending;
  }

  restoreSession = async () => {
    const generation = this.clear(this.signedOut ? 'anonymous' : 'loading');
    if (this.signedOut) return;
    try {
      await this.refresh(generation);
    } catch (error) {
      if (generation === this.generation) {
        this.clear(error instanceof ApiError && error.status === 401 ? 'anonymous' : 'error');
      }
    }
  };

  public async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const generation = this.generation;
    const token = this.token;
    if (!token) throw new ApiError('Please sign in to continue.', 401);
    try {
      let result: T;
      try {
        result = await this.send<T>(endpoint, options, token);
      } catch (error) {
        this.requireGeneration(generation);
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        options.signal?.throwIfAborted();
        if (this.token === token) await this.refresh(generation);
        this.requireGeneration(generation);
        result = await this.send<T>(endpoint, options, this.token);
      }
      this.requireGeneration(generation);
      return result;
    } catch (error) {
      this.requireGeneration(generation);
      if (error instanceof ApiError && error.status === 401) this.clear('anonymous');
      throw error;
    }
  }

  private async establishSession(authenticate: () => Promise<{ access_token: string; student?: Student }>) {
    const generation = this.clear('loading');
    let signedIn = false;
    try {
      const result = await this.withCookieOperation(async () => {
        this.requireGeneration(generation);
        const credentials = await authenticate();
        this.requireGeneration(generation);
        this.signedOut = false;
        signedIn = true;
        this.announce('signed-in');
        return credentials;
      });
      const profile = await this.send<StudentProfile>(PROFILE, {}, result.access_token);
      this.requireGeneration(generation);
      if (result.student && result.student.id !== profile.id) throw new Error('Could not verify the signed-in account.');
      this.token = result.access_token;
      this.publish({ status: 'authenticated', student: profile });
    } catch (error) {
      this.requireGeneration(generation);
      if (!signedIn) {
        this.clear('anonymous');
        throw error;
      }
      this.clear('error');
    }
  }

  login = (email: string, password: string) => this.establishSession(() => this.send<AuthResponse>(`${AUTH}/login`, {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  }));

  register = (name: string, email: string, password: string) => this.establishSession(() => this.send<AuthResponse>(`${AUTH}/register`, {
    method: 'POST',
    body: JSON.stringify({ name, email, password }),
  }));

  logout = async () => {
    const token = this.token;
    this.signedOut = true;
    this.clear('anonymous');
    this.announce('signed-out');
    await this.withCookieOperation(() => this.send<MessageResponse>(`${AUTH}/logout`, { method: 'POST' }, token));
  };

  updateProfile = async (changes: ProfileUpdate) => {
    const profile = await this.request<StudentProfile>(PROFILE, { method: 'PATCH', body: JSON.stringify(changes) });
    if (this.session.student?.id !== profile.id) throw new DOMException('The session changed.', 'AbortError');
    this.publish({ status: 'authenticated', student: profile });
    return profile;
  };

  forgotPassword(email: string) {
    return this.send<MessageResponse>(`${AUTH}/forgot-password`, { method: 'POST', body: JSON.stringify({ email }) });
  }

  resetPassword(token: string, new_password: string) {
    return this.send<MessageResponse>(`${AUTH}/reset-password`, { method: 'POST', body: JSON.stringify({ token, new_password }) });
  }

  getGoogleAuthUrl() {
    return `${this.baseUrl}${AUTH}/oauth/google`;
  }
}
